// Уведомления (docs/06, D-131). Пока построен первый кусок E1.7 — push
// магазину о новой заявке (E3.12); дальше сюда же встанут напоминания клиенту.
// База читает эти числа через app_rule('notifications.…') (sql.ts).
//
//   «Не будить магазин ночью с 22:00, а не с 21:00»   → NOTIFICATIONS.quiet.fromHour
//   «Тот же покупатель — не чаще раза в сутки»         → NOTIFICATIONS.sameBuyerHours
//   «Не слать push о заявке старше 2 суток»            → NOTIFICATIONS.staleHours
//   «Ещё одна настройка в „Ещё“»                       → NOTIFICATION_PREF_CODES + t.notifications.prefs

/** Что человек может выключить сам (`notification_prefs`). Коды — docs/06 §2, §3. */
export const NOTIFICATION_PREF_CODES = ["application.new"] as const;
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
} as const;
