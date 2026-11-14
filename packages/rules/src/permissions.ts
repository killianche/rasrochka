// Матрица «действие → роли» — одна на сервер, базу и интерфейс (как политики
// GitLab или CASL). Сервер: маршрут объявляет действие (config.action), общий
// хук проверяет роль по этой таблице; маршрут /v1/org или /v1/admin без
// действия не запустится (apps/api/src/http/permissions.ts). Веб прячет кнопки
// и разделы через can() отсюда же. База берёт те же списки из app_rule()
// (её записывает runMigrations из sqlRules()).
//
// «Пусть продавец тоже правит условия» — добавить "manager" в tariffs.manage.
import type { OrgCapability } from "./org-status";
import type { OrgRole, PlatformRole } from "./roles";
import { ORG_ROLES, PLATFORM_ROLES } from "./roles";

const EVERY = ORG_ROLES;
const EDITORS = ["owner", "manager"] as const satisfies readonly OrgRole[];
const OWNER = ["owner"] as const satisfies readonly OrgRole[];
const TILL = ["owner", "manager", "cashier"] as const satisfies readonly OrgRole[];

/** Действия сотрудника в кабинете магазина. */
export const ORG_ACTIONS = {
  /** Смотреть товары, их фото и скачать образец файла. */
  "products.view": EVERY,
  /** Заводить, менять, прятать товары и их фото; менять цены пачкой. */
  "products.edit": EDITORS,
  /** Выгрузить товары в Excel и найти товары по артикулам. */
  "products.export": EDITORS,
  /** Загрузить товары файлом Excel и отменить загрузку. */
  "products.import": OWNER,
  /** Снять фото телефоном по QR-ссылке. */
  "products.photoByPhone": EDITORS,
  /** Смотреть условия рассрочки и считать платёж (калькулятор). */
  "tariffs.view": EVERY,
  /** Заводить и менять условия рассрочки. */
  "tariffs.manage": OWNER,
  /** Искать человека на платформе по телефону (D-072). */
  "persons.lookup": EDITORS,
  /** Смотреть клиентов магазина и их карточки. */
  "clients.view": EVERY,
  /** Заводить клиента и добавлять существующего человека (D-074). */
  "clients.create": EDITORS,
  /** Загрузить клиентов и рассрочки файлом Excel (E2.5, D-121). */
  "clients.import": OWNER,
  /** Менять заметки и данные клиента, которые ввёл магазин. */
  "clients.edit": EDITORS,
  /** Открыть паспорт клиента полностью (запись в журнал, D-074). */
  "clients.passportReveal": EDITORS,
  /**
   * Фото документов клиента (E1.3б, D-049): видеть размытые превью — те же роли,
   * что открывают паспорт. Добавить и убрать снимок — clients.edit, открыть
   * целиком — clients.passportReveal (с записью в журнал).
   */
  "clients.documents": EDITORS,
  /** Поставить и снять «Не оформлять» — с причиной, в журнал (D-091): решение владельца. */
  "clients.stop": OWNER,
  /** Запросить историю клиента на платформе и смотреть сводку — с его согласия (E2.1, D-116). */
  "clients.history": EDITORS,
  /**
   * Сканировать QR клиента в кабинете (E2.8, D-123): найти своего клиента у
   * кассы. Скан не открывает истории и чужих сведений — только карточку.
   */
  "clients.qrScan": TILL,
  /** Смотреть договоры, их график, журнал и PDF. */
  "contracts.view": EVERY,
  /** Справка «Долга нет» по закрытому договору (цикл 11): в ней нет паспорта — всем, кто видит договор. */
  "contracts.payoffCertificate": EVERY,
  /**
   * Открыть PDF договора и фото подписи: в них паспорт клиента, поэтому — тем,
   * кто может видеть паспорт (как clients.passportReveal); выдача — в аудит (ревью E1.4а, п. 3).
   */
  "contracts.documents": EDITORS,
  /** Оформить договор: черновик, товары, условия, поручители, отправить на подтверждение (03 §2). */
  "contracts.create": EDITORS,
  /** Принять подтверждение клиента: звонок или подписанная бумага (E1.4, D-075). */
  "contracts.sign": EDITORS,
  /** Отменить договор: черновик или 24 ч без платежей; продавец — только свой (03 §2). */
  "contracts.cancel": EDITORS,
  /** Принять весь остаток досрочно (E1.9, D-083): это платёж — тем, кто принимает деньги. */
  "contracts.earlyPayoff": TILL,
  /** Скидка магазина при досрочке (ибра, HAL-51): решение в моменте — владелец. */
  "contracts.discount": OWNER,
  /** Возврат товара: весь (расторжение) или уменьшение цены (арш, HAL-80/81). */
  "contracts.return": OWNER,
  /** Простить часть долга или весь остаток (садака; в рейтинг — «прощено магазином»). */
  "contracts.forgive": OWNER,
  /** Отметить просрочку «трудности» или «форс-мажор» и снять её — с причиной (04 §12.3). */
  "contracts.markHardship": EDITORS,
  /** Отметить «злостную просрочку» и снять её (D-047): негатив — решение владельца. */
  "contracts.markProcrastinator": OWNER,
  /** Оформить клиенту с просрочкой в этом магазине новый договор (HAL-61) — с причиной. */
  "contracts.overrideOverdue": OWNER,
  /** Оформить договор клиенту с отметкой «Не оформлять» — с причиной (D-091). */
  "contracts.overrideStop": OWNER,
  /** «Напомнить со своего телефона» (E1.11, D-048): кто работает с деньгами и клиентами. */
  "contracts.remind": TILL,
  /** Принять деньги: первый взнос и платежи по графику (03 §2, D-076). */
  "payments.accept": TILL,
  /**
   * Сторно платежа с причиной. Кто какой платёж и до какого дня — PAYMENTS.reverse
   * (payments.ts): владелец — любой, продавец и кассир — свой и в тот же день.
   */
  "payments.reverse": TILL,
  /**
   * «Проверьте: два приёма» (D-092, цикл 13): решить по похожему приёму («Это
   * разные платежи» с причиной) и по приёму без сети, который сервер не принял
   * («Разобрался»). Сторно второго — обычное payments.reverse.
   */
  "payments.reviewSimilar": OWNER,
  /** Касса за день; всех сотрудников — CASH.allStaffRoles, остальным — своя строка. */
  "cash.view": EVERY,
  /**
   * «Выгрузить за месяц» для бухгалтера (цикл 11): все платежи, сторно и
   * списания магазина — тем, кто видит кассу всех (CASH.allStaffRoles).
   */
  "cash.export": ["owner", "viewer"],
  /** «Сегодня»: ждём, просрочка, итог дня. */
  "today.view": EVERY,
  /** Прогноз поступлений и возраст долга (E1.9б): кассиру деньги магазина целиком не нужны. */
  "today.forecast": ["owner", "manager", "viewer"],
  /**
   * Утренняя сводка push (06 §3 digest.daily, E1.7, D-134): сколько ждём и сколько
   * просрочено — тем, кто работает с должниками.
   */
  "today.digest": EDITORS,
  /** Разделы, которых ещё нет: видимость в меню. */
  /** Отчёты (11.11.2026): портфель и работа сотрудников — не кассиру, как прогноз. */
  "reports.view": ["owner", "manager", "viewer"],
  "staff.manage": OWNER,
  /** Видеть причину решения админки по магазину (отказ, блокировка). */
  "org.reviewNote": OWNER,
  /** WhatsApp магазина для покупателей (11.11.2026, D-101): кнопка рядом со звонком. */
  "org.contacts": OWNER,
  /** Витрина магазина в приложении покупателей (E3.1, D-128): логотип. */
  "org.showcase": OWNER,
  /** SMS-напоминания покупателям за счёт магазина (06 §6, E1.7, D-134): включить и выключить. */
  "org.reminderSms": OWNER,
  /** Онлайн-оплата через ЮKassa магазина (D-135): подключить, выключить, попытки. */
  "org.onlinePay": OWNER,
  /** Заявки покупателей с витрины (D-105, D-107): список с телефонами. */
  "requests.view": EVERY,
  /** Статус заявки «связались / оформили / отказ» (D-124) — кто звонит покупателям. */
  "requests.handle": TILL,
} as const satisfies Record<string, readonly OrgRole[]>;

