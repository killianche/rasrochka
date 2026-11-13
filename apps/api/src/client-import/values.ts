// Ячейки тетради → значения (E2.5, D-121). Каждая функция возвращает либо
// значение, либо понятный текст «что не так и что сделать» — не догадку.
// Деньги — только целые копейки (number, безопасное целое).
import { MONEY_MAX_KOP } from "@rasrochka/contracts";
import { CLIENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { normalizePhone } from "../auth/phone";
import type { Cell } from "../catalog-import/sheet";

export type Parsed<T> = { ok: true; value: T } | { ok: false; text: string };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = (text: string): Parsed<never> => ({ ok: false, text });
const I = t.clientImport.issue;

/** Все виды пробелов, в т. ч. неразрывные. */
const SPACES = /[\s   ]+/g;

/** Телефон → +79XXXXXXXXX (мобильный РФ, как вход и create_client). */
export function parsePhone(cell: Cell): Parsed<string> {
  let raw = cell.text.trim();
  // Число из Excel (89281234567) показывается как «8,93E+10» — берём само число.
  if (cell.num !== null && Number.isInteger(cell.num) && cell.num > 0) raw = String(cell.num);
  if (raw === "") return fail(I.phoneMissing);
  const phone = normalizePhone(raw);
  return phone === null ? fail(I.phoneBad(cell.text)) : ok(phone);
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

function isoOf(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2200) return null;
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
}

/** Дата Excel: дни с 30.12.1899 (с учётом «29.02.1900» Lotus — она раньше 1900-03-01). */
function fromSerial(serial: number): string | null {
  if (!Number.isInteger(serial) || serial < 1 || serial > 120_000) return null;
  const at = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
  return isoOf(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate());
}

/** Двузначный год: до 50 — 20xx, иначе 19xx (даты рождения «14.03.90»). */
const fullYear = (y: string) =>
  y.length === 2 ? (Number(y) <= 50 ? 2000 : 1900) + Number(y) : Number(y);

/** Дата: «05.09.2026», «5.9.26», «2026-09-05» или дата Excel. Пусто — null. */
export function parseDate(cell: Cell): Parsed<string | null> {
  const shown = cell.text.trim();
  if (cell.num !== null) {
    // Ячейка-дата Excel: число дней, показанное датой («9/5/26»), — верим числу.
    const iso = /[./-]/.test(shown) || /^\d{5}$/.test(shown) ? fromSerial(cell.num) : null;
    return iso === null ? fail(I.dateBad(shown)) : ok(iso);
  }
  if (shown === "") return ok(null);
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:\s*г\.?)?$/.exec(shown);
  if (m) {
    const iso = isoOf(fullYear(m[3] as string), Number(m[2]), Number(m[1]));
    return iso === null ? fail(I.dateBad(shown)) : ok(iso);
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(shown);
  if (m) {
    const iso = isoOf(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso === null ? fail(I.dateBad(shown)) : ok(iso);
  }
  return fail(I.dateBad(shown));
}

/**
 * Сумма в рублях → копейки: «45 990», «45 990,50 ₽», «45990.5», число Excel.
 * «45,990» — неоднозначно: ошибка, а не догадка. Пусто — null.
 */
export function parseMoney(cell: Cell): Parsed<number | null> {
  if (cell.error) return fail(I.moneyBad(cell.text));
  let kop: number;
  if (cell.num !== null) {
    kop = Math.round(cell.num * 100);
    if (Math.abs(cell.num * 100 - kop) > 0.1) return fail(I.moneyBad(cell.text));
  } else {
    const shown = cell.text
      .toLowerCase()
      .replace(SPACES, "")
      .replace(/(₽|руб\.?|р\.|р$|rub)/g, "");
    if (shown === "") return ok(null);
    if (/^-/.test(shown)) return fail(I.moneyNegative);
    // «45,990» и «1.500» (три знака после разделителя) не подходят — не гадаем.
    const money = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(shown);
    if (money === null) return fail(I.moneyBad(cell.text));
    kop = Number(money[1]) * 100 + Number((money[2] ?? "0").padEnd(2, "0"));
  }
  if (kop < 0) return fail(I.moneyNegative);
  if (!Number.isSafeInteger(kop) || kop > MONEY_MAX_KOP) return fail(I.moneyBad(cell.text));
  return ok(kop);
}

/** Паспорт: ровно 10 цифр — серия (4) и номер (6). Пусто — null. */
export function parsePassport(cell: Cell): Parsed<{ series: string; number: string } | null> {
  const raw =
    cell.num !== null && Number.isInteger(cell.num)
      ? String(cell.num).padStart(10, "0")
      : cell.text;
  if (raw.trim() === "") return ok(null);
  if (!/^[\d\s№N-]+$/i.test(raw.trim())) return fail(I.passportBad);
  const digits = raw.replace(/\D/g, "");
  return digits.length === 10
    ? ok({ series: digits.slice(0, 4), number: digits.slice(4) })
    : fail(I.passportBad);
}

/** Срок: целое число месяцев 1–60 («6», «6 мес.»). Пусто — null. */
export function parseTerm(cell: Cell): Parsed<number | null> {
  if (cell.num !== null) {
    return Number.isInteger(cell.num) && cell.num >= 1 && cell.num <= 60
      ? ok(cell.num)
      : fail(I.termBad);
  }
  const shown = cell.text.trim().toLowerCase();
  if (shown === "") return ok(null);
  const m = /^(\d{1,3})\s*(мес[а-я.]*|м\.?)?$/.exec(shown);
  const n = m ? Number(m[1]) : Number.NaN;
  return n >= 1 && n <= 60 ? ok(n) : fail(I.termBad);
}

export interface FullName {
  last: string;
  first: string;
  middle: string | null;
}

const nameOk = (s: string) => s.length >= 1 && s.length <= CLIENTS.nameMax;

/** «Фамилия Имя Отчество»: первое слово — фамилия, второе — имя, остальное — отчество. */
export function splitFullName(text: string): Parsed<FullName> {
  const parts = text.replace(SPACES, " ").trim().split(" ").filter(Boolean);
  if (parts.length === 0) return fail(I.nameMissing);
  if (parts.length < 2) return fail(I.nameShort);
  const [last, first, ...rest] = parts as [string, string, ...string[]];
  const middle = rest.length > 0 ? rest.join(" ") : null;
  if (!nameOk(last) || !nameOk(first) || (middle !== null && !nameOk(middle)))
    return fail(I.nameLong);
  return ok({ last, first, middle });
}

/** «е» кодом: буквой проверка текстов сочла бы её надписью. */
const YE = String.fromCharCode(0x435);

/** Фамилия для сравнения — как norm_name() в базе: Ӏ = I = 1 = l, ё = е. */
export function normName(s: string): string {
  return s.trim().toLowerCase().replace(/[i1l]/g, "ӏ").replace(/ё/g, YE); // ё → е
}
