// Отзывы в обе стороны, споры и модерация (E2.3, D-118; 05 §4.5 и §5, docs/12).
// Пишут и читают только функции базы 0063 (чей договор, чей отзыв, когда можно
// — решает база); здесь — права маршрута, перевод ответов и кодов отказа.
//
//   GET  /v1/org/clients/:personId/reviews        свои договоры с клиентом и свой отзыв
//   PUT  /v1/org/contracts/:id/review             отзыв о покупателе (новый или правка)
//   GET  /v1/org/reviews                          отзывы о магазине и споры по «злостной»
//   POST /v1/org/reviews/:id/reply | dispute      ответ и спор по отзыву покупателя
//   POST /v1/org/delinquency-disputes/:id/note    обоснование магазина в споре
//   GET  /v1/me/reviews                           обо мне, мои, отметки
//   PUT  /v1/me/contracts/:id/review              отзыв о магазине
//   POST /v1/me/reviews/:id/reply | dispute       ответ и спор по отзыву магазина
//   POST /v1/me/contracts/:id/delinquency/dispute оспорить «злостную» (D-047)
//   GET  /v1/admin/reviews                        очередь: споры и новые отзывы
//   POST /v1/admin/review-disputes/:id            решение по спору об отзыве
//   POST /v1/admin/delinquency-disputes/:id       решение по спору о «злостной»
//   POST /v1/admin/reviews/:id/visibility         скрыть / вернуть отзыв
import {
  adminDecideBodySchema,
  adminReviewsSchema,
  adminReviewVisibilityBodySchema,
  disputeNoteBodySchema,
  disputeOpenedSchema,
  disputeReasonBodySchema,
  myReviewsSchema,
  orgClientReviewsSchema,
  orgReviewSchema,
  orgReviewsSchema,
  reviewBodySchema,
  reviewReplyBodySchema,
  reviewSchema,
} from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { type SQL, sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import { sqlState } from "../db/sql-state";
import { requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
} as const;

const E = t.reviews.errors;
const idParams = z.object({ id: z.uuid() });
const personParams = z.object({ personId: z.uuid() });

const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "reviews.not_allowed_role", t.api.clients.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "reviews.not_found", E.notFound),
  RSV01: () => new ApiError(409, "reviews.not_allowed", E.notAllowed),
  RSV02: () => new ApiError(409, "reviews.too_late", E.tooLate),
  RSV03: () => new ApiError(400, "reviews.text", E.text),
  RSV04: () => new ApiError(400, "reviews.tags", E.tags),
  RSV05: () => new ApiError(400, "reviews.reason", E.reason),
  RSV06: () => new ApiError(409, "reviews.replied", E.replied),
  RSV07: () => new ApiError(409, "reviews.disputed", E.disputed),
  RSV08: () => new ApiError(409, "reviews.hidden", E.hidden),
  RSV09: () => new ApiError(409, "reviews.decided", E.decided),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;

/** Время из jsonb базы → ISO UTC; null остаётся null. */
const iso = (v: unknown) =>
  v === null || v === undefined ? null : new Date(String(v)).toISOString();
const isoReq = (v: unknown) => new Date(String(v)).toISOString();
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

function disputeOf(v: unknown) {
  if (v === null || v === undefined) return null;
  const d = v as Json;
  return {
    id: String(d.id),
    status: String(d.status) as "open" | "upheld" | "removed",
    createdAt: isoReq(d.createdAt),
    dueAt: isoReq(d.dueAt),
  };
}

/** Отзыв из app_review_json (0063). */
export function reviewOf(r: Json): z.infer<typeof reviewSchema> {
  const reply = r.reply as Json | null;
  return {
    id: String(r.id),
    contractId: String(r.contractId),
    direction: String(r.direction) as "org_to_person" | "person_to_org",
    stars: Number(r.stars),
    tags: ((r.tags as string[] | null) ?? []).map(String),
    body: str(r.body),
    createdAt: isoReq(r.createdAt),
    editableUntil: iso(r.editableUntil),
    othersFrom: iso(r.othersFrom),
    hidden: Boolean(r.hidden),
    reply: reply ? { body: String(reply.body), at: isoReq(reply.at) } : null,
    dispute: disputeOf(r.dispute),
    debtPaid: Boolean(r.debtPaid),
  };
}

const orgReviewOf = (r: Json) => ({
  ...reviewOf(r),
  author: String(r.author ?? ""),
  number: String(r.number ?? ""),
});

const openedOf = (r: Json) => ({
  id: String(r.id),
  status: String(r.status) as "open" | "upheld" | "removed",
  dueAt: isoReq(r.dueAt),
});

