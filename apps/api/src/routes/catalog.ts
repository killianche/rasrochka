// Витрина площадки в приложении покупателя (фаза 3, docs/07; первая итерация
// 11.11.2026): товары всех работающих магазинов.
//
//   GET /v1/buyer/catalog                лента: поиск, раздел, фильтры, порядок, курсор
//   GET /v1/buyer/catalog/facets         «Найдено N», цены, магазины и разделы с числами
//   GET /v1/buyer/catalog/categories     дерево разделов (D-110, 0055)
//   GET /v1/buyer/catalog/stores/:id     витрина магазина: профиль и число товаров
//   GET /v1/buyer/favorites              избранное (D-113, 0059)
//   PUT /v1/buyer/favorites/:id          сердечко: поставить или снять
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
  type CatalogAttrs,
  type CatalogCategory,
  type CatalogFacets,
  type CatalogItem,
  type CatalogProduct,
  type CatalogStore,
  catalogCategoriesSchema,
  catalogFacetsQuerySchema,
  catalogFacetsSchema,
  catalogListSchema,
  catalogProductParamsSchema,
  catalogProductSchema,
  catalogQuerySchema,
  catalogStoreParamsSchema,
  catalogStoreSchema,
  type Favorite,
  favoriteBodySchema,
  favoriteSchema,
} from "@rasrochka/contracts";
import type { MarketplaceSort } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { sqlState } from "../db/sql-state";
import type { SignedFileUrls } from "../files/signed-url";
import { requireClient } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { requireMarketplace } from "../http/marketplace";
import { shareUrl } from "../share/code";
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
    f.category ?? "",
    f.store ?? "",
    f.priceFrom ?? "",
    f.priceTo ?? "",
    f.city ?? "",
  ];
  const flags = [f.inStock, f.zeroDown, f.cashToo, f.noGuarantor]
    .map((x) => (x ? "1" : "0"))
    .join("");
  return createHash("sha256")
    .update(`${parts.join("\u0000")}\u0000${flags}\u0000${attrsMark(f.attrs)}`)
    .digest("base64url")
    .slice(0, 12);
}

/** Характеристики в отпечатке — без порядка ключей и значений. */
function attrsMark(attrs: CatalogAttrs | undefined): string {
  if (attrs === undefined) return "";
  return JSON.stringify(
    Object.keys(attrs)
      .sort()
      .map((k) => [k, [...(attrs[k] ?? [])].sort()]),
  );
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
  storeLogoFileId: string | null;
  stockStatus: "in_stock" | "on_order";
  installmentsAllowed: boolean;
  sortKey: string;
  photoFileIds: string[];
  tariffIds: string[];
}

/** Строки ленты базы → карточки: фото по подписанным ссылкам, «от X ₽/мес» по условиям магазина. */
function toItems(
  page: DbItem[],
  tariffs: CatalogTariff[],
  urls: SignedFileUrls,
  zeroDown: boolean,
  noGuarantor: boolean,
): CatalogItem[] {
  return page.map((p) => {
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
      storeLogoUrl: p.storeLogoFileId ? urls.url(p.storeLogoFileId) : null,
      // Под «Без взноса» и «Без поручителей» — «от X» по тем же условиям, что фильтр.
      installment: p.installmentsAllowed
        ? fromMonthly(
            tariffs.filter((x) => x.orgId === p.orgId),
            Number(p.priceKop),
            p.tariffIds,
            zeroDown,
            noGuarantor,
          )
        : null,
    };
  });
}

interface DbProduct {
  id: string;
  orgId: string;
  title: string;
  description: string | null;
  priceKop: number;
  stockStatus: "in_stock" | "on_order";
  installmentsAllowed: boolean;
  category: CatalogProduct["category"];
  attributes: unknown;
  photos: { fileId: string; thumbFileId: string }[];
  tariffIds: string[];
  store: Omit<CatalogProduct["store"], "productsCount" | "logoUrl"> & {
    productsCount: number | string;
    logoFileId: string | null;
  };
  tariffs: CatalogTariff[];
}

interface DbFacets {
  total: number | string;
  price: { minKop: number | string | null; maxKop: number | string | null };
  stores: { id: string; name: string; count: number | string }[];
  cities: { id: number; name: string; count: number | string }[];
  categories: { id: number; count: number | string }[];
  priceBins: (number | string)[];
  filters: {
    name: string;
    kind: "list" | "chips";
    valuesTotal: number | string;
    values: { value: string; count: number | string }[];
  }[];
}

/** Магазин товара: логотип — подписанной ссылкой, число — числом. */
function storeOf(store: DbProduct["store"], urls: SignedFileUrls): CatalogProduct["store"] {
  const { logoFileId, ...rest } = store;
  return {
    ...rest,
    logoUrl: logoFileId ? urls.url(logoFileId) : null,
    productsCount: Number(store.productsCount),
  };
}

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

interface Filters {
  q?: string | undefined;
  category?: number | undefined;
  store?: string | undefined;
  priceFrom?: number | undefined;
  priceTo?: number | undefined;
  inStock: boolean;
  zeroDown: boolean;
  noGuarantor: boolean;
  cashToo: boolean;
  city?: number | undefined;
  attrs?: CatalogAttrs | undefined;
}

/**
 * Фильтры — параметрами по порядку app_catalog_shown (0069). Товары без
 * рассрочки — только на витрине магазина (D-055): cashToo без store не действует.
 */
