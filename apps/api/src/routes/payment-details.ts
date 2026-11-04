// Реквизиты магазина для оплаты (E1.6): куда покупатель переводит деньги.
// Смотрят все сотрудники (org.paymentDetails.view), меняет владелец
// (org.paymentDetails.edit) — функцией базы org_payment_details_set с записью
// в аудит; роль API таблицу не пишет (0019).
//
//   GET /v1/org/payment-details
//   PUT /v1/org/payment-details

import { paymentDetailsBodySchema, paymentDetailsResponseSchema } from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { normalizePhone } from "../auth/phone";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
} as const;

type Row = Record<string, string | null>;

const toDetails = (r: Row | undefined) =>
  r === undefined
    ? { details: null, updatedAt: null }
    : {
        details: {
          sbpPhone: r.sbp_phone ?? null,
          sbpBank: r.sbp_bank ?? null,
          recipient: r.recipient ?? null,
          cardNumber: r.card_number ?? null,
          cashAddress: r.cash_address ?? null,
          cashHours: r.cash_hours ?? null,
          note: r.note ?? null,
        },
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
      };

const SELECT = sql`select sbp_phone, sbp_bank, recipient, card_number, cash_address, cash_hours, note,
                          updated_at from public.org_payment_details where org_id = public.app_org()`;

export const paymentDetailsRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
}> = async (app, { authenticate }) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/org/payment-details",
    {
      config: { action: "org.paymentDetails.view" },
      schema: {
        operationId: "getPaymentDetails",
        tags: ["orgs"],
        summary: "Реквизиты для оплаты, которые видит покупатель в «Как оплатить»",
        security: BEARER,
        response: { 200: paymentDetailsResponseSchema, ...errors },
      },
    },
    async (request) =>
      toDetails(await request.withRls(async (tx) => (await tx.execute<Row>(SELECT)).rows[0])),
  );

  app.put(
    "/org/payment-details",
    {
      config: { action: "org.paymentDetails.edit" },
      schema: {
        operationId: "setPaymentDetails",
        tags: ["orgs"],
        summary: "Изменить реквизиты для оплаты (владелец); правка — в аудит",
        security: BEARER,
        body: paymentDetailsBodySchema,
        response: { 200: paymentDetailsResponseSchema, ...errors },
      },
    },
    async (request) => {
      const b = request.body;
      let phone: string | null = null;
      if (b.sbpPhone !== null && b.sbpPhone !== "") {
        phone = normalizePhone(b.sbpPhone);
        if (phone === null)
          throw new ApiError(400, "payment_details.phone", t.api.paymentDetails.phone);
      }
      if (
        (phone === null) !== (b.sbpBank === null) ||
        (b.sbpBank === null) !== (b.recipient === null)
      ) {
        throw new ApiError(400, "payment_details.sbp", t.api.paymentDetails.sbpIncomplete);
      }
      const row = await request.withRls(async (tx) => {
        await tx.execute(sql`select public.org_payment_details_set(${phone}, ${b.sbpBank}, ${b.recipient},
          ${b.cardNumber}, ${b.cashAddress}, ${b.cashHours}, ${b.note}, ${request.ip}::inet)`);
        return (await tx.execute<Row>(SELECT)).rows[0];
      });
      return toDetails(row);
    },
  );
};
