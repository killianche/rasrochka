// Котировка: всё, что показывает калькулятор (04 §4).
import { CoreError, invalidArgument } from "../errors";
import { formatRub } from "../format";
import { BP_SCALE, bpToBigInt, divCeil, divFloor, RUB } from "../money";
import { type MarkupRule, type MarkupTerms, markup } from "./markup";
import { split } from "./split";

export type QuoteInput = MarkupRule &
  MarkupTerms & {
    price: bigint;
    down: bigint;
    /** Первый взнос, bp от цены: нижняя и верхняя граница. */
    minDownBp: number;
    maxDownBp: number;
    /** Тариф без взноса или клиент подходит под правило лояльности (tariffs.eligibility). */
    allowZeroDown?: boolean;
    /** Кратность платежа, по умолчанию 50 ₽. */
    paymentRound?: bigint;
    /** «Равные платежи»: наценка округляется вверх до кратности платежа. */
    equalPayments?: boolean;
  };

export interface Quote {
  price: bigint;
  down: bigint;
  financed: bigint;
  markup: bigint;
  total: bigint;
  remaining: bigint;
  regular: bigint;
  last: bigint;
  termMonths: number;
  minDown: bigint;
  maxDown: bigint;
  unitUsed: bigint;
}

/** D-030: минимум 3 ежемесячных платежа. */
const MIN_TERM_MONTHS = 3;

const isShareBp = (bp: number) => Number.isSafeInteger(bp) && bp >= 0 && bp <= 10_000;

/** Вход котировки: суммы и доли в своих границах, срок не короче минимального. */
function validate({ price, down, minDownBp, maxDownBp, termMonths }: QuoteInput): void {
  if (price <= 0n) throw invalidArgument("Цена должна быть больше нуля");
  if (down < 0n) throw invalidArgument("Первый взнос не может быть отрицательным");
  if (!isShareBp(minDownBp) || !isShareBp(maxDownBp) || minDownBp > maxDownBp) {
    throw invalidArgument(
      "Границы первого взноса — от 0 до 10 000 bp, минимум не больше максимума",
    );
  }
  if (termMonths < MIN_TERM_MONTHS) {
    throw new CoreError("term_too_short", "Рассрочка — не меньше 3 ежемесячных платежей");
  }
}

/** Границы первого взноса: минимум вверх до рубля, максимум вниз до рубля (04 §4.3). */
export function downRange(
  input: Pick<QuoteInput, "price" | "minDownBp" | "maxDownBp" | "allowZeroDown">,
): { minDown: bigint; maxDown: bigint } {
  const { price, minDownBp, maxDownBp, allowZeroDown } = input;
  const minDown = allowZeroDown ? 0n : divCeil(price * bpToBigInt(minDownBp), BP_SCALE * RUB) * RUB;
  const maxDown = divFloor(price * bpToBigInt(maxDownBp), BP_SCALE * RUB) * RUB;
  return { minDown, maxDown };
}

export function quote(input: QuoteInput): Quote {
  const { price, down, termMonths, paymentRound = 50n * RUB, equalPayments = false } = input;
  validate(input);
  const { minDown, maxDown } = downRange(input);
  if (down < minDown || down > maxDown) {
    throw new CoreError(
      "down_out_of_range",
      `Первый взнос должен быть от ${formatRub(minDown)} до ${formatRub(maxDown)}`,
    );
  }
  const financed = price - down;
  const baseMarkup = markup({ ...input, financed, price });
  const { regular, last, unitUsed } = split(financed + baseMarkup, termMonths, paymentRound);
  // «Равные платежи»: все платежи равны обычному, наценка растёт на величину округления.
  const m = equalPayments ? regular * BigInt(termMonths) - financed : baseMarkup;
  return {
    price,
    down,
    financed,
    markup: m,
    total: price + m,
    remaining: financed + m,
    regular,
    last: equalPayments ? regular : last,
    termMonths,
    minDown,
    maxDown,
    unitUsed,
  };
}
