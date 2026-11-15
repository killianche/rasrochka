// График платежей (04 §5, D-139): каждый месяц, раз в 2 недели, свой. Цена от
// вида не зависит — все три раскладывают одну сумму R; сумма графика = R (D-027).

import { CONTRACTS, type ScheduleKind } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { addDays, addMonths, addMonthsClamped, parseDueDate, parseIsoDate } from "./due-date";
import type { Quote } from "./quote";
import { split } from "./split";
import type { InstallmentRow } from "./types";

/** Что нужно графику из котировки (реструктуризация передаёт то же). */
export type ScheduleSource = Pick<Quote, "termMonths" | "regular" | "last" | "remaining">;

function checkSum(rows: readonly InstallmentRow[], remaining: bigint): InstallmentRow[] {
  const sum = rows.reduce((s, r) => s + r.amount, 0n);
  if (sum !== remaining) {
    throw new CoreError(
      "schedule_sum_mismatch",
      t.core.calc.scheduleSum(formatRub(sum), formatRub(remaining)),
    );
  }
  return [...rows];
}

/** График от даты первого платежа: последний платёж — `last`, остальные — `regular`. */
export function schedule(q: ScheduleSource, firstDue: string): InstallmentRow[] {
  if (!Number.isSafeInteger(q.termMonths) || q.termMonths < 1) {
    throw invalidArgument(t.core.calc.paymentsInteger(q.termMonths));
  }
  if (q.last <= 0n || q.last > q.regular) {
    throw invalidArgument(t.core.calc.lastPayment);
  }
  const start = parseDueDate(firstDue);
  const rows: InstallmentRow[] = [];
  for (let i = 0; i < q.termMonths; i++) {
    const amount = i === q.termMonths - 1 ? q.last : q.regular;
    rows.push({ seq: i + 1, due: addMonths(start, i), amount, paid: 0n });
  }
  return checkSum(rows, q.remaining);
}

/**
 * Раз в 2 недели (D-139): perMonth × срок платежей через stepDays дней от первой
 * даты (любое число месяца). Та же сумма R, деление — как помесячно (D-041):
 * обычный вверх до кратности, с которой разделился помесячный, последний меньше.
 */
export function biweeklySchedule(
  q: ScheduleSource & Pick<Quote, "unitUsed">,
  firstDue: string,
): InstallmentRow[] {
  const { stepDays, perMonth } = CONTRACTS.schedule.biweekly;
  const n = q.termMonths * perMonth;
  const { regular, last } = split(q.remaining, n, q.unitUsed);
  parseIsoDate(firstDue);
  const rows: InstallmentRow[] = [];
  for (let i = 0; i < n; i++) {
    rows.push({
      seq: i + 1,
      due: addDays(firstDue, i * stepDays),
      amount: i === n - 1 ? last : regular,
      paid: 0n,
    });
  }
  return checkSum(rows, q.remaining);
}

export interface CustomRowInput {
  due: string;
  amount: bigint;
}

export interface CustomLimits {
  /** Сумма к оплате после взноса R — график должен сойтись до копейки. */
  remaining: bigint;
  /** Срок условий, мес.: последний платёж — не позже срока + extraMonths. */
  termMonths: number;
  /** Сегодня по бизнес-поясу (businessToday). */
  today: string;
}

/**
 * Свой график (D-139): даты и суммы вручную. 3…maxPayments строк, даты строго
 * растут, первая — от завтра до firstDue.maxDaysAhead дней, последняя — не
 * раньше minLastDays (D-030) и не позже срока условий + extraMonths, каждая
 * сумма от minAmountKop, сумма = R. Цена не меняется: только раскладка R.
 */
export function customSchedule(
  input: readonly CustomRowInput[],
  { remaining, termMonths, today }: CustomLimits,
): InstallmentRow[] {
  const { maxPayments, minAmountKop, minLastDays, extraMonths } = CONTRACTS.schedule.custom;
  const { minDaysAhead, maxDaysAhead } = CONTRACTS.firstDue;
  if (input.length < 3 || input.length > maxPayments) {
    throw new CoreError("schedule_rows_count", t.core.schedule.rowsCount(3, maxPayments));
  }
  const minAmount = BigInt(minAmountKop);
  input.forEach((r, i) => {
    parseIsoDate(r.due);
    if (r.amount < minAmount) {
      throw new CoreError(
        "schedule_amount_min",
        t.core.schedule.amountMin(i + 1, formatRub(minAmount)),
      );
    }
    const prev = input[i - 1];
    if (prev && r.due <= prev.due) {
      throw new CoreError("schedule_dates_order", t.core.schedule.datesOrder(i + 1));
    }
  });
  const first = (input[0] as CustomRowInput).due;
  const last = (input.at(-1) as CustomRowInput).due;
  if (first < addDays(today, minDaysAhead) || first > addDays(today, maxDaysAhead)) {
    throw new CoreError("schedule_first_due", t.core.schedule.firstDue(maxDaysAhead));
  }
  const earliest = addDays(today, minLastDays);
  if (last < earliest) {
    throw new CoreError("schedule_too_short", t.core.schedule.tooShort(earliest));
  }
  const latest = addMonthsClamped(today, termMonths + extraMonths);
  if (last > latest) {
    throw new CoreError("schedule_too_long", t.core.schedule.tooLong(latest));
  }
  return checkSum(
    input.map((r, i) => ({ seq: i + 1, due: r.due, amount: r.amount, paid: 0n })),
    remaining,
  );
}

export interface ScheduleChoice {
  /** Первая дата: помесячно и раз в 2 недели. */
  firstDue: string;
  /** Строки своего графика. */
  rows?: readonly CustomRowInput[] | null;
  /** Сегодня по бизнес-поясу — для проверки своего графика. */
  today: string;
}

/** График выбранного вида — один вход для API и кабинета (одна правда о цифрах). */
export function scheduleFor(
  kind: ScheduleKind,
  q: ScheduleSource & Pick<Quote, "unitUsed">,
  choice: ScheduleChoice,
): InstallmentRow[] {
  if (kind === "biweekly") return biweeklySchedule(q, choice.firstDue);
  if (kind === "custom") {
    return customSchedule(choice.rows ?? [], {
      remaining: q.remaining,
      termMonths: q.termMonths,
      today: choice.today,
    });
  }
  return schedule(q, choice.firstDue);
}
