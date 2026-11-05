// Генераторы fast-check для разностных тестов и инвариантов. Входы строятся в виде
// эталона (деньги — number копеек, все числа < 2^53) и переводятся в вид ядра (bigint).
import fc from "fast-check";
import type { InstallmentRow, QuoteInput } from "../src/index";

const MAX_PRICE = 10_000_000_000; // 100 млн ₽ в копейках
const MODES = ["table", "per_month", "linear", "price_ranges", "fixed"] as const;

/** Копейки: чаще целые рубли, иногда произвольные копейки. */
const kop = (max: number) =>
  fc.oneof(
    fc.integer({ min: 0, max: Math.floor(max / 100) }).map((r) => r * 100),
    fc.integer({ min: 0, max }),
  );

export const termArb = fc.integer({ min: 1, max: 36 });

/** Кратность: по умолчанию, из ряда тарифа или произвольная. */
export const roundArb = fc.oneof(
  fc.constant(undefined),
  fc.constantFrom(1, 100, 1000, 5000, 10000),
  fc.integer({ min: 1, max: 20000 }),
);

/** Дата YYYY-MM-DD, день 1–31: дни 29–31 эталон и ядро отвергают. */
export const dateArb = fc
  .record({
    year: fc.integer({ min: 2000, max: 2099 }),
    month: fc.integer({ min: 1, max: 12 }),
    day: fc.oneof(
      { arbitrary: fc.integer({ min: 1, max: 28 }), weight: 9 },
      { arbitrary: fc.integer({ min: 29, max: 31 }), weight: 1 },
    ),
  })
  .map(
    ({ year, month, day }) =>
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  );

/**
 * Дата позже всех строк графика (через 1–6 месяцев, число 1–28): отсрочка на неё
 * всегда только отодвигает срок — нужна, чтобы наряду со случайными датами
 * (часто раньше прежнего срока — отказ) проверялся и успешный перенос.
 */