export type OrgAction = keyof typeof ORG_ACTIONS;

/**
 * Что действие требует от статуса магазина (org-status.ts): смотреть можно
 * в режиме «только чтение», менять — нет. Сервер держит то же в RLS
 * (app_org_open / app_org_writable) и в функциях базы.
 */
export const ORG_ACTION_NEEDS = {
  "products.view": "read",
  "products.edit": "write",
  "products.export": "read",
  "products.import": "write",
  "products.photoByPhone": "photoByPhone",
  "tariffs.view": "read",
  "tariffs.manage": "write",
  "persons.lookup": "lookup",
  "clients.view": "read",
  "clients.create": "lookup",
  "clients.import": "write",
  "clients.edit": "write",
  "clients.passportReveal": "passportReveal",
  "clients.documents": "read",
  "clients.stop": "write",
  "clients.history": "history",
  "clients.qrScan": "read",
  "contracts.view": "read",
  "contracts.documents": "read",
  "contracts.payoffCertificate": "read",
  "contracts.create": "write",
  "contracts.sign": "write",
  "contracts.cancel": "write",
  "contracts.overrideOverdue": "write",
  "contracts.overrideStop": "write",
  "contracts.markHardship": "write",
  "contracts.markProcrastinator": "write",
  // Досрочка — приём денег: приостановленный магазин принимает, как платёж.
  "contracts.earlyPayoff": "paymentsRecord",
  "contracts.discount": "write",
  "contracts.return": "write",
  "contracts.forgive": "write",
  "contracts.remind": "paymentsRecord",
  "payments.accept": "paymentsRecord",
  // Сторно увеличивает долг клиента — только магазину, который может менять
  // данные: приостановленный принимает платежи, но не сторнирует (ревью E1.5а, п. 9).
  "payments.reverse": "write",
  "payments.reviewSimilar": "write",
  "cash.view": "read",
  "cash.export": "read",
  "today.view": "read",
  "today.forecast": "read",
  "today.digest": "read",
  "reports.view": "read",
  "staff.manage": "write",
  "org.reviewNote": "read",
  "org.contacts": "write",
  "org.showcase": "write",
  // За SMS платит магазин: выключить может и приостановленный — он ещё
  // принимает платежи и получает напоминания покупателям (ревью D-134, п. 7).
  "org.reminderSms": "paymentsRecord",
  // Онлайн-оплата — приём денег: приостановленный магазин принимает, как кассу (D-076).
  "org.onlinePay": "paymentsRecord",
  "requests.view": "read",
  "requests.handle": "write",
} as const satisfies Record<OrgAction, OrgCapability>;

