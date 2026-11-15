// «Сезонный» и «Распределить остаток» для своего графика (D-139): только
// раскладка суммы по строкам, без единой копейки сверху.

import { t } from "@rasrochka/texts";
import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { divFloor, RUB } from "../money";

/** Запасные кратности, как у split: 50 ₽ → 10 ₽ → 1 ₽ → 1 коп. */
const FALLBACK_UNITS = [50n * RUB, 10n * RUB, RUB, 1n];

/**
 * Доли суммы по весам: строка = сумма × вес / Σвесов вниз до кратности,
 * остаток — на последнюю. Строка ушла бы в ноль — кратность мельче.
 */
export function weightedSplit(total: bigint, weights: readonly number[], unit: bigint): bigint[] {
  if (weights.length === 0 || weights.some((w) => !Number.isSafeInteger(w) || w < 1)) {
    throw invalidArgument(t.core.schedule.weights);
  }
  if (unit < 1n) throw invalidArgument(t.core.calc.paymentRoundPositive);
  if (total <= 0n) throw new CoreError("amount_not_positive", t.core.operations.amountPositive);
  const big = weights.map(BigInt);
  const sum = big.reduce((s, w) => s + w, 0n);
  for (const u of [unit, ...FALLBACK_UNITS.filter((x) => x < unit)]) {
    const head = big.slice(0, -1).map((w) => divFloor(total * w, sum * u) * u);
    const last = total - head.reduce((s, x) => s + x, 0n);
    if (last > 0n && head.every((x) => x > 0n)) return [...head, last];
  }
  throw new CoreError("split_failed", t.core.calc.splitFailed);
}

/**
 * «Распределить остаток»: разница до суммы к оплате — поровну на пустые строки
 * (null) до кратности, копейки — на последнюю пустую; пустых нет — на последнюю
 * строку. Уже больше суммы к оплате — ошибка, а не отрицательный платёж.
 */
export function fillRemainder(
  total: bigint,
  amounts: readonly (bigint | null)[],
  unit: bigint,
): bigint[] {
  if (amounts.length === 0) throw invalidArgument(t.core.calc.paymentsInteger(0));
  const filled = amounts.reduce<bigint>((s, a) => s + (a ?? 0n), 0n);
  const diff = total - filled;
  const empty = amounts.flatMap((a, i) => (a === null ? [i] : []));
  const over = () =>
    new CoreError("amount_exceeds_remaining", t.core.schedule.overRemaining(formatRub(-diff)));
  if (empty.length === 0) {
    const out = [...(amounts as readonly bigint[])];
    const lastIndex = out.length - 1;
    const last = (out[lastIndex] as bigint) + diff;
    if (last <= 0n) throw over();
    out[lastIndex] = last;
    return out;
  }
  if (diff <= 0n) throw over();
  const parts = weightedSplit(
    diff,
    empty.map(() => 1),
    unit,
  );
  const out = amounts.map((a) => a ?? 0n);
  empty.forEach((index, k) => {
    out[index] = parts[k] as bigint;
  });
  return out;
}
