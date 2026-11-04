// Приложение покупателя (E1.6, D-079). Одна таблица на API и базу: база
// читает то же через app_rule('client.…').
//
//   «Пусть поручитель видит договор»        → CLIENT_ACTIONS["client.contracts.view"]: добавить "guarantor"
//   «Без проверки паспорта на новом телефоне» → CLIENT.identity.perSession: false
//   «Больше попыток ввести 4 цифры»          → CLIENT.identity.maxFailsDay

/** Кем человек приходится договору. */
export const CLIENT_PARTIES = ["buyer", "guarantor"] as const;
export type ClientParty = (typeof CLIENT_PARTIES)[number];

/** Действия покупателя: кто по договору может. */
export const CLIENT_ACTIONS = {
  /** Смотреть свои рассрочки: договор, график, платежи, магазин, PDF. */
  "client.contracts.view": ["buyer"],
  /** «Я оплатил» со скриншотом (08 §4.3). */
  "client.paymentClaim.create": ["buyer"],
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
    /** Проверять на каждом новом входе (новая сессия на телефоне): номер мог сменить владельца. */
    perSession: true,
    /** Неверных попыток за московские сутки на пользователя; дальше — через магазин. */
    maxFailsDay: 5,
    /** Цифр паспорта (persons.passport_tail). */
    passportDigits: 4,
  },
  /** «Платежи»: сколько дней вперёд — «ближайшие». */
  upcomingDays: 30,
  /**
   * Какие договоры покупатель видит. Черновик — нет (его ещё нет у
   * покупателя); «ждёт подтверждения» — да: видно, что оформлено на него.
   */
  contractStatuses: ["awaiting_signature", "active", "completed", "returned", "written_off"],
  /** «Закрытые» — свёрнутым разделом на главной. */
  closedStatuses: ["completed", "returned", "written_off"],
} as const;
