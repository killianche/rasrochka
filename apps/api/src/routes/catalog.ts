// Витрина площадки в приложении покупателя (фаза 3, docs/07; первая итерация
// 11.11.2026): товары всех работающих магазинов.
//
//   GET /v1/buyer/catalog                лента: поиск, раздел, фильтры, порядок, курсор
//   GET /v1/buyer/catalog/facets         «Найдено N», цены, магазины и разделы с числами
//   GET /v1/buyer/catalog/stores/:id     витрина магазина: профиль и число товаров
//   GET /v1/buyer/catalog/:id            товар: фото, характеристики, описание, магазин,
//                                        «от X ₽/мес» и калькулятор по срокам
//
// Итерация 2 (11.11.2026, «как Ozon / Wildberries»): фильтры, счётчики,
// калькулятор, витрина магазина — docs/superpowers/plans/2026-11-11-marketplace-v2.md.
//
// Только вход из приложения покупателя (requireClient); подтверждать личность
// не нужно — витрина не о нём, её смотрит и человек без рассрочек. Товары
// чужих магазинов RLS покупателю не показывает — читают функции базы 0050 с
// явными полями (как client_contract). «от X ₽/мес» считает ядро по условиям
// магазина (fromMonthly); сами условия в ответ не идут. Фото — подписанные
// ссылки на /v1/files, как в кабинете.

import { createHash } from "node:crypto";
import {
  type CatalogFacets,
  type CatalogItem,
  type CatalogProduct,
  type CatalogStore,
  catalogFacetsQuerySchema,
  catalogFacetsSchema,
  catalogListSchema,
  catalogProductParamsSchema,
  catalogProductSchema,
  catalogQuerySchema,
  catalogStoreParamsSchema,
  catalogStoreSchema,
} from "@rasrochka/contracts";
import {
  MARKETPLACE,
  MARKETPLACE_SECTIONS,
  type MarketplaceSection,
  type MarketplaceSort,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { sqlState } from "../db/sql-state";
import type { SignedFileUrls } from "../files/signed-url";
import { requireClient } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { type CatalogTariff, catalogPlans, fromMonthly } from "../tariffs/from-payment";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

const notFound = () => new ApiError(404, "product.not_found", t.api.products.notFound);
const storeNotFound = () => new ApiError(404, "store.not_found", t.api.catalog.storeNotFound);
const badCursor = () => new ApiError(400, "request.invalid", t.api.request.badCursor);

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  if (sqlState(error) === "42501") throw new ApiError(403, "auth.client_only", t.api.client.only);
  throw error;
}

// ------------------------------------------------------------------ курсор

/**
 * Курсор — отпечаток фильтров и порядка, ключ сортировки последней строки
 * (число из базы) и её id; base64url. Курсор от другой ленты (другие фильтры
 * или порядок) — 400, а не середина чужой ленты.
 */
function encodeCursor(mark: string, key: string, id: string): string {
  return Buffer.from(`${mark}|${key}|${id}`).toString("base64url");
}

/** Отпечаток ленты: порядок и фильтры. */
function feedMark(sort: MarketplaceSort, f: Filters): string {
  const parts = [
    sort,
    f.q ?? "",
    f.section ?? "",
    f.store ?? "",
    f.priceFrom ?? "",
    f.priceTo ?? "",
  ];
  const flags = [f.inStock, f.zeroDown, f.cashToo].map((x) => (x ? "1" : "0")).join("");
  return createHash("sha256")
    .update(`${parts.join("\u0000")}\u0000${flags}`)
    .digest("base64url")
    .slice(0, 12);
}

const KEY = /^-?\d{1,30}(\.\d{1,12})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeCursor(cursor: string, mark: string): { key: string; id: string } {
  const [m, key, id, extra] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  // Курсор от другой ленты — страница не продолжает эту.
  if (m !== mark || key === undefined || id === undefined || extra !== undefined) {
    throw badCursor();
  }
  if (!KEY.test(key) || !UUID.test(id)) throw badCursor();
  return { key, id };
}

// ------------------------------------------------------------------ ответ базы

interface DbItem {
  id: string;
  orgId: string;
  title: string;
  priceKop: number;
  storeName: string;
  stockStatus: "in_stock" | "on_order";
  installmentsAllowed: boolean;
  sortKey: string;
  photoFileIds: string[];
  tariffIds: string[];
}

