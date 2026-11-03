// Наценка по тарифу (04 §4.1, D-043). Доли — в базисных пунктах, суммы — копейки.

import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { BP_SCALE, bpToBigInt, divRound, RUB } from "../money";

/** От чего считать наценку: от цены товара или от суммы в рассрочку. */
export type MarkupBase = "financed" | "price";

/** Диапазон цены (границы включительно) и фиксированная наценка по срокам. */
export interface PriceRange {
  from: bigint;
  to: bigint;
  amounts: Readonly<Record<number, bigint>>;
}

/**
 * Формы тарифов рынка (research/01 §6.3):
 * table — «срок → bp за весь срок» (×1,1801 = 1801 bp); per_month — плоские bp в месяц × срок;
 * linear — база + bp за каждый месяц; price_ranges — сумма по диапазону цены и сроку;
 * fixed — сумма вручную.
 */
export type MarkupRule =
  | { mode: "table"; table: Readonly<Record<number, number>> }
  | { mode: "per_month"; perMonthBp: number }
  | { mode: "linear"; linear: { baseBp: number; perMonthBp: number } }
  | { mode: "price_ranges"; ranges: readonly PriceRange[] }
  | { mode: "fixed"; fixed: bigint };

export type MarkupMode = MarkupRule["mode"];

export interface MarkupTerms {
  base: MarkupBase;
  termMonths: number;
  /** Минимальная наценка, копейки (в целых рублях, например 500 ₽). */
  minMarkup?: bigint;
  /** Кратность округления наценки, по умолчанию 1 ₽. */
  markupRound?: bigint;
}

export type MarkupInput = MarkupRule & MarkupTerms & { financed: bigint; price: bigint };

const noMarkupForTerm = (termMonths: number) =>
  new CoreError("no_markup_for_term", `В тарифе нет наценки для срока ${termMonths} мес.`);

const roundTo = (amount: bigint, unit: bigint) => divRound(amount, unit) * unit;

function rangeAmount(ranges: readonly PriceRange[], price: bigint, termMonths: number): bigint {
  const range = ranges.find((r) => price >= r.from && price <= r.to);
  if (!range) {
    throw new CoreError("price_out_of_ranges", `Цена ${formatRub(price)} вне условий тарифа`);
  }
  const amount = range.amounts[termMonths];
  if (amount === undefined) throw noMarkupForTerm(termMonths);
  return amount;
}

/** Наценка по формуле режима, до минимальной. */
function formulaMarkup(input: MarkupInput, markupRound: bigint): bigint {
  const baseAmount = input.base === "price" ? input.price : input.financed;
  // base × bp / 10 000, округлено до кратности (по умолчанию — до рубля)
  const share = (bp: number) =>
    divRound(baseAmount * bpToBigInt(bp), BP_SCALE * markupRound) * markupRound;
  const { termMonths } = input;
  switch (input.mode) {
    case "table": {
      const bp = input.table[termMonths];
      if (bp === undefined) throw noMarkupForTerm(termMonths);
      return share(bp);
    }
    case "per_month":
      return share(input.perMonthBp * termMonths);
    case "linear":
      return share(input.linear.baseBp + input.linear.perMonthBp * termMonths);
    case "price_ranges":
      return roundTo(rangeAmount(input.ranges, input.price, termMonths), markupRound);
    case "fixed":
      return roundTo(input.fixed, markupRound);
    default: {
      const mode = (input as { mode: unknown }).mode;
      throw new CoreError("unknown_markup_mode", `Неизвестный режим наценки: ${String(mode)}`);
    }
  }
}

/** Наценка в копейках: по формуле тарифа, не меньше минимальной. Клиент видит сумму. */
export function markup(input: MarkupInput): bigint {
  const { price, financed, minMarkup = 0n, markupRound = RUB } = input;
  if (price <= 0n) throw invalidArgument("Цена должна быть больше нуля");
  if (financed <= 0n) throw invalidArgument("Сумма в рассрочку должна быть больше нуля");
  if (minMarkup < 0n) throw invalidArgument("Минимальная наценка не может быть отрицательной");
  if (markupRound <= 0n) throw invalidArgument("Кратность наценки должна быть больше нуля");
  const m = formulaMarkup(input, markupRound);
  // biome-ignore lint/complexity/useMathMinMax: Math.max не принимает bigint
  return m > minMarkup ? m : minMarkup;
}
