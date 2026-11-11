// Отметка просрочки «трудности / форс-мажор / злостная» (E1.10; docs/12) и
// «Напомнить со своего телефона» (E1.11). Отметку пишет только функция базы
// contract_delinquency_set; схемы — общие для сервера и клиентов. Заявление
// «Мне сейчас трудно платить» убрано (D-097).
import {
  DELINQUENCY,
  DELINQUENCY_MARKS,
  DELINQUENCY_STATUSES,
  REMINDER_CHANNELS,
} from "@rasrochka/rules";
import { z } from "zod";

const isoDateTime = z.iso.datetime({ offset: true });
const kop = z.int().min(0);
// Скрытые знаки — нет; перевод строки — да: поле многострочное (ревью цикла 8).
const HIDDEN_CHARS = /(?![\n\r])[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

/** Отметка просрочки у покупателя: вид и с какого дня. */
export const clientDelinquencySchema = z.object({
  status: z.enum(DELINQUENCY_STATUSES),
  setAt: isoDateTime.nullable(),
});
export type ClientDelinquency = z.infer<typeof clientDelinquencySchema>;

/** Отметка просрочки в карточке договора. */
export const delinquencyStateSchema = z.object({
  status: z.enum(DELINQUENCY_STATUSES),
  reason: z.string().nullable(),
  setAt: isoDateTime.nullable(),
  setByName: z.string().nullable(),
});
/** Отметка и просрочка в карточке договора магазина. */
export const orgContractDelinquencySchema = delinquencyStateSchema.extend({
  overdueDays: z.int().min(0),
  overdueKop: kop,
});
export type OrgContractDelinquency = z.infer<typeof orgContractDelinquencySchema>;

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
  /** WhatsApp клиента у этого магазина (D-101) — для кнопки WhatsApp; нет — `phone`. */
  whatsapp: z.string().nullable(),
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
