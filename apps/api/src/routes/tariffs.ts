// Условия рассрочки магазина — тарифы (docs/12 §3.1, 03 US-03, E1.2):
//   GET   /v1/org/tariffs            список (любой сотрудник)
//   POST  /v1/org/tariffs            создать (только владелец, 03 §2)
//   GET   /v1/org/tariffs/:id        один тариф
//   PUT   /v1/org/tariffs/:id        заменить целиком (только владелец)
//   POST  /v1/org/tariffs/:id/quote  расчёт: один срок или все сроки сразу
// Тариф не удаляется — выключается (isActive): на него ссылаются договоры,
// а их условия зафиксированы снимком тарифа (04 §3).

import {
  type QuoteResponse,
  quoteBodySchema,
  quoteResponseSchema,
  type TariffBody,
  type TariffDto,
  tariffBodySchema,
  tariffIdParamsSchema,
  tariffListSchema,
  tariffProductsBodySchema,
  tariffProductsSchema,
  tariffReplaceBodySchema,
  tariffSchema,
} from "@rasrochka/contracts";
import {
  CoreError,
  checkDumChr2026,
  quoteAllTerms,
  quoteTariff,
  type Tariff,
  type TariffField,
  type TermOption,
  tariffFromKop,
  validateTariff,
} from "@rasrochka/core";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { RequestAuth } from "../auth/service";
import type { DbTx } from "../db/client";
import { orgs, products, tariffProducts, tariffs } from "../db/schema";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf, staffWithRole } from "../http/staff";
import { quoteDto, rowValues, toDto } from "../tariffs/mapping";
import { BEARER } from "./auth";

/** Не больше 50 тарифов у магазина: защита от ошибки скрипта, у рынка 1–5. */
const TARIFFS_MAX = 50;

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

function ownerOf(auth: RequestAuth): string {
  return staffWithRole(
    auth,
    ["owner"],
    "org.owner_only",
    "Условия рассрочки меняет только владелец магазина",
  ).orgId;
}

