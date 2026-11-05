// Приложение покупателя (E1.6, D-079). Одна таблица на API и базу: база
// читает то же через app_rule('client.…').
//
//   «Пусть поручитель видит договор»        → CLIENT_ACTIONS["client.contracts.view"]: добавить "guarantor"
//   «Больше попыток ввести 4 цифры»          → CLIENT.identity.maxFailsDay / maxFailsPerPerson

/** Кем человек приходится договору. */
export const CLIENT_PARTIES = ["buyer", "guarantor"] as const;
export type ClientParty = (typeof CLIENT_PARTIES)[number];

/** Действия покупателя: кто по договору может. */
export const CLIENT_ACTIONS = {
  /** Смотреть свои рассрочки: договор, график, платежи, магазин, PDF. */
  "client.contracts.view": ["buyer"],
  /** «Я оплатил» со скриншотом (08 §4.3). */
  "client.paymentClaim.create": ["buyer"],
  /** «Подтверждаю» и «Это не я» на договоре, который ждёт подтверждения (E1.6г, D-081). */
  "client.contracts.confirm": ["buyer"],
  /** «Мне сейчас трудно платить» (E1.10, D-085): заявление магазину об отсрочке. */
  "client.hardship.create": ["buyer"],
} as const satisfies Record<string, readonly ClientParty[]>;

export type ClientAction = keyof typeof CLIENT_ACTIONS;

export function canClient(party: ClientParty | null | undefined, action: ClientAction): boolean {
  return party != null && (CLIENT_ACTIONS[action] as readonly ClientParty[]).includes(party);
}

export const CLIENT = {
  /**
   * Привязка по номеру (D-079): номер подтверждён входом, второе
   * доказательство — 4 последние цифры паспорта, без паспорта — дата рождения.
   */
  identity: {
    // Проверка — на каждом новом входе (новая сессия на телефоне): номер мог
    // сменить владельца. Это не настройка: отметка живёт в сессии (0020).
    /** Неверных попыток за скользящие 24 часа на пользователя. */
    maxFailsDay: 5,
    /**
     * Неверных попыток на человека за всё время (ревью E1.6а, п. 2): 10 000
     * вариантов 4 цифр не перебрать по 5 в день; дальше — только через магазин.
     */
    maxFailsPerPerson: 15,
    /** Цифр паспорта (persons.passport_tail). */
    passportDigits: 4,
  },
  /** «Платежи»: сколько дней вперёд — «ближайшие». */
  upcomingDays: 30,
  /**
   * Какие договоры покупатель видит. Черновик — нет (его ещё нет у
   * покупателя); «ждёт подтверждения» — да: видно, что оформлено на него.
   * Отменённый — только если уже был у покупателя (отправлен на подтверждение,
   * база: app_client_contract_ids, 0028).
   */
  contractStatuses: [
    "awaiting_signature",
    "active",
    "completed",
    "returned",
    "written_off",
    "cancelled",
  ],
  /** «Закрытые» — свёрнутым разделом на главной. */
  closedStatuses: ["completed", "returned", "written_off", "cancelled"],
  /** «Это не я» (D-081): почему; «другое» — с текстом. */
  disputeReasons: ["not_me", "wrong_terms", "other"],
  disputeCommentMax: 500,
} as const;
