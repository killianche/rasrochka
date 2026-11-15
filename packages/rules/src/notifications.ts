// Уведомления (docs/06, D-131, D-133): push магазину о новой заявке (E3.12) и
// напоминания покупателю о платежах (E1.7). База читает эти числа через
// app_rule('notifications.…') и app_rule('buyerReminders.…') (sql.ts).
//
//   «Не будить магазин ночью с 22:00, а не с 21:00»   → NOTIFICATIONS.quiet.fromHour
//   «Тот же покупатель — не чаще раза в сутки»         → NOTIFICATIONS.sameBuyerHours
//   «Не слать push о заявке старше 2 суток»            → NOTIFICATIONS.staleHours
//   «Ещё одна настройка в „Ещё“»                       → NOTIFICATION_PREF_CODES + t.notifications.prefs
//   «Напоминать за 2 дня, а не за 3»                    → BUYER_REMINDERS.schedule (offsetDays: -2)
//   «SMS при просрочке только с 7 дня»                  → BUYER_REMINDERS.schedule (sms: false у d3)
//   «Напоминать в 11:00»                                → BUYER_REMINDERS.sendHour
//   «SMS у новых магазинов выключены»                   → BUYER_REMINDERS.smsByDefault: false
//   «Сводку магазину — в 10:00, а не в 9:00»            → NOTIFICATIONS.digestHour (и тихие часы)
//   «Поручителю — с 10-го дня просрочки»                → CONTRACTS.guarantorNotifyDays

/**
 * Что человек может выключить сам (`notification_prefs`), по приложению. Коды —
 * docs/06 §2, §3; `notifications.amounts` — не событие, а «Показывать суммы в
 * уведомлениях» (06 §2): выключено — push и SMS без суммы.
 */
export const NOTIFICATION_PREFS_BY_APP = {
  business: ["application.new", "digest.daily"],
  client: ["payment.reminder_before", "notifications.amounts"],
} as const;
export const NOTIFICATION_PREF_CODES = [
  ...NOTIFICATION_PREFS_BY_APP.business,
  ...NOTIFICATION_PREFS_BY_APP.client,
] as const;
export type NotificationPrefCode = (typeof NOTIFICATION_PREF_CODES)[number];

export const NOTIFICATIONS = {
  /**
   * Тихие часы по бизнес-поясу (06 §4.1): с fromHour до toHour ничего, кроме
   * того, что человек начал сам (коды); отложенное уходит в toHour:00.
   */
  quiet: { fromHour: 21, toHour: 9 },
  /** Повторная заявка того же покупателя в тот же магазин будит сотрудника не раньше, ч. */
  sameBuyerHours: 12,
  /** Push, не ушедший за столько часов (нет ключа, нет сети), уже не шлём, ч. */
  staleHours: 24,
  /** Попыток отправки одного push (сбой провайдера, сети). */
  attempts: 3,
  /**
   * Сколько push в работе у одного обработчика, с: дольше — его считают
   * упавшим и строку забирает следующий. Больше худшего шага очереди
   * (claimBatch × 10 с на провайдера).
   */
  lockSec: 300,
  /** Сколько push забирает один шаг очереди. */
  claimBatch: 20,
  /** Как часто API проверяет очередь (отложенные тихими часами, повторы), с. */
  pollEverySec: 30,
  /**
   * Утренняя сводка магазину (06 §3 digest.daily, E1.7): час по бизнес-поясу;
   * внутри тихих часов — в их конец.
   */
  digestHour: 9,
} as const;

/**
 * Push не о заявке и не напоминание покупателю (E1.7, D-134): сводка магазину
 * и поручителю о просрочке — их планирует ночной пересчёт (app_notices_plan);
 * запрос подтверждения договора покупателю (D-142) — кладёт кабинет. Отправляет
 * та же очередь API.
 */
export const NOTICE_CODES = ["digest.daily", "guarantor.overdue", "contract.confirm"] as const;
export type NoticeCode = (typeof NOTICE_CODES)[number];

/** Коды напоминаний покупателю (docs/06 §2). */
export const BUYER_REMINDER_CODES = [
  "payment.reminder_before",
  "payment.due_today",
  "overdue.d1",
  "overdue.d3",
  "overdue.d7",
  "overdue.d14",
  "overdue.d30",
] as const;
export type BuyerReminderCode = (typeof BUYER_REMINDER_CODES)[number];

/**
 * Напоминания покупателю (E1.7, D-133). План строит ночной пересчёт на бизнес-
 * день, отправляет очередь API. Порядок `schedule` — важность: при лимите
 * perPersonDay остаются первые.
 */
export const BUYER_REMINDERS = {
  /**
   * offsetDays — день напоминания относительно срока платежа (−3 — за три дня);
   * sms — после push можно SMS (каскад 06 §1); overdue — о просрочке: не при
   * отметке «трудности».
   */
  schedule: [
    { code: "payment.due_today", offsetDays: 0, sms: true, overdue: false },
    { code: "overdue.d30", offsetDays: 30, sms: true, overdue: true },
    { code: "overdue.d14", offsetDays: 14, sms: true, overdue: true },
    { code: "overdue.d7", offsetDays: 7, sms: true, overdue: true },
    { code: "overdue.d3", offsetDays: 3, sms: true, overdue: true },
    { code: "overdue.d1", offsetDays: 1, sms: false, overdue: true },
    { code: "payment.reminder_before", offsetDays: -3, sms: false, overdue: false },
  ] as const satisfies readonly {
    code: BuyerReminderCode;
    offsetDays: number;
    sms: boolean;
    overdue: boolean;
  }[],
  /** Час отправки по бизнес-поясу (06 §2: день платежа — 10:00). */
  sendHour: 10,
  /** Пятница: напоминания с fromHour до toHour откладываются (джума, 06 §4.2). */
  friday: { fromHour: 12, toHour: 14 },
  /** Разных напоминаний одному человеку в день по всем магазинам (06 §4.4). */
  perPersonDay: 2,
  /** Push не открыт столько часов — SMS (06 §1, каскад). */
  smsAfterHours: 4,
  /** Приложение покупателя не выходило на связь дольше — SMS сразу (06 §1). */
  silentDeviceHours: 24,
  /** SMS-напоминания у магазина, пока он сам не выбрал (`orgs.settings.reminderSms`). */
  smsByDefault: true,
  /** SMS кириллицей — один сегмент (06 §2). */
  smsMaxChars: 70,
} as const;
