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
  },
} as const;
