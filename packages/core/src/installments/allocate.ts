// Разнесение платежа по графику (04 §6.2, D-020, D-027). Вход не мутируется.
import { CoreError } from "../errors";
import { formatRub } from "../format";
import type { Allocation, AllocationOrder, InstallmentRow } from "./types";

export interface AllocateResult {
  /** Новые строки графика с учётом платежа. */
  rows: InstallmentRow[];
  /** Сколько легло на какую строку, в порядке разнесения. */
  allocations: Allocation[];
}

/** Неоплаченный остаток графика. */
export const remainingOf = (rows: readonly InstallmentRow[]): bigint =>
  rows.reduce((s, r) => s + (r.amount - r.paid), 0n);

/** «С конца»: сначала первый неоплаченный (текущий или просроченный), затем с конца графика. */
function fromEnd(rows: InstallmentRow[]): InstallmentRow[] {
  const first = rows.findIndex((r) => r.paid < r.amount);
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
    throw new CoreError("amount_not_positive", "Сумма платежа должна быть больше нуля");
  }
  if (left <= 0n) {
    throw new CoreError("nothing_to_pay", "График полностью оплачен — разносить нечего");
  }
  if (amount > left) {
    throw new CoreError(
      "amount_exceeds_remaining",
      `Платёж ${formatRub(amount)} больше остатка ${formatRub(left)}: используйте досрочное погашение`,
    );
  }
  const next = rows.map((r) => ({ ...r }));
  const allocations: Allocation[] = [];
  let rest = amount;
  for (const row of order === "from_end" ? fromEnd(next) : next) {
    if (rest === 0n) break;
    const open = row.amount - row.paid;
    if (open <= 0n) continue;
    // biome-ignore lint/complexity/useMathMinMax: Math.min не принимает bigint
    const part = open < rest ? open : rest;
    row.paid += part;
    rest -= part;
    allocations.push({ seq: row.seq, amount: part });
  }
  return { rows: next, allocations };
}
