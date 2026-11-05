// «Мне сейчас трудно платить» и отметка просрочки (E1.10, D-085; docs/12).
// Пишут только функции базы (0031); схемы — общие для сервера и клиентов.
// Объяснение покупателя (message) приходит только самому покупателю и своему
// магазину с правом hardship.decide; остальным — null.
import {
  DELINQUENCY,
  DELINQUENCY_MARKS,
  DELINQUENCY_STATUSES,
  HARDSHIP,
  HARDSHIP_DECISIONS,
  HARDSHIP_DECLINE_REASONS,
  HARDSHIP_REASONS,
  HARDSHIP_STATUSES,
  REMINDER_CHANNELS,
} from "@rasrochka/rules";
import { z } from "zod";
import { clientMarkSchema } from "./client-mark";

const isoDateTime = z.iso.datetime({ offset: true });
const kop = z.int().min(0);
// Скрытые знаки — нет; перевод строки — да: поля многострочные (ревью цикла 8).
const HIDDEN_CHARS = /(?![\n\r])[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

export const hardshipRequestSchema = z.object({
  id: z.uuid(),
  contractId: z.uuid(),
  status: z.enum(HARDSHIP_STATUSES),
  reasonCode: z.enum(HARDSHIP_REASONS),
  message: z.string().nullable(),
  /** Объяснение стёрто после HARDSHIP.messageKeepDays. */
  messageErased: z.boolean(),
  createdAt: isoDateTime,
  decidedAt: isoDateTime.nullable(),
  decisionCode: z.enum(HARDSHIP_DECISIONS).nullable(),
  decisionNote: z.string().nullable(),
  adjustmentId: z.uuid().nullable(),
  /** Сколько бизнес-дней заявление ждёт (с подачи). */
  waitingDays: z.int().min(0),
});
export type HardshipRequest = z.infer<typeof hardshipRequestSchema>;

/** Покупатель подаёт заявление (Idempotency-Key обязателен). */
export const hardshipCreateBodySchema = z.object({
  reasonCode: z.enum(HARDSHIP_REASONS),
  message: z.string().trim().max(HARDSHIP.messageMax).refine(visible).nullish(),
});
export const hardshipCreateResponseSchema = hardshipRequestSchema.extend({ replay: z.boolean() });

/** Почему подать нельзя: null — можно. */
export const hardshipBlockSchema = z.enum(["not_active", "open", "too_many"]).nullable();

/** Что видит покупатель в договоре. */
export const clientHardshipSchema = z.object({
  requests: z.array(hardshipRequestSchema),
  block: hardshipBlockSchema,
  delinquency: z.object({
    status: z.enum(DELINQUENCY_STATUSES),
    setAt: isoDateTime.nullable(),
  }),
});
export type ClientHardship = z.infer<typeof clientHardshipSchema>;

/** Отказ магазина (Idempotency-Key обязателен). */
export const hardshipDeclineBodySchema = z.object({
  decisionCode: z.enum(HARDSHIP_DECLINE_REASONS),
  note: z.string().trim().max(HARDSHIP.declineTextMax).refine(visible).nullish(),
});
export const hardshipIdParamsSchema = z.object({ requestId: z.uuid() });

/** «Просят отсрочку» в «Сегодня»: суммы и счётчики считает API. */
export const orgHardshipItemSchema = hardshipRequestSchema.extend({
  number: z.string(),
  clientName: z.string(),
  clientMark: clientMarkSchema,
  overdueKop: kop,
  overdueDays: z.int().min(0),
  remainingKop: kop,
  restructures: z.int().min(0),
  /** Ждёт дольше HARDSHIP.silence.storeWarnDays — красным. */
  late: z.boolean(),
});
export const orgHardshipListSchema = z.object({
  count: z.int().min(0),
  lateCount: z.int().min(0),
  overdueKop: kop,
  items: z.array(orgHardshipItemSchema),
});
export type OrgHardshipList = z.infer<typeof orgHardshipListSchema>;

/** Отметка просрочки в карточке договора. */
export const delinquencyStateSchema = z.object({
  status: z.enum(DELINQUENCY_STATUSES),
  reason: z.string().nullable(),
  setAt: isoDateTime.nullable(),
  setByName: z.string().nullable(),
});
export const orgContractHardshipSchema = z.object({
  requests: z.array(hardshipRequestSchema),
  delinquency: delinquencyStateSchema,
  overdueDays: z.int().min(0),
  overdueKop: kop,
});
export type OrgContractHardship = z.infer<typeof orgContractHardshipSchema>;

/** Поставить или снять отметку (none — снять). Причина обязательна. */
export const delinquencyBodySchema = z.object({
  status: z.enum(DELINQUENCY_STATUSES),
  reason: z.string().trim().min(DELINQUENCY.reason.min).max(DELINQUENCY.reason.max).refine(visible),
});
export const delinquencyResponseSchema = z.object({
  status: z.enum(DELINQUENCY_STATUSES),
  setAt: isoDateTime.nullable(),
  replay: z.boolean(),
});
export const delinquencyMarkSchema = z.enum(DELINQUENCY_MARKS);

// ---------------------------------------------------------------- «Напомнить со своего телефона» (E1.11)

/** Готовый текст напоминания и номер клиента; сколько раз сегодня уже напоминали. */
export const reminderSchema = z.object({
  text: z.string(),
  phone: z.string().nullable(),
  remindedToday: z.int().min(0),
  /** Предел за день (REMINDERS.perContractDay). */
  limit: z.int().min(1),
});
export type Reminder = z.infer<typeof reminderSchema>;
export const reminderLogBodySchema = z.object({ channel: z.enum(REMINDER_CHANNELS) });
export const reminderLogResponseSchema = z.object({
  remindedToday: z.int().min(0),
  replay: z.boolean(),
});