export const laterDateArb = (rows: readonly { due: string }[]) => {
  const last = rows.reduce((m, r) => (r.due > m ? r.due : m), "2000-01-01");
  const [y, m] = [Number(last.slice(0, 4)), Number(last.slice(5, 7))];
  return fc
    .record({ k: fc.integer({ min: 1, max: 6 }), day: fc.integer({ min: 1, max: 28 }) })
    .map(({ k, day }) => {
      const month = m - 1 + k;
      const year = y + Math.floor(month / 12);
      return `${year}-${String((month % 12) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    });
};

/** Чаще true: срок есть в таблице / цена попадает в диапазон. */
const mostly = fc.oneof(
  { arbitrary: fc.constant(true), weight: 6 },
  { arbitrary: fc.constant(false), weight: 1 },
);

const amountsArb = (termMonths: number) =>
  fc
    .record({
      others: fc.array(fc.tuple(termArb, kop(100_000_000)), { maxLength: 4 }),
      own: kop(100_000_000),
      hasTerm: mostly,
    })
    .map(({ others, own, hasTerm }) => {
      const amounts: Record<number, number> = Object.fromEntries(others);
      if (hasTerm) amounts[termMonths] = own;
      else delete amounts[termMonths];
      return amounts;
    });

const rangesArb = (price: number, termMonths: number) =>
  fc
    .record({
      random: fc.array(
        fc.record({
          from: fc.integer({ min: 0, max: MAX_PRICE }),
          len: fc.integer({ min: 0, max: MAX_PRICE }),
          amounts: amountsArb(termMonths),
        }),
        { maxLength: 3 },
      ),
      covering: mostly,
      coveringFirst: fc.boolean(),
      below: fc.integer({ min: 0, max: 1_000_000_000 }),
      above: fc.integer({ min: 0, max: 1_000_000_000 }),
      amounts: amountsArb(termMonths),
    })
    .map(({ random, covering, coveringFirst, below, above, amounts }) => {
      const ranges = random.map((r) => ({ from: r.from, to: r.from + r.len, amounts: r.amounts }));
      if (!covering) return ranges;
      const own = { from: Math.max(0, price - below), to: price + above, amounts };
      return coveringFirst ? [own, ...ranges] : [...ranges, own];
    });

export interface RefQuoteInput {
  price: number;
  down: number;
  termMonths: number;
  mode: string;
  base: string;
  table: Record<number, number>;
  perMonthBp: number;
  linear: { baseBp: number; perMonthBp: number };
  ranges: { from: number; to: number; amounts: Record<number, number> }[];
  fixed: number;
  minMarkup: number | undefined;
  markupRound: number | undefined;
  minDownBp: number;
  maxDownBp: number;
  allowZeroDown: boolean | undefined;
  paymentRound: number | undefined;
  equalPayments: boolean | undefined;
}

/**
 * Вход котировки во всех режимах наценки. Поля всех режимов заполнены всегда
 * (как колонки тарифа), режим выбирает нужное. Взнос — около диапазона
 * minDownBp…maxDownBp, иногда произвольный.
 */
export const quoteInputArb: fc.Arbitrary<RefQuoteInput> = fc
  .record({
    price: fc.oneof(
      fc.integer({ min: 1, max: 1_000_000 }).map((r) => r * 100),
      fc.integer({ min: 1, max: MAX_PRICE }),
    ),
    termMonths: termArb,
  })
  .chain(({ price, termMonths }) =>
    fc
      .record({
        mode: fc.constantFrom(...MODES),
        base: fc.constantFrom("financed", "price"),
        tableOthers: fc.array(fc.tuple(termArb, fc.integer({ min: 0, max: 20000 })), {
          maxLength: 5,
        }),
        tableOwn: fc.integer({ min: 0, max: 20000 }),
        tableHasTerm: mostly,
        perMonthBp: fc.integer({ min: 0, max: 1000 }),
        linear: fc.record({
          baseBp: fc.integer({ min: 0, max: 3000 }),
          perMonthBp: fc.integer({ min: 0, max: 1000 }),
        }),
        ranges: rangesArb(price, termMonths),
        fixed: kop(100_000_000),
        minMarkup: fc.option(
          fc.integer({ min: 0, max: 100_000 }).map((r) => r * 100),
          { nil: undefined },
        ),
        markupRound: roundArb,
        paymentRound: roundArb,
        equalPayments: fc.option(fc.boolean(), { nil: undefined }),
        allowZeroDown: fc.option(fc.boolean(), { nil: undefined }),
        // Взнос не больше 99,99 % цены: при взносе в диапазоне сумма в рассрочку > 0,
        // иначе ядро (строже эталона) отклоняет вход — это проверяют тесты границ.
        downBounds: fc
          .tuple(fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 0, max: 9999 }))
          .map(([a, b]) => (a <= b ? [a, b] : [b, a])),
        downBpShift: fc.integer({ min: -100, max: 100 }),
        downWhere: fc.integer({ min: 0, max: 1000 }),
        downInRubles: fc.boolean(),
        downAny: fc.oneof(
          { arbitrary: fc.constant(undefined), weight: 7 },
          { arbitrary: fc.integer({ min: 0, max: price }), weight: 1 },
        ),
      })
      .map((g): RefQuoteInput => {
        const [minDownBp = 0, maxDownBp = 0] = g.downBounds;
        const table: Record<number, number> = Object.fromEntries(g.tableOthers);
        if (g.tableHasTerm) table[termMonths] = g.tableOwn;
        else delete table[termMonths];
        const downBp = Math.max(
          0,
          minDownBp + Math.floor(((maxDownBp - minDownBp) * g.downWhere) / 1000) + g.downBpShift,
        );
        const raw = Math.floor((price * downBp) / 10000);
        const near = g.downInRubles ? raw - (raw % 100) : raw;
        return {
          price,
          down: g.downAny ?? near,
          termMonths,
          mode: g.mode,
          base: g.base,
          table,
          perMonthBp: g.perMonthBp,
          linear: g.linear,
          ranges: g.ranges,
          fixed: g.fixed,
          minMarkup: g.minMarkup,
          markupRound: g.markupRound,
          minDownBp,
          maxDownBp,
          allowZeroDown: g.allowZeroDown,
          paymentRound: g.paymentRound,
          equalPayments: g.equalPayments,
        };
      }),
  );

const big = (x: number | undefined): bigint | undefined =>
  x === undefined ? undefined : BigInt(x);
const bigValues = (o: Record<number, number>): Record<number, bigint> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, BigInt(v)]));

/** Вход эталона → вход ядра: денежные поля в bigint, остальное как есть. */
export function toCoreQuoteInput(i: RefQuoteInput): QuoteInput {
  return {
    ...i,
    price: BigInt(i.price),
    down: BigInt(i.down),
    fixed: BigInt(i.fixed),
    minMarkup: big(i.minMarkup),
    markupRound: big(i.markupRound),
    paymentRound: big(i.paymentRound),
    ranges: i.ranges.map((r) => ({
      from: BigInt(r.from),
      to: BigInt(r.to),
      amounts: bigValues(r.amounts),
    })),
  } as QuoteInput;
}

export interface RefRow {
  seq: number;
  due: string;
  amount: number;
  paid: number;
  waived?: number;
}

/** График в любом состоянии оплаты: строки не оплачены, оплачены частично или целиком. */
export const rowsArb: fc.Arbitrary<RefRow[]> = fc
  .array(
    fc.record({
      amount: fc.integer({ min: 1, max: 10_000_000 }),
      state: fc.constantFrom("open", "open", "partial", "paid"),
      share: fc.integer({ min: 1, max: 999 }),
      due: dateArb,
    }),
    { minLength: 1, maxLength: 36, size: "medium" },
  )
  .map((xs) =>
    xs.map((x, i) => ({
      seq: i + 1,
      due: x.due,
      amount: x.amount,
      paid:
        x.state === "paid"
          ? x.amount
          : x.state === "partial"
            ? Math.floor((x.amount * x.share) / 1000)
            : 0,
    })),
  );

export const toCoreRows = (rows: readonly RefRow[]): InstallmentRow[] =>
  rows.map(({ waived, ...r }) => ({
    ...r,
    amount: BigInt(r.amount),
    paid: BigInt(r.paid),
    ...(waived === undefined ? {} : { waived: BigInt(waived) }),
  }));

/** График, где магазин раньше что-то простил (D-083): списание — часть открытого. */
export const rowsWithWaivedArb: fc.Arbitrary<RefRow[]> = rowsArb.chain((rows) =>
  fc
    .array(fc.integer({ min: 0, max: 1000 }), { minLength: rows.length, maxLength: rows.length })
    .map((shares) =>
      rows.map((r, i) => {
        const share = shares[i] ?? 0;
        const waived = Math.floor(((r.amount - r.paid) * share) / 2000);
        return share % 3 === 0 ? r : { ...r, waived };
      }),
    ),
);

export const leftOfRef = (rows: readonly RefRow[]): number =>
  rows.reduce((s, r) => s + r.amount - r.paid, 0);

/** Сумма платежа около остатка: ≤ 0, внутри, ровно остаток, больше остатка. */
export const paymentArb = (left: number) =>
  fc.oneof(
    { arbitrary: fc.integer({ min: -1000, max: 0 }), weight: 1 },
    { arbitrary: fc.integer({ min: 1, max: Math.max(1, left) }), weight: 6 },
    { arbitrary: fc.constant(left), weight: 2 },
    { arbitrary: fc.integer({ min: left + 1, max: left + 1_000_000 }), weight: 1 },
  );
