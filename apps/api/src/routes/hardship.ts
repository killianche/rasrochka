// «Мне сейчас трудно платить» и отметка просрочки (E1.10, D-085; 04 §12.3).
// Пишут только функции базы (0031): заявление, отказ, отметка. Отсрочку даёт
// экран E1.9 (POST /org/contracts/:id/restructure) — база в той же транзакции
// закрывает заявление как granted. Объяснение покупателя — только своему
// магазину с правом hardship.decide.
//
//   POST /v1/me/contracts/:id/hardship             покупатель: заявление (Idempotency-Key)
//   GET  /v1/org/hardship                          «Просят отсрочку»: открытые, суммы, счётчики
//   POST /v1/org/hardship/:requestId/decline       отказать с причиной (Idempotency-Key)
//   POST /v1/org/contracts/:id/delinquency         поставить или снять отметку (Idempotency-Key)
import {
  contractIdParamsSchema,
  delinquencyBodySchema,
  delinquencyResponseSchema,
  hardshipCreateBodySchema,
  hardshipCreateResponseSchema,
  hardshipDeclineBodySchema,
  hardshipIdParamsSchema,
  hardshipRequestSchema,
  orgHardshipListSchema,
} from "@rasrochka/contracts";
import {
  canOrg,
  DELINQUENCY,
  type DelinquencyMark,
  HARDSHIP,
  type HardshipReason,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { loadMarks, NO_MARK, uuidArray } from "../clients/marks";
import { sqlState } from "../db/sql-state";
import { clientContractNotFound, requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  412: errorResponseSchema,
  422: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const B = t.hardship.buyer.errors;
const O = t.hardship.org.errors;
const D = t.hardship.delinquency.errors;
type Json = Record<string, unknown>;

const keyReused = () => new ApiError(409, "hardship.key_reused", t.operations.errors.key);

/** Отказы функций 0031 — в ответы API. */
const DB_ERRORS: Record<string, (surface: "client" | "org") => ApiError> = {
  "42501": (s) =>
    s === "client"
      ? new ApiError(403, "auth.client_only", t.api.client.only)
      : new ApiError(403, "hardship.not_allowed", D.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: (s) =>
    s === "client" ? clientContractNotFound() : new ApiError(404, "hardship.not_found", O.notFound),
  RS412: (s) =>
    new ApiError(412, "hardship.not_active", s === "client" ? B.notActive : O.notActive),
  RSC03: keyReused,
  // Один ключ повтора одновременно на двух договорах (ревью цикла 8): 409, а не 500.
  "23505": keyReused,
  RSH01: () => new ApiError(409, "hardship.already_open", B.alreadyOpen),
  RSH02: () => new ApiError(429, "hardship.too_many", B.tooMany(HARDSHIP.perContractWindow.days)),
  RSH03: () => new ApiError(409, "hardship.decided", O.decided),
  RSH04: (s) =>
    s === "client"
      ? new ApiError(400, "hardship.reason", t.hardship.buyer.messageNeeded)
      : new ApiError(400, "hardship.reason", O.reason),
  RSD01: () =>
    new ApiError(
      400,
      "delinquency.reason",
      D.reason(DELINQUENCY.reason.min, DELINQUENCY.reason.max),
    ),
  RSD02: () => new ApiError(422, "delinquency.too_early", D.tooEarly),
  RSD03: () => new ApiError(409, "delinquency.blocked", D.blocked),
  RSD04: () => new ApiError(409, "delinquency.same", D.same),
};

const rethrow =
  (surface: "client" | "org") =>
  (error: unknown): never => {
    if (error instanceof ApiError) throw error;
    const known = DB_ERRORS[sqlState(error) ?? ""];
    throw known ? known(surface) : error;
  };

/** Ключ повтора из заголовка — как у платежей и операций. */
function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new ApiError(400, "payment.idempotency_required", t.api.contracts.idempotencyRequired);
  }
  return key;
}

const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => new Date(String(v)).toISOString();
const isoOrNull = (v: unknown) => (v === null || v === undefined ? null : iso(v));

/** Заявление из jsonb базы — в схему ответа. */
export function toHardship(r: Json) {
  return {
    id: String(r.id),
    contractId: String(r.contractId),
    status: r.status as "open" | "granted" | "declined",
    reasonCode: r.reasonCode as HardshipReason,
    message: str(r.message),
    messageErased: Boolean(r.messageErased),
    createdAt: iso(r.createdAt),
    decidedAt: isoOrNull(r.decidedAt),
    decisionCode: str(r.decisionCode) as
      | "restructured"
      | "contract_closed"
      | "paid_soon"
      | "call_store"
      | "other"
      | null,
    decisionNote: str(r.decisionNote),
    adjustmentId: str(r.adjustmentId),
    waitingDays: Math.max(0, num(r.waitingDays)),
  };
}

/** Отметка и заявления в карточке договора магазина. */
export function toOrgHardship(j: Json | null | undefined) {
  const d = (j?.delinquency as Json | undefined) ?? {};
  return {
    requests: ((j?.requests as Json[] | undefined) ?? []).map(toHardship),
    delinquency: {
      status: (str(d.status) ?? "none") as "none" | "hardship" | "force_majeure" | "procrastinator",
      reason: str(d.reason),
      setAt: isoOrNull(d.setAt),
      setByName: str(d.setByName) || null,
    },
    overdueDays: num(j?.overdueDays),
    overdueKop: num(j?.overdueKop),
  };
}

/** Заявления и отметка в договоре покупателя. */
export function toClientHardship(j: Json | null | undefined) {
  // Не покупатель (поручитель) — подать нельзя, отметки не видно.
  if (j === null || j === undefined) {
    return {
      requests: [],
      block: "not_active" as const,
      delinquency: { status: "none" as const, setAt: null },
    };
  }
  const d = (j.delinquency as Json | undefined) ?? {};
  return {
    requests: ((j?.requests as Json[] | undefined) ?? []).map(toHardship),
    block: (str(j?.block) as "not_active" | "open" | "too_many" | null) ?? null,
    delinquency: {
      status: (str(d.status) ?? "none") as "none" | "hardship" | "force_majeure" | "procrastinator",
      setAt: isoOrNull(d.setAt),
    },
  };
}

/** «Фамилия И.» — как в очереди «С кого начинать». */
const clientName = (r: Json) =>
  `${String(r.firstName ?? "")} ${String(r.lastName ?? "").slice(0, 1)}.`.trim();

export const hardshipRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    me.post(
      "/me/contracts/:id/hardship",
      {
        schema: {
          operationId: "requestMyHardship",
          tags: ["client"],
          summary:
            "«Мне сейчас трудно платить»: заявление магазину об отсрочке; сумма долга не меняется",
          description:
            "Обязателен заголовок Idempotency-Key (UUID): повтор — тот же ответ (replay: true). Одно открытое заявление на договор (409), не больше HARDSHIP.perContractWindow за окно (429).",
          security: BEARER,
          params: contractIdParamsSchema,
          body: hardshipCreateBodySchema,
          response: { 200: hardshipCreateResponseSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_hardship_request(${request.params.id}::uuid, ${key}::uuid,
                    ${request.body.reasonCode}, ${request.body.message ?? null}) as r`,
            );
            const r = rows[0]?.r ?? {};
            return { ...toHardship(r), replay: r.replay === true };
          })
          .catch(rethrow("client"));
      },
    );
  });

  // ---------------------------------------------------------------- магазин
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/hardship",
      {
        config: { action: "hardship.decide" },
        schema: {
          operationId: "listOrgHardship",
          tags: ["hardship"],
          summary: "«Просят отсрочку»: открытые заявления покупателей, суммы и счётчики",
          security: BEARER,
          response: { 200: orgHardshipListSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ j: Json }>(
              sql`select public.org_hardship_requests() as j`,
            );
            const j = rows[0]?.j ?? {};
            const raw = (j.items as Json[] | undefined) ?? [];
            // Буква клиента (цикл 10): люди заявлений — одним запросом фактов.
            const { rows: owners } = await tx.execute<{ id: string; person_id: string }>(
              sql`select c.id, c.person_id from public.contracts c
                   where c.id = any(${uuidArray(raw.map((r) => String(r.contractId)))}::uuid[])`,
            );
            const personOf = new Map(owners.map((o) => [String(o.id), String(o.person_id)]));
            const marks = await loadMarks(tx, null, [...personOf.values()]);
            const items = raw.map((r) => {
              const h = toHardship(r);
              return {
                ...h,
                number: String(r.number),
                clientName: clientName(r),
                clientMark: marks.get(personOf.get(String(r.contractId)) ?? "") ?? NO_MARK,
                overdueKop: num(r.overdueKop),
                overdueDays: num(r.overdueDays),
                remainingKop: num(r.remainingKop),
                restructures: num(r.restructures),
                late: h.waitingDays >= HARDSHIP.silence.storeWarnDays,
              };
            });
            return {
              count: num(j.count),
              lateCount: items.filter((i) => i.late).length,
              overdueKop: num(j.overdueKop),
              items,
            };
          })
          .catch(rethrow("org")),
    );

    org.post(
      "/org/hardship/:requestId/decline",
      {
        config: { action: "hardship.decide" },
        schema: {
          operationId: "declineOrgHardship",
          tags: ["hardship"],
          summary: "Отказать в отсрочке с причиной — покупатель увидит ответ в приложении",
          description:
            "Обязателен заголовок Idempotency-Key (UUID). Дать отсрочку — POST /org/contracts/:id/restructure: заявление закроется само.",
          security: BEARER,
          params: hardshipIdParamsSchema,
          body: hardshipDeclineBodySchema,
          response: {
            200: hardshipRequestSchema.extend({
              replay: hardshipCreateResponseSchema.shape.replay,
            }),
            ...errors,
          },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.org_hardship_decline(${request.params.requestId}::uuid, ${key}::uuid,
                    ${request.body.decisionCode}, ${request.body.note ?? null}) as r`,
            );
            const r = rows[0]?.r ?? {};
            return { ...toHardship(r), replay: r.replay === true };
          })
          .catch(rethrow("org"));
      },
    );

    org.post(
      "/org/contracts/:id/delinquency",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "setContractDelinquency",
          tags: ["hardship"],
          summary:
            "Отметка просрочки «трудности / форс-мажор / злостная» или снятие (none) — с обязательной причиной",
          description:
            "Обязателен заголовок Idempotency-Key (UUID). Вид — по правам роли (DELINQUENCY.action), не раньше DELINQUENCY.minOverdueDays; «злостная» — не при открытом заявлении «трудно платить».",
          security: BEARER,
          params: contractIdParamsSchema,
          body: delinquencyBodySchema,
          response: { 200: delinquencyResponseSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        const { role } = staffOf(authOf(request));
        const mark = request.body.status;
        // Ранний отказ по правам (база проверит то же; для снятия — по текущей отметке).
        if (mark !== "none" && !canOrg(role, DELINQUENCY.action[mark as DelinquencyMark])) {
          throw new ApiError(403, "hardship.not_allowed", D.notAllowed);
        }
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.contract_delinquency_set(${request.params.id}::uuid, ${key}::uuid,
                    ${mark}, ${request.body.reason}) as r`,
            );
            const r = rows[0]?.r ?? {};
            return {
              status: String(r.status) as "none" | "hardship" | "force_majeure" | "procrastinator",
              setAt: isoOrNull(r.setAt),
              replay: r.replay === true,
            };
          })
          .catch(rethrow("org"));
      },
    );
  });
};
