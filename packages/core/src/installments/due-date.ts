// Даты платежей: строка YYYY-MM-DD без времени и зоны (04 §10). Помесячно —
// день 1–28 (D-021); раз в 2 недели и свой график — любой день месяца (D-139).
// Счёт дней — в UTC от полуночи: без поясов и перехода на летнее время.

import { t } from "@rasrochka/texts";
import { CoreError } from "../errors";

interface DueDate {
  year: number;
  month: number;
  day: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDueDate(text: string): DueDate {
  const match = ISO_DATE.exec(text);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  if (!match || month < 1 || month > 12) {
    throw new CoreError("invalid_date", t.core.dueDate.format(text));
  }
  if (day < 1 || day > 28) {
    throw new CoreError("due_day_out_of_range", t.core.dueDate.day);
  }
  return { year, month, day };
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** Та же дата через k месяцев. День ≤ 28, поэтому в коротком месяце не сдвигается. */
export function addMonths(date: DueDate, k: number): string {
  const index = date.month - 1 + k;
  return format({
    year: date.year + Math.floor(index / 12),
    month: (index % 12) + 1,
    day: date.day,
  });
}

/** Календарная дата YYYY-MM-DD (любой день, но настоящий: 30 февраля — ошибка). */
export function parseIsoDate(text: string): DueDate {
  const match = ISO_DATE.exec(text);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  if (!match || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new CoreError("invalid_date", t.core.dueDate.format(text));
  }
  return { year, month, day };
}

const format = ({ year, month, day }: DueDate) => `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Дата + n календарных дней. */
export function addDays(text: string, n: number): string {
  const { year, month, day } = parseIsoDate(text);
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10);
}

/** Дата через k месяцев; нет такого числа в месяце — последний день месяца. */
export function addMonthsClamped(text: string, k: number): string {
  const { year, month, day } = parseIsoDate(text);
  const index = month - 1 + k;
  const y = year + Math.floor(index / 12);
  const m = (index % 12) + 1;
  return format({ year: y, month: m, day: Math.min(day, daysInMonth(y, m)) });
}
