// Заявка в магазин из карточки товара (витрина «итог», этап 2; D-105, D-107,
// D-111). Покупатель подаёт заявку и видит свои (без статуса — магазин
// звонит сам), магазин видит входящие с телефоном и отмечает «обработана».
// Таблицу роль API не читает: всё — функциями базы 0056 с явными полями.
//
//   POST /v1/buyer/requests                 подать заявку (Idempotency-Key)
//   GET  /v1/buyer/requests                 свои заявки, новые сверху
//   GET  /v1/org/requests                   входящие магазина (?filter=new|all)
//   GET  /v1/org/requests/summary           сколько необработанных (счётчик меню)
//   PUT  /v1/org/requests/:id/handled       «обработана» / снять отметку

import {
  type MyProductRequest,
  myProductRequestsSchema,
  type OrgProductRequest,
  orgProductRequestSchema,
  orgProductRequestsQuerySchema,
  orgProductRequestsSchema,
  orgProductRequestsSummarySchema,
  productRequestBodySchema,
  productRequestCreatedSchema,
  productRequestHandleBodySchema,
  productRequestParamsSchema,
} from "@rasrochka/contracts";
import { PRODUCT_REQUESTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { normalizePhone } from "../auth/phone";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import type { SignedFileUrls } from "../files/signed-url";
import { requireClient } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { type CatalogTariff, catalogPlans } from "../tariffs/from-payment";
import { BEARER } from "./auth";

const R = t.requests.api;

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const productNotFound = () => new ApiError(404, "product.not_found", R.notFound);

const BUYER_ERRORS: Record<string, () => ApiError> = {
  RS404: productNotFound,
  RSQ01: () => new ApiError(409, "request.already", R.already),
  RSQ02: () => new ApiError(429, "request.too_many", R.tooMany(PRODUCT_REQUESTS.perBuyerDay)),
  RSQ03: () => new ApiError(409, "request.key_other", R.keyOther),
  "42501": () => new ApiError(403, "auth.client_only", t.api.client.only),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

const ORG_ERRORS: Record<string, () => ApiError> = {
  RS404: () => new ApiError(404, "request.not_found", R.requestNotFound),
  "42501": () => new ApiError(403, "request.not_allowed", t.domain.deniedBy("requests.handle")),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

const rethrowWith =
  (map: Record<string, () => ApiError>) =>
  (error: unknown): never => {
    if (error instanceof ApiError) throw error;
    const known = map[sqlState(error) ?? ""];
    throw known ? known() : error;
  };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!UUID.test(key))
    throw new ApiError(400, "request.idempotency_required", R.idempotencyRequired);
  return key;
}

const invalidField = (code: string, message: string, field: string) =>
  new ApiError(400, code, message, [{ field, message }]);

/** Время из jsonb базы («…+00:00») → UTC с «Z», как ждёт схема ответа. */
const iso = (v: unknown) => (typeof v === "string" ? new Date(v).toISOString() : null);
const intOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

type Json = Record<string, unknown>;

function common(r: Json) {
  return {
    id: String(r.id),
    productId: String(r.productId),
    title: String(r.title),
    priceKop: Number(r.priceKop),
    phone: (r.phone as string | null) ?? null,
    termMonths: intOrNull(r.termMonths),
    downKind: r.downKind as MyProductRequest["downKind"],
    downKop: intOrNull(r.downKop),
    comment: (r.comment as string | null) ?? null,
    createdAt: iso(r.createdAt) as string,
    cancelledAt: iso(r.cancelledAt),
  };
}

function toMine(r: Json, urls: SignedFileUrls): MyProductRequest {
  const store = r.store as Json;
  return {
    ...common(r),
    archived: r.archived === true,
    photoUrl: typeof r.photoFileId === "string" ? urls.url(r.photoFileId) : null,
    store: {
      id: String(store.id),
      name: String(store.name),
      phone: (store.phone as string | null) ?? null,
      whatsapp: (store.whatsapp as string | null) ?? null,
    },
  };
}

function toOrg(r: Json): OrgProductRequest {
  return {
    ...common(r),
    buyerName: (r.buyerName as string | null) || null,
    handledAt: iso(r.handledAt),
  };
}

interface DbProduct {
  priceKop: number;
  installmentsAllowed: boolean;
  tariffIds: string[];
  tariffs: CatalogTariff[];
}

/**
 * Сроки магазина для товара — те же, что чипами в карточке (catalogPlans, как
 * GET /v1/buyer/catalog/:id). Товара нет на витрине или без рассрочки — 404.
 */
async function storeTerms(tx: DbTx, productId: string): Promise<Set<number>> {
  const { rows } = await tx.execute<{ r: DbProduct | null }>(
    sql`select public.client_catalog_product(${productId}::uuid) as r`,
  );
  const p = rows[0]?.r ?? null;
  if (p === null || !p.installmentsAllowed) throw productNotFound();
  const price = Number(p.priceKop);
  return new Set(
    [
      ...catalogPlans(p.tariffs, price, p.tariffIds),
      ...catalogPlans(p.tariffs, price, p.tariffIds, true),
    ].map((x) => x.termMonths),
  );
}

export const requestRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  urls: SignedFileUrls;
}> = async (app, { authenticate, urls }) => {
  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const buyer = scope.withTypeProvider<ZodTypeProvider>();
    buyer.addHook("onRequest", authenticate);
    buyer.addHook("onRequest", requireClient);
    const rethrow = rethrowWith(BUYER_ERRORS);

    buyer.post(
      "/buyer/requests",
      {
        schema: {
          operationId: "createProductRequest",
          tags: ["client"],
          summary: "Заявка в магазин из карточки товара: удобный срок, взнос, телефон, комментарий",
          description:
            "Обязателен заголовок Idempotency-Key (UUID): повтор — та же заявка (replay: true). Одна живая заявка на товар (409), не больше PRODUCT_REQUESTS.perBuyerDay за сутки (429). Срок — из сроков магазина в карточке товара.",
          security: BEARER,
          body: productRequestBodySchema,
          response: { 200: productRequestCreatedSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        const body = request.body;
        const phone = normalizePhone(body.phone);
        if (phone === null)
          throw invalidField("request.phone_invalid", R.phoneInvalid, "body.phone");
        if (body.downKind === "none" && body.downKop !== null) {
          throw invalidField("request.down_invalid", R.downInvalid, "body.downKop");
        }
        return request
          .withRls(async (tx) => {
            const terms = await storeTerms(tx, body.productId);
            // Сроки есть — выбрать один из них; сроков нет — срок обсуждают с магазином.
            const termOk =
              terms.size === 0 ? body.termMonths === null : terms.has(body.termMonths ?? -1);
            if (!termOk)
              throw invalidField("request.term_invalid", R.termInvalid, "body.termMonths");
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_product_request_create(${body.productId}::uuid, ${key}::uuid,
                    ${phone}, ${body.termMonths}::int, ${body.downKind}, ${body.downKop}::bigint,
                    ${body.comment}) as r`,
            );
            const r = rows[0]?.r as Json;
            return { ...toMine(r, urls), replay: r.replay === true };
          })
          .catch(rethrow);
      },
    );

    buyer.get(
      "/buyer/requests",
      {
        schema: {
          operationId: "listMyProductRequests",
          tags: ["client"],
          summary: "Мои заявки: товар, магазин с телефоном и WhatsApp, срок и взнос — без статуса",
          security: BEARER,
          response: { 200: myProductRequestsSchema, ...errors },
        },
      },
      async (request) => {
        const items = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json[] }>(
              sql`select public.client_product_requests() as r`,
            );
            return rows[0]?.r ?? [];
          })
          .catch(rethrow);
        return { items: items.map((r) => toMine(r, urls)) };
      },
    );
  });

  // ---------------------------------------------------------------- магазин
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);
    const rethrow = rethrowWith(ORG_ERRORS);

    org.get(
      "/org/requests",
      {
        config: { action: "requests.view" },
        schema: {
          operationId: "listOrgProductRequests",
          tags: ["requests"],
          summary: "Заявки покупателей с витрины: новые сверху, телефон, удобный срок и взнос",
          security: BEARER,
          querystring: orgProductRequestsQuerySchema,
          response: { 200: orgProductRequestsSchema, ...errors },
        },
      },
      async (request) => {
        const out = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: { items: Json[]; unhandled: number } }>(
              sql`select public.org_product_requests(${request.query.filter === "new"}::boolean) as r`,
            );
            return rows[0]?.r ?? { items: [], unhandled: 0 };
          })
          .catch(rethrow);
        return { items: out.items.map(toOrg), unhandled: Number(out.unhandled) };
      },
    );

    org.get(
      "/org/requests/summary",
      {
        config: { action: "requests.view" },
        schema: {
          operationId: "getOrgProductRequestsSummary",
          tags: ["requests"],
          summary: "Сколько заявок не обработано — счётчик у пункта меню «Заявки»",
          security: BEARER,
          response: { 200: orgProductRequestsSummarySchema, ...errors },
        },
      },
      async (request) => {
        const unhandled = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ n: number }>(
              sql`select public.org_product_requests_unhandled() as n`,
            );
            return Number(rows[0]?.n ?? 0);
          })
          .catch(rethrow);
        return { unhandled };
      },
    );

    org.put(
      "/org/requests/:id/handled",
      {
        config: { action: "requests.handle" },
        schema: {
          operationId: "setOrgProductRequestHandled",
          tags: ["requests"],
          summary: "Отметить заявку «обработана» или снять отметку (видит только магазин)",
          description: "Повтор того же значения — тот же ответ, время отметки не сдвигается.",
          security: BEARER,
          params: productRequestParamsSchema,
          body: productRequestHandleBodySchema,
          response: { 200: orgProductRequestSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_product_request_handle(${request.params.id}::uuid,
                    ${request.body.handled}::boolean) as r`,
            );
            return toOrg(rows[0]?.r as Json);
          })
          .catch(rethrow),
    );
  });
};