/** Действия в админке платформы (после второго шага, D-071). */
export const PLATFORM_ACTIONS = {
  /** Смотреть обзор, магазины, карточки и журнал аудита. */
  "admin.view": PLATFORM_ROLES,
  /** Подтвердить, отклонить, заблокировать, вернуть магазин. */
  "orgs.review": ["superadmin", "moderator"],
  /** Проверка витрины: товары и логотипы магазинов (E3.3, D-129). */
  "showcase.moderate": ["superadmin", "moderator"],
  /** Праздники — дни без напоминаний о просрочке (06 §4.3, E1.7, D-134). */
  "holidays.manage": ["superadmin", "moderator"],
} as const satisfies Record<string, readonly PlatformRole[]>;

export type PlatformAction = keyof typeof PLATFORM_ACTIONS;
export type Action = OrgAction | PlatformAction;

export function isOrgAction(action: Action): action is OrgAction {
  return action in ORG_ACTIONS;
}

/** Роли, которым разрешено действие. */
export function rolesFor(action: OrgAction): readonly OrgRole[];
export function rolesFor(action: PlatformAction): readonly PlatformRole[];
export function rolesFor(action: Action): readonly (OrgRole | PlatformRole)[] {
  return isOrgAction(action) ? ORG_ACTIONS[action] : PLATFORM_ACTIONS[action];
}

/** Может ли роль сотрудника выполнить действие магазина. */
export function canOrg(role: OrgRole | null | undefined, action: OrgAction): boolean {
  return role != null && (ORG_ACTIONS[action] as readonly OrgRole[]).includes(role);
}

/** Может ли роль платформы выполнить действие админки. */
export function canPlatform(
  role: PlatformRole | null | undefined,
  action: PlatformAction,
): boolean {
  return role != null && (PLATFORM_ACTIONS[action] as readonly PlatformRole[]).includes(role);
}
