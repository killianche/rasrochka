// История клиента на платформе с его согласия (E2.1, D-116; 05 §3, docs/12 §3.2
// и §4). Пишут и читают только функции базы 0061; здесь — доставка звонка или
// кода (auth/phone-check, как подтверждение договора) и перевод ответов.
//
//   GET  /v1/org/clients/:personId/history           есть ли согласие, ждём ли ответа
//   POST /v1/org/clients/:personId/history           запросить: в приложении или по телефону
//   POST /v1/org/clients/:personId/history/verify    проверить звонок / код клиента
//   GET  /v1/org/clients/:personId/history/summary   сводка — просмотр в журнал
//   GET  /v1/me/lookups                              ждут ответа и «Кто смотрел»
//   POST /v1/me/lookups/:id/approve | deny           ответ покупателя
import {
  historyRequestBodySchema,
  historyRequestResponseSchema,
  historyStateSchema,
  historySummarySchema,
  historyVerifyBodySchema,
  myLookupAnswerSchema,
  myLookupsSchema,
} from "@rasrochka/contracts";
import { OTP, type RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { OtpProvider } from "../auth/otp-provider";
import { phoneChecks } from "../auth/phone-check";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { sqlState } from "../db/sql-state";
import { requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
  503: errorResponseSchema,
} as const;

const H = t.api.history;
const personParams = z.object({ personId: z.uuid() });
const lookupParams = z.object({ id: z.uuid() });

const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "history.not_allowed", t.api.clients.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "history.not_found", t.api.clients.notFound),
  RSH02: () => new ApiError(409, "history.no_app", H.noApp),
  RSH04: () => new ApiError(409, "history.app_only", H.appOnly),
  RSH05: () => new ApiError(409, "history.no_verified_phone", H.noVerifiedPhone),
  RSH03: () => new ApiError(403, "history.no_consent", H.noConsent),
  RS412: () => new ApiError(409, "history.gone", H.gone),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

const checkErrors = {
  invalid: () => new ApiError(409, "history.gone", H.gone),
  expired: () => new ApiError(400, "history.expired", H.expired),
  wrongCode: () => new ApiError(400, "history.code_wrong", H.codeWrong),
  unavailable: () => new ApiError(503, "history.provider_unavailable", H.providerUnavailable),
};

type Json = Record<string, unknown>;

/** Время из jsonb базы («…+00:00») → ISO UTC; null остаётся null. */
const iso = (v: unknown) =>
  v === null || v === undefined ? null : new Date(String(v)).toISOString();

/** Отзывы в сводке (E2.3): число, средняя, метки, «долг погашен». */
function historyReviewsOf(r: Json | undefined) {
  const v = r ?? {};
  return {
    count: Number(v.count ?? 0),
    average: v.average === null || v.average === undefined ? null : Number(v.average),
    tags: ((v.tags as Json[] | undefined) ?? []).map((x) => ({
      tag: String(x.tag),
      n: Number(x.n),
    })),
    debtPaid: Number(v.debtPaid ?? 0),
  };
}

function stateOf(s: Json) {
  return {
    status: String(s.status) as z.infer<typeof historyStateSchema>["status"],
    requestId: (s.requestId as string | null) ?? null,
    method: (s.method as "app" | "phone" | null) ?? null,
    expiresAt: iso(s.expiresAt),
    validUntil: iso(s.validUntil),
    byContract: Boolean(s.byContract),
    hasApp: Boolean(s.hasApp),
    phoneAllowed: Boolean(s.phoneAllowed),
    leftToday: Number(s.leftToday ?? 0),
  };
}

