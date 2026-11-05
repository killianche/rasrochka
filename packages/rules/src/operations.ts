// Операции над договором после подписи (E1.9, D-083). Кто что может — действия
// в ORG_ACTIONS (permissions.ts), здесь — виды, причины и пределы. База читает
// то же через app_rule('operations.…'), API и кабинет — отсюда. Умолчания
// выбраны без ответа владельца; каждое меняется одной строкой:
//
//   «Скидку даёт и продавец»            → contracts.discount: EDITORS (permissions.ts)
//   «Прощать может и продавец»          → contracts.forgive: EDITORS
//   «Отсрочка не больше чем на полгода» → CONTRACT_OPS.restructure.extendMonthsMax: 6
//   «Не больше 24 новых платежей»       → CONTRACT_OPS.restructure.paymentsMax: 24

import { daysBetween } from "./business-time";

/** Вид операции — `kind` в запросе API и в contract_adjustments. */
export const CONTRACT_OPERATIONS = [
  "early_payoff",
  "restructure",
  "return_full",
  "return_partial",
  "forgive",
] as const;
export type ContractOperation = (typeof CONTRACT_OPERATIONS)[number];

/** Причины — коды; название — t.operations.reasons; «other» — только с текстом. */
export const OPERATION_REASONS = {
  early_payoff: ["goodwill", "regular_client", "other"],
  restructure: ["hardship", "force_majeure", "client_request", "other"],
  return_full: ["defect", "agreed_return", "other"],
  return_partial: ["defect", "partial_goods", "other"],
  forgive: ["hardship", "death", "goodwill", "other"],
} as const satisfies Record<ContractOperation, readonly string[]>;
export type OperationReason = (typeof OPERATION_REASONS)[ContractOperation][number];

/** Действие из ORG_ACTIONS, которое нужно операции. */
export const OPERATION_ACTION = {
  early_payoff: "contracts.earlyPayoff",
  restructure: "contracts.restructure",
  return_full: "contracts.return",
  return_partial: "contracts.return",
  forgive: "contracts.forgive",
} as const satisfies Record<ContractOperation, string>;

export const CONTRACT_OPS = {
  /** Скидка при досрочке — отдельное действие contracts.discount (HAL-51: решение в моменте). */
  earlyPayoff: { discountAction: "contracts.discount" },
  restructure: {
    /** Новых платежей — от 1 до. */
    paymentsMax: 36,
    /** Первая новая дата — от завтра до стольких дней (день 1–28, как в E1.4). */
    firstDueMaxDays: 90,
    /** Последняя новая дата — не позже прежней последней на столько месяцев. */
    extendMonthsMax: 12,
  },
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
    restructure: "schedule_pdf",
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

/**
 * Первая новая дата отсрочки годится: число 1–28, от завтра до firstDueMaxDays
 * дней от `today` (бизнес-день, как первый платёж договора в E1.4).
 */
export function restructureFirstDueValid(due: string, today: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (m === null) return false;
  const day = Number(m[3]);
  const ahead = daysBetween(today, due);
  return day >= 1 && day <= 28 && ahead >= 1 && ahead <= CONTRACT_OPS.restructure.firstDueMaxDays;
}

/**
 * Самая поздняя последняя дата после отсрочки: прежняя последняя + extendMonthsMax.
 * Число месяца не больше его последнего дня — как `date + interval` в базе
 * (0027): 29 февраля + 12 месяцев = 28 февраля, 31 января + 1 месяц = 28/29 февраля.
 */
export function restructureLastDueMax(lastDue: string): string {
  const [y, m, d] = lastDue.split("-").map(Number) as [number, number, number];
  const index = m - 1 + CONTRACT_OPS.restructure.extendMonthsMax;
  const year = y + Math.floor(index / 12);
  const month = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** До какого момента договор можно отменить (ISO): начало + cancelHours. */
export function cancelDeadline(activatedAt: string, hours: number): string {
  return new Date(Date.parse(activatedAt) + hours * 3_600_000).toISOString();
}