const filterArgs = (f: Filters) =>
  sql`${f.q === undefined || f.q === "" ? null : f.q}, ${f.category ?? null}::int,
      ${f.store ?? null}::uuid, ${f.priceFrom ?? null}::bigint, ${f.priceTo ?? null}::bigint,
      ${f.inStock}::boolean, ${f.zeroDown}::boolean,
      ${!(f.cashToo && f.store !== undefined)}::boolean,
      ${f.attrs === undefined || Object.keys(f.attrs).length === 0 ? null : JSON.stringify(f.attrs)}::jsonb,
      ${f.noGuarantor}::boolean, ${f.city ?? null}::int`;

export const catalogRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  urls: SignedFileUrls;
  /** Адрес приложения покупателя — короткие ссылки «Поделиться» (D-126). */
  clientAppUrl: string | null;
  /** Витрина включена в окружении (MARKETPLACE_ENABLED, D-130). */
  marketplace: boolean;
}> = async (app, { authenticate, urls, clientAppUrl, marketplace }) => {
  app.addHook("onRequest", requireMarketplace(marketplace));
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
      const items = toItems(
        page,
        out.tariffs,
        urls,
        request.query.zeroDown,
        request.query.noGuarantor,
      );
      return {
        items,
        nextCursor:
          out.items.length > limit && last ? encodeCursor(mark, last.sortKey, last.id) : null,
      };
    },
  );

  app.get(
    "/buyer/favorites",
    {
      schema: {
        operationId: "listFavorites",
        tags: ["client"],
        summary: "Избранное: товары с сердечком, которые сейчас на витрине, новые сверху (D-113)",
        security: BEARER,
        response: { 200: catalogListSchema, ...errors },
      },
    },
    async (request) => {
      const out = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: { items: DbItem[]; tariffs: CatalogTariff[] } }>(
            sql`select public.client_favorites() as r`,
          );
          return rows[0]?.r ?? { items: [], tariffs: [] };
        })
        .catch(rethrow);
      return { items: toItems(out.items, out.tariffs, urls, false, false), nextCursor: null };
    },
  );

  app.put(
    "/buyer/favorites/:id",
    {
      schema: {
        operationId: "setFavorite",
        tags: ["client"],
        summary: "Сердечко на товаре: поставить или снять (D-113)",
        description:
          "По состоянию: повтор — тот же ответ. Поставить можно только на товар с витрины (404); больше marketplace.favoritesMax — 409.",
        security: BEARER,
        params: catalogProductParamsSchema,
        body: favoriteBodySchema,
        response: { 200: favoriteSchema, 409: errorResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Favorite }>(
            sql`select public.client_favorite_set(${request.params.id}::uuid,
                  ${request.body.favorite}::boolean) as r`,
          );
          return rows[0]?.r as Favorite;
        })
        .catch((error: unknown) => {
          const state = sqlState(error);
          if (state === "RS404") throw notFound();
          if (state === "RSF01")
            throw new ApiError(409, "favorites.full", t.api.catalog.favoritesFull);
          return rethrow(error);
        }),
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
      if (f === null) {
        return {
          total: 0,
          price: null,
          stores: [],
          cities: [],
          categories: [],
          priceBins: [],
          filters: [],
        };
      }
      return {
        total: Number(f.total),
        price:
          f.price.minKop === null || f.price.maxKop === null
            ? null
            : { minKop: Number(f.price.minKop), maxKop: Number(f.price.maxKop) },
        stores: f.stores.map((x) => ({ id: x.id, name: x.name, count: Number(x.count) })),
        cities: f.cities.map((x) => ({ id: x.id, name: x.name, count: Number(x.count) })),
        categories: f.categories.map((x) => ({ id: x.id, count: Number(x.count) })),
        priceBins: f.priceBins.map(Number),
        filters: f.filters.map((x) => ({
          name: x.name,
          kind: x.kind,
          valuesTotal: Number(x.valuesTotal),
          values: x.values.map((v) => ({ value: v.value, count: Number(v.count) })),
        })),
      };
    },
  );

  app.get(
    "/buyer/catalog/categories",
    {
      schema: {
        operationId: "listCatalogCategories",
        tags: ["client"],
        summary: "Витрина: дерево разделов (корни и листья), без запрещённых для рассрочки",
        security: BEARER,
        response: { 200: catalogCategoriesSchema, ...errors },
      },
    },
    async (request) => {
      const items = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: CatalogCategory[] }>(
            sql`select public.client_catalog_categories() as r`,
          );
          return rows[0]?.r ?? [];
        })
        .catch(rethrow);
      return { items };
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
            r:
              | (Omit<CatalogStore, "productsCount" | "logoUrl" | "shareUrl"> & {
                  productsCount: number | string;
                  logoFileId: string | null;
                })
              | null;
          }>(sql`select public.client_catalog_store(${request.params.id}::uuid) as r`);
          return rows[0]?.r ?? null;
        })
        .catch(rethrow);
      if (store === null) throw storeNotFound();
      const { logoFileId, ...rest } = store;
      return {
        ...rest,
        logoUrl: logoFileId ? urls.url(logoFileId) : null,
        productsCount: Number(store.productsCount),
        shareUrl: shareUrl(clientAppUrl, "s", store.id),
      };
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
            sql`select public.client_catalog_product(${request.params.id}::uuid) as r`,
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
        category: p.category,
        attributes: attributesOf(p.attributes),
        photos: p.photos.map((f) => ({
          url: urls.url(f.fileId),
          thumbUrl: urls.url(f.thumbFileId),
        })),
        store: storeOf(p.store, urls),
        shareUrl: shareUrl(clientAppUrl, "p", p.id),
      };
    },
  );
};
