// Понятия платформы — по одному ключу на кабинет, админку, приложения и API:
// роли, статусы магазина, разделы, действия журнала, слова рассрочки.
// «Переименовать „Наблюдатель“ везде» — одна строка в role.viewer.
import {
  isOrgAction,
  ORG_ACTIONS,
  type OrgAction,
  type OrgRole,
  type OrgStatus,
  PLATFORM_ACTIONS,
  type PlatformAction,
  type PlatformRole,
} from "@rasrochka/rules";
import { capitalize, count, list, plural } from "../format";
import { status } from "./status";

const role = {
  owner: "Владелец",
  manager: "Продавец",
  cashier: "Кассир",
  viewer: "Наблюдатель",
} as const satisfies Record<OrgRole, string>;

/** Кому: «владельцу», «продавцу». */
const roleDative = {
  owner: "владельцу",
  manager: "продавцу",
  cashier: "кассиру",
  viewer: "наблюдателю",
} as const satisfies Record<OrgRole, string>;

const platformRole = {
  superadmin: "Администратор платформы",
  moderator: "Модератор платформы",
  support: "Поддержка платформы",
  finance: "Финансы платформы",
} as const satisfies Record<PlatformRole, string>;

/** Что делает действие — для отказа «Менять товары могут владелец и продавец». */
const actionPhrase = {
  "products.view": "смотреть товары",
  "products.edit": "менять товары",
  "products.export": "выгружать товары",
  "products.import": "загружать товары файлом",
  "products.photoByPhone": "добавлять фото с телефона",
  "tariffs.view": "смотреть варианты рассрочки",
  "tariffs.manage": "менять варианты рассрочки",
  "persons.lookup": "искать людей по телефону",
  "clients.view": "смотреть клиентов",
  "clients.create": "добавлять клиентов",
  "clients.import": "переносить клиентов из тетради файлом",
  "clients.edit": "менять данные клиентов",
  "clients.passportReveal": "открывать паспорт клиента",
  "clients.documents": "видеть фото документов клиента",
  "clients.stop": "ставить и снимать «Не оформлять»",
  "clients.history": "запрашивать историю клиента",
  "clients.qrScan": "сканировать QR клиента",
  "today.view": "смотреть «Сегодня»",
  "contracts.view": "смотреть договоры",
  "reports.view": "смотреть отчёты",
  "contracts.documents": "открывать PDF договора с паспортом",
  "contracts.payoffCertificate": "выдавать справку «Долга нет»",
  "contracts.create": "оформлять договоры",
  "contracts.sign": "принимать подтверждение клиента",
  "contracts.cancel": "отменять договоры",
  "contracts.earlyPayoff": "принимать весь остаток досрочно",
  "contracts.discount": "давать скидку при досрочном погашении",
  "contracts.return": "оформлять возврат товара",
  "contracts.forgive": "прощать долг",
  "today.forecast": "видеть прогноз поступлений и возраст долга",
  "today.digest": "получать утреннюю сводку",
  "contracts.overrideOverdue": "оформлять договор клиенту с просрочкой",
  "contracts.overrideStop": "оформлять договор клиенту с «Не оформлять»",
  "contracts.markHardship": "отмечать просрочку «трудности» и «форс-мажор»",
  "contracts.markProcrastinator": "отмечать «злостную просрочку»",
  "contracts.remind": "напоминать клиенту со своего телефона",
  "payments.accept": "принимать платежи",
  "payments.reverse": "сторнировать платежи",
  "payments.reviewSimilar": "решать по похожим приёмам",
  "cash.view": "смотреть кассу за день",
  "cash.export": "выгружать кассу за месяц для бухгалтера",
  "staff.manage": "управлять сотрудниками",
  "org.reviewNote": "видеть причину решения по магазину",
  "org.contacts": "менять WhatsApp магазина",
  "org.showcase": "менять логотип магазина",
  "org.reminderSms": "включать SMS-напоминания покупателям",
  "org.onlinePay": "подключать онлайн-оплату",
  "requests.view": "смотреть заявки покупателей",
  "requests.handle": "менять статус заявок",
  "admin.view": "смотреть админку",
  "orgs.review": "принимать решения по магазинам",
  "showcase.moderate": "проверять товары и логотипы витрины",
  "holidays.manage": "менять праздники",
} as const satisfies Record<OrgAction | PlatformAction, string>;

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** «владелец и продавец», «администратор платформы и модератор платформы». */
function whoCan(action: OrgAction | PlatformAction): { names: string; many: boolean } {
  const names = isOrgAction(action)
    ? ORG_ACTIONS[action].map((r) => lower(role[r]))
    : PLATFORM_ACTIONS[action].map((r) => lower(platformRole[r]));
  return { names: list(names), many: names.length > 1 };
}

