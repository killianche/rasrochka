// Числа, склонения, списки, телефоны и даты — для текстов каталога и экранов.
// Склонение по правилу русского языка (CLDR: one / few / many) написано здесь,
// а не через Intl.PluralRules: в Hermes (телефоны) его поддержка не
// гарантирована. Совпадение с Intl.PluralRules("ru") проверяет тест.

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

const dateTime = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dayMonth = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
const timeOnly = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });

/**
 * Дата без времени («1990-05-01», бизнес-даты API) — календарный день, без
 * перевода поясов: иначе new Date("1990-05-01") — полночь UTC, и западнее
 * Гринвича получалось бы «30 апреля».
 */
function toDate(at: string | Date): Date {
  if (typeof at === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(at);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return new Date(at);
}

/** «4 ноября в 01:26». */
export const formatDateTime = (at: string | Date) => dateTime.format(new Date(at));
/** «4 ноября 2026 г.». */
export const formatDate = (at: string | Date) => dateOnly.format(toDate(at));
/** «4 ноября». */
export const formatDayMonth = (at: string | Date) => dayMonth.format(toDate(at));
/** «01:26». */
export const formatTime = (at: string | Date) => timeOnly.format(new Date(at));
