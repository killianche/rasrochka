// Проверка по профилю «ДУМ ЧР 2026» (04 §12.5, D-042): рекомендация 13.10.2026.
// Это предупреждение, а не запрет: вызывается в редакторе тарифа и в каждой котировке.

import { t } from "@rasrochka/texts";
import { invalidArgument } from "../errors";
import { groupDigits } from "../format";
import { BP_SCALE, divRound, RUB } from "../money";

export interface DumChrInput {
  price: bigint;
  markup: bigint;
  termMonths: number;
}

export type DumChrWarningCode = "dum_chr_term" | "dum_chr_cap" | "dum_chr_third";

export interface DumChrWarning {
  code: DumChrWarningCode;
  text: string;
}

export interface DumChrCheck {
  /** Доля наценки от цены, bp — для показа магазину. */
  shareOfPriceBp: number;
  /** Рекомендованный потолок на этот срок, bp; null — срок вне сетки. */
  capBp: number | null;
  ok: boolean;
  warnings: DumChrWarning[];
}

/** Сетка: ≤3 мес — 6 %, ≤6 — 12 %, ≤12 — 18 %, ≤24 — 33 % от цены. Ровно 3 мес — 6 % (строже). */
function capFor(termMonths: number): number | null {
  if (termMonths <= 3) return 600;
  if (termMonths <= 6) return 1200;
  if (termMonths <= 12) return 1800;
  if (termMonths <= 24) return 3300;
  return null;
}

/** 1409 bp → «14,09%», 1250 → «12,5%», 1200 → «12%» (только ДУМ ЧР: «наценка = X % от цены»). */
export function formatShareBp(value: number | bigint): string {
  const bp = BigInt(value);
  const whole = groupDigits(bp / 100n);
  const cents = bp % 100n;
  if (cents === 0n) return `${whole}%`;
  const fraction = cents % 10n === 0n ? String(cents / 10n) : String(cents).padStart(2, "0");
  return `${whole},${fraction}%`;
}

/**
 * Сравнение целочисленное: потолок = цена × bp / 10 000, округлённый до рубля, как сама
 * наценка, — превышение меньше 50 коп. от округления предупреждением не считается.
 */
export function checkDumChr2026({ price, markup, termMonths }: DumChrInput): DumChrCheck {
  if (price <= 0n) throw invalidArgument(t.core.calc.pricePositive);
  const capBp = capFor(termMonths);
  const shareBp = divRound(markup * BP_SCALE, price);
  const warnings: DumChrWarning[] = [];
  if (capBp === null) {
    warnings.push({
      code: "dum_chr_term",
      text: t.core.dum.termOver,
    });
  } else if (markup > divRound(price * BigInt(capBp), BP_SCALE * RUB) * RUB) {
    warnings.push({
      code: "dum_chr_cap",
      text: t.core.dum.markupOver(formatShareBp(shareBp), formatShareBp(BigInt(capBp))),
    });
  }
  if (markup * 3n > price) {
    warnings.push({ code: "dum_chr_third", text: t.core.dum.markupThird });
  }
  return { shareOfPriceBp: Number(shareBp), capBp, ok: warnings.length === 0, warnings };
}
