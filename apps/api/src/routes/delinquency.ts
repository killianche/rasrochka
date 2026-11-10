// Отметка просрочки «трудности / форс-мажор / злостная» (E1.10; 04 §12.3).
// Пишет только функция базы contract_delinquency_set (0031, 0033). Заявление
// покупателя «Мне сейчас трудно платить» убрано (D-097): таблица
// hardship_requests и её функции остались в базе со старыми записями, маршрутов
// к ним нет.
//
//   POST /v1/org/contracts/:id/delinquency         поставить или снять отметку (Idempotency-Key)
import {
  contractIdParamsSchema,
  delinquencyBodySchema,
  delinquencyResponseSchema,
} from "@rasrochka/contracts";
import { canOrg, DELINQUENCY, type DelinquencyMark } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { sqlState } from "../db/sql-state";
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
} as const;

const D = t.delinquency.errors;
type Json = Record<string, unknown>;
type Status = "none" | "hardship" | "force_majeure" | "procrastinator";

const keyReused = () => new ApiError(409, "delinquency.key_reused", t.operations.errors.key);

/** Отказы функции contract_delinquency_set — в ответы API. */
const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "delinquency.not_allowed", D.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "contract.not_found", t.api.contracts.notFound),
  RS412: () => new ApiError(412, "delinquency.not_active", t.delinquency.notActive),
  RSC03: keyReused,
  // Один ключ повтора одновременно на двух договорах (ревью цикла 8): 409, а не 500.
  "23505": keyReused,
  RSD01: () =>
    new ApiError(
      400,
      "delinquency.reason",
      D.reason(DELINQUENCY.reason.min, DELINQUENCY.reason.max),
    ),
  RSD02: () => new ApiError(422, "delinquency.too_early", D.tooEarly),
  RSD04: () => new ApiError(409, "delinquency.same", D.same),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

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
const isoOrNull = (v: unknown) =>
  v === null || v === undefined ? null : new Date(String(v)).toISOString();

/**
 * Отметка и просрочка в карточке договора магазина — из jsonb
 * org_contract_hardship (0031): заявления из него больше не читаем.
 */
export function toOrgDelinquency(j: Json | null | undefined) {
  const d = (j?.delinquency as Json | undefined) ?? {};
  return {
    status: (str(d.status) ?? "none") as Status,
    reason: str(d.reason),
    setAt: isoOrNull(d.setAt),
    setByName: str(d.setByName) || null,
    overdueDays: num(j?.overdueDays),
    overdueKop: num(j?.overdueKop),
  };
}

/** Отметка в договоре покупателя (поручителю — без отметки). */
export function toClientDelinquency(j: Json | null | undefined) {
  const d = (j?.delinquency as Json | undefined) ?? {};
  return {
    status: (str(d.status) ?? "none") as Status,
    setAt: isoOrNull(d.setAt),
  };
}

export const delinquencyRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
}> = async (app, { authenticate }) => {
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.post(
      "/org/contracts/:id/delinquency",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "setContractDelinquency",
          tags: ["delinquency"],
          summary:
            "Отметка просрочки «трудности / форс-мажор / злостная» или снятие (none) — с обязательной причиной",
          description:
            "Обязателен заголовок Idempotency-Key (UUID). Вид — по правам роли (DELINQUENCY.action), не раньше DELINQUENCY.minOverdueDays.",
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
          throw new ApiError(403, "delinquency.not_allowed", D.notAllowed);
        }
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.contract_delinquency_set(${request.params.id}::uuid, ${key}::uuid,
                    ${mark}, ${request.body.reason}) as r`,
            );
            const r = rows[0]?.r ?? {};
            return {
              status: String(r.status) as Status,
              setAt: isoOrNull(r.setAt),
              replay: r.replay === true,
            };
          })
          .catch(rethrow);
      },
    );
  });
};
