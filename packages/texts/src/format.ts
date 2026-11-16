// Числа, склонения, списки, телефоны и даты — для текстов каталога и экранов.
// Склонение по правилу русского языка (CLDR: one / few / many) написано здесь,
// а не через Intl.PluralRules: в Hermes (телефоны) его поддержка не
// гарантирована. Совпадение с Intl.PluralRules("ru") проверяет тест.

import { BUSINESS_TIME } from "@rasrochka/rules";

/** Форма слова после целого числа: plural(5, "товар", "товара", "товаров") → «товаров». */
export function plural(n: number | bigint, one: string, few: string, many: string): string {
  const abs = typeof n === "bigint" ? (n < 0n ? -n : n) : BigInt(Math.abs(Math.trunc(n)));
  const n10 = Number(abs % 10n);
  const n100 = Number(abs % 100n);
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

/** Разряды через неразрывный пробел: 10000 → «10 000». */
export function groupNumber(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** «5 товаров», «1 товар», «10 000 строк». */
export function count(n: number, one: string, few: string, many: string): string {
  return `${groupNumber(n)} ${plural(n, one, few, many)}`;
}

/** «владелец, продавец и кассир». */
export function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} и ${items.at(-1)}`;
}

/** «ё» → «е» для сравнения строк (как norm_name в базе). */
export function foldYo(text: string): string {
  return text.replace(/ё/g, "\u0435");
}

/** Первая буква — заглавная. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «+7 (928) 111-22-33» из «+79281112233»; другое — как есть. */
export function formatPhoneE164(phone: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+7 (${m[1]}) ${m[2]}-${m[3]}-${m[4]}` : phone;
}

// Время событий (журнал, документы, «изменено») — по бизнес-поясу, а не по
// поясу браузера: договор, подписанный в 00:08 по Москве, везде «5 ноября»,
// даже если компьютер или сервер в другом поясе (разбор цикла 6, К-2).
/** Имя сотрудника, а если имени нет — его номер в человеческом виде (журнал, «Оформил»). */
export const nameOrPhone = (value: string): string =>
  /^\+7\d{10}$/.test(value) ? formatPhoneE164(value) : value;

/** Номер, как его ввели («9990601122», «8 999 060-11-22»), — в виде «+7 (999) 060-11-22». */
export function formatPhoneTyped(raw: string): string {
  const d = raw.replace(/\D/g, "");
  const national = d.length === 11 && (d.startsWith("7") || d.startsWith("8")) ? d.slice(1) : d;
  return national.length === 10 ? formatPhoneE164(`+7${national}`) : raw;
}

const zone = BUSINESS_TIME.timeZone;
const dateTime = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: zone,
});
const timeOnly = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: zone,
});
// Календарный день: строка «1990-05-01» — без перевода поясов (полночь UTC и
// формат в UTC), момент времени — день по бизнес-поясу.
const dateOnly = {
  day: new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
  at: new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  }),
};
const dayMonth = {
  day: new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }),
  at: new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: zone }),
};
const weekdayDay = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Дата без времени («YYYY-MM-DD», бизнес-даты API) → полночь UTC; иначе null. */
function calendarDay(at: string | Date): Date | null {
  if (typeof at !== "string") return null;
  const m = ISO_DAY.exec(at);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

/** «4 ноября в 01:26» — по бизнес-поясу. */
export const formatDateTime = (at: string | Date) => dateTime.format(new Date(at));
/** «4 ноября 2026 г.». */
export const formatDate = (at: string | Date) => {
  const day = calendarDay(at);
  return day ? dateOnly.day.format(day) : dateOnly.at.format(new Date(at));
};
/** «4 ноября». */
export const formatDayMonth = (at: string | Date) => {
  const day = calendarDay(at);
  return day ? dayMonth.day.format(day) : dayMonth.at.format(new Date(at));
};
const NBSP = "\u00a0";
/**
 * Дата без лишнего года (цикл 12–13): «29 ноября» в текущем году, «27 января
 * 2027 г.» — в другом. День и месяц не разрываются; перенос — только перед годом.
 * currentYear — год бизнес-сегодня («2026»), его знает экран (businessToday).
 */
export const formatDateNear = (day: string, currentYear: string) => {
  if (day.slice(0, 4) === currentYear) return formatDayMonth(day).replace(" ", NBSP);
  const [d, m, ...rest] = formatDate(day).split(" ");
  return `${d}${NBSP}${m} ${rest.join(NBSP)}`;
};
const dayMonthShort = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
/** «5 нояб.» — подпись под столбиком (цикл 11), только для дня «YYYY-MM-DD». */
export const formatDayMonthShort = (day: string) =>
  dayMonthShort.format(calendarDay(day) ?? new Date(day));
const monthShort = new Intl.DateTimeFormat("ru-RU", { month: "short", timeZone: "UTC" });
/** «нояб.» — для месяца «YYYY-MM». */
export const formatMonthShort = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return monthShort.format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1)));
};
const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });
/** «ноябрь» — для месяца «YYYY-MM»; другой год — «январь 2027». */
export const formatMonth = (month: string, currentYear?: number) => {
  const [y, m] = month.split("-").map(Number);
  const name = monthName.format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1)));
  return currentYear === undefined || currentYear === y ? name : `${name} ${y}`;
};
const MONTH_IN = [
  "январе",
  "феврале",
  "марте",
  "апреле",
  "мае",
  "июне",
  "июле",
  "августе",
  "сентябре",
  "октябре",
  "ноябре",
  "декабре",
] as const;
/** «ноябре» — месяц «YYYY-MM» после «в»: «Пришло в ноябре» (отчёт «Сейфа»). */
export const formatMonthIn = (month: string) => MONTH_IN[Number(month.slice(5, 7)) - 1] ?? month;
/** «понедельник, 2 ноября» — для дня «YYYY-MM-DD». */
export const formatWeekdayDay = (day: string) =>
  weekdayDay.format(calendarDay(day) ?? new Date(day));
/** «01:26» — по бизнес-поясу. */
export const formatTime = (at: string | Date) => timeOnly.format(new Date(at));
