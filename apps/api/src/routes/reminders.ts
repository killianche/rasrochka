// «Напомнить со своего телефона» (E1.11, D-048; 03 1.29). Текст — один шаблон
// t.reminders.text с подстановками (имя покупателя, магазин, сумма, дата, имя
// продавца, оформившего договор, ссылка на вход в приложение покупателя);
// отправляет продавец сам. База пишет только факт в журнал договора (0032).
//
//   GET  /v1/org/contracts/:id/reminder     готовый текст и номер клиента
//   POST /v1/org/contracts/:id/reminder     «напомнили»: способ, Idempotency-Key
import {
  contractIdParamsSchema,
  reminderLogBodySchema,
  reminderLogResponseSchema,
  reminderSchema,
} from "@rasrochka/contracts";
import { formatRub } from "@rasrochka/core";
import { REMINDERS } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";
import { card } from "./contracts";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  412: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "reminder.not_allowed", t.domain.deniedBy("contracts.remind")),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "contract.not_found", t.api.contracts.notFound),
  RS412: () => new ApiError(412, "reminder.not_active", t.reminders.notActive),
  RSR01: () =>
    new ApiError(429, "reminder.too_many", t.reminders.tooMany(REMINDERS.perContractDay)),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new ApiError(400, "payment.idempotency_required", t.api.contracts.idempotencyRequired);
  }
  return key;
}

/** Имя сотрудника, а не номер: без имени в профиле — текст от магазина. */
const personName = (v: string | null) => (v && !/^\+?\d[\d\s()-]*$/.test(v) ? v : null);

export const reminderRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  clientAppUrl: string | null;
}> = async (app, { authenticate, clientAppUrl }) => {
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/contracts/:id/reminder",
      {
        config: { action: "contracts.remind" },
        schema: {
          operationId: "getContractReminder",
          tags: ["reminders"],
          summary:
            "Текст «Напомнить со своего телефона»: имя покупателя, магазин, сумма, дата, продавец, ссылка на вход",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: reminderSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const c = await card(tx, request.params.id);
            // Закрытый или отменённый договор не напоминают: иначе текст «0 ₽ до …» (разбор цикла 9).
            if (c.status !== "active") throw (DB_ERRORS.RS412 as () => ApiError)();
            const { rows } = await tx.execute<{ store: string; n: number }>(sql`
              select o.name as store,
                     (select count(*)::int from public.contract_events e
                       where e.contract_id = ${c.id}::uuid and e.type = 'contract.reminded'
                         and public.app_business_day(e.created_at) = public.app_business_today()) as n
                from public.orgs o where o.id = public.app_org()`);
            const open = c.schedule.filter((r) => r.openKop > 0);
            const overdue = open.filter((r) => r.status === "overdue");
            const first = overdue[0] ?? open[0];
            const parts = {
              buyer: c.client.firstName,
              store: String(rows[0]?.store ?? ""),
              seller: personName(c.createdByName),
              amount: formatRub(BigInt(c.overdueKop > 0 ? c.overdueKop : (first?.openKop ?? 0))),
              date: first ? formatDayMonth(first.dueDate) : "",
              link: clientAppUrl,
            };
            const T = t.reminders.text;
            return {
              text: c.overdueKop > 0 ? T.overdue(parts) : T.due(parts),
              phone: c.client.phone,
              whatsapp: c.client.whatsapp ?? null,
              remindedToday: Number(rows[0]?.n ?? 0),
              limit: REMINDERS.perContractDay,
            };
          })
          .catch(rethrow),
    );

    org.post(
      "/org/contracts/:id/reminder",
      {
        config: { action: "contracts.remind" },
        schema: {
          operationId: "logContractReminder",
          tags: ["reminders"],
          summary: "«Напомнили со своего телефона» — в журнал договора; не больше предела в день",
          description:
            "Обязателен заголовок Idempotency-Key (UUID): повтор — тот же ответ. Предел — REMINDERS.perContractDay за бизнес-день (429).",
          security: BEARER,
          params: contractIdParamsSchema,
          body: reminderLogBodySchema,
          response: { 200: reminderLogResponseSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        return request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: { remindedToday: number; replay: boolean } }>(
              sql`select public.contract_reminder_log(${request.params.id}::uuid, ${key}::uuid,
                    ${request.body.channel}) as r`,
            );
            const r = rows[0]?.r;
            return { remindedToday: Number(r?.remindedToday ?? 0), replay: r?.replay === true };
          })
          .catch(rethrow);
      },
    );
  });
};
