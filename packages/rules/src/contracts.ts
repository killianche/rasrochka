// Договоры (E1.4, D-075). Умолчания, пока владелец не ответил на вопросы
// плана E1.4, — каждое меняется одной строкой здесь; база читает то же через
// app_rule('contracts.…'), API и веб — отсюда.
//
//   «Только бумага, без звонка»          → confirm.call: false
//   «Паспорт для договора не обязателен» → passportRequired: false
//   «Приостановленный отмечает оплаты»   → ORG_STATUS_RULES.suspended.paymentsRecord (org-status.ts)
//   «Поручитель подтверждает сам»        → guarantorConfirm: "call" (когда будет вход поручителя)

/** Как клиент подтверждает договор. */
export const CONTRACT_CONFIRM_METHODS = ["call", "paper"] as const;
export type ContractConfirmMethod = (typeof CONTRACT_CONFIRM_METHODS)[number];

/** Статусы договора — contracts.status (0000_init.sql, check). */
export const CONTRACT_STATUSES = [
  "draft",
  "awaiting_signature",
  "active",
  "completed",
  "cancelled",
  "returned",
  "written_off",
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** Факультативные пункты договора фазы 1 (04 §12.2); только AAOIFI — не здесь. */
export const CONTRACT_CLAUSES = ["acceleration", "collection_costs"] as const;
export type ContractClause = (typeof CONTRACT_CLAUSES)[number];

/** Способ первого взноса — payments.method. */
export const DOWN_PAYMENT_METHODS = ["cash", "card_transfer"] as const;
export type DownPaymentMethod = (typeof DOWN_PAYMENT_METHODS)[number];

export const CONTRACTS = {
  /** Пункты, которые магазин может включить (каждый — с объяснением в договоре). */
  clauses: CONTRACT_CLAUSES,
  /** Чем принят первый взнос. */
  downMethods: DOWN_PAYMENT_METHODS,
  /** Чем клиент может подтвердить договор: звонок со своего телефона (D-031) и бумага. */
  confirm: { call: true, paper: true } satisfies Record<ContractConfirmMethod, boolean>,
  /** Паспорт клиента обязателен для договора. */
  passportRequired: true,
  /** Поручитель в фазе 1 — запись в договоре и подпись на бумаге (03 §1.6). */
  guarantorConfirm: "paper" as "paper" | "call",
  /** Поручителей в одном договоре. */
  guarantorsMax: 3,
  /** Товаров в одном договоре. */
  itemsMax: 20,
  itemNameMax: 200,
  serialMax: 40,
  relationMax: 40,
  reasonMax: 500,
  /** Номер «А-000123»: буква и цифр. */
  numberPrefix: "А-",
  numberDigits: 6,
  /** Отменить активный договор без платежей — в течение часов (12 §3.3). */
  cancelHours: 24,
  /** Сколько раз за сутки можно начать подтверждение звонком по одному договору. */
  confirmStartsPerDay: 5,
  /** Ссылка на PDF договора живёт секунд (12 §3.3). */
  documentLinkTtlSec: 300,
  /**
   * Нельзя в рассрочку (HAL-06): слова денег и металлов в названии товара.
   * Существительные, а не прилагательные: «золотой iPhone» — цвет, «золото
   * 585» — металл. Регулярные выражения общие для JS (флаг i) и PostgreSQL (~*).
   */
  forbiddenGoods: [
    "(^|[^а-яё])золот(о|а|ом|е)([^а-яё]|$)",
    "(^|[^а-яё])серебр(о|а|ом|е)([^а-яё]|$)",
    // Украшения из металла: «золотые серьги», «кольцо золотое», «цепь из серебра».
    "(^|[^а-яё])(золот|серебрян)[а-яё]*[ ,]+(серьг|кольц|цеп|браслет|подвеск|кулон|колье|запонк|монет)",
    "(^|[^а-яё])(серьг|кольц|цеп|браслет|подвеск|кулон|колье|запонк)[а-яё]*[ ,]+(из )?(золот|серебр)",
    "(^|[^а-яё])проб[аыеу]([^а-яё]|$)",
    "(^|[^a-z])(au|ag) ?[0-9]{3}([^0-9]|$)",
    "(^|[^а-яё])слит(ок|ка|ки|ков)([^а-яё]|$)",
    "(^|[^а-яё])монет(а|ы|у|ой)([^а-яё]|$)",
    "(^|[^а-яё])валют",
    "(^|[^а-яё])доллар",
    "(^|[^а-яё])евро([^а-яё]|$)",
    "(^|[^а-яё])юан",
    "(^|[^а-яё])наличн(ые|ых|ыми)([^а-яё]|$)",
    "(^|[^а-яё])сертификат",
    "(^|[^а-яё])пополнени",
  ],
} as const;

/** Товар нельзя оформить в рассрочку по названию (HAL-06). */
export function isForbiddenGoods(name: string): boolean {
  return CONTRACTS.forbiddenGoods.some((pattern) => new RegExp(pattern, "i").test(name));
}

/** Номер договора по счётчику магазина: 123 → «А-000123». */
export function contractNumber(value: number): string {
  return `${CONTRACTS.numberPrefix}${String(value).padStart(CONTRACTS.numberDigits, "0")}`;
}
