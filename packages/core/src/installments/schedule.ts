// График платежей (04 §5): n платежей раз в месяц, сумма графика = остатку (D-027).
import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { addMonths, parseDueDate } from "./due-date";
import type { Quote } from "./quote";
import type { InstallmentRow } from "./types";

/** Что нужно графику из котировки (реструктуризация передаёт то же). */
export type ScheduleSource = Pick<Quote, "termMonths" | "regular" | "last" | "remaining">;

/** График от даты первого платежа: последний платёж — `last`, остальные — `regular`. */
export function schedule(q: ScheduleSource, firstDue: string): InstallmentRow[] {
  if (!Number.isSafeInteger(q.termMonths) || q.termMonths < 1) {
    throw invalidArgument(`Число платежей — целое от 1, получено ${q.termMonths}`);
  }
  if (q.last <= 0n || q.last > q.regular) {
    throw invalidArgument("Последний платёж должен быть больше нуля и не больше обычного");
  }
  const start = parseDueDate(firstDue);
  const rows: InstallmentRow[] = [];
  for (let i = 0; i < q.termMonths; i++) {
    const amount = i === q.termMonths - 1 ? q.last : q.regular;
    rows.push({ seq: i + 1, due: addMonths(start, i), amount, paid: 0n });
  }
  const sum = rows.reduce((s, r) => s + r.amount, 0n);
  if (sum !== q.remaining) {
    throw new CoreError(
      "schedule_sum_mismatch",
      `Сумма графика ${formatRub(sum)} не равна остатку ${formatRub(q.remaining)}`,
    );
  }
  return rows;
}