interface DbProduct {
  id: string;
  orgId: string;
  title: string;
  description: string | null;
  priceKop: number;
  stockStatus: "in_stock" | "on_order";
  installmentsAllowed: boolean;
  section: number | null;
  attributes: unknown;
  photos: { fileId: string; thumbFileId: string }[];
  tariffIds: string[];
  store: Omit<CatalogProduct["store"], "productsCount"> & { productsCount: number | string };
  tariffs: CatalogTariff[];
}

interface DbFacets {
  total: number | string;
  price: { minKop: number | string | null; maxKop: number | string | null };
  stores: { id: string; name: string; count: number | string }[];
  sections: { index: number; count: number | string }[];
}

/** Номер раздела в базе — с 1, по порядку MARKETPLACE.sections. */
const sectionIndex = (section: MarketplaceSection | undefined) =>
  section === undefined ? null : MARKETPLACE.sections.findIndex((s) => s.key === section) + 1;
const sectionKey = (index: number | null): MarketplaceSection | null =>
  index === null ? null : (MARKETPLACE_SECTIONS[index - 1] ?? null);

/** Характеристики из базы — только строки «название — значение» (форму пишет API). */
function attributesOf(value: unknown): CatalogProduct["attributes"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((a: unknown) =>
    typeof a === "object" &&
    a !== null &&
    typeof (a as { name?: unknown }).name === "string" &&
    typeof (a as { value?: unknown }).value === "string"
      ? [{ name: (a as { name: string }).name, value: (a as { value: string }).value }]
      : [],
  );
}

/** Слова разделов — в базу одним параметром (массив в sql`` Drizzle разворачивает в список). */
const SECTION_PATTERNS_JSON = JSON.stringify(MARKETPLACE.sections.map((s) => s.pattern));
const PATTERNS = sql`array(select jsonb_array_elements_text(${SECTION_PATTERNS_JSON}::jsonb))`;

interface Filters {
  q?: string | undefined;
  section?: MarketplaceSection | undefined;
  store?: string | undefined;
  priceFrom?: number | undefined;
  priceTo?: number | undefined;
  inStock: boolean;
  zeroDown: boolean;
  cashToo: boolean;
}

/**
 * Фильтры — параметрами по порядку app_catalog_shown (0053). Товары без
 * рассрочки — только на витрине магазина (D-055): cashToo без store не действует.
 */
const filterArgs = (f: Filters) =>
  sql`${f.q === undefined || f.q === "" ? null : f.q}, ${PATTERNS}, ${sectionIndex(f.section)}::int,
      ${f.store ?? null}::uuid, ${f.priceFrom ?? null}::bigint, ${f.priceTo ?? null}::bigint,
      ${f.inStock}::boolean, ${f.zeroDown}::boolean,
      ${!(f.cashToo && f.store !== undefined)}::boolean`;

