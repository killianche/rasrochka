// История клиента на платформе с его согласия (E2.1, D-116, D-119; 05 §3,
// docs/12 §3.2 и §4). Доступ — только магазину, который ввёл паспорт человека,
// после ответа «Да, я дал» в приложении. Пишут и читают только функции базы
// 0061/0063; здесь — перевод ответов.
//
//   GET  /v1/org/clients/:personId/history           ввёл ли паспорт, ждём ли ответа
//   POST /v1/org/clients/:personId/history           спросить снова (вопрос истёк)
//   GET  /v1/org/clients/:personId/history/summary   сводка — просмотр в журнал
//   GET  /v1/me/lookups                              вопросы, у кого доступ, «Кто смотрел»
//   POST /v1/me/lookups/:id/approve | deny           ответ покупателя
//   POST /v1/me/lookups/:id/revoke                   «Закрыть доступ» — бессрочное согласие снято
import {
  historyRequestResponseSchema,
  historyStateSchema,
  historySummarySchema,
  myLookupAnswerSchema,
  myLookupsSchema,
} from "@rasrochka/contracts";
import type { RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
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
  RSH06: () => new ApiError(409, "history.no_passport", H.noPassport),
  RSH07: () => new ApiError(409, "history.passport_denied", H.passportDenied),
  RSH08: () => new ApiError(409, "history.revoked", H.revoked),
  RSH03: () => new ApiError(403, "history.no_consent", H.noConsent),
  RS412: () => new ApiError(409, "history.gone", H.gone),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;

/** Время из jsonb базы («…+00:00») → ISO UTC; null остаётся null. */
const iso = (v: unknown) =>
  v === null || v === undefined ? null : new Date(String(v)).toISOString();

function stateOf(s: Json) {
  return {
    status: String(s.status) as z.infer<typeof historyStateSchema>["status"],
    requestId: (s.requestId as string | null) ?? null,
    expiresAt: iso(s.expiresAt),
    approvedAt: iso(s.approvedAt),
    hasApp: Boolean(s.hasApp),
    passportEntered: Boolean(s.passportEntered),
    canAsk: Boolean(s.canAsk),
    leftToday: Number(s.leftToday ?? 0),
  };
}

export const historyRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
}> = async (app, { authenticate }) => {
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
            "Спросить клиента снова «это вы дали паспорт?» — только если магазин вводил паспорт (лимит в сутки)",
          security: BEARER,
          params: personParams,
          response: { 201: historyRequestResponseSchema, ...errors },
        },
      },
      async (request, reply) => {
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_history_request(${request.params.personId}::uuid,
                    ${request.ip}::inet) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrow);
        if (r.limited) throw new ApiError(429, "history.limit", H.limit);
        reply.code(201);
        return { state: stateOf(r.state as Json) };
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
              watermark: {
                store: String(w.store ?? ""),
                staff: String(w.staff ?? ""),
                at: iso(w.at) as string,
              },
              viewUntil: iso(r.viewUntil) as string,
              consentSince: iso(r.consentSince) as string,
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
          summary:
            "Покупатель: вопросы «это вы дали паспорт?», у кого есть доступ и «Кто смотрел мою историю»",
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
              access: ((r.access as Json[] | undefined) ?? []).map((a) => ({
                id: String(a.id),
                store: String(a.store),
                since: iso(a.since) as string,
              })),
              closed: ((r.closed as Json[] | undefined) ?? []).map((c) => ({
                id: String(c.id),
                store: String(c.store),
                closedAt: iso(c.closedAt) as string,
              })),
              log: ((r.log as Json[] | undefined) ?? []).map((e) => ({
                kind: String(e.kind) as z.infer<typeof myLookupsSchema>["log"][number]["kind"],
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
              ? "Покупатель: «Да, я дал паспорт» — бессрочный доступ к сводке (версия текста согласия — в записи)"
              : "Покупатель: «Нет, не давал» — отказ и алерт админки",
            security: BEARER,
            params: lookupParams,
            response: { 200: myLookupAnswerSchema, ...errors },
          },
        },
        async (request) => {
          const r = await request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_lookup_answer(${request.params.id}::uuid, ${allow},
                      ${allow ? t.legal.historyConsent.version : null}, ${request.ip}::inet) as r`,
              );
              return rows[0]?.r ?? {};
            })
            .catch(rethrow);
          // Отвечает сотрудник этого магазина — отказ после фиксации записи в аудит.
          if (r.status === "self") throw new ApiError(403, "history.own_store", H.ownStore);
          return { id: String(r.id), status: String(r.status) as "approved" | "denied" };
        },
      );
    }

    me.post(
      "/me/lookups/:id/revoke",
      {
        schema: {
          operationId: "revokeMyLookup",
          tags: ["client"],
          summary: "Покупатель закрывает магазину доступ к истории — сразу; запись в журнал",
          security: BEARER,
          params: lookupParams,
          response: { 200: myLookupAnswerSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_lookup_revoke(${request.params.id}::uuid, ${request.ip}::inet) as r`,
            );
            const r = rows[0]?.r ?? {};
            return { id: String(r.id), status: "revoked" as const };
          })
          .catch(rethrow),
    );

    // Открыть доступ снова (D-119, правка владельца 13.11.2026): решает только
    // человек; сотрудник этого магазина — нельзя (как «Да, я дал»).
    me.post(
      "/me/lookups/:id/reopen",
      {
        schema: {
          operationId: "reopenMyLookup",
          tags: ["client"],
          summary:
            "Покупатель снова открывает магазину доступ, который сам закрыл; версия текста согласия — в записи",
          security: BEARER,
          params: lookupParams,
          response: { 200: myLookupAnswerSchema, ...errors },
        },
      },
      async (request) => {
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_lookup_reopen(${request.params.id}::uuid,
                    ${t.legal.historyConsent.version}, ${request.ip}::inet) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrow);
        if (r.status === "self") throw new ApiError(403, "history.own_store", H.ownStore);
        return { id: String(r.id), status: "approved" as const };
      },
    );
  });
};
