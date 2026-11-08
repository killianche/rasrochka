// Платежи и касса (E1.5, D-076). Умолчания выбраны без ответа владельца —
// каждое меняется одной строкой; база читает то же через app_rule('payments.…'),
// API и веб — отсюда.
//
//   «Кассир не принимает платежи»          → убрать "cashier" из payments.accept (permissions.ts)
//   «Сторно своим — до трёх дней»          → PAYMENTS.reverse.ownDays: 2
//   «Сторно только владельцу»              → PAYMENTS.reverse.ownRoles: []
//   «Приостановленный не принимает»        → ORG_STATUS_RULES.suspended.paymentsRecord: false (org-status.ts)
//   «Не больше очередного платежа»         → PAYMENTS.overNextAllowed: false
//   «Кассу всех видит и продавец»          → CASH.allStaffRoles: добавить "manager"

import type { ContractStatus } from "./contracts";
import type { OrgRole } from "./roles";

/** Чем клиент заплатил — payments.method (0000_init.sql, check). */
export const PAYMENT_METHODS = ["cash", "card_transfer", "bank_transfer", "terminal"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Как покупатель платит сам и сообщает «я оплатил»: наличные он отдаёт в магазине. */
export const CLAIM_METHODS = ["card_transfer", "bank_transfer"] as const;

/** Причина сторно — код; название — t.payments.reverseReasons. «other» — с текстом. */
export const REVERSE_REASONS = [
  "wrong_amount",
  "wrong_contract",
  "duplicate",
  "not_received",
  "other",
] as const;
export type ReverseReason = (typeof REVERSE_REASONS)[number];

export const PAYMENTS = {
  /** Способы приёма у прилавка; первый — по умолчанию. */
  methods: PAYMENT_METHODS,
  defaultMethod: "cash" as PaymentMethod,
  /**
   * Можно принять больше очередного платежа (лишнее ляжет по порядку
   * разнесения из условий), но не больше остатка: полное досрочное погашение
   * со скидкой — отдельная операция (04 §7.1).
   */
  overNextAllowed: true,
  /**
   * Необычная сумма (разбор цикла 13, Б: кассир принял 55 430 ₽ вместо 9 300 ₽ и
   * закрыл договор без вопроса). Больше стольких «к оплате сейчас» — кассир
   * подтверждает сумму ещё раз; сервер без подтверждения отвечает 409
   * payment.unusual_amount (то же для приложения и прямого вызова API).
   * Три — чтобы двойной платёж («за этот и следующий месяц») проходил без вопроса,
   * а ошибка на порядок (7 100 → 71 000) — нет. «Не спрашивать» — Infinity.
   */
  unusualDueMultiple: 3,
  reverse: {
    /** Кто отменяет любой платёж договора, в любой день. */
    anyRoles: ["owner"] as readonly OrgRole[],
    /** Кто отменяет только свой платёж… */
    ownRoles: ["manager", "cashier"] as readonly OrgRole[],
    /** …и только в день приёма (0) или ещё столько дней после (по Москве). */
    ownDays: 0,
    reasons: REVERSE_REASONS,
    /** Причина «другое» — только с текстом. */
    textRequiredFor: ["other"] as readonly ReverseReason[],
    /**
     * У каких договоров платёж можно сторнировать (ревью цикла 7): после возврата,
     * прощения или отмены сторно вернуло бы долг закрытому договору — там уже
     * посчитано «к возврату» и списано.
     */
    contractStatuses: ["active", "completed"] as readonly ContractStatus[],
  },
  /** Текст причины (сторно, «не нашёл оплату»), символов. */
  reasonMax: 500,
  /** Комментарий к платежу, символов. */
  commentMax: 300,
  /** «Я оплатил»: дата перевода — не раньше начала договора и не старше дней. */
  claimMaxAgeDays: 30,
  /** Скриншот перевода от клиента: байт. */
  claimFileMaxBytes: 5 * 1024 * 1024,
  /** …и тип — по первым байтам файла, не по имени. */
  claimFileTypes: ["image/jpeg", "image/png", "image/webp"] as readonly string[],
  /** Способы, которыми покупатель сообщает об оплате (наличные он отдаёт в магазине). */
  claimMethods: CLAIM_METHODS,
  /**
   * Лимит «я оплатил» (было с E1.5 без лимита): сообщений по одному договору
   * за московские сутки и одновременно «на проверке».
   */
  claimsPerContractDay: 5,
  claimsPendingPerContract: 3,
} as const;

/**
 * Необычная ли сумма приёма: во сколько раз больше «к оплате сейчас» (округлено
 * вниз) или null — обычная. Нечего платить сейчас (dueKop = 0) — не спрашиваем:
 * это досрочный платёж, его потолок — остаток.
 */
export function unusualPaymentTimes(amountKop: number, dueKop: number): number | null {
  if (dueKop <= 0 || amountKop <= dueKop * PAYMENTS.unusualDueMultiple) return null;
  return Math.floor(amountKop / dueKop);
}

export const CASH = {
  /** Кто видит кассу всех сотрудников; остальные — только свою строку (03 §2). */
  allStaffRoles: ["owner", "viewer"] as readonly OrgRole[],
  /**
   * «Выгрузить за месяц» для бухгалтера (цикл 11, Д-8): месяцы в выборе —
   * текущий и столько прошлых. Право — cash.export (те же роли, что видят кассу всех).
   */
  exportMonthsBack: 12,
} as const;

/**
 * Справка «Долга нет» (цикл 11, Д-8) — по закрытому договору: всё оплачено или
 * прощено магазином. Действует одна — выданная после последнего закрытия:
 * повторный запрос отдаёт её же; сторно вернуло долг — справка недействительна.
 * «Давать справку и по возврату» — добавить статус в contractStatuses.
 */
export const PAYOFF_CERTIFICATE = {
  contractStatuses: ["completed"] as readonly ContractStatus[],
  /**
   * Код проверки подлинности: знаков Crockford base32 (5 бит на знак → 80 бит,
   * перебором не подобрать) группами по codeGroup через дефис.
   */
  codeLength: 16,
  codeGroup: 4,
  /**
   * Открытая проверка по коду (без входа): не больше проверок в минуту с одного
   * адреса (ревью цикла 11 — лимита не было). Банку и магазину хватает с запасом.
   */
  checkPerMinute: 20,
} as const;
