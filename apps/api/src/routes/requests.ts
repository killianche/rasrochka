// Заявка в магазин из карточки товара (витрина «итог», этап 2; D-105, D-107,
// D-111). Покупатель подаёт заявку и видит свои (без статуса — магазин
// звонит сам), магазин видит входящие с телефоном и отмечает «обработана».
// Таблицу роль API не читает: всё — функциями базы 0056 с явными полями.
//
//   POST /v1/buyer/requests                 подать заявку (Idempotency-Key)
//   GET  /v1/buyer/requests                 свои заявки, новые сверху (и архив)
//   PUT  /v1/buyer/requests/:id/archived    «Убрать в архив» / «Вернуть» (0057)
//   POST /v1/buyer/requests/:id/cancel      «Отменить заявку» с причиной по желанию
//   DELETE /v1/buyer/requests/:id           «Удалить» из архива
//   GET  /v1/org/requests                   входящие магазина страницами (?filter=new|all&cursor=)
//   GET  /v1/org/requests/summary           сколько необработанных (счётчик меню)
//   PUT  /v1/org/requests/:id/handled       «обработана» / снять отметку

import {
  type MyProductRequest,
  myProductRequestSchema,
  myProductRequestsSchema,
  type OrgProductRequest,
  orgProductRequestSchema,
  orgProductRequestsQuerySchema,
  orgProductRequestsSchema,
  orgProductRequestsSummarySchema,
  productRequestArchiveBodySchema,
  productRequestBodySchema,
  productRequestCancelBodySchema,
  productRequestCreatedSchema,
  productRequestDeletedSchema,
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

/** Действия со своей заявкой (0057): нет заявки — 404 про заявку, а не про товар. */
const requestNotFound = () => new ApiError(404, "request.not_found", R.requestNotFound);

const BUYER_ERRORS: Record<string, () => ApiError> = {
  RS404: productNotFound,
  RSQ01: () => new ApiError(409, "request.already", R.already),
  RSQ02: () => new ApiError(429, "request.too_many", R.tooMany(PRODUCT_REQUESTS.perBuyerDay)),
  RSQ03: () => new ApiError(409, "request.key_other", R.keyOther),
  RSQ04: () => invalidField("request.term_invalid", R.termInvalid, "body.termMonths"),
  RSQ06: () => invalidField("request.down_invalid", R.downInvalid, "body.downKop"),
  RSQ11: () => new ApiError(409, "request.not_archived", R.deleteNotArchived),
  RSQ12: () => new ApiError(409, "request.cancelled", R.restoreCancelled),
  "42501": () => new ApiError(403, "auth.client_only", t.api.client.only),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

/**
 * Отказы кабинета — своя причина на маршрут: роли нельзя (42501) — по действию
 * маршрута; статус магазина (база проверяет его сама, если он сменился после
 * входа) — те же тексты, что у общей проверки прав (http/permissions.ts).
 */
const orgErrors = (
  action: "requests.view" | "requests.handle",
): Record<string, () => ApiError> => ({
  RS404: () => new ApiError(404, "request.not_found", R.requestNotFound),
  RSQ07: () => new ApiError(403, "org.read_only", t.api.org.readOnlyRejected, { action }),
  RSQ08: () => new ApiError(403, "org.blocked", t.api.auth.orgBlocked, { action }),
  RSQ09: () => new ApiError(403, "org.read_only", t.api.org.readOnlySuspended, { action }),
  RSQ10: () => new ApiError(409, "request.cancelled", R.cancelled),
  "42501": () => new ApiError(403, "org.role_forbidden", t.domain.deniedBy(action), { action }),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
});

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
    cancelReason: (r.cancelReason as string | null) ?? null,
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
 * GET /v1/buyer/catalog/:id). Товара на витрине нет — пусто: решает база после
 * поиска заявки по ключу (повтор отвечает и по скрытому товару).
 */
async function storeTerms(tx: DbTx, productId: string): Promise<number[]> {
  const { rows } = await tx.execute<{ r: DbProduct | null }>(
    sql`select public.client_catalog_product(${productId}::uuid) as r`,
  );
  const p = rows[0]?.r ?? null;
  if (p === null || !p.installmentsAllowed) return [];
  const price = Number(p.priceKop);
  return [
    ...new Set(
      [
        ...catalogPlans(p.tariffs, price, p.tariffIds),
        ...catalogPlans(p.tariffs, price, p.tariffIds, true),
      ].map((x) => x.termMonths),
    ),
  ];
}

// ------------------------------------------------------------------ курсор входящих

/** Курсор: время заявки из базы как есть (микросекунды) и id; base64url. */
const encodeCursor = (at: string, id: string) => Buffer.from(`${at}|${id}`).toString("base64url");

const CURSOR_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}:\d{2}|Z)$/;

