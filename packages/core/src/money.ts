// Целочисленная арифметика денег: копейки — bigint, доли — базисные пункты.
// Деление с явным округлением, как divFloor / divCeil / divRound в эталоне
// docs/spec/installments.reference.mjs.

import { t } from "@rasrochka/texts";
import { CoreError } from "./errors";

/** Рубль в копейках. */
export const RUB = 100n;

/** 100 % в базисных пунктах. */
export const BP_SCALE = 10_000n;

/** Деление с округлением вниз (как Math.floor, и для отрицательных). Делитель > 0. */
export function divFloor(a: bigint, b: bigint): bigint {
  if (b <= 0n) throw new CoreError("invalid_argument", t.core.money.divisorPositive);
  const q = a / b;
  return a % b < 0n ? q - 1n : q;
}

/** Деление с округлением вверх. Делитель > 0. */
export function divCeil(a: bigint, b: bigint): bigint {
  return divFloor(a + b - 1n, b);
}

/** Деление с математическим округлением: половина — вверх. Делитель > 0. */
export function divRound(a: bigint, b: bigint): bigint {
  return divFloor(2n * a + b, 2n * b);
}

/** Базисные пункты (number) → bigint для умножения на копейки. Только целые. */
export function bpToBigInt(bp: number): bigint {
  if (!Number.isSafeInteger(bp)) {
    throw new CoreError("invalid_argument", t.core.money.bpInteger(bp));
  }
  return BigInt(bp);
}

/** Сумма копеек списка (итог месяца в «Платежах»): API отдаёт числа — складываем в bigint. */
export function sumKop(values: readonly (number | bigint)[]): bigint {
  return values.reduce<bigint>((s, v) => s + BigInt(v), 0n);
}
