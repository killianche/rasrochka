// Разнесение платежа по графику (04 §6.2, D-020, D-027). Вход не мутируется.

import { t } from "@rasrochka/texts";
import { CoreError } from "../errors";
import { formatRub } from "../format";
import type { Allocation, AllocationOrder, InstallmentRow } from "./types";

export interface AllocateResult {
  /** Новые строки графика с учётом платежа. */
  rows: InstallmentRow[];
  /** Сколько легло на какую строку, в порядке разнесения. */
  allocations: Allocation[];
}

/** Открыто по строке: не оплачено и не списано. */
export const openOf = (r: InstallmentRow): bigint => r.amount - r.paid - (r.waived ?? 0n);

/** Остаток долга по графику: не оплачено и не списано. */
export const remainingOf = (rows: readonly InstallmentRow[]): bigint =>
  rows.reduce((s, r) => s + openOf(r), 0n);

/**
 * «К оплате сейчас» (как у покупателя и в «Сегодня»): всё неоплаченное со
 * сроком по сегодня включительно; если такого нет — ближайший платёж. Порог
 * необычной суммы приёма (PAYMENTS.unusualDueMultiple) считается от неё.
 */
export function dueNowOf(rows: readonly InstallmentRow[], today: string): bigint {
  const due = rows.filter((r) => r.due <= today).reduce((s, r) => s + openOf(r), 0n);
  if (due > 0n) return due;
  const next = rows.find((r) => openOf(r) > 0n);
  return next === undefined ? 0n : openOf(next);
}

/** «С конца»: сначала первый неоплаченный (текущий или просроченный), затем с конца графика. */
function fromEnd(rows: InstallmentRow[]): InstallmentRow[] {
  const first = rows.findIndex((r) => openOf(r) > 0n);
  const others = rows.filter((_, i) => i !== first).reverse();
  return [...rows.slice(first, first + 1), ...others];
}

/**
 * Платёж разносится по открытым строкам: по датам (FIFO) или «с конца».
 * Сумма > 0 и не больше остатка — иначе это досрочное погашение, отдельная операция.
 */
export function allocate(
  rows: readonly InstallmentRow[],
  amount: bigint,
  order: AllocationOrder = "fifo",
): AllocateResult {
  const left = remainingOf(rows);
  if (amount <= 0n) {
    throw new CoreError("amount_not_positive", t.core.allocate.amountPositive);
  }
  if (left <= 0n) {
    throw new CoreError("nothing_to_pay", t.core.allocate.fullyPaid);
  }
  if (amount > left) {
    throw new CoreError(
      "amount_exceeds_remaining",
      t.core.allocate.exceeds(formatRub(amount), formatRub(left)),
    );
  }
  const next = rows.map((r) => ({ ...r }));
  const allocations: Allocation[] = [];
  let rest = amount;
  for (const row of order === "from_end" ? fromEnd(next) : next) {
    if (rest === 0n) break;
    const open = openOf(row);
    if (open <= 0n) continue;
    // biome-ignore lint/complexity/useMathMinMax: Math.min не принимает bigint
    const part = open < rest ? open : rest;
    row.paid += part;
    rest -= part;
    allocations.push({ seq: row.seq, amount: part });
  }
  return { rows: next, allocations };
}

/** Платёж для повторного разнесения: в порядке приёма. */
export interface ReplayPayment {
  id: string;
  amount: bigint;
}

export interface ReplayResult {
  /** Строки графика после всех платежей. */
  rows: InstallmentRow[];
  /** Разнесение каждого платежа — в том же порядке, что на входе. */
  payments: { id: string; allocations: Allocation[] }[];
}

/**
 * Разнести платежи заново с пустого графика, по порядку приёма (сторно, 04
 * §6.2): после отмены одного платежа остальные ложатся так, будто его не было.
 * Оплачено в итоге = сумма платежей; сумма графика не меняется.
 */
export function replayPayments(
  rows: readonly InstallmentRow[],
  payments: readonly ReplayPayment[],
  order: AllocationOrder = "fifo",
): ReplayResult {
  let current: InstallmentRow[] = rows.map((r) => ({ ...r, paid: 0n }));
  const out: ReplayResult["payments"] = [];
  for (const payment of payments) {
    const result = allocate(current, payment.amount, order);
    current = result.rows;
    out.push({ id: payment.id, allocations: result.allocations });
  }
  return { rows: current, payments: out };
}
