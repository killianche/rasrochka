// Даты платежей: строка YYYY-MM-DD без времени и зоны (04 §10), день 1–28 (D-021).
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
    throw new CoreError("invalid_date", `Дата платежа должна быть в виде ГГГГ-ММ-ДД: ${text}`);
  }
  if (day < 1 || day > 28) {
    throw new CoreError(
      "due_day_out_of_range",
      "День платежа — с 1 по 28, чтобы дата не прыгала по концу месяца",
    );
  }
  return { year, month, day };
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** Та же дата через k месяцев. День ≤ 28, поэтому в коротком месяце не сдвигается. */
export function addMonths(date: DueDate, k: number): string {
  const index = date.month - 1 + k;
  const year = date.year + Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(date.day, 2)}`;
}
