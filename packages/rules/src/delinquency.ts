// Отметка просрочки «трудности / форс-мажор / злостная» (E1.10, 04 §12.3,
// 05 §4.5). Одна таблица на базу, API, кабинет и приложение: база читает то же
// через app_rule('delinquency.…'), названия — t.delinquency. Кто что может —
// действия в ORG_ACTIONS. Умолчания выбраны без ответа владельца; каждое
// меняется одной строкой:
//
//   «Злостную — не раньше 60 дней»            → DELINQUENCY.minOverdueDays.procrastinator: 60
//   «Злостную ставит и продавец»               → contracts.markProcrastinator: EDITORS (permissions.ts)
//
// Заявление покупателя «Мне сейчас трудно платить» убрано (D-097): отметка от
// него больше не зависит.

/** Отметка просрочки — contracts.delinquency_status; none — без отметки. */
export const DELINQUENCY_STATUSES = [
  "none",
  "hardship",
  "force_majeure",
  "procrastinator",
] as const;
export type DelinquencyStatus = (typeof DELINQUENCY_STATUSES)[number];
export const DELINQUENCY_MARKS = ["hardship", "force_majeure", "procrastinator"] as const;
export type DelinquencyMark = (typeof DELINQUENCY_MARKS)[number];

export const DELINQUENCY = {
  /** Действие из ORG_ACTIONS: поставить и снять отметку этого вида. */
  action: {
    hardship: "contracts.markHardship",
    force_majeure: "contracts.markHardship",
    procrastinator: "contracts.markProcrastinator",
  } as const satisfies Record<DelinquencyMark, string>,
  /** С какого дня просрочки можно ставить отметку (contracts.overdue_days). */
  minOverdueDays: { hardship: 1, force_majeure: 1, procrastinator: 30 } as const satisfies Record<
    DelinquencyMark,
    number
  >,
  /** Причина отметки и снятия — текстом, символов (обязательна, 04 §12.3). */
  reason: { min: 5, max: 500 },
  /**
   * Через сколько дней «злостная» видна другим магазинам и рейтингу (D-047) —
   * фаза 2; в фазе 1 отметку видит только свой магазин, покупателю — сразу
   * сообщение в приложении с «Связаться с магазином».
   */
  othersAfterDays: 7,
} as const;

/** Можно ли поставить отметку по числу дней просрочки. */
export function delinquencyAllowed(mark: DelinquencyMark, overdueDays: number): boolean {
  return overdueDays >= DELINQUENCY.minOverdueDays[mark];
}
