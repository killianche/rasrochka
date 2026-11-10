// «Сотрудники» (E1.8, D-082): раздел владельца и экран приглашения. Названия
// ролей — t.domain.role (те же, что в меню и демо), что роль может — фразы
// t.domain.actionPhrase по матрице прав, сроки и лимиты — STAFF (rules).
import { DISPLAY_NAME, type OrgRole, STAFF } from "@rasrochka/rules";
import { count } from "../format";

/** Кем: «Вас пригласили продавцом». */
const roleInstrumental = {
  owner: "владельцем",
  manager: "продавцом",
  cashier: "кассиром",
  viewer: "наблюдателем",
} as const satisfies Record<OrgRole, string>;

export const staff = {
  title: "Сотрудники",
  lead: "Пригласите продавца или кассира по номеру телефона: он войдёт в кабинет по этому номеру и примет приглашение.",
  /** «+7 (928) •••-••-22» — средние цифры скрыты. */
  phoneMask: (phone: string) => {
    const m = /^\+7(\d{3})\d{3}\d{2}(\d{2})$/.exec(phone);
    return m ? `+7 (${m[1]}) •••-••-${m[2]}` : phone;
  },
  roleInstrumental,
  members: "В магазине",
  invites: "Ждут ответа",
  me: "Это вы",
  noName: "Без имени",
  since: (date: string) => `с ${date}`,
  status: { invited: "Приглашён", active: "Работает", disabled: "Доступ отключён" },
  invite: {
    title: "Пригласить по номеру",
    /** Кнопка над списком (цикл 13): форма — по нажатию, когда сотрудники уже есть. */
    open: "Пригласить сотрудника",
    phone: "Телефон сотрудника",
    name: "Имя",
    nameHint: `Так его увидят касса и журнал: «Тимур А.». До ${DISPLAY_NAME.max} знаков`,
    role: "Роль",
    submit: "Пригласить",
    sending: "Приглашаем",
    sent: (phone: string) =>
      `Приглашение отправлено на ${phone}. Оно действует ${count(STAFF.inviteTtlHours / 24, "день", "дня", "дней")}.`,
    again: (phone: string) => `${phone} уже ждал ответа — роль и срок приглашения обновлены.`,
    phoneRequired: "Введите номер телефона",
  },
  /** Что может роль — фразы из матрицы прав. */
  canTitle: "Может",
  until: (date: string) => `до ${date}`,
  revoke: "Отозвать",
  changeRole: "Роль",
  /** Пункт меню «⋯» строки сотрудника (цикл 15): роль меняется в листе снизу. */
  changeRoleAction: "Сменить роль",
  /** Заголовок листа: «Роль: Тимур А.». */
  roleSheetTitle: (name: string) => `Роль: ${name}`,
  roleSaved: "Роль изменена",
  ownerFixed: "Владельца меняет только поддержка платформы",
  disable: "Отключить доступ",
  disableTitle: (name: string) => `Отключить доступ: ${name}?`,
  disableText:
    "Сотрудник сразу перестанет видеть магазин — даже на уже открытом экране. Договоры и платежи, которые он оформил, останутся.",
  disableConfirm: "Отключить",
  disabled: "Доступ отключён",
  empty: "Пока в магазине только вы. Пригласите продавца или кассира.",
  /** Экран приглашённого. */
  invited: {
    title: "Вас пригласили",
    text: (org: string, role: OrgRole, who: string | null) =>
      `«${org}» приглашает вас ${roleInstrumental[role]}${who ? ` — пригласил(а) ${who}` : ""}.`,
    accept: "Принять",
    decline: "Отказаться",
    later: "Позже",
    accepting: "Принимаем",
  },
} as const;