function decodeCursor(cursor: string): { at: string; id: string } {
  const [at, id, extra] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  if (
    at === undefined ||
    id === undefined ||
    extra !== undefined ||
    !CURSOR_AT.test(at) ||
    !UUID.test(id)
  ) {
    throw new ApiError(400, "request.invalid", t.api.request.badCursor);
  }
  return { at, id };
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
            // Сроки магазина — в базу: она сверит срок после поиска заявки по ключу.
            const terms = await storeTerms(tx, body.productId);
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_product_request_create(${body.productId}::uuid, ${key}::uuid,
                    ${phone}, ${body.termMonths}::int, ${body.downKind}, ${body.downKop}::bigint,
                    ${body.comment}, ${`{${terms.join(",")}}`}::int[]) as r`,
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

    // Действия со своей заявкой (D-108, D-109): по состоянию, повтор — тот же ответ.
    const mine = rethrowWith({
      ...BUYER_ERRORS,
      RS404: requestNotFound,
      RSQ01: () => new ApiError(409, "request.already", R.restoreTaken),
    });
    const cancelFailed = rethrowWith({
      ...BUYER_ERRORS,
      RS404: requestNotFound,
      RSQ12: () => new ApiError(409, "request.cancelled", R.alreadyCancelled),
    });

    buyer.put(
      "/buyer/requests/:id/archived",
      {
        schema: {
          operationId: "setMyProductRequestArchived",
          tags: ["client"],
          summary: "«Убрать в архив» или «Вернуть» свою заявку (D-108)",
          description:
            "Обратимо, без подтверждения. Отменённую не вернуть (409); вернуть, когда на товар уже есть живая заявка, — 409.",
          security: BEARER,
          params: productRequestParamsSchema,
          body: productRequestArchiveBodySchema,
          response: { 200: myProductRequestSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_product_request_archive(${request.params.id}::uuid,
                    ${request.body.archived}::boolean) as r`,
            );
            return toMine(rows[0]?.r as Json, urls);
          })
          .catch(mine),
    );

    buyer.post(
      "/buyer/requests/:id/cancel",
      {
        schema: {
          operationId: "cancelMyProductRequest",
          tags: ["client"],
          summary:
            "«Отменить заявку»: магазин видит «отменена покупателем», заявка — в архив (D-109)",
          description: "Необратимо. Повтор с той же причиной — тот же ответ, с другой — 409.",
          security: BEARER,
          params: productRequestParamsSchema,
          body: productRequestCancelBodySchema,
          response: { 200: myProductRequestSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_product_request_cancel(${request.params.id}::uuid,
                    ${request.body.reason}) as r`,
            );
            return toMine(rows[0]?.r as Json, urls);
          })
          .catch(cancelFailed),
    );

    buyer.delete(
      "/buyer/requests/:id",
      {
        schema: {
          operationId: "deleteMyProductRequest",
          tags: ["client"],
          summary:
            "«Удалить» заявку из архива: у покупателя пропадает, у магазина остаётся (D-109)",
          description: "Только из архива (иначе 409). Удалённая — 404, как чужая.",
          security: BEARER,
          params: productRequestParamsSchema,
          response: { 200: productRequestDeletedSchema, ...errors },
        },
      },
      async (request) => {
        await request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.client_product_request_delete(${request.params.id}::uuid)`,
            );
          })
          .catch(mine);
        return { id: request.params.id, deleted: true as const };
      },
    );
  });

  // ---------------------------------------------------------------- магазин
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);
    const viewFailed = rethrowWith(orgErrors("requests.view"));
    const handleFailed = rethrowWith(orgErrors("requests.handle"));

    org.get(
      "/org/requests",
      {
        config: { action: "requests.view" },
        schema: {
          operationId: "listOrgProductRequests",
          tags: ["requests"],
          summary:
            "Заявки покупателей с витрины страницами: новые сверху, телефон, удобный срок и взнос",
          description:
            "Страница — limit (по умолчанию PRODUCT_REQUESTS.orgPageSize); следующая — cursor из nextCursor.",
          security: BEARER,
          querystring: orgProductRequestsQuerySchema,
          response: { 200: orgProductRequestsSchema, ...errors },
        },
      },
      async (request) => {
        const { filter, cursor, limit } = request.query;
        const after = cursor === undefined ? null : decodeCursor(cursor);
        const out = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: { items: Json[]; unhandled: number } }>(
              sql`select public.org_product_requests(${filter === "new"}::boolean,
                    ${after?.at ?? null}::timestamptz, ${after?.id ?? null}::uuid, ${limit}::int) as r`,
            );
            return rows[0]?.r ?? { items: [], unhandled: 0 };
          })
          .catch(viewFailed);
        const page = out.items.slice(0, limit);
        const last = page[page.length - 1];
        return {
          items: page.map(toOrg),
          unhandled: Number(out.unhandled),
          nextCursor:
            out.items.length > limit && last
              ? encodeCursor(String(last.createdAt), String(last.id))
              : null,
        };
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
          .catch(viewFailed);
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
          .catch(handleFailed),
    );
  });
};
