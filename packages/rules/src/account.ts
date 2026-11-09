// Удаление аккаунта покупателя (03 1.22, US-14, D-089; Apple 5.1.1(v), Google
// Play «account deletion»). Одно место для базы (app_rules → client_account_delete),
// API, приложения покупателя и сайта: что стирается сразу, что остаётся у
// магазина, можно ли удалить при открытом долге. Сроки хранения у магазина —
// умолчание до ответа юриста (разбор цикла 9, вопрос 9).

/** Что стирается сразу — коды; названия для человека — t.account.erased. */
export const ACCOUNT_ERASED = [
  "login", // номер и вход: учётная запись, все сессии
  "devices", // устройства и push-токены
  "notifications", // настройки уведомлений и избранное
  "hardshipMessages", // объяснения к просьбам об отсрочке
] as const;
export type AccountErased = (typeof ACCOUNT_ERASED)[number];

/** Что остаётся у магазина как его учёт (договор заключён с магазином). */
export const ACCOUNT_KEPT_BY_STORE = [
  "contracts", // договоры и графики
  "payments", // платежи, сторно, «я оплатил» со скриншотами
  "identity", // ФИО, паспорт и фото документов (E1.3б), телефон в карточке клиента магазина
] as const;
export type AccountKept = (typeof ACCOUNT_KEPT_BY_STORE)[number];

export const ACCOUNT_DELETION = {
  /** Долг — договор с магазином, а не учётная запись: удалить можно и при долге. */
  allowedWithDebt: true,
  /** Сотрудник магазина или платформы сначала уходит из магазина (вход общий). */
  blockIfStaff: true,
  /** Подтверждение — код на номер аккаунта (как вход). */
  codesPerDay: 5,
  erased: ACCOUNT_ERASED,
  keptByStore: ACCOUNT_KEPT_BY_STORE,
  /** Сколько лет магазин хранит договоры удалившего аккаунт — ждёт юриста (402-ФЗ, НК). */
  storeKeepYears: 5,
  /** Тем же номером можно войти снова: договоры вернутся после проверки паспорта (D-079). */
  sameNumberAgain: true,
} as const;
