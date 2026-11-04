// Лимиты и сроки платформы. Тексты интерфейса берут числа отсюда параметром,
// поэтому «код живёт 5 минут» не разойдётся с правилом на сервере. Что из
// этого проверяет база, уходит в неё через sqlRules().

/** Вход по коду (docs/10 §6, §7). */
export const OTP = {
  /** Цифр в коде SMS. */
  digits: 6,
  /** Сколько живёт код, секунд. */
  ttlSec: 300,
  /** Неверных вводов одного кода. */
  maxAttempts: 5,
  /** Через сколько можно запросить новый код, секунд. */
  resendSec: 60,
} as const;

/** Второй шаг входа админа — код TOTP (D-071). */
export const ADMIN_STEP = {
  digits: 6,
  /** Неверных кодов за окно — сессия отзывается. */
  maxFails: 5,
  windowMin: 15,
  /** Неверных кодов за сутки на номер — вход закрыт до выпуска нового кода. */
  maxFailsDay: 20,
  /** Сколько действует пройденный второй шаг, часов. */
  ttlHours: 12,
} as const;

/** Поиск человека по телефону (D-072): за московские сутки. */
export const PERSON_LOOKUP = {
  perOrgDay: { active: 50, pending: 20 },
  perUserDay: 50,
} as const;

/**
 * Регистрация магазина (D-070). Здесь же — три вопроса владельцу из отчёта
 * 04.11: каждый меняется одной строкой.
 */
export const REGISTRATION = {
  /** Заявок на проверке у одного человека одновременно. */
  maxPendingPerUser: 3,
  /** Считать ли отклонённые заявки в этом лимите. */
  countRejectedInLimit: false,
  /** Может ли владелец заблокированного магазина подать новую заявку. */
  blockedOwnerMayApply: true,
  /** Можно ли подать заявку с ИНН заблокированного магазина. */
  blockedInnMayApply: true,
} as const;

/** Товары и фото. */
export const PRODUCTS = {
  titleMax: 200,
  skuMax: 40,
  descriptionMax: 5000,
  /** Цены пачкой: вниз — не больше чем на 90 %, вверх — не больше чем на 1000 % (bp). */
  bulkDownMaxBp: 9_000,
  bulkUpMaxBp: 100_000,
  photosPerProduct: 10,
  /** «Снять телефоном»: ссылка живёт минут и принимает снимков (D-059). */
  photoLinkLifetimeMin: 15,
  photoLinkUploads: 10,
  /** Отменить загрузку Excel можно в течение часов. */
  importUndoHours: 24,
} as const;

/** Клиенты магазина (E1.3, D-074). */
export const CLIENTS = {
  /** Новых людей за московские сутки на магазин: работает / на проверке. */
  createPerOrgDay: { active: 100, pending: 20 },
  /** Неудачных «добавить по паспорту» за сутки на магазин — защита от перебора. */
  linkFailsPerOrgDay: 10,
  nameMax: 60,
  noteMax: 1000,
  addressMax: 300,
  /** Сколько клиентов в одной странице списка. */
  pageSize: 50,
} as const;

export const TARIFFS = {
  /** Условий рассрочки у магазина. */
  maxPerOrg: 50,
} as const;

/** Проверка магазина в админке. */
export const REVIEW = {
  reasonMax: 500,
} as const;

/** Деньги: целые копейки (CLAUDE.md). Цена до 1 млрд ₽. */
export const MONEY = {
  /** Цена товара — от 1 ₽. */
  minKop: 100,
  maxKop: 100_000_000_000,
} as const;
