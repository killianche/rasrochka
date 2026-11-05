// Тексты: админка платформы — обзор, магазины, карточка магазина, аудит.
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
    action: {
      approve: "Подтвердить",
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
      counts: "Сотрудников · товаров · условий",
    },
    notSpecified: "не указан",
    noName: "Без имени",
    noOwner: "нет",
    /** « · причина: «…»» — после статуса магазина */
    statusReason: (reason: string) => ` · причина: «${reason}»`,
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
      "hardship.": "Отсрочки",
    } as Record<string, string>,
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
    hardshipOpen: "просит отсрочку",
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
} as const;
