// Буква клиента и «Не оформлять» в ответах кабинета (цикл 10, D-090, D-091).
// Отметка «Не оформлять» — только в ответах кабинета своего магазина; покупатель
// получает buyerMarkSchema — без неё (проверяет тест API).
import { CLIENT_LETTERS, CLIENT_STOP } from "@rasrochka/rules";
import { z } from "zod";

export const clientLetterSchema = z.enum(CLIENT_LETTERS).meta({
  description: "A — легко, B — бывают задержки, V — тяжело, N — истории ещё нет",
});
export const clientStopReasonSchema = z.enum(CLIENT_STOP.reasons);

export const clientStopSchema = z.object({
  reason: clientStopReasonSchema,
  comment: z.string().nullable(),
  setAt: z.iso.datetime({ offset: true }),
  setByName: z.string().nullable(),
});

export const clientMarkSchema = z
  .object({
    letter: clientLetterSchema,
    /** Короткое пояснение: «Вовремя 19 из 20 платежей». */
    reasons: z.array(z.string()),
    stop: clientStopSchema.nullable(),
  })
  .meta({ description: "Буква по договорам этого магазина и отметка «Не оформлять»" });

export const clientStopBodySchema = z.object({
  reason: clientStopReasonSchema,
  comment: z.string().trim().max(CLIENT_STOP.commentMax).nullish(),
});

/** Покупателю — своя буква по каждому магазину, без отметки магазина. */
export const buyerMarkSchema = z.object({
  orgId: z.uuid(),
  orgName: z.string(),
  letter: clientLetterSchema,
  reasons: z.array(z.string()),
});
export const buyerMarksResponseSchema = z.object({ items: z.array(buyerMarkSchema) });

export type ClientMark = z.infer<typeof clientMarkSchema>;
export type ClientStop = z.infer<typeof clientStopSchema>;
export type BuyerMark = z.infer<typeof buyerMarkSchema>;
