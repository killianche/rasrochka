// История клиента на платформе с его согласия (E2.1, D-116; 05 §3): запрос,
// подтверждение по телефону, сводка без названий магазинов, ответ покупателя
// и «Кто смотрел». Время — ISO UTC, деньги — копейки целым числом.
import { HISTORY_METHODS, HISTORY_STATUSES } from "@rasrochka/rules";
import { z } from "zod";
import { contractConfirmStartSchema } from "./contracts";
import { ratingTierSchema } from "./rating";
import { historyReviewsSchema } from "./reviews";

export const historyStateSchema = z.object({
  /** none — запросов не было; expired — не ответил в срок или согласие кончилось. */
  status: z.enum(["none", ...HISTORY_STATUSES]),
  requestId: z.uuid().nullable(),
  method: z.enum(HISTORY_METHODS).nullable(),
  /** Пока ждёт ответа — до когда. */
  expiresAt: z.iso.datetime().nullable(),
  /** Согласие действует до (null — нет согласия). */
  validUntil: z.iso.datetime().nullable(),
  /** 30 дней прошли, согласие держит активный договор с магазином. */
  byContract: z.boolean(),
  /** У человека есть вход в приложение покупателя: можно спросить там. */
  hasApp: z.boolean(),
  /** Можно по телефону: нет приложения и номер подтвердил сам клиент. */
  phoneAllowed: z.boolean(),
  leftToday: z.int().min(0),
});

export const historyRequestBodySchema = z.object({
  method: z.enum(HISTORY_METHODS).meta({
    description: "app — запрос в приложении покупателя; phone — звонок или код на его телефон",
  }),
});

export const historyRequestResponseSchema = z.object({
  state: historyStateSchema,
  /** Только для phone: как подтвердить (тот же формат, что у договора). */
  check: contractConfirmStartSchema.nullable(),
});

export const historyVerifyBodySchema = z.object({
  otpId: z.uuid(),
  code: z
    .string()
    .regex(/^\d{4,8}$/)
    .optional()
    .meta({ description: "Код — только у провайдера dev (разработка и демо)" }),
});

export const historySummarySchema = z.object({
  closed: z.int().min(0),
  closedKop: z.int().min(0),
  active: z.int().min(0),
  /** Обычные платежи всех активных рассрочек в месяц. */
  monthlyLoadKop: z.int().min(0),
  /** Новых за HISTORY.newDays дней. */
  fresh: z.int().min(0),
  /** Сейчас есть просрочка от HISTORY.minOverdueKop после льготных дней — только факт. */
  overdueNow: z.boolean(),
  /** Было опоздание больше HISTORY.seriousLateDays дней за HISTORY.windowMonths. */
  seriousLate: z.boolean(),
  /** Уровень рейтинга (E2.2, D-117) — без баллов и причин. */
  ratingTier: ratingTierSchema,
  /** Отзывы магазинов (E2.3, D-118): оценка и метки — без текста и названий магазинов. */
  reviews: historyReviewsSchema,
  /** «Злостная просрочка», видимая другим (7 дней, без открытого спора), — по договорам с долгом. */
  malicious: z.int().min(0),
  /** «Злостная» по оплаченному договору — «Долг погашен» тем же размером (D-047). */
  maliciousRepaid: z.int().min(0),
  /** «Запросил: магазин, сотрудник, время» (D-047). */
  watermark: z.object({ store: z.string(), staff: z.string(), at: z.iso.datetime() }),
  viewUntil: z.iso.datetime(),
  consentUntil: z.iso.datetime(),
  byContract: z.boolean(),
});

export const myLookupsSchema = z.object({
  pending: z.array(
    z.object({
      id: z.uuid(),
      store: z.string(),
      createdAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
    }),
  ),
  /** «Кто смотрел мою историю»: просмотры и ответы, новые сверху. */
  log: z.array(
    z.object({
      kind: z.enum(["view", "approved", "denied", "expired"]),
      store: z.string(),
      at: z.iso.datetime(),
    }),
  ),
});

export const myLookupAnswerSchema = z.object({
  id: z.uuid(),
  status: z.enum(["approved", "denied"]),
});

export const historyAlertSchema = z.object({
  orgId: z.uuid(),
  store: z.string(),
  requests: z.int().min(0),
  noContract: z.int().min(0),
  limited: z.boolean(),
});

export type HistoryState = z.infer<typeof historyStateSchema>;
export type HistorySummary = z.infer<typeof historySummarySchema>;
export type MyLookups = z.infer<typeof myLookupsSchema>;
