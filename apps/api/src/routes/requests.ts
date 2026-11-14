// Заявка в магазин с товара или с витрины магазина (D-105, D-111, D-122,
// D-124). Покупатель подаёт заявку и видит свои со статусом, магазин видит
// входящие с телефоном и меняет статус: новая → связались → оформили / отказ.
// Таблицу роль API не читает: всё — функциями базы 0056–0058, 0068.
//
//   POST /v1/buyer/requests                 подать заявку с товара или витрины (Idempotency-Key)
//   GET  /v1/buyer/requests                 свои заявки, новые сверху (и архив)
//   PUT  /v1/buyer/requests/:id/archived    «Убрать в архив» / «Вернуть» (0057)
//   POST /v1/buyer/requests/:id/cancel      «Отменить заявку» с причиной по желанию
//   DELETE /v1/buyer/requests/:id           «Удалить» из архива
//   GET  /v1/org/requests                   входящие магазина страницами (?filter=new|all&cursor=)
//   GET  /v1/org/requests/summary           сколько новых (счётчик меню)
//   GET  /v1/org/requests/:id               одна заявка (экран заявки в приложении магазина, push)
//   PUT  /v1/org/requests/:id/status        статус «связались / оформили / отказ»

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
  productRequestParamsSchema,
  productRequestStatusBodySchema,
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
import { requireMarketplace } from "../http/marketplace";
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
const storeNotFound = () => new ApiError(404, "store.not_found", R.storeNotFound);

/** Действия со своей заявкой (0057): нет заявки — 404 про заявку, а не про товар. */
const requestNotFound = () => new ApiError(404, "request.not_found", R.requestNotFound);

const BUYER_ERRORS: Record<string, () => ApiError> = {
  RS404: productNotFound,
  RSQ01: () => new ApiError(409, "request.already", R.already),
  RSQ02: () => new ApiError(429, "request.too_many", R.tooMany(PRODUCT_REQUESTS.perBuyerDay)),
  RSQ03: () => new ApiError(409, "request.key_other", R.keyOther),
  RSQ04: () => invalidField("request.term_invalid", R.termInvalid, "body.termMonths"),
  RSQ06: () => invalidField("request.down_invalid", R.downInvalid, "body.downKop"),
  RSQ14: () =>
    new ApiError(429, "request.too_many_store", R.tooManyStore(PRODUCT_REQUESTS.perBuyerStoreDay)),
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
  RSQ13: () => new ApiError(409, "request.status_invalid", R.statusInvalid),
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
    productId: typeof r.productId === "string" ? r.productId : null,
    title: typeof r.title === "string" ? r.title : null,
    priceKop: intOrNull(r.priceKop),
    phone: (r.phone as string | null) ?? null,
    termMonths: intOrNull(r.termMonths),
    downKind: r.downKind as MyProductRequest["downKind"],
    downKop: intOrNull(r.downKop),
    comment: (r.comment as string | null) ?? null,
    createdAt: iso(r.createdAt) as string,
    cancelledAt: iso(r.cancelledAt),
    cancelReason: (r.cancelReason as string | null) ?? null,
    status: r.status as MyProductRequest["status"],
    statusAt: iso(r.statusAt),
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
    clientPersonId: typeof r.clientPersonId === "string" ? r.clientPersonId : null,
    declineReason: (r.declineReason as string | null) ?? null,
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

/**
 * Курсор: ранг (0 — новая, 1 — остальные; новые сверху), время заявки из базы
 * как есть (микросекунды) и id; base64url.
 */
const encodeCursor = (rank: number, at: string, id: string) =>
  Buffer.from(`${rank}|${at}|${id}`).toString("base64url");

const CURSOR_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}:\d{2}|Z)$/;

function decodeCursor(cursor: string): { rank: number; at: string; id: string } {
  const [rank, at, id, extra] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  if (
    (rank !== "0" && rank !== "1") ||
    at === undefined ||
    id === undefined ||
    extra !== undefined ||
    !CURSOR_AT.test(at) ||
    !UUID.test(id)
  ) {
    throw new ApiError(400, "request.invalid", t.api.request.badCursor);
  }
  return { rank: Number(rank), at, id };
}

