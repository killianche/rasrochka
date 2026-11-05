// Реструктуризация (отсрочка, 04 §7): остаток переносится на новые даты,
// общий долг НЕ растёт (P4), и срок открытых денег только отодвигается: к любой
// дате по новому графику открыто не больше, чем по прежнему (ревью цикла 7 —
// иначе «отсрочка» становилась ускорением: весь долг на завтра). Вход не мутируется.

import { t } from "@rasrochka/texts";
import { CoreError } from "../errors";
import { RUB } from "../money";
import { openOf, remainingOf } from "./allocate";
import { schedule } from "./schedule";
import { split } from "./split";
import type { InstallmentRow } from "./types";

export interface RestructureOptions {
  /** С какого номера платежа переносить неоплаченное. */
  fromSeq: number;
  /** На сколько новых платежей растянуть остаток. */
  newCount: number;
  /** Дата первого нового платежа, YYYY-MM-DD. */
  firstDue: string;
  /** Кратность платежа, по умолчанию 50 ₽. */
  paymentRound?: bigint;
}

export interface RestructureResult {
  /** Перенесённый остаток. */
  rest: bigint;
  /**
   * Новый график по (дата, номер): оставшиеся строки (оплаченные, закрытые частичные,
   * открытые до fromSeq) с прежними номерами и новые платежи с номерами после наибольшего.
   */
  rows: InstallmentRow[];
}

const totalOf = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + r.amount, 0n);

const byDueThenSeq = (a: InstallmentRow, b: InstallmentRow) =>
  a.due === b.due ? a.seq - b.seq : a.due < b.due ? -1 : 1;

/** Открыто к дате d (включительно). */
const openBy = (rows: readonly InstallmentRow[], d: string) =>
  rows.reduce((s, r) => (r.due <= d ? s + openOf(r) : s), 0n);

/** На любую дату графика открытое к сроку по новому графику не больше, чем по прежнему. */
export function onlyLater(before: readonly InstallmentRow[], after: readonly InstallmentRow[]) {
  const dates = new Set([...before, ...after].map((r) => r.due));
  return [...dates].every((d) => openBy(after, d) <= openBy(before, d));
}

export function restructure(
  rows: readonly InstallmentRow[],
  { fromSeq, newCount, firstDue, paymentRound = 50n * RUB }: RestructureOptions,
): RestructureResult {
  const moves = (r: InstallmentRow) => r.seq >= fromSeq && openOf(r) > 0n;
  const keep = rows.filter((r) => !moves(r)).map((r) => ({ ...r }));
  const open = rows.filter(moves);
  if (open.length === 0) {
    throw new CoreError("nothing_to_restructure", t.core.calc.nothingToReschedule);
  }
  const rest = remainingOf(open);
  // Частично оплаченный (или частично прощённый) платёж закрываем на оплаченное и
  // списанное — эти суммы остаются на своей дате; открытое уходит в новый график.
  const closedPartials = open
    .filter((r) => r.paid + (r.waived ?? 0n) > 0n)
    .map((r) => ({ ...r, amount: r.paid + (r.waived ?? 0n) }));
  // Оставшиеся строки уже есть в базе — номера не переписываем; новые идут после
  // наибольшего номера всего графика, включая перенесённые строки: номер новой
  // версии не совпадает ни с одной строкой прежней — база отличает «осталась как
  // была» от «новый платёж» (0027), номера активных строк не повторяются
  // (installments_active_seq), в т. ч. после разнесения «с конца» и сторно.
  const kept = [...keep, ...closedPartials];
  const nextSeq = rows.reduce((m, r) => Math.max(m, r.seq), 0) + 1;
  const parts = split(rest, newCount, paymentRound);
  const fresh = schedule({ termMonths: newCount, remaining: rest, ...parts }, firstDue).map(
    (r, i) => ({ ...r, seq: nextSeq + i }),
  );
  const next = [...kept, ...fresh];
  if (totalOf(next) > totalOf(rows)) {
    throw new CoreError("debt_increase_forbidden", t.core.calc.restructureNoIncrease);
  }
  if (!onlyLater(rows, next)) {
    throw new CoreError("restructure_earlier_forbidden", t.core.calc.restructureNoEarlier);
  }
  return { rest, rows: next.sort(byDueThenSeq) };
}
