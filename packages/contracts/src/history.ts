// История клиента на платформе с его согласия (E2.1, D-116; D-119; 05 §3):
// магазин ввёл паспорт → человек в приложении «Да, я дал» → сводка без
// названий магазинов; «Закрыть доступ» и «Кто смотрел» у покупателя. Время — ISO UTC, деньги — копейки целым числом.
import { HISTORY_STATUSES } from "@rasrochka/rules";
import { z } from "zod";
import { ratingTierSchema } from "./rating";

export const historyStateSchema = z.object({
  /**
   * none — вопроса не было; pending — ждём ответа «это вы дали паспорт?»;
   * approved — «Да, я дал», доступ бессрочный; denied — ответил «не давал»;
   * expired — не ответил в срок; revoked — сам закрыл доступ этому магазину.
   */
  status: z.enum(["none", ...HISTORY_STATUSES]),
  requestId: z.uuid().nullable(),
  /** Пока ждёт ответа — до когда. */
  expiresAt: z.iso.datetime().nullable(),
  /** Когда человек ответил «Да, я дал» (null — доступа нет). Срока нет — до «Закрыть доступ». */
  approvedAt: z.iso.datetime().nullable(),
  /** У человека есть вход в приложение покупателя — вопрос он увидит там. */
  hasApp: z.boolean(),
  /** Магазин вводил паспорт человека (D-119): без этого истории нет. */
  passportEntered: z.boolean(),
  /** Можно спросить снова: паспорт введён и вопрос истёк без ответа. */
  canAsk: z.boolean(),
  leftToday: z.int().min(0),
});

export const historyRequestResponseSchema = z.object({ state: historyStateSchema });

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
  /** «Запросил: магазин, сотрудник, время» (D-047). */
  watermark: z.object({ store: z.string(), staff: z.string(), at: z.iso.datetime() }),
  viewUntil: z.iso.datetime(),
  /** Когда человек дал доступ; срока нет — до «Закрыть доступ» (D-119). */
  consentSince: z.iso.datetime(),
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
  /** У кого есть доступ к сводке — с кнопкой «Закрыть доступ» (D-119). */
  access: z.array(z.object({ id: z.uuid(), store: z.string(), since: z.iso.datetime() })),
  /** Закрыл доступ сам и не открыл снова — «Открыть доступ снова» (D-119, 13.11.2026). */
  closed: z.array(z.object({ id: z.uuid(), store: z.string(), closedAt: z.iso.datetime() })),
  /** «Кто смотрел мою историю»: просмотры, ответы, закрытия доступа и сканы QR (D-123), новые сверху. */
  log: z.array(
    z.object({
      kind: z.enum(["view", "approved", "denied", "expired", "revoked", "reopened", "qr"]),
      store: z.string(),
      at: z.iso.datetime(),
    }),
  ),
});

export const myLookupAnswerSchema = z.object({
  id: z.uuid(),
  status: z.enum(["approved", "denied", "revoked"]),
});

export const historyAlertSchema = z.object({
  orgId: z.uuid(),
  store: z.string(),
  requests: z.int().min(0),
  noContract: z.int().min(0),
  limited: z.boolean(),
  /** Ответы «не давал паспорт» за HISTORY.passportDeniedAlertDays (D-119). */
  passportDenied: z.int().min(0),
});

export type HistoryState = z.infer<typeof historyStateSchema>;
export type HistorySummary = z.infer<typeof historySummarySchema>;
export type MyLookups = z.infer<typeof myLookupsSchema>;