export const catalogRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  urls: SignedFileUrls;
}> = async (app, { authenticate, urls }) => {
  app.addHook("onRequest", authenticate);
  app.addHook("onRequest", requireClient);

  app.get(
    "/buyer/catalog",
    {
      schema: {
        operationId: "listCatalog",
        tags: ["client"],
        summary: "Витрина: товары всех работающих магазинов — поиск, раздел, порядок, «от X ₽/мес»",
        security: BEARER,
        querystring: catalogQuerySchema,
        response: { 200: catalogListSchema, ...errors },
      },
    },
    async (request) => {
      const { sort, cursor, limit } = request.query;
      const mark = feedMark(sort, request.query);
      const after = cursor === undefined ? null : decodeCursor(cursor, mark);
      const out = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: { items: DbItem[]; tariffs: CatalogTariff[] } }>(
            sql`select public.client_catalog(${filterArgs(request.query)}, ${sort},
                  ${after?.key ?? null}::numeric, ${after?.id ?? null}::uuid, ${limit}::int) as r`,
          );
          return rows[0]?.r ?? { items: [], tariffs: [] };
        })
        .catch(rethrow);
      const page = out.items.slice(0, limit);
      const last = page[page.length - 1];
      const items: CatalogItem[] = page.map((p) => {
        const photoUrls = p.photoFileIds.map((id) => urls.url(id));
        return {
          id: p.id,
          title: p.title,
          priceKop: Number(p.priceKop),
          photoUrl: photoUrls[0] ?? null,
          photoUrls,
          stockStatus: p.stockStatus,
          installmentsAllowed: p.installmentsAllowed,
          storeId: p.orgId,
          storeName: p.storeName,
          // Под «Без взноса» — «от X» тоже без взноса: по тем же условиям, что фильтр.
          installment: p.installmentsAllowed
            ? fromMonthly(
                out.tariffs.filter((x) => x.orgId === p.orgId),
                Number(p.priceKop),
                p.tariffIds,
                request.query.zeroDown,
              )
            : null,
        };
      });
      return {
        items,
        nextCursor:
          out.items.length > limit && last ? encodeCursor(mark, last.sortKey, last.id) : null,
      };
    },
  );

  app.get(
    "/buyer/catalog/facets",
    {
      schema: {
        operationId: "getCatalogFacets",
        tags: ["client"],
        summary: "Витрина: сколько найдено, цены, магазины и разделы с числом товаров",
        security: BEARER,
        querystring: catalogFacetsQuerySchema,
        response: { 200: catalogFacetsSchema, ...errors },
      },
    },
    async (request): Promise<CatalogFacets> => {
      const f = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: DbFacets }>(
            sql`select public.client_catalog_facets(${filterArgs(request.query)}) as r`,
          );
          return rows[0]?.r ?? null;
        })
        .catch(rethrow);
      if (f === null) return { total: 0, price: null, stores: [], sections: [] };
      return {
        total: Number(f.total),
        price:
          f.price.minKop === null || f.price.maxKop === null
            ? null
            : { minKop: Number(f.price.minKop), maxKop: Number(f.price.maxKop) },
        stores: f.stores.map((x) => ({ id: x.id, name: x.name, count: Number(x.count) })),
        sections: f.sections.flatMap((x) => {
          const section = sectionKey(x.index);
          return section === null ? [] : [{ section, count: Number(x.count) }];
        }),
      };
    },
  );

  app.get(
    "/buyer/catalog/stores/:id",
    {
      schema: {
        operationId: "getCatalogStore",
        tags: ["client"],
        summary: "Витрина магазина: имя, адрес, часы, телефон, WhatsApp, число товаров",
        security: BEARER,
        params: catalogStoreParamsSchema,
        response: { 200: catalogStoreSchema, ...errors },
      },
    },
    async (request): Promise<CatalogStore> => {
      const store = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{
            r: (Omit<CatalogStore, "productsCount"> & { productsCount: number | string }) | null;
          }>(sql`select public.client_catalog_store(${request.params.id}::uuid) as r`);
          return rows[0]?.r ?? null;
        })
        .catch(rethrow);
      if (store === null) throw storeNotFound();
      return { ...store, productsCount: Number(store.productsCount) };
    },
  );

  app.get(
    "/buyer/catalog/:id",
    {
      schema: {
        operationId: "getCatalogProduct",
        tags: ["client"],
        summary: "Товар витрины: фото, описание, магазин (адрес, телефон, часы), «от X ₽/мес»",
        security: BEARER,
        params: catalogProductParamsSchema,
        response: { 200: catalogProductSchema, ...errors },
      },
    },
    async (request) => {
      const p = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: DbProduct | null }>(
            sql`select public.client_catalog_product(${request.params.id}::uuid, ${PATTERNS}) as r`,
          );
          return rows[0]?.r ?? null;
        })
        .catch(rethrow);
      if (p === null) throw notFound();
      const plans = p.installmentsAllowed
        ? catalogPlans(p.tariffs, Number(p.priceKop), p.tariffIds)
        : [];
      return {
        id: p.id,
        title: p.title,
        description: p.description,
        priceKop: Number(p.priceKop),
        stockStatus: p.stockStatus,
        installmentsAllowed: p.installmentsAllowed,
        installment: p.installmentsAllowed
          ? fromMonthly(p.tariffs, Number(p.priceKop), p.tariffIds)
          : null,
        plans,
        zeroDownPlans:
          p.installmentsAllowed && plans.some((x) => x.downKop > 0)
            ? catalogPlans(p.tariffs, Number(p.priceKop), p.tariffIds, true)
            : [],
        section: sectionKey(p.section),
        attributes: attributesOf(p.attributes),
        photos: p.photos.map((f) => ({
          url: urls.url(f.fileId),
          thumbUrl: urls.url(f.thumbFileId),
        })),
        store: { ...p.store, productsCount: Number(p.store.productsCount) },
      };
    },
  );
};