/** Массив меток для SQL: text[] без строк-литералов в запросе. */
const tagsSql = (tags: readonly string[]): SQL =>
  tags.length === 0
    ? sql`'{}'::text[]`
    : sql`array[${sql.join(
        tags.map((x) => sql`${x}`),
        sql`, `,
      )}]::text[]`;

export const reviewsRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
}> = async (app, { authenticate, db }) => {
  // ---------------------------------------------------------------- магазин
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    const one = async (request: FastifyRequest, query: SQL) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(sql`select ${query} as r`);
          return rows[0]?.r ?? {};
        })
        .catch(rethrow);

    org.get(
      "/org/clients/:personId/reviews",
      {
        config: { action: "reviews.view" },
        schema: {
          operationId: "listClientReviews",
          tags: ["reviews"],
          summary: "Отзывы магазина о своём клиенте — по каждому своему договору с ним",
          security: BEARER,
          params: personParams,
          response: { 200: orgClientReviewsSchema, ...errors },
        },
      },
      async (request) => {
        const r = await one(request, sql`public.org_reviews_of(${request.params.personId}::uuid)`);
        return {
          contracts: ((r.contracts as Json[] | undefined) ?? []).map((c) => ({
            contractId: String(c.contractId),
            number: String(c.number),
            status: String(c.status),
            confirmed: Boolean(c.confirmed),
            canWrite: Boolean(c.canWrite),
            review: c.review ? reviewOf(c.review as Json) : null,
          })),
        };
      },
    );

    org.put(
      "/org/contracts/:id/review",
      {
        config: { action: "reviews.write" },
        schema: {
          operationId: "saveClientReview",
          tags: ["reviews"],
          summary:
            "Отзыв о покупателе: после закрытия договора или с 60 дней просрочки; правка — 14 дней",
          security: BEARER,
          params: idParams,
          body: reviewBodySchema,
          response: { 200: reviewSchema, ...errors },
        },
      },
      async (request) => {
        const { stars, tags, body } = request.body;
        return reviewOf(
          await one(
            request,
            sql`public.org_review_save(${request.params.id}::uuid, ${stars}::int, ${tagsSql(tags)},
                  ${body ?? null}, ${request.ip}::inet)`,
          ),
        );
      },
    );

    org.get(
      "/org/reviews",
      {
        config: { action: "reviews.view" },
        schema: {
          operationId: "listStoreReviews",
          tags: ["reviews"],
          summary: "Отзывы покупателей о магазине и открытые споры по отметкам «злостная»",
          security: BEARER,
          response: { 200: orgReviewsSchema, ...errors },
        },
      },
      async (request) => {
        const r = await one(request, sql`public.org_reviews_about()`);
        return {
          count: Number(r.count ?? 0),
          average: r.average === null || r.average === undefined ? null : Number(r.average),
          reviews: ((r.reviews as Json[] | undefined) ?? []).map(orgReviewOf),
          disputes: ((r.disputes as Json[] | undefined) ?? []).map((d) => ({
            id: String(d.id),
            contractId: String(d.contractId),
            number: String(d.number),
            client: String(d.client ?? ""),
            reason: String(d.reason),
            createdAt: isoReq(d.createdAt),
            dueAt: isoReq(d.dueAt),
            storeNote: str(d.storeNote),
          })),
        };
      },
    );

    org.post(
      "/org/reviews/:id/reply",
      {
        config: { action: "reviews.write" },
        schema: {
          operationId: "replyStoreReview",
          tags: ["reviews"],
          summary: "Ответить на отзыв покупателя — один раз",
          security: BEARER,
          params: idParams,
          body: reviewReplyBodySchema,
          response: { 200: orgReviewSchema, ...errors },
        },
      },
      async (request) =>
        orgReviewOf(
          await one(
            request,
            sql`public.org_review_reply(${request.params.id}::uuid, ${request.body.body}, ${request.ip}::inet)`,
          ),
        ),
    );

    org.post(
      "/org/reviews/:id/dispute",
      {
        config: { action: "reviews.dispute" },
        schema: {
          operationId: "disputeStoreReview",
          tags: ["reviews"],
          summary: "Оспорить отзыв покупателя — решает админка за 14 дней",
          security: BEARER,
          params: idParams,
          body: disputeReasonBodySchema,
          response: { 201: disputeOpenedSchema, ...errors },
        },
      },
      async (request, reply) => {
        const r = await one(
          request,
          sql`public.org_review_dispute(${request.params.id}::uuid, ${request.body.reason}, ${request.ip}::inet)`,
        );
        reply.code(201);
        return openedOf(r);
      },
    );

    org.post(
      "/org/delinquency-disputes/:id/note",
      {
        config: { action: "reviews.dispute" },
        schema: {
          operationId: "noteDelinquencyDispute",
          tags: ["reviews"],
          summary: "Обоснование магазина в споре по «злостной» (доказывает магазин, D-047)",
          security: BEARER,
          params: idParams,
          body: disputeNoteBodySchema,
          response: { 200: z.object({ id: z.uuid(), storeNote: z.string() }), ...errors },
        },
      },
      async (request) => {
        const r = await one(
          request,
          sql`public.org_delinquency_note(${request.params.id}::uuid, ${request.body.note}, ${request.ip}::inet)`,
        );
        return { id: String(r.id), storeNote: String(r.storeNote) };
      },
    );
  });

  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    const one = async (request: FastifyRequest, query: SQL) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(sql`select ${query} as r`);
          return rows[0]?.r ?? {};
        })
        .catch(rethrow);

    me.get(
      "/me/reviews",
      {
        schema: {
          operationId: "listMyReviews",
          tags: ["client"],
          summary: "Покупатель: отзывы магазинов обо мне, мои отзывы, отметки «злостная»",
          security: BEARER,
          response: { 200: myReviewsSchema, ...errors },
        },
      },
      async (request) => {
        const r = await one(request, sql`public.client_reviews()`);
        return {
          aboutMe: ((r.aboutMe as Json[] | undefined) ?? []).map((x) => ({
            ...reviewOf(x),
            store: String(x.store ?? ""),
          })),
          mine: ((r.mine as Json[] | undefined) ?? []).map((c) => ({
            contractId: String(c.contractId),
            store: String(c.store ?? ""),
            status: String(c.status),
            canWrite: Boolean(c.canWrite),
            review: c.review ? reviewOf(c.review as Json) : null,
          })),
          marks: ((r.marks as Json[] | undefined) ?? []).map((m) => ({
            contractId: String(m.contractId),
            store: String(m.store ?? ""),
            setAt: isoReq(m.setAt),
            othersFrom: isoReq(m.othersFrom),
            contractStatus: String(m.contractStatus),
            canDispute: Boolean(m.canDispute),
            dispute: disputeOf(m.dispute),
          })),
          fresh: Number(r.fresh ?? 0),
        };
      },
    );

    me.put(
      "/me/contracts/:id/review",
      {
        schema: {
          operationId: "saveMyReview",
          tags: ["client"],
          summary: "Покупатель: отзыв о магазине по своему договору; правка — 14 дней",
          security: BEARER,
          params: idParams,
          body: reviewBodySchema,
          response: { 200: reviewSchema, ...errors },
        },
      },
      async (request) => {
        const { stars, tags, body } = request.body;
        return reviewOf(
          await one(
            request,
            sql`public.client_review_save(${request.params.id}::uuid, ${stars}::int, ${tagsSql(tags)},
                  ${body ?? null}, ${request.ip}::inet)`,
          ),
        );
      },
    );

    me.post(
      "/me/reviews/:id/reply",
      {
        schema: {
          operationId: "replyMyReview",
          tags: ["client"],
          summary: "Покупатель: ответить на отзыв магазина обо мне — один раз",
          security: BEARER,
          params: idParams,
          body: reviewReplyBodySchema,
          response: { 200: reviewSchema.extend({ store: z.string() }), ...errors },
        },
      },
      async (request) => {
        const r = await one(
          request,
          sql`public.client_review_reply(${request.params.id}::uuid, ${request.body.body}, ${request.ip}::inet)`,
        );
        return { ...reviewOf(r), store: String(r.store ?? "") };
      },
    );

    me.post(
      "/me/reviews/:id/dispute",
      {
        schema: {
          operationId: "disputeMyReview",
          tags: ["client"],
          summary: "Покупатель: оспорить отзыв магазина — пока спор идёт, другие его не видят",
          security: BEARER,
          params: idParams,
          body: disputeReasonBodySchema,
          response: { 201: disputeOpenedSchema, ...errors },
        },
      },
      async (request, reply) => {
        const r = await one(
          request,
          sql`public.client_review_dispute(${request.params.id}::uuid, ${request.body.reason}, ${request.ip}::inet)`,
        );
        reply.code(201);
        return openedOf(r);
      },
    );

    me.post(
      "/me/contracts/:id/delinquency/dispute",
      {
        schema: {
          operationId: "disputeMyDelinquency",
          tags: ["client"],
          summary: "Покупатель: оспорить отметку «злостная просрочка» (D-047)",
          security: BEARER,
          params: idParams,
          body: disputeReasonBodySchema,
          response: { 201: disputeOpenedSchema, ...errors },
        },
      },
      async (request, reply) => {
        const r = await one(
          request,
          sql`public.client_delinquency_dispute(${request.params.id}::uuid, ${request.body.reason}, ${request.ip}::inet)`,
        );
        reply.code(201);
        return openedOf(r);
      },
    );
  });

  // ---------------------------------------------------------------- админка
  await app.register(async (scope) => {
    const admin = scope.withTypeProvider<ZodTypeProvider>();
    admin.addHook("onRequest", authenticate);

    const asAdmin = async (request: FastifyRequest, query: SQL) => {
      const auth = authOf(request);
      return withRlsContext(
        db,
        { userId: auth.userId, orgId: null, surface: "admin", sessionId: auth.sessionId },
        async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(sql`select ${query} as r`);
          return rows[0]?.r ?? {};
        },
      ).catch((error: unknown) => {
        if (sqlState(error) === "42501") {
          throw new ApiError(403, "admin.forbidden", t.api.admin.forbidden);
        }
        rethrow(error);
      });
    };

    admin.get(
      "/admin/reviews",
      {
        config: { action: "admin.view" },
        schema: {
          operationId: "adminReviews",
          tags: ["admin"],
          summary: "Отзывы и споры: открытые споры с фактами договора и новые отзывы с текстом",
          security: BEARER,
          response: { 200: adminReviewsSchema, ...errors },
        },
      },
      async (request) => {
        const r = await asAdmin(request, sql`public.admin_reviews(${request.ip}::inet)`);
        return {
          disputes: ((r.disputes as Json[] | undefined) ?? []).map((d) => {
            const mark = d.mark as Json | null;
            return {
              id: String(d.id),
              kind: String(d.kind) as "review" | "mark",
              side: (str(d.side) as "org" | "person" | null) ?? null,
              reason: String(d.reason),
              createdAt: isoReq(d.createdAt),
              dueAt: isoReq(d.dueAt),
              store: String(d.store ?? ""),
              orgId: String(d.orgId),
              personId: String(d.personId),
              client: String(d.client ?? ""),
              number: String(d.number ?? ""),
              contractStatus: String(d.contractStatus),
              paidKop: Number(d.paidKop ?? 0),
              totalKop: Number(d.totalKop ?? 0),
              overdueDays: Number(d.overdueDays ?? 0),
              review: d.review ? reviewOf(d.review as Json) : null,
              storeNote: str(d.storeNote),
              mark: mark ? { reason: str(mark.reason), setAt: iso(mark.setAt) } : null,
            };
          }),
          recent: ((r.recent as Json[] | undefined) ?? []).map((x) => ({
            ...reviewOf(x),
            store: String(x.store ?? ""),
            orgId: String(x.orgId),
            personId: String(x.personId),
            client: String(x.client ?? ""),
            hiddenReason: str(x.hiddenReason),
          })),
        };
      },
    );

    for (const { path, fn, operationId, summary } of [
      {
        path: "review-disputes",
        fn: "admin_review_decide",
        operationId: "adminDecideReviewDispute",
        summary: "Решение по спору об отзыве: оставить или снять (скрыть)",
      },
      {
        path: "delinquency-disputes",
        fn: "admin_delinquency_decide",
        operationId: "adminDecideDelinquencyDispute",
        summary: "Решение по спору о «злостной»: оставить или снять отметку",
      },
    ] as const) {
      admin.post(
        `/admin/${path}/:id`,
        {
          config: { action: "reviews.moderate" },
          schema: {
            operationId,
            tags: ["admin"],
            summary,
            security: BEARER,
            params: idParams,
            body: adminDecideBodySchema,
            response: { 200: disputeOpenedSchema.pick({ id: true, status: true }), ...errors },
          },
        },
        async (request) => {
          const { decision, note } = request.body;
          const r = await asAdmin(
            request,
            sql`public.${sql.raw(fn)}(${request.params.id}::uuid, ${decision}, ${note}, ${request.ip}::inet)`,
          );
          return { id: String(r.id), status: String(r.status) as "upheld" | "removed" };
        },
      );
    }

    admin.post(
      "/admin/reviews/:id/visibility",
      {
        config: { action: "reviews.moderate" },
        schema: {
          operationId: "adminReviewVisibility",
          tags: ["admin"],
          summary: "Скрыть отзыв с причиной или вернуть (пост-модерация)",
          security: BEARER,
          params: idParams,
          body: adminReviewVisibilityBodySchema,
          response: { 200: z.object({ id: z.uuid(), hidden: z.boolean() }), ...errors },
        },
      },
      async (request) => {
        const r = await asAdmin(
          request,
          sql`public.admin_review_hide(${request.params.id}::uuid, ${request.body.hidden},
                ${request.body.reason}, ${request.ip}::inet)`,
        );
        return { id: String(r.id), hidden: Boolean(r.hidden) };
      },
    );
  });
};