export const historyRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
  config: Config;
  provider: OtpProvider;
}> = async (app, { authenticate, db, config, provider }) => {
  const checks = phoneChecks(db, config, provider);

  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/clients/:personId/history",
      {
        config: { action: "clients.history" },
        schema: {
          operationId: "getClientHistoryState",
          tags: ["history"],
          summary: "История клиента: есть ли согласие, ждём ли ответа, сколько запросов осталось",
          security: BEARER,
          params: personParams,
          response: { 200: historyStateSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ s: Json }>(
              sql`select public.org_history_state(${request.params.personId}::uuid) as s`,
            );
            return stateOf(rows[0]?.s ?? {});
          })
          .catch(rethrow),
    );

    org.post(
      "/org/clients/:personId/history",
      {
        config: { action: "clients.history" },
        schema: {
          operationId: "requestClientHistory",
          tags: ["history"],
          summary:
            "Запросить историю: в приложении покупателя или звонком / кодом на его телефон (лимит в сутки)",
          security: BEARER,
          params: personParams,
          body: historyRequestBodySchema,
          response: { 201: historyRequestResponseSchema, ...errors },
        },
      },
      async (request, reply) => {
        const phone = request.body.method === "phone";
        const attempt = phone ? checks.prepare() : null;
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_history_request(${request.params.personId}::uuid,
                    ${phone ? "sms_code" : "push"}, ${attempt?.otpId ?? null}::uuid,
                    ${attempt?.codeHash ?? null}, ${phone ? OTP.ttlSec : null}::int,
                    ${request.ip}::inet) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrow);
        if (r.limited) throw new ApiError(429, "history.limit", H.limit);
        const check =
          attempt === null
            ? null
            : await checks.deliver(attempt, String(r.phone), request.ip, checkErrors);
        reply.code(201);
        return { state: stateOf(r.state as Json), check };
      },
    );

    org.post(
      "/org/clients/:personId/history/verify",
      {
        config: { action: "clients.history" },
        schema: {
          operationId: "verifyClientHistory",
          tags: ["history"],
          summary: "Проверить звонок клиента (или код у провайдера dev); 202 — звонка ещё нет",
          security: BEARER,
          params: personParams,
          body: historyVerifyBodySchema,
          response: {
            200: historyStateSchema,
            202: z.object({ status: z.literal("waiting"), retryInSec: z.int() }),
            ...errors,
          },
        },
      },
      async (request, reply) => {
        const { personId } = request.params;
        const { otpId, code } = request.body;
        const { orgId } = staffOf(authOf(request));
        const result = await checks.verify(
          otpId,
          code,
          "lookup",
          (c) => c.personId === personId && c.orgId === orgId,
          checkErrors,
        );
        if (result !== "confirmed") {
          reply.code(202);
          return { status: "waiting" as const, retryInSec: result.waiting };
        }
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ s: Json }>(
              sql`select public.org_history_code_confirm(${personId}::uuid, ${otpId}::uuid,
                    ${t.legal.historyConsent.version}, ${request.ip}::inet) as s`,
            );
            return stateOf(rows[0]?.s ?? {});
          })
          .catch(rethrow);
      },
    );

    org.get(
      "/org/clients/:personId/history/summary",
      {
        config: { action: "clients.history" },
        schema: {
          operationId: "getClientHistorySummary",
          tags: ["history"],
          summary:
            "Сводка по всем магазинам без их названий — только при согласии клиента; просмотр — в журнал",
          security: BEARER,
          params: personParams,
          response: { 200: historySummarySchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_history_summary(${request.params.personId}::uuid,
                    ${request.ip}::inet) as r`,
            );
            const r = rows[0]?.r ?? {};
            const w = (r.watermark ?? {}) as Json;
            return {
              closed: Number(r.closed),
              closedKop: Number(r.closedKop),
              active: Number(r.active),
              monthlyLoadKop: Number(r.monthlyLoadKop),
              fresh: Number(r.fresh),
              overdueNow: Boolean(r.overdueNow),
              seriousLate: Boolean(r.seriousLate),
              ratingTier: String(r.ratingTier) as RatingTierId,
              reviews: historyReviewsOf(r.reviews as Json | undefined),
              malicious: Number(r.malicious ?? 0),
              maliciousRepaid: Number(r.maliciousRepaid ?? 0),
              watermark: {
                store: String(w.store ?? ""),
                staff: String(w.staff ?? ""),
                at: iso(w.at) as string,
              },
              viewUntil: iso(r.viewUntil) as string,
              consentUntil: iso(r.consentUntil) as string,
              byContract: Boolean(r.byContract),
            };
          })
          .catch(rethrow),
    );
  });

  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    me.get(
      "/me/lookups",
      {
        schema: {
          operationId: "listMyLookups",
          tags: ["client"],
          summary: "Покупатель: запросы истории, которые ждут ответа, и «Кто смотрел мою историю»",
          security: BEARER,
          response: { 200: myLookupsSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_lookups() as r`,
            );
            const r = rows[0]?.r ?? {};
            return {
              pending: ((r.pending as Json[] | undefined) ?? []).map((p) => ({
                id: String(p.id),
                store: String(p.store),
                createdAt: iso(p.createdAt) as string,
                expiresAt: iso(p.expiresAt) as string,
              })),
              log: ((r.log as Json[] | undefined) ?? []).map((e) => ({
                kind: String(e.kind) as "view" | "approved" | "denied" | "expired",
                store: String(e.store),
                at: iso(e.at) as string,
              })),
            };
          })
          .catch(rethrow),
    );

    for (const [path, allow] of [
      ["approve", true],
      ["deny", false],
    ] as const) {
      me.post(
        `/me/lookups/:id/${path}`,
        {
          schema: {
            operationId: allow ? "approveMyLookup" : "denyMyLookup",
            tags: ["client"],
            summary: allow
              ? "Покупатель разрешает магазину посмотреть историю (версия текста согласия — в записи)"
              : "Покупатель отказывает магазину в истории",
            security: BEARER,
            params: lookupParams,
            response: { 200: myLookupAnswerSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_lookup_answer(${request.params.id}::uuid, ${allow},
                      ${allow ? t.legal.historyConsent.version : null}, ${request.ip}::inet) as r`,
              );
              const r = rows[0]?.r ?? {};
              return { id: String(r.id), status: String(r.status) as "approved" | "denied" };
            })
            .catch(rethrow),
      );
    }
  });
};
