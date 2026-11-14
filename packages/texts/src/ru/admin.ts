// Тексты: админка платформы — обзор, магазины, карточка магазина, аудит.
import { count } from "../format";
import { domain } from "./domain";
import { sections } from "./sections";

export const admin = {
  overview: {
    pending: "Заявки на проверке",
    /** «Самая давняя — с 4 ноября в 01:26» */
    oldestSince: (at: string) => `Самая давняя — с ${at}`,
    noPending: "Новых заявок нет",
    active: domain.orgStatusPlural.active,
    blocked: domain.orgStatusPlural.blocked,
    rejected: "Заявки отклонены",
    // Цикл 11, угол Б: обзор «всё ли в порядке за 5 минут» — как Stripe Home.
    decisions: "Ждёт решения",
    decisionsNone: "Решений сейчас не ждёт ничего",
    /** «Заявки магазинов · 2» */
    pendingRow: (n: number) => `Заявки магазинов · ${n}`,
    /** Герой обзора (редизайн 10.11.2026, §5.2): число заявок крупно и одна кнопка. */
    pendingHero: "Заявки магазинов",
    review: "Разобрать",
    disputes: (n: number) => `«Это не я» · ${n}`,
    disputesHint: "Покупатель сказал, что договор оформлен не им или не на тех условиях",
    /** «Электроника Назрань · А-000012 · 5 ноября в 10:12» */
    disputeRow: (store: string, number: string, at: string) => `${store} · ${number} · ${at}`,
    numbers: "Главные цифры",
    numbersHint: (weeks: number) =>
      `По неделям, последняя — сегодня и шесть дней до него; график — ${count(weeks, "неделя", "недели", "недель")}`,
    newOrgs: "Новые магазины за неделю",
    activeNow: (n: number) => `работают сейчас: ${n}`,
    contracts: "Действующие договоры",
    received: "Пришло за неделю",
    onTime: "Платят вовремя",
    /** «87 %» — доля наступивших платежей, оплаченных вовремя. */
    share: (share: number) => `${share} %`,
    shareNone: "—",
    onTimeNote: (due: number) =>
      due === 0
        ? "на этой неделе сроков не было"
        : `из ${count(due, "наступившего платежа", "наступивших платежей", "наступивших платежей")}`,
    statuses: "Магазины по статусам",
    broken: (days: number) => `Что сломалось за ${count(days, "день", "дня", "дней")}`,
    brokenNone: "Ничего не сломалось",
    adminStepFailed: "Неверный код второго шага входа",
    notificationsFailed: "Не отправились уведомления",
    notificationsNone: "Уведомлений ещё не отправляли",
    codesLocked: "Коды входа заблокированы после ошибок",
    /** «неделей раньше — 80 %» */
    onTimePrev: (share: string) => `неделей раньше — ${share}`,
  },
  orgs: {
    filterLegend: "Какие магазины",
    filter: {
      pending: "Заявки",
      active: domain.orgStatusPlural.active,
      blocked: domain.orgStatusPlural.blocked,
      rejected: "Отклонены",
    },
    searchLabel: "Найти магазин",
    searchPlaceholder: "Название или ИНН",
    notFoundText: "Проверьте название или ИНН.",
    emptyPendingText: "Новые магазины появятся здесь, как только зарегистрируются.",
    emptyFilterText: "Магазинов с таким статусом нет.",
    emptyPendingTitle: sections["admin-orgs"].empty.title,
    emptyTitle: "Магазинов нет",
    owner: domain.role.owner,
    /** «ИНН 0601012345» */
    inn: (inn: string) => `ИНН ${inn}`,
    /** «с 4 ноября 2026 г.» */
    since: (date: string) => `с ${date}`,
  },
  org: {
    /** Флаг витрины магазина (D-130). */
    showcase: {
      title: "Витрина",
      on: "Товары видны покупателям",
      off: "Товары скрыты площадкой",
      trusted: "проверенный: новые товары видны сразу",
      notTrusted: "новые товары — после проверки",
      turnOff: "Скрыть товары с витрины",
      turnOn: "Показать товары на витрине",
    },
    action: {
      // Кнопка говорит, что будет (цикл 11, А-12).
      approve: "Подтвердить магазин",
      reject: "Отклонить",
      block: "Заблокировать",
      restore: "Вернуть",
    },
    reject: {
      title: "Отклонить заявку",
      hint: "Например: «ИНН не совпадает с названием» или «не дозвонились до владельца»",
    },
    block: {
      title: "Заблокировать магазин",
      hint: "Сотрудники сразу потеряют доступ к кабинету; клиенты сохранят доступ к своим договорам",
    },
    facts: {
      kind: "Тип",
      owner: domain.role.owner,
      submitted: "Заявка подана",
      counts: "Сотрудников · товаров · вариантов",
    },
    notSpecified: "не указан",
    noName: "Без имени",
    noOwner: "нет",
    /** « · причина: «…»» — после статуса магазина */
    reason: (reason: string) => `Причина: «${reason}»`,
    decision: "Решение",
    reviewersOnly: "Решения по магазинам принимают администратор и модератор платформы.",
    callFirst: "Перед решением позвоните владельцу и сверьте ИНН и адрес.",
    innMatches: "Тот же ИНН у другого магазина:",
    innMatchesTail: ". Возможно, это повторная заявка после блокировки или отказа.",
    history: "История",
    fullJournal: "Весь журнал магазина",
    /** Сотрудники магазина в карточке (разбор цикла 8, П-1). */
    staffTitle: "Сотрудники",
    staffLead:
      "Договоры видят все роли. Не видит — проверьте, что доступ не отключён, приглашение принято и вход был в этот магазин.",
    lastLogin: (at: string) => `входил ${at}`,
    neverLoggedIn: "ещё не входил",
    invited: (at: string) => `приглашён ${at}, не принял`,
    reasonLabel: "Причина — её увидит владелец магазина",
    reasonRequired: "Напишите причину",
  },
  audit: {
    lead: "Кто, что и когда сделал. Журнал только для чтения: записи не меняются и не удаляются.",
    /** «Магазин: Ромашка» */
    orgFilter: (name: string | undefined) => `Магазин: ${name ?? "выбранный"}`,
    allOrgs: "Все магазины",
    emptyTitle: "Записей нет",
    emptyText: "Здесь появятся действия сотрудников и администраторов.",
    platform: " · платформа",
    showMore: "Показать ещё",
    /** Фильтр по виду действия (разбор цикла 8, П-6): начало кода действия. */
    kindLabel: "Что искать",
    kinds: {
      all: "Всё",
      "admin.": "Просмотры админки",
      "org.": "Магазины",
      "staff.": "Сотрудники",
      "client.": "Клиенты и входы",
      "contract.": "Договоры",
    } as Record<string, string>,
    /** Подряд одинаковые события одного человека — одной строкой (цикл 11, Б-4). */
    times: (n: number) => count(n, "раз", "раза", "раз"),
    /** «5 ноября в 09:01 — 5 ноября в 10:12» */
    span: (from: string, to: string) => `${from} — ${to}`,
    expand: (n: number) => `Показать все ${n}`,
  },
  /** «Люди» (03 1.20, разбор цикла 8): поиск по номеру или ФИО, карточка человека. */
  people: {
    title: "Люди",
    lead: "Найти человека по номеру или ФИО. Каждый поиск и просмотр пишется в аудит.",
    search: "Номер или ФИО",
    searchPlaceholder: "+7 938 000-01-02 или Евлоева",
    tooShort: "Напишите хотя бы 2 знака",
    emptyTitle: "Никого не нашли",
    emptyText: "Проверьте номер или напишите фамилию иначе: Ӏ, I и 1 — одно и то же.",
    startTitle: "Кого ищем?",
    startText: "Звонок «мне пришёл договор, это не я» или «не пришло SMS» — начните с номера.",
    row: (stores: number, contracts: number) => `магазинов: ${stores} · договоров: ${contracts}`,
    born: (year: number) => `${year} г. р.`,
    notFound: "Такого человека нет",
    back: "Люди",
    phones: "Номера",
    app: "Приложение покупателя",
    hasApp: "входил в приложение",
    noApp: "в приложение не входил",
    stores: "Клиент магазинов",
    noStores: "Ни в одном магазине",
    contracts: "Договоры",
    readOnly: "Только чтение: админка не меняет договоры и деньги.",
    noContracts: "Договоров нет",
    disputed: "ответил «Это не я»",
    notConfirmed: "ждёт подтверждения",
    logins: "Входы",
    noLogins: "Входов нет",
    loginRevoked: "завершён",
    loginVerified: "личность подтверждена",
    codes: "Коды подтверждения",
    codesLead: "Сами коды не хранятся — только когда, зачем и чем кончилось.",
    noCodes: "Кодов не было",
    purpose: {
      login: "вход",
      contract_confirm: "подтверждение договора",
      lookup: "поиск по номеру",
      guarantor_confirm: "поручитель",
    } as Record<string, string>,
    codeState: {
      used: "введён",
      locked: "5 неверных попыток",
      expired: "истёк, не введён",
      waiting: "ждёт ввода",
    },
    attempts: (n: number) => `попыток: ${n}`,
    appName: { client: "приложение", business: "кабинет", admin: "админка" } as Record<
      string,
      string
    >,
  },
  /** Проверка витрины (E3.3, D-129): товары и логотипы магазинов. */
  moderation: {
    logos: "Логотипы",
    products: "Товары",
    /** «12 на проверке» */
    productsTotal: (n: number) => `${count(n, "товар", "товара", "товаров")} на проверке`,
    shownBadge: "Уже виден покупателям",
    hiddenBadge: "Скрыт до проверки",
    trustedStore: "Проверенный магазин",
    previousReason: (reason: string) => `Прошлый отказ: «${reason}»`,
    currentLogo: "Сейчас",
    newLogo: "Новый",
    noLogo: "Не было",
    approve: "Показать",
    approveLogo: "Принять логотип",
    reject: "Отклонить",
    rejectProduct: {
      title: "Отклонить товар",
      hint: "Магазин увидит причину. Например: «на фото человек» или «запрещённый товар»",
    },
    rejectLogo: {
      title: "Отклонить логотип",
      hint: "Владелец увидит причину. Например: «на логотипе фото человека»",
    },
    readOnly: "Решать могут superadmin и moderator",
    emptyTitle: "Проверять нечего",
    emptyText: "Здесь появятся новые и изменённые товары и логотипы магазинов.",
    photosLabel: (title: string) => `Фото товара «${title}»`,
  },
  /**
   * Журнал отправок (06 §5, E1.7, D-134): только код, канал, итог, магазин и
   * время — без текстов и номеров.
   */
  notifications: {
    lead: "Push и SMS платформы: что, когда и чем кончилось. Тексты и номера здесь не хранятся.",
    tabs: { journal: "Отправки", sms: "SMS по магазинам", holidays: "Праздники" },
    channelLabel: "Канал",
    channels: { all: "Все", push: "Push", sms: "SMS" } as Record<string, string>,
    statusLabel: "Итог",
    statuses: {
      all: "Все",
      queued: "Ждёт",
      sent: "Отправлено",
      delivered: "Доставлено",
      read: "Прочитано",
      failed: "Не ушло",
      cancelled: "Снято",
    } as Record<string, string>,
    codes: {
      "application.new": "Новая заявка",
      "payment.reminder_before": "За 3 дня до платежа",
      "payment.due_today": "День платежа",
      "overdue.d1": "Просрочка 1 день",
      "overdue.d3": "Просрочка 3 дня",
      "overdue.d7": "Просрочка 7 дней",
      "overdue.d14": "Просрочка 14 дней",
      "overdue.d30": "Просрочка 30 дней",
      "digest.daily": "Утренняя сводка магазину",
      "guarantor.overdue": "Поручителю о просрочке",
      "payment.receipt": "Чек об оплате",
      "payment.reversed": "Сторно платежа",
      "contract.early_payoff": "Досрочное погашение",
      "contract.restructure": "Новый график",
      "contract.return_full": "Возврат товара",
      "contract.return_partial": "Частичный возврат",
      "contract.forgive": "Списание магазином",
    } as Record<string, string>,
    /** Другие сообщения об изменении рассрочки (contract.*). */
    codeContract: "Изменение рассрочки",
    /** Почему снято или не ушло (notifications.error). */
    errors: {
      no_device: "нет телефона с приложением",
      no_provider: "нет ключа push",
      no_sms: "нет SMS-провайдера",
      stale: "день прошёл",
      muted: "получатель выключил",
      no_right: "нет права",
      handled: "уже разобрано",
      paid: "уже оплачено",
      closed: "рассрочка закрыта",
      paused: "пауза по просрочке",
      sms_off: "магазин выключил SMS",
      holiday: "праздник",
      empty: "нечего сообщить",
      attempts: "попытки кончились",
      unknown_code: "неизвестный код",
      provider: "ответ провайдера",
    } as Record<string, string>,
    orgFilter: (name: string | undefined) => `Магазин: ${name ?? "выбранный"}`,
    allOrgs: "Все магазины",
    attempts: (n: number) => count(n, "попытка", "попытки", "попыток"),
    showMore: "Показать ещё",
    emptyTitle: "Отправок нет",
    emptyText: "Здесь появятся push и SMS: напоминания покупателям, сводки магазинам, заявки.",
    smsMonth: "Месяц",
    smsTotal: (n: number) => `Всего ${count(n, "SMS", "SMS", "SMS")}`,
    smsSent: (n: number) => `${count(n, "SMS", "SMS", "SMS")}`,
    smsFailed: (n: number) => `не ушло ${n}`,
    smsEmpty: "SMS не было",
    smsEmptyText: "За этот месяц ни один магазин не платил за SMS: напоминания ушли push.",
  },
  /** Праздники — дни без напоминаний о просрочке (06 §4.3). */
  holidays: {
    lead: "В эти дни покупателям не напоминаем о просрочке и не пишем поручителям. День платежа напоминаем всё равно.",
    day: "Дата",
    name: "Название",
    add: "Добавить",
    remove: "Убрать",
    removeLabel: (name: string, day: string) => `Убрать праздник «${name}», ${day}`,
    readOnly: "Менять праздники могут superadmin и moderator",
    notFound: "Такого праздника нет",
    emptyTitle: "Праздников нет",
    emptyText: "Добавьте Ураза-байрам, Курбан-байрам и государственные праздники.",
  },
} as const;