/** Сколько товаров в особых условиях — по каждому тарифу магазина. */
async function productCounts(tx: DbTx, orgId: string): Promise<Map<string, number>> {
  const rows = await tx
    .select({ id: tariffProducts.tariffId, n: sql<number>`count(*)::int` })
    .from(tariffProducts)
    .where(eq(tariffProducts.orgId, orgId))
    .groupBy(tariffProducts.tariffId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** Поле ядра → ключ тела запроса: ошибка у того же поля, что и у ошибок zod. */
const BODY_FIELD: Record<TariffField, string> = {
  terms: "terms",
  markup: "markup",
  priceMin: "priceMinKop",
  priceMax: "priceMaxKop",
  down: "downMinBp",
  minMarkup: "minMarkupKop",
  paymentRound: "paymentRoundKop",
};

/** Правила тарифа целиком — ядро; ошибки у полей формы. */
function validated(body: TariffBody): Tariff {
  const tariff = tariffFromKop(body);
  const issues = validateTariff(tariff);
  if (issues.length > 0) {
    throw new ApiError(
      400,
      "tariff.invalid",
      "Проверьте условия рассрочки",
      issues.map((issue) => ({
        field: `body.${BODY_FIELD[issue.field]}`,
        code: issue.code,
        message: issue.message,
      })),
    );
  }
  return tariff;
}

const notFound = () => new ApiError(404, "tariff.not_found", "Таких условий рассрочки нет");

function dtoOrNotFound(dto: TariffDto | null): TariffDto {
  if (dto === null) {
    // Режим «сумма вручную» (fixed) заранее не посчитать — для редактора его нет.
    throw notFound();
  }
  return dto;
}

export const tariffRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/org/tariffs",
    {
      schema: {
        operationId: "listTariffs",
        tags: ["tariffs"],
        summary: "Условия рассрочки магазина",
        security: BEARER,
        response: { 200: tariffListSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = staffOf(authOf(request));
      const { rows, counts } = await request.withRls(async (tx) => ({
        rows: await tx
          .select()
          .from(tariffs)
          .where(eq(tariffs.orgId, orgId))
          .orderBy(asc(tariffs.sort), asc(tariffs.createdAt)),
        counts: await productCounts(tx, orgId),
      }));
      // Строка, записанная мимо API и не подходящая под схему ответа, не роняет весь
      // список: её пропускаем и пишем в журнал — разбирать будет человек.
      const items: TariffDto[] = [];
      for (const row of rows) {
        const dto = toDto(row, counts.get(row.id) ?? 0);
        if (dto === null) continue;
        if (tariffSchema.safeParse(dto).success) items.push(dto);
        else request.log.warn({ tariffId: row.id }, "тариф не подходит под схему ответа");
      }
      return { items };
    },
  );

  app.post(
    "/org/tariffs",
    {
      schema: {
        operationId: "createTariff",
        tags: ["tariffs"],
        summary: "Создать условия рассрочки (владелец)",
        security: BEARER,
        body: tariffBodySchema,
        response: { 201: tariffSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const orgId = ownerOf(authOf(request));
      validated(request.body);
      const row = await request.withRls(async (tx) => {
        // Лимит и порядок — под замком на магазин: параллельные запросы по очереди.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`tariffs:${orgId}`}, 0))`,
        );
        const [count] = await tx
          .select({
            n: sql<number>`count(*)::int`,
            nextSort: sql<number>`coalesce(max(${tariffs.sort}), 0)::int + 1`,
          })
          .from(tariffs)
          .where(eq(tariffs.orgId, orgId));
        if ((count?.n ?? 0) >= TARIFFS_MAX) {
          throw new ApiError(409, "tariff.too_many", `Не больше ${TARIFFS_MAX} вариантов условий`);
        }
        const [created] = await tx
          .insert(tariffs)
          .values({ ...rowValues(request.body), orgId, sort: count?.nextSort ?? 1 })
          .returning();
        return created;
      });
      reply.code(201);
      return dtoOrNotFound(row ? toDto(row) : null);
    },
  );

  app.get(
    "/org/tariffs/:id",
    {
      schema: {
        operationId: "getTariff",
        tags: ["tariffs"],
        summary: "Условия рассрочки по id",
        security: BEARER,
        params: tariffIdParamsSchema,
        response: { 200: tariffSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = staffOf(authOf(request));
      const { row, count } = await request.withRls(async (tx) => {
        const [found] = await tx
          .select()
          .from(tariffs)
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)));
        return { row: found, count: (await productCounts(tx, orgId)).get(request.params.id) ?? 0 };
      });
      if (row === undefined) throw notFound();
      return dtoOrNotFound(toDto(row, count));
    },
  );

  app.put(
    "/org/tariffs/:id",
    {
      schema: {
        operationId: "updateTariff",
        tags: ["tariffs"],
        summary:
          "Заменить условия рассрочки целиком (владелец): все поля обязательны; подписанные договоры не меняются",
        security: BEARER,
        params: tariffIdParamsSchema,
        body: tariffReplaceBodySchema,
        response: { 200: tariffSchema, ...errors },
      },
    },
    async (request) => {
      const orgId = ownerOf(authOf(request));
      validated(request.body);
      const [row] = await request.withRls(async (tx) => {
        // «Сумма вручную» (fixed) через этот маршрут не правится — как и не читается.
        // Под замком: параллельная замена списка товаров не оставит строк при «для всех».
        const [current] = await tx
          .select({ mode: tariffs.markupMode })
          .from(tariffs)
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)))
          .for("update");
        if (current === undefined || current.mode === "fixed") throw notFound();
        // «Для всех товаров» — список выбранных больше не нужен.
        if (request.body.appliesTo === "all") {
          await tx.delete(tariffProducts).where(eq(tariffProducts.tariffId, request.params.id));
        }
        const updated = await tx
          .update(tariffs)
          .set({ ...rowValues(request.body), updatedAt: sql`now()` })
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)))
          .returning();
        const count = (await productCounts(tx, orgId)).get(request.params.id) ?? 0;
        return updated.map((r) => ({ r, count }));
      });
      if (row === undefined) throw notFound();
      return dtoOrNotFound(toDto(row.r, row.count));
    },
  );

  app.get(
    "/org/tariffs/:id/products",
    {
      schema: {
        operationId: "listTariffProducts",
        tags: ["tariffs"],
        summary: "Товары особых условий",
        security: BEARER,
        params: tariffIdParamsSchema,
        response: { 200: tariffProductsSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = staffOf(authOf(request));
      return request.withRls(async (tx) => {
        const [tariff] = await tx
          .select({ id: tariffs.id })
          .from(tariffs)
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)));
        if (tariff === undefined) throw notFound();
        const rows = await tx
          .select({
            id: products.id,
            title: products.title,
            sku: products.sku,
            price: products.price,
          })
          .from(tariffProducts)
          .innerJoin(products, eq(products.id, tariffProducts.productId))
          .where(eq(tariffProducts.tariffId, tariff.id))
          .orderBy(asc(products.title));
        return {
          items: rows.map((r) => ({
            id: r.id,
            title: r.title,
            sku: r.sku ?? "",
            priceKop: Number(r.price),
          })),
        };
      });
    },
  );

  app.put(
    "/org/tariffs/:id/products",
    {
      schema: {
        operationId: "setTariffProducts",
        tags: ["tariffs"],
        summary: "Заменить список товаров особых условий (владелец)",
        security: BEARER,
        params: tariffIdParamsSchema,
        body: tariffProductsBodySchema,
        response: { 200: tariffSchema, ...errors },
      },
    },
    async (request) => {
      const orgId = ownerOf(authOf(request));
      const ids = [...new Set(request.body.productIds)];
      const { row, count } = await request.withRls(async (tx) => {
        const [tariff] = await tx
          .select()
          .from(tariffs)
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)))
          .for("update");
        if (tariff === undefined || tariff.markupMode === "fixed") throw notFound();
        if (tariff.appliesTo === "all" && ids.length > 0) {
          throw new ApiError(
            400,
            "tariff.applies_to_all",
            "Эти условия — для всех товаров. Выберите «Только для выбранных товаров»",
          );
        }
        // Только товары этого магазина: чужие id просто не найдутся.
        const own =
          ids.length === 0
            ? []
            : await tx
                .select({ id: products.id })
                .from(products)
                .where(and(eq(products.orgId, orgId), inArray(products.id, ids)));
        if (own.length !== ids.length) {
          throw new ApiError(
            400,
            "tariff.products_unknown",
            "Часть товаров не нашли — обновите страницу",
          );
        }
        await tx.delete(tariffProducts).where(eq(tariffProducts.tariffId, tariff.id));
        for (let i = 0; i < ids.length; i += 1000) {
          await tx
            .insert(tariffProducts)
            .values(
              ids
                .slice(i, i + 1000)
                .map((productId) => ({ tariffId: tariff.id, productId, orgId })),
            );
        }
        const [touched] = await tx
          .update(tariffs)
          .set({ updatedAt: sql`now()` })
          .where(eq(tariffs.id, tariff.id))
          .returning();
        return { row: touched as typeof tariff, count: ids.length };
      });
      return dtoOrNotFound(toDto(row, count));
    },
  );

  app.post(
    "/org/tariffs/:id/quote",
    {
      schema: {
        operationId: "quoteTariff",
        tags: ["tariffs"],
        summary: "Расчёт по условиям: платёж, наценка, стоимость в рассрочку",
        security: BEARER,
        params: tariffIdParamsSchema,
        body: quoteBodySchema,
        response: { 200: quoteResponseSchema, ...errors },
      },
    },
    async (request): Promise<QuoteResponse> => {
      const { orgId } = staffOf(authOf(request));
      const { row, profile } = await request.withRls(async (tx) => {
        const [found] = await tx
          .select()
          .from(tariffs)
          .where(and(eq(tariffs.id, request.params.id), eq(tariffs.orgId, orgId)));
        const [org] = await tx
          .select({ profile: orgs.shariaProfile })
          .from(orgs)
          .where(eq(orgs.id, orgId));
        return { row: found, profile: org?.profile };
      });
      if (row === undefined) throw notFound();
      const tariff = tariffFromKop(dtoOrNotFound(toDto(row)));

      const { priceKop, termMonths, downKop } = request.body;
      const price = BigInt(priceKop);
      const down = downKop === undefined ? undefined : BigInt(downKop);
      const options =
        termMonths === undefined
          ? quoteAllTerms(tariff, price, down)
          : [singleTerm(tariff, price, termMonths, down)];

      const warnings: QuoteResponse["warnings"] = [];
      if (profile === "dum_chr_2026") {
        for (const option of options) {
          if (!option.ok) continue;
          const check = checkDumChr2026({
            price,
            markup: option.quote.markup,
            termMonths: option.termMonths,
          });
          for (const w of check.warnings) {
            warnings.push({ termMonths: option.termMonths, code: w.code, text: w.text });
          }
        }
      }

      return {
        options: options.map((option) =>
          option.ok
            ? { termMonths: option.termMonths, ok: true as const, quote: quoteDto(option.quote) }
            : {
                termMonths: option.termMonths,
                ok: false as const,
                code: option.code,
                message: option.message,
              },
        ),
        warnings,
      };
    },
  );
};

function singleTerm(tariff: Tariff, price: bigint, termMonths: number, down?: bigint): TermOption {
  try {
    const request = down === undefined ? { price, termMonths } : { price, termMonths, down };
    return { termMonths, ok: true, quote: quoteTariff(tariff, request) };
  } catch (error) {
    if (!(error instanceof CoreError)) throw error;
    return { termMonths, ok: false, code: error.code, message: error.message };
  }
}
