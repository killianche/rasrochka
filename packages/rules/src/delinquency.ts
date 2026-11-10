// «Мне сейчас трудно платить» и отметка просрочки (E1.10, D-085; 03 1.25,
// 04 §12.3, 05 §4.5, 08 §1.2 и §4.5). Одна таблица на базу, API, кабинет и
// приложение: база читает то же через app_rule('hardship.…') и
// app_rule('delinquency.…'), названия — t.hardship. Кто что может — действия
// в ORG_ACTIONS и CLIENT_ACTIONS. Умолчания выбраны без ответа владельца;
// каждое меняется одной строкой:
//
//   «Злостную — не раньше 60 дней»            → DELINQUENCY.minOverdueDays.procrastinator: 60
//   «Злостную ставит и продавец»               → contracts.markProcrastinator: EDITORS (permissions.ts)
//   «Одно заявление в месяц»                   → HARDSHIP.perContractWindow.max: 1
//   «Объяснение покупателя храним 90 дней»     → HARDSHIP.messageKeepDays: 90
//   «Покупателю — "позвоните" через 5 дней»    → HARDSHIP.silence.buyerCallDays: 5

/** Статус заявления — hardship_requests.status. */
export const HARDSHIP_STATUSES = ["open", "granted", "declined"] as const;
export type HardshipStatus = (typeof HARDSHIP_STATUSES)[number];

/**
 * Код объяснения покупателя; название — t.hardship.buyerReasons. На экране —
 * готовые варианты HARDSHIP_REASON_CHOICES (2–4 и «своё»); ничего не выбрал и
 * не написал — «unspecified»: объяснение необязательно (08 §1.2).
 */
export const HARDSHIP_REASONS = ["income", "health", "family", "other", "unspecified"] as const;
export type HardshipReason = (typeof HARDSHIP_REASONS)[number];
export const HARDSHIP_REASON_CHOICES = [
  "income",
  "health",
  "family",
  "other",
] as const satisfies readonly HardshipReason[];

/**
 * Почему заявление закрыто без отсрочки. restructured — дали отсрочку (granted),
 * contract_closed — договор закрылся, пока заявление ждало; остальные — отказ
 * магазина с причиной (название — t.hardship.declineReasons).
 */
export const HARDSHIP_DECLINE_REASONS = ["paid_soon", "call_store", "other"] as const;
export type HardshipDeclineReason = (typeof HARDSHIP_DECLINE_REASONS)[number];
export const HARDSHIP_DECISIONS = [
  "restructured",
  "contract_closed",
  ...HARDSHIP_DECLINE_REASONS,
] as const;
export type HardshipDecision = (typeof HARDSHIP_DECISIONS)[number];

export const HARDSHIP = {
  /** Договоры, по которым можно подать: только действующий с остатком. */
  contractStatuses: ["active"] as readonly string[],
  /** Открытых заявлений на договор — одно (уникальный индекс в базе). */
  openPerContract: 1,
  /** Заявлений на договор за скользящее окно (вместе с решёнными). */
  perContractWindow: { days: 30, max: 3 },
  /** Объяснение покупателя, символов. Необязательно, кроме «другое». */
  messageMax: 500,
  /** Причина «другое» — только с текстом (и у покупателя, и у отказа). */
  textRequiredFor: ["other"] as readonly string[],
  /** Текст отказа магазина, символов. */
  declineTextMax: 500,
  /**
   * Объяснение покупателя — личное (болезнь, семья): после решения живёт
   * столько дней, потом стирается ночным пересчётом; до стирания видит только
   * свой магазин (функции базы), админка и журнал — только код причины.
   */
  messageKeepDays: 30,
  /**
   * Магазин молчит: в кабинете заявление становится «ждёт N дней» красным
   * (storeWarnDays); покупателю — «Магазин пока не ответил — позвоните»
   * (buyerCallDays). Заявление само не закрывается: решает магазин.
   */
  silence: { storeWarnDays: 3, buyerCallDays: 7 },
} as const;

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
  /** Отметки, которые нельзя ставить, пока заявление «трудно платить» ждёт решения. */
  blockedByOpenHardship: ["procrastinator"] as readonly DelinquencyMark[],
  /** Причина отметки и снятия — текстом, символов (обязательна, 04 §12.3). */
  reason: { min: 5, max: 500 },
  /**
   * Через сколько дней «злостная» видна другим магазинам и рейтингу (D-047) —
   * фаза 2; в фазе 1 отметку видит только свой магазин, покупателю — сразу
   * сообщение в приложении с «Связаться с магазином».
   */
  othersAfterDays: 7,
} as const;

/** Нужна ли причине текст. */
export function hardshipNeedsText(code: string): boolean {
  return HARDSHIP.textRequiredFor.includes(code);
}

/** Можно ли поставить отметку по числу дней просрочки. */
export function delinquencyAllowed(mark: DelinquencyMark, overdueDays: number): boolean {
  return overdueDays >= DELINQUENCY.minOverdueDays[mark];
}
