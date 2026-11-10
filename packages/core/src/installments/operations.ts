// Операции над договором после подписи (04 §7, D-083). Подписанная сумма графика
// не меняется: долг уменьшают только списания (waived), отсрочка — restructure.ts.
// Вход не мутируется; результат — новые строки и что куда легло, для базы.

import { t } from "@rasrochka/texts";
import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { allocate, openOf, remainingOf } from "./allocate";
import type { Allocation, InstallmentRow } from "./types";

const copy = (rows: readonly InstallmentRow[]) => rows.map((r) => ({ ...r }));

/** Списать `amount` с последних платежей (ближайшие не меняются). Сумма уже проверена. */
function waiveTail(rows: InstallmentRow[], amount: bigint): Allocation[] {
  const waivers: Allocation[] = [];
  let rest = amount;
  for (let i = rows.length - 1; i >= 0 && rest > 0n; i--) {
    const row = rows[i] as InstallmentRow;
    const open = openOf(row);
    if (open <= 0n) continue;
    // biome-ignore lint/complexity/useMathMinMax: Math.min не принимает bigint
    const part = open < rest ? open : rest;
    row.waived = (row.waived ?? 0n) + part;
    rest -= part;
    waivers.push({ seq: row.seq, amount: part });
  }
  return waivers;
}

function requireOpen(rows: readonly InstallmentRow[]): bigint {
  const left = remainingOf(rows);
  if (left <= 0n) throw new CoreError("nothing_to_pay", t.core.allocate.fullyPaid);
  return left;
}

export interface EarlyPayoffResult {
  /** Сколько клиент платит сейчас. */
  pay: bigint;
  /** Скидка магазина (ибра): решение в моменте, не обещание договора (HAL-51). */
  discount: bigint;
  /** Куда лёг платёж. */
  allocations: Allocation[];
  /** С каких платежей списана скидка — с последних. */
  waivers: Allocation[];
  /** График после: остаток 0. */
  rows: InstallmentRow[];
}

/** Досрочное погашение всего остатка: скидка — с последних платежей, остальное — платёж. */
export function earlyPayoff(rows: readonly InstallmentRow[], discount = 0n): EarlyPayoffResult {
  const left = requireOpen(rows);
  if (discount < 0n || discount >= left) {
    throw new CoreError("discount_out_of_range", t.core.operations.discountRange(formatRub(left)));
  }
  const next = copy(rows);
  const waivers = waiveTail(next, discount);
  const paid = allocate(next, left - discount);
  return {
    pay: left - discount,
    discount,
    allocations: paid.allocations,
    waivers,
    rows: paid.rows,
  };
}

export interface WaiveResult {
  /** На сколько уменьшился долг. */
  amount: bigint;
  waivers: Allocation[];
  rows: InstallmentRow[];
  /** Долг стал 0 — договор закрывается. */
  closes: boolean;
}

/** Прощение части долга или уменьшение цены (арш): списание с последних платежей. */
export function waiveFromEnd(rows: readonly InstallmentRow[], amount: bigint): WaiveResult {
  const left = requireOpen(rows);
  if (amount <= 0n) throw new CoreError("amount_not_positive", t.core.operations.amountPositive);
  if (amount > left) {
    throw new CoreError(
      "amount_exceeds_remaining",
      t.core.operations.amountOver(formatRub(amount), formatRub(left)),
    );
  }
  const next = copy(rows);
  const waivers = waiveTail(next, amount);
  return { amount, waivers, rows: next, closes: amount === left };
}

export interface ReturnFullResult {
  /** Аннулированный остаток. */
  annulled: bigint;
  /** Вернуть клиенту: взнос и всё оплаченное, без удержаний (HAL-80/81). */
  refund: bigint;
  waivers: Allocation[];
  rows: InstallmentRow[];
}

/** Возврат всего товара (расторжение): открытое аннулируется, уплаченное — к возврату. */
export function returnFull(rows: readonly InstallmentRow[], down: bigint): ReturnFullResult {
  if (down < 0n) throw invalidArgument(t.core.calc.downNegative);
  const next = copy(rows);
  const annulled = remainingOf(next);
  const waivers = waiveTail(next, annulled);
  const paid = next.reduce((s, r) => s + r.paid, 0n);
  return { annulled, refund: down + paid, waivers, rows: next };
}

export interface ScheduleSummary {
  /** Открытых платежей. */
  count: number;
  remaining: bigint;
  /**
   * Обычный платёж — первый открытый целиком (не начатый оплатой или
   * списанием); нет такого — открытая часть первого. Частично оплаченный первый
   * не делает «6 платежей по 1 900 ₽», когда строки по 3 700 ₽.
   */
  regular: bigint | null;
  /** Открытая часть последнего открытого платежа. */
  last: bigint | null;
  nextDue: string | null;
  lastDue: string | null;
}

/** «4 платежа по 7 000 ₽ до 5 мая» — для «было / станет». */
export function openSummary(rows: readonly InstallmentRow[]): ScheduleSummary {
  const open = rows.filter((r) => openOf(r) > 0n);
  const first = open[0];
  const last = open.at(-1);
  const whole = open.find((r) => openOf(r) === r.amount) ?? first;
  return {
    count: open.length,
    remaining: remainingOf(rows),
    regular: whole ? openOf(whole) : null,
    last: last ? openOf(last) : null,
    nextDue: first?.due ?? null,
    lastDue: last?.due ?? null,
  };
}
