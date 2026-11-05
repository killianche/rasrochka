// Клиенты магазина (E1.3, D-074): список, добавление, карточка.
import { CLIENTS, PERSON_LOOKUP } from "@rasrochka/rules";
import { count } from "../format";
import { common } from "./common";
import { domain } from "./domain";

export const clients = {
  /** Паспорт маской: «•••• ••3456». */
  passportMask: (tail: string) => `•••• ••${tail}`,
  add: "Добавить клиента",
  list: {
    searchLabel: "Найти клиента",
    searchPlaceholder: "ФИО или телефон",
    total: (n: number) => count(n, "клиент", "клиента", "клиентов"),
    more: "Показать ещё",
    noPassport: "паспорта нет",
    notFoundText: "Проверьте написание или ищите по последним цифрам телефона.",
  },
  find: {
    title: "Новый клиент",
    lead: "Сначала найдём по номеру: вдруг человек уже есть у вас или на платформе.",
    phoneLabel: "Телефон клиента",
    submit: "Найти",
    searching: "Ищем",
    leftToday: (n: number) => `Поисков на сегодня осталось: ${n}`,
    /** Предел своего магазина (М-5): работающий или на проверке — свой, не оба. */
    limitHint: (pending: boolean) =>
      pending
        ? `Пока магазин на проверке, поисков — не больше ${PERSON_LOOKUP.perOrgDay.pending} в день.`
        : `Поисков — не больше ${PERSON_LOOKUP.perOrgDay.active} в день.`,
    changePhone: "Другой номер",
  },
  own: {
    title: (name: string) => `${name} — уже ваш клиент`,
    open: "Открыть карточку",
  },
  existing: {
    title: (name: string) => `${name} уже есть на платформе`,
    lead: "Чтобы добавить его в ваши клиенты, впишите фамилию, серию и номер паспорта. Так мы убедимся, что документ у вас в руках: по одному номеру телефона чужого человека добавить нельзя.",
    lastName: "Фамилия по паспорту",
    submit: "Добавить",
    submitting: "Проверяем паспорт",
  },
  form: {
    title: "Данные клиента",
    lead: "Обязательно — фамилия, имя и телефон. Паспорт можно вписать сейчас или при оформлении договора.",
    lastName: "Фамилия",
    firstName: "Имя",
    middleName: "Отчество",
    birthDate: "Дата рождения",
    address: "Адрес регистрации",
    note: "Заметка магазина",
    noteHint: "Видят только сотрудники вашего магазина.",
    submit: "Сохранить клиента",
    submitting: "Сохраняем",
    required: "Заполните поле",
    tooLong: (n: number) => `Не длиннее ${n} символов`,
    badDate: "Дата в виде ДД.ММ.ГГГГ, не позже сегодняшней",
  },
  passport: {
    legend: "Паспорт",
    series: "Серия",
    number: "Номер",
    issuedBy: "Кем выдан",
    issuedAt: "Дата выдачи",
    divisionCode: "Код подразделения",
    seriesInvalid: "Серия — 4 цифры",
    numberInvalid: "Номер — 6 цифр",
    divisionInvalid: "Код подразделения — 6 цифр, например 060-001",
    bothNeeded: "Впишите и серию, и номер",
    privacy:
      "Паспорт хранится зашифрованным. В карточке — только последние цифры номера; целиком его открывают кнопкой, и каждый просмотр записывается в журнал.",
    otherStore: "Паспорт вписал другой магазин — целиком его видит только он",
    pendingStore: "Паспорт целиком откроется, когда магазин пройдёт проверку",
    show: "Показать паспорт",
    hide: "Скрыть",
    showing: "Открываем",
    logged: "Просмотр записан в журнал аудита.",
    none: "Паспорт не вписан",
  },
  card: {
    phone: common.fields.phone,
    birthDate: "Дата рождения",
    address: "Адрес",
    addressOther: "Адрес вписал другой магазин — вам он не виден",
    passport: "Паспорт",
    since: (date: string) => `Клиент с ${date}`,
    note: "Заметка",
    noteEmpty: "Заметок нет",
    noteSave: "Сохранить заметку",
    noteSaved: "Заметка сохранена",
    noteHint: () => `Видят только сотрудники вашего магазина. До ${CLIENTS.noteMax} символов.`,
    contracts: "Договоры",
    contractsEmpty: "Договоров с этим клиентом пока нет.",
    notFound: "Такого клиента у магазина нет",
    notFoundText: "Возможно, ссылка устарела. Найдите клиента в списке.",
    toList: "К клиентам",
  },
  /** «Добавлять клиентов могут владелец и продавец.» — из матрицы прав. */
  noAccessCreate: () => `${domain.deniedBy("clients.create")}.`,
} as const;
