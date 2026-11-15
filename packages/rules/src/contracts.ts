// Договоры (E1.4, D-075). Умолчания, пока владелец не ответил на вопросы
// плана E1.4, — каждое меняется одной строкой здесь; база читает то же через
// app_rule('contracts.…'), API и веб — отсюда.
//
//   «Только бумага, без звонка»          → confirm.call: false
//   «Не подтверждать в приложении»       → confirm.app: false
//   «Паспорт для договора не обязателен» → passportRequired: false
//   «Поручитель — снова на бумаге»       → guarantorConfirm: "paper" (D-120: сейчас "app")
//   «Сообщать поручителю раньше»         → guarantorNotifyDays

import { addDays, daysBetween } from "./business-time";

/** Как клиент подтверждает договор. */
/** Звонок или код (E1.4), бумага, кнопка «Подтверждаю» в приложении покупателя (E1.6г, D-081). */
export const CONTRACT_CONFIRM_METHODS = ["call", "paper", "app"] as const;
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

/** Вид графика (D-139): каждый месяц, раз в 2 недели, свой (даты и суммы вручную). */
export const SCHEDULE_KINDS = ["monthly", "biweekly", "custom"] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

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
  confirm: { call: true, paper: true, app: true } satisfies Record<ContractConfirmMethod, boolean>,
  /** Как часто кабинет спрашивает, подтвердил ли покупатель в приложении (с). */
  appConfirmPollSec: 5,
  /** Паспорт клиента обязателен для договора. */
  passportRequired: true,
  /**
   * Как поручитель соглашается (D-120): "app" — сам в своём приложении («Я
   * поручитель» под хэшем PDF), без приложения поручителем не добавить;
   * "paper" — как в фазе 1 (запись в договоре, подпись на бумаге).
   */
  guarantorConfirm: "app" as "app" | "paper",
  /**
   * Просрочка по договору от стольких дней — плашка поручителю (05 §6, 06
   * guarantor.overdue). Число стоит и в тексте согласия поручителя
   * (t.legal.guarantorConsent): поменяли здесь — поднимите версию согласия.
   */
  guarantorNotifyDays: 7,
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
   * Первый платёж (04 §5, D-021): по умолчанию — через месяц, то же число, но не
   * больше 28-го; не раньше завтра и не дальше 60 дней от дня оформления.
   */
  firstDue: { minDaysAhead: 1, maxDaysAhead: 60, dayMax: 28 },
  /**
   * Вид графика (D-139). Цена от вида не зависит: наценка — по сроку условий,
   * график раскладывает ту же сумму. Раз в 2 недели — perMonth × срок платежей
   * через stepDays, первая дата — до firstMaxDays дней (по умолчанию через
   * stepDays). Свой график — до maxPayments строк, каждая от minAmountKop,
   * последний платёж не раньше minLastDays дней от сегодня (D-030: полное
   * погашение позже 60 дней) и не позже срока условий + extraMonths месяцев;
   * «Сезонный» — веса месяцев «меньше / обычно / больше».
   */
  schedule: {
    biweekly: { stepDays: 14, perMonth: 2, firstMaxDays: 28 },
    custom: {
      maxPayments: 60,
      minAmountKop: 100,
      minLastDays: 61,
      extraMonths: 1,
      seasonWeights: { low: 1, normal: 2, high: 4 },
    },
  },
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

/** Первый платёж по умолчанию: через месяц от `today`, число ≤ 28 (04 §5). */
export function defaultFirstDue(today: string): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const month = m === 12 ? 1 : m + 1;
  const year = m === 12 ? y + 1 : y;
  const day = Math.min(d, CONTRACTS.firstDue.dayMax);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Дата первого платежа годится: число 1–28, от завтра до 60 дней от `today`. */
export function firstDueValid(due: string, today: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (m === null) return false;
  const day = Number(m[3]);
  const ahead = daysBetween(today, due);
  const { minDaysAhead, maxDaysAhead, dayMax } = CONTRACTS.firstDue;
  return day >= 1 && day <= dayMax && ahead >= minDaysAhead && ahead <= maxDaysAhead;
}

/** Первый платёж по умолчанию для вида графика: раз в 2 недели — через 14 дней (D-139). */
export function defaultFirstDueFor(kind: ScheduleKind, today: string): string {
  return kind === "biweekly"
    ? addDays(today, CONTRACTS.schedule.biweekly.stepDays)
    : defaultFirstDue(today);
}

/**
 * Первая дата годится для вида графика (то же проверяет база, app_first_due_ok):
 * помесячно — firstDueValid; раз в 2 недели — от завтра до firstMaxDays дней;
 * свой — от завтра до maxDaysAhead; у двух последних — любое число месяца.
 */
export function firstDueValidFor(kind: ScheduleKind, due: string, today: string): boolean {
  if (kind === "monthly") return firstDueValid(due, today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(`${due}T00:00:00Z`)))
    return false;
  if (addDays(due, 0) !== due) return false;
  const ahead = daysBetween(today, due);
  const max =
    kind === "biweekly"
      ? CONTRACTS.schedule.biweekly.firstMaxDays
      : CONTRACTS.firstDue.maxDaysAhead;
  return ahead >= CONTRACTS.firstDue.minDaysAhead && ahead <= max;
}
