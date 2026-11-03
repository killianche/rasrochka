// Деление остатка на платежи (04 §4.2, D-041).
import { CoreError } from "../errors";
import { divCeil, RUB } from "../money";

export interface Split {
  regular: bigint;
  last: bigint;
  /** Кратность, с которой удалось разделить (может быть мельче заданной). */
  unitUsed: bigint;
}

/** Запасные кратности: 50 ₽ → 10 ₽ → 1 ₽ → 1 коп. */
const FALLBACK_UNITS = [50n * RUB, 10n * RUB, RUB, 1n];

/**
 * Обычный платёж округляется ВВЕРХ до кратности, последний добирает остаток
 * (0 < последний ≤ обычного). Если последний уходит в ноль или минус — кратность
 * уменьшается: заданная → 50 ₽ → 10 ₽ → 1 ₽ → 1 коп.
 */
export function split(remaining: bigint, n: number, unit: bigint): Split {
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new CoreError("invalid_argument", `Число платежей — целое от 1, получено ${n}`);
  }
  if (unit < 1n) {
    throw new CoreError("invalid_argument", "Кратность платежа должна быть больше нуля");
  }
  const count = BigInt(n);
  const units = [unit, ...FALLBACK_UNITS.filter((u) => u < unit)];
  for (const u of units) {
    const regular = divCeil(remaining, count * u) * u;
    const last = remaining - regular * (count - 1n);
    if (last > 0n) return { regular, last, unitUsed: u };
  }
  throw new CoreError("split_failed", "Не удалось разделить остаток на платежи");
}