export const requestRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  urls: SignedFileUrls;
  /** Витрина выключена (D-130) — новую заявку не подать; свои заявки видны. */
  marketplace: boolean;
  /** Очередь push: новая заявка будит магазин сразу, а не по таймеру (D-131). */
  push: { kick(): void };
}> = async (app, { authenticate, urls, marketplace, push }) => {
  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const buyer = scope.withTypeProvider<ZodTypeProvider>();
    buyer.addHook("onRequest", authenticate);
    buyer.addHook("onRequest", requireClient);
    const rethrow = rethrowWith(BUYER_ERRORS);
    /** Заявка записана (push уже в очереди той же транзакцией) — разбудить отправку. */
    const woke = <T extends { replay: boolean }>(out: T): T => {
      if (!out.replay) push.kick();
      return out;
    };
    const storeFailed = rethrowWith({
      ...BUYER_ERRORS,
      RS404: storeNotFound,
      RSQ01: () => new ApiError(409, "request.already", R.alreadyStore),
      RSQ04: () => invalidField("request.term_invalid", R.termStore, "body.termMonths"),
      RSQ06: () => invalidField("request.down_invalid", R.downInvalidStore, "body.downKop"),
    });

    buyer.post(
      "/buyer/requests",
      {
        onRequest: requireMarketplace(marketplace),
        schema: {
          operationId: "createProductRequest",
          tags: ["client"],
          summary:
            "Заявка в магазин с карточки товара (productId) или с витрины магазина (storeId): удобный срок, взнос, телефон, комментарий",
          description:
            "Ровно одно из productId и storeId (иначе 400). Обязателен заголовок Idempotency-Key (UUID): повтор — та же заявка (replay: true). Одна живая заявка на товар и одна с витрины на магазин (409); не больше PRODUCT_REQUESTS.perBuyerDay за сутки и perBuyerStoreDay в один магазин (429). Срок — из сроков магазина в карточке товара; с витрины — null.",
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
        const { productId, storeId } = body;
        if ((productId === undefined) === (storeId === undefined)) {
          throw invalidField("request.target_invalid", R.targetInvalid, "body.productId");
        }
        if (storeId !== undefined) {
          return request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_store_request_create(${storeId}::uuid, ${key}::uuid,
                      ${phone}, ${body.termMonths}::int, ${body.downKind}, ${body.downKop}::bigint,
                      ${body.comment}) as r`,
              );
              const r = rows[0]?.r as Json;
              return { ...toMine(r, urls), replay: r.replay === true };
            })
            .then(woke)
            .catch(storeFailed);
        }
        return request
          .withRls(async (tx) => {
            // Сроки магазина — в базу: она сверит срок после поиска заявки по ключу.
            const terms = await storeTerms(tx, productId as string);
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_product_request_create(${productId}::uuid, ${key}::uuid,
                    ${phone}, ${body.termMonths}::int, ${body.downKind}, ${body.downKop}::bigint,
                    ${body.comment}, ${`{${terms.join(",")}}`}::int[]) as r`,
            );
            const r = rows[0]?.r as Json;
            return { ...toMine(r, urls), replay: r.replay === true };
          })
          .then(woke)
          .catch(rethrow);
      },
    );

    buyer.get(
      "/buyer/requests",
      {
        schema: {
          operationId: "listMyProductRequests",
          tags: ["client"],
          summary:
            "Мои заявки: товар или витрина, магазин с телефоном и WhatsApp, срок и взнос, статус (без причины отказа)",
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
    const statusFailed = rethrowWith(orgErrors("requests.handle"));

    org.get(
      "/org/requests",
      {
        config: { action: "requests.view" },
        schema: {
          operationId: "listOrgProductRequests",
          tags: ["requests"],
          summary:
            "Заявки покупателей с витрины страницами: новые сверху, телефон, удобный срок и взнос, статус",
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
                    ${after?.rank ?? null}::int, ${after?.at ?? null}::timestamptz,
                    ${after?.id ?? null}::uuid, ${limit}::int) as r`,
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
              ? encodeCursor(Number(last.rank), String(last.createdAt), String(last.id))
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
          summary: "Сколько новых заявок — счётчик у пункта меню «Заявки»",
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

    org.get(
      "/org/requests/:id",
      {
        config: { action: "requests.view" },
        schema: {
          operationId: "getOrgProductRequest",
          tags: ["requests"],
          summary: "Одна заявка магазина — экран заявки в приложении магазина, куда ведёт push",
          security: BEARER,
          params: productRequestParamsSchema,
          response: { 200: orgProductRequestSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_product_request(${request.params.id}::uuid) as r`,
            );
            return toOrg(rows[0]?.r as Json);
          })
          .catch(viewFailed),
    );

    org.put(
      "/org/requests/:id/status",
      {
        config: { action: "requests.handle" },
        schema: {
          operationId: "setOrgProductRequestStatus",
          tags: ["requests"],
          summary: "Статус заявки: связались, оформили или отказ (причина по желанию)",
          description:
            "Переходы — REQUEST_STATUS_NEXT (packages/rules): new → contacted | converted | declined, contacted → converted | declined, declined → contacted; иначе 409. Повтор того же — тот же ответ, время не сдвигается. Причина — только у отказа (иначе 400). Отменённую покупателем не меняют (409).",
          security: BEARER,
          params: productRequestParamsSchema,
          body: productRequestStatusBodySchema,
          response: { 200: orgProductRequestSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_product_request_status(${request.params.id}::uuid,
                    ${request.body.status}, ${request.body.reason ?? null}) as r`,
            );
            return toOrg(rows[0]?.r as Json);
          })
          .catch(statusFailed),
    );
  });
};