export const domain = {
  appName: "Рассрочка",
  role,
  roleDative,
  platformRole,
  /** Кому открыт раздел: «владельцу и продавцу». */
  rolesDative: (roles: readonly OrgRole[]) => list(roles.map((r) => roleDative[r])),
  /** Отказ по матрице прав: «Менять варианты рассрочки может только владелец». */
  deniedBy: (action: OrgAction | PlatformAction) => {
    const { names, many } = whoCan(action);
    return `${capitalize(actionPhrase[action])} ${many ? "могут" : "может только"} ${names}`;
  },
  actionPhrase,
  orgStatus: status.org satisfies Record<OrgStatus, string>,
  orgKind: {
    store: "Магазин",
    installment_company: "Рассрочечная компания",
  },
  /** Слова рассрочки. */
  installment: {
    price: "Цена товара",
    markup: "Наценка",
    term: "Срок",
    downPayment: "Первый взнос",
    monthly: "Платёж в месяц",
    /** Раздел и понятие (11.11.2026, владелец: «варианты», а не «условия»). */
    tariffs: "Варианты рассрочки",
    tariffsShort: "Варианты",
    setupTariffs: "Настроить варианты",
    /** «Их настраивает владелец магазина.» — из матрицы прав. */
    whoSetsTariffs: () => {
      const { names, many } = whoCan("tariffs.manage");
      return `Их ${many ? "настраивают" : "настраивает"} ${names} магазина.`;
    },
    payments: (n: number) => plural(n, "платёж", "платежа", "платежей"),
    months: (n: number) => count(n, "месяц", "месяца", "месяцев"),
    /** «Вариант «Стандарт»» */
    byTariff: (name: string) => `Вариант «${name}»`,
    /** Таблица «срок → платёж» под ценой. */
    byTermCaption: "Платёж по каждому сроку",
    monthlyShort: "В месяц",
    /**
     * Понятия договора — одни слова в калькуляторе, условиях, мастере, карточке,
     * PDF, приложении покупателя и подтверждении договора (разбор цикла 6, В-5).
     */
    markupTotal: "Наценка за весь срок",
    totalPrice: "Цена в рассрочку",
    remaining: "Остаток к оплате",
    /** «6 платежей — 5 по 6 650 ₽ и последний 6 389 ₽», «6 платежей по 8 000 ₽». */
    paymentsPhrase: (n: number, regular: string, last: string) =>
      n > 1 && regular !== last
        ? `${count(n, "платёж", "платежа", "платежей")} — ${n - 1} по ${regular} и последний ${last}`
        : `${count(n, "платёж", "платежа", "платежей")} по ${regular}`,
    /** Устаревшее короткое «Всего» — то же, что totalPrice. */
    total: "Цена в рассрочку",
    /** Вид графика (D-139). */
    scheduleKind: {
      monthly: "Каждый месяц",
      biweekly: "Раз в 2 недели",
      custom: "Свой график",
    },
    /** «5 платежей по графику — от 3 000 ₽ до 26 468 ₽» (свой график, D-139). */
    customPhrase: (n: number, min: string, max: string) =>
      min === max
        ? `${count(n, "платёж", "платежа", "платежей")} по ${min}`
        : `${count(n, "платёж", "платежа", "платежей")} по графику — от ${min} до ${max}`,
  },
  /** Состояния товара. */
  product: {
    archived: "В архиве",
    restore: "Вернуть из архива",
    inSale: "В продаже",
    cashOnly: "Только оплата сразу",
  },
  /** Загрузка товаров файлом. */
  importJob: {
    undone: "Загрузка отменена",
  },
  /** Статусы магазинов во множественном числе — фильтры и обзор админки. */
  orgStatusPlural: {
    active: "Работают",
    blocked: "Заблокированы",
  },
  /** Действия журнала аудита — словами. */
  auditAction: {
    "org.register": "Зарегистрировал магазин",
    "org.approve": "Подтвердил магазин",
    "org.reject": "Отклонил заявку",
    "org.block": "Заблокировал магазин",
    "org.restore": "Вернул магазин",
    "product.approve": "Показал товар на витрине",
    "product.reject": "Отклонил товар витрины",
    "org.logo_upload": "Загрузил логотип магазина на проверку",
    "org.logo_remove": "Убрал логотип магазина",
    "org.logo_approve": "Принял логотип магазина",
    "org.logo_reject": "Отклонил логотип магазина",
    "org.showcase_trusted": "Магазин проверен: новые товары видны сразу",
    "org.showcase_on": "Включил товары магазина на витрине",
    "org.showcase_off": "Выключил товары магазина на витрине",
    "admin.login": "Вошёл в админку",
    "admin.holiday_add": "Добавил праздник",
    "admin.holiday_remove": "Убрал праздник",
    "org.reminder_sms_on": "Включил SMS-напоминания покупателям",
    "org.online_pay_on": "Подключил онлайн-оплату ЮKassa",
    "org.online_pay_off": "Выключил онлайн-оплату",
    "org.reminder_sms_off": "Выключил SMS-напоминания покупателям",
    "person.lookup": "Искал человека по телефону",
    "person.lookup_denied": "Поиск человека — лимит исчерпан",
    "person.history_request": "Запросил историю клиента",
    "person.history_denied": "Запрос истории — лимит исчерпан",
    "person.history_approved": "Клиент подтвердил паспорт и дал доступ к истории",
    "person.history_refused": "Клиент отказал в истории",
    "person.history_view": "Смотрел историю клиента",
    "person.history_revoked": "Клиент закрыл доступ к истории",
    "person.history_reopened": "Клиент снова открыл доступ к истории",
    "person.qr_scanned": "Сканировал QR клиента",
    "person.passport_denied": "Клиент ответил, что паспорт не давал",
    "person.passport_self_answer": "Сотрудник магазина пытался ответить за клиента",
    "person.guarantor_confirmed": "Поручитель согласился в приложении",
    "person.guarantor_declined": "Поручитель отказался в приложении",
    "person.guarantor_self_answer": "Сотрудник магазина пытался ответить за поручителя",
    "client.create": "Добавил клиента",
    "client.link": "Добавил существующего человека в клиенты",
    "client.import": "Перенёс клиента из тетради",
    "contract.import": "Перенёс рассрочку из тетради",
    "import.start": "Начал перенос из тетради",
    "import.finish": "Закончил перенос из тетради",
    "client.update": "Изменил данные клиента",
    "client.passport_view": "Открыл паспорт клиента",
    "client.document_add": "Добавил фото документа клиента",
    "client.document_view": "Открыл фото документа клиента",
    "client.document_delete": "Убрал фото документа клиента",
    // Разбор цикла 8, угол 2 (П-4): коды, которые журнал показывал как есть.
    "client.identity_linked": "Покупатель привязан к номеру в приложении",
    "client.identity_verified": "Покупатель подтвердил личность в приложении",
    "client.identity_failed": "Покупатель ошибся в цифрах паспорта",
    "client.link_denied": "Добавить человека в клиенты — отказ",
    "client.passport_taken": "Паспорт уже есть у другого человека",
    "contract.pdf_data": "Открыл PDF договора",
    "contract.document_client": "Покупатель открыл PDF договора",
    "contract.delinquency": "Отметка просрочки",
    // Старые записи (D-097): реквизитов и заявлений покупателя больше нет.
    "org.payment_details": "Изменил реквизиты для оплаты",
    "hardship.granted": "Перенёс платежи по заявлению покупателя",
    "hardship.declined": "Закрыл заявление покупателя без переноса",
    "staff.invite": "Пригласил сотрудника",
    "staff.invite_revoke": "Отозвал приглашение",
    "staff.accept": "Сотрудник принял приглашение",
    "staff.decline": "Сотрудник отказался от приглашения",
    "staff.role": "Сменил роль сотрудника",
    "staff.disable": "Отключил сотрудника",
    "admin.org_view": "Открыл карточку магазина в админке",
    // Цикл 11, угол Б (Б-3): коды, которые журнал показывал как есть.
    "admin.person_search": "Искал человека в админке",
    "admin.person_view": "Открыл карточку человека в админке",
    "admin.second_step_failed": "Неверный код второго шага входа",
    "auth.refresh_grace": "Вход продлён повторно (ответ не дошёл)",
    "account.deleted": "Покупатель удалил аккаунт",
    "contract.document_issued": "Выпущен PDF договора",
    "client.stop_set": "Отметил клиента «Не оформлять»",
    "client.stop_clear": "Снял отметку «Не оформлять»",
    // Цикл 11, этап 3: выгрузка для бухгалтера и справка «Долга нет».
    "cash.export": "Выгрузил кассу за месяц",
    "contract.payoff_certificate": "Выдана справка «Долга нет»",
    "contract.payoff_certificate_client": "Покупатель скачал справку «Долга нет»",
    "contract.payoff_certificate_link": "Открыта справка «Долга нет»",
  } as Record<string, string>,
} as const;
