// Операции над договором после подписи (E1.9, D-083). Кто что может — действия
// в ORG_ACTIONS (permissions.ts), здесь — виды, причины и пределы. База читает
// то же через app_rule('operations.…'), API и кабинет — отсюда. Умолчания
// выбраны без ответа владельца; каждое меняется одной строкой:
//
//   «Скидку даёт и продавец»            → contracts.discount: EDITORS (permissions.ts)
//   «Прощать может и продавец»          → contracts.forgive: EDITORS
//
// Новый график (restructure) убран (D-097): в contract_adjustments остаются
// только старые записи этого вида — история договора их показывает.

/** Вид операции — `kind` в запросе API и в contract_adjustments. */
export const CONTRACT_OPERATIONS = [
  "early_payoff",
  "return_full",
  "return_partial",
  "forgive",
] as const;
export type ContractOperation = (typeof CONTRACT_OPERATIONS)[number];

/** Причины — коды; название — t.operations.reasons; «other» — только с текстом. */
export const OPERATION_REASONS = {
  early_payoff: ["goodwill", "regular_client", "other"],
  return_full: ["defect", "agreed_return", "other"],
  return_partial: ["defect", "partial_goods", "other"],
  forgive: ["hardship", "death", "goodwill", "other"],
} as const satisfies Record<ContractOperation, readonly string[]>;
export type OperationReason = (typeof OPERATION_REASONS)[ContractOperation][number];

/** Действие из ORG_ACTIONS, которое нужно операции. */
export const OPERATION_ACTION = {
  early_payoff: "contracts.earlyPayoff",
  return_full: "contracts.return",
  return_partial: "contracts.return",
  forgive: "contracts.forgive",
} as const satisfies Record<ContractOperation, string>;

export const CONTRACT_OPS = {
  /** Скидка при досрочке — отдельное действие contracts.discount (HAL-51: решение в моменте). */
  earlyPayoff: { discountAction: "contracts.discount" },
  /** Текст причины, символов (как у отмены договора). */
  reasonMax: 500,
  /** Причина «другое» — только с текстом. */
  textRequiredFor: ["other"] as readonly string[],
  /**
   * Признать безнадёжным (04 §7): только «злостная просрочка» и не меньше
   * стольких дней просрочки. Экран — вместе с 1.25 (классификация просрочки).
   */
  badDebt: { delinquency: "procrastinator", minOverdueDays: 90 },
  /** Виды документа «лист для печати» после операции — contract_documents.kind. */
  sheet: {
    forgive: "schedule_pdf",
    return_partial: "schedule_pdf",
    return_full: "return_act",
    early_payoff: null,
  } as Record<ContractOperation, "schedule_pdf" | "return_act" | null>,
} as const;

/** Нужна ли причине операция текст. */
export function reasonNeedsText(reason: string): boolean {
  return CONTRACT_OPS.textRequiredFor.includes(reason);
}

/** До какого момента договор можно отменить (ISO): начало + cancelHours. */
export function cancelDeadline(activatedAt: string, hours: number): string {
  return new Date(Date.parse(activatedAt) + hours * 3_600_000).toISOString();
}
