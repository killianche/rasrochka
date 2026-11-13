// Поручитель в приложении покупателя (E2.4, D-120; 05 §6, docs/12 §4). Магазин
// добавляет поручителя в черновик (routes/contracts.ts); поручитель видит
// приглашение, когда договор на подписи, и сам отвечает. Пишут и читают
// только функции базы 0064; здесь — перевод ответов.
//
//   GET  /v1/me/guarantees                       «Я поручитель»: договоры и статус
//   GET  /v1/me/guarantees/:contractId           условия, график, что будет при просрочке
//   POST /v1/me/guarantees/:contractId/confirm   «Я поручитель» — подпись под хэшем PDF
//   POST /v1/me/guarantees/:contractId/decline   «Не согласен»
import {
  guaranteeAnswerSchema,
  guaranteeConfirmBodySchema,
  guaranteeParamsSchema,
  type MyGuarantee,
  type MyGuaranteeRow,
  myGuaranteeSchema,
  myGuaranteesSchema,
} from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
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
  503: errorResponseSchema,
} as const;

const G = t.api.guarantees;

const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "guarantee.not_allowed", t.api.clients.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "guarantee.not_found", G.notFound),
  RS409: () => new ApiError(409, "guarantee.terms_changed", G.changed),
  RS412: () => new ApiError(409, "guarantee.gone", G.gone),
  RSG01: () => new ApiError(409, "guarantee.already_confirmed", G.alreadyConfirmed),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;

const num = (v: unknown) => Number(v ?? 0);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const strOrNull = (v: unknown) => (v === null || v === undefined ? null : String(v));

function rowOf(r: Json): MyGuaranteeRow {
  return {
    contractId: String(r.contractId),
    number: String(r.number),
    store: String(r.store),
    buyer: String(r.buyer),
    relation: strOrNull(r.relation),
    status: String(r.status) as MyGuaranteeRow["status"],
    contractStatus: String(r.contractStatus),
    installmentsTotalKop: num(r.installmentsTotalKop),
    remainingKop: numOrNull(r.remainingKop),
    overdueKop: num(r.overdueKop),
    overdueDays: num(r.overdueDays),
    alert: Boolean(r.alert),
  };
}

function detailOf(r: Json): MyGuarantee {
  return {
    ...rowOf(r),
    totalPriceKop: num(r.totalPriceKop),
    downKop: num(r.downKop),
    termMonths: num(r.termMonths),
    liability: String(r.liability) as MyGuarantee["liability"],
    limitKop: numOrNull(r.limitKop),
    items: ((r.items as Json[] | undefined) ?? []).map((i) => ({
      name: String(i.name),
      qty: num(i.qty),
    })),
    schedule: ((r.schedule as Json[] | undefined) ?? []).map((i) => ({
      dueDate: String(i.dueDate),
      amountKop: num(i.amountKop),
    })),
    nextDueDate: strOrNull(r.nextDueDate),
    nextDueKop: numOrNull(r.nextDueKop),
    documentSha256: strOrNull(r.documentSha256),
  };
}

export const guaranteesRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
}> = async (app, { authenticate }) => {
  const me = app.withTypeProvider<ZodTypeProvider>();
  me.addHook("onRequest", authenticate);
  me.addHook("onRequest", requireClient);
  me.addHook("onRequest", requireIdentity);

  me.get(
    "/me/guarantees",
    {
      schema: {
        operationId: "listMyGuarantees",
        tags: ["client"],
        summary: "Поручитель: договоры, где он поручитель, со статусом (только эти договоры)",
        security: BEARER,
        response: { 200: myGuaranteesSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json[] }>(
            sql`select public.client_guarantees() as r`,
          );
          return { items: (rows[0]?.r ?? []).map(rowOf) };
        })
        .catch(rethrow),
  );

  me.get(
    "/me/guarantees/:contractId",
    {
      schema: {
        operationId: "getMyGuarantee",
        tags: ["client"],
        summary:
          "Поручитель: условия договора, график и статус; остаток и просрочка — после согласия",
        security: BEARER,
        params: guaranteeParamsSchema,
        response: { 200: myGuaranteeSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(
            sql`select public.client_guarantee(${request.params.contractId}::uuid) as r`,
          );
          return detailOf(rows[0]?.r ?? {});
        })
        .catch(rethrow),
  );

  for (const [path, allow] of [
    ["confirm", true],
    ["decline", false],
  ] as const) {
    me.post(
      `/me/guarantees/:contractId/${path}`,
      {
        schema: {
          operationId: allow ? "confirmMyGuarantee" : "declineMyGuarantee",
          tags: ["client"],
          summary: allow
            ? "Поручитель: «Я поручитель» — подпись под хэшем PDF условий, версия текста согласия — в записи"
            : "Поручитель: «Не согласен» — пока договор на подписи, можно передумать",
          security: BEARER,
          params: guaranteeParamsSchema,
          ...(allow ? { body: guaranteeConfirmBodySchema } : {}),
          response: { 200: guaranteeAnswerSchema, ...errors },
        },
      },
      async (request) => {
        const sha = allow
          ? (request.body as { documentSha256: string } | undefined)?.documentSha256
          : null;
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_guarantee_answer(${request.params.contractId}::uuid, ${allow},
                    ${sha ?? null}, ${allow ? t.legal.guarantorConsent.version : null},
                    ${request.ip}::inet) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrow);
        // Отвечает сотрудник этого магазина — отказ после фиксации записи в аудит.
        if (r.status === "self") throw new ApiError(403, "guarantee.own_store", G.ownStore);
        return {
          contractId: String(r.contractId),
          status: String(r.status) as "confirmed" | "declined",
        };
      },
    );
  }
};
