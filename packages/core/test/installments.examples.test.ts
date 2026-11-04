// Примеры из нижней части docs/spec/installments.reference.mjs (и таблицы 04 §4.5).
// Ожидаемые числа — литералы из вывода эталона, в копейках.
import { describe, expect, it } from "vitest";
import {
  allocate,
  checkDumChr2026,
  type InstallmentRow,
  type PriceRange,
  type Quote,
  quote,
  RUB,
  remainingOf,
  restructure,
  schedule,
} from "../src/index";

const table = { 3: 1000, 4: 1300, 6: 1800, 9: 2400, 12: 3000 };

/** Пример 2: смартфон 45 990, взнос 10 000, 6 мес, наценка 18 % за срок. */
const quote2 = (): Quote =>
  quote({
    price: 45990n * RUB,
    down: 10000n * RUB,
    termMonths: 6,
    mode: "table",
    base: "financed",
    table,
    minDownBp: 2000,
    maxDownBp: 8000,
  });

describe("пример 1 — плоское приближение «Экспресс»: 6 % в месяц", () => {
  it("наценка 1 350, три платежа по 2 950", () => {
    const q = quote({
      price: 10000n * RUB,
      down: 2500n * RUB,
      termMonths: 3,
      mode: "per_month",
      base: "financed",
      perMonthBp: 600,
      minDownBp: 2500,
      maxDownBp: 8000,
    });
    expect(q).toEqual({
      price: 1000000n,
      down: 250000n,
      financed: 750000n,
      markup: 135000n,
      total: 1135000n,
      remaining: 885000n,
      regular: 295000n,
      last: 295000n,
      termMonths: 3,
      minDown: 250000n,
      maxDown: 800000n,
      unitUsed: 5000n,
    });
  });
});

describe("пример 1б — «Тасним Экспресс» ×1,1801, кратность 1 ₽", () => {
  it("наценка 1 351, график 2 951 + 2 951 + 2 949 = остаток 8 851", () => {
    const q = quote({
      price: 10000n * RUB,
      down: 2500n * RUB,
      termMonths: 3,
      mode: "table",
      base: "financed",
      table: { 3: 1801 },
      minDownBp: 2500,
      maxDownBp: 8000,
      paymentRound: RUB,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last, q.unitUsed]).toEqual([
      135100n,
      1135100n,
      885100n,
      295100n,
      294900n,
      100n,
    ]);
    expect(q.regular * 2n + q.last).toBe(q.remaining);
  });
});

describe("пример 2 — смартфон, таблица 18 % за 6 мес", () => {
  it("наценка 6 478, 7 100 × 5 + 6 968", () => {
    expect(quote2()).toEqual({
      price: 4599000n,
      down: 1000000n,
      financed: 3599000n,
      markup: 647800n,
      total: 5246800n,
      remaining: 4246800n,
      regular: 710000n,
      last: 696800n,
      termMonths: 6,
      minDown: 919800n,
      maxDown: 3679200n,
      unitUsed: 5000n,
    });
  });

  it("график с 5 декабря 2026: шесть дат через месяц, переход года", () => {
    expect(schedule(quote2(), "2026-12-05")).toEqual([
      { seq: 1, due: "2026-12-05", amount: 710000n, paid: 0n },
      { seq: 2, due: "2027-01-05", amount: 710000n, paid: 0n },
      { seq: 3, due: "2027-02-05", amount: 710000n, paid: 0n },
      { seq: 4, due: "2027-03-05", amount: 710000n, paid: 0n },
      { seq: 5, due: "2027-04-05", amount: 710000n, paid: 0n },
      { seq: 6, due: "2027-05-05", amount: 696800n, paid: 0n },
    ]);
  });
});

describe("пример 2б — «равные платежи»", () => {
  it("наценка 6 610 (+132 ₽), шесть платежей по 7 100", () => {
    const q = quote({
      price: 45990n * RUB,
      down: 10000n * RUB,
      termMonths: 6,
      mode: "table",
      base: "financed",
      table,
      minDownBp: 2000,
      maxDownBp: 8000,
      equalPayments: true,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last]).toEqual([
      661000n,
      5260000n,
      4260000n,
      710000n,
      710000n,
    ]);
    expect(q.markup - quote2().markup).toBe(13200n);
  });
});

describe("пример 3 — клиент принёс 10 000 вместо 7 100", () => {
  it("FIFO: №1 7 100, №2 2 900", () => {
    const rows = schedule(quote2(), "2026-12-05");
    expect(allocate(rows, 10000n * RUB).allocations).toEqual([
      { seq: 1, amount: 710000n },
      { seq: 2, amount: 290000n },
    ]);
  });

  it("«с конца»: №1 7 100, №6 2 900", () => {
    const rows = schedule(quote2(), "2026-12-05");
    const { rows: after, allocations } = allocate(rows, 10000n * RUB, "from_end");
    expect(allocations).toEqual([
      { seq: 1, amount: 710000n },
      { seq: 6, amount: 290000n },
    ]);
    expect(after.map((r) => r.paid)).toEqual([710000n, 0n, 0n, 0n, 0n, 290000n]);
  });
});

describe("пример 4 — диван 120 000 без взноса, 12 мес, кратность 100 ₽", () => {
  const base = {
    price: 120000n * RUB,
    down: 0n,
    termMonths: 12,
    mode: "table",
    base: "financed",
    table,
    allowZeroDown: true,
    minDownBp: 0,
    maxDownBp: 8000,
    paymentRound: 100n * RUB,
  } as const;
  const expected = {
    price: 12000000n,
    down: 0n,
    financed: 12000000n,
    markup: 3600000n,
    total: 15600000n,
    remaining: 15600000n,
    regular: 1300000n,
    last: 1300000n,
    termMonths: 12,
    minDown: 0n,
    maxDown: 9600000n,
    unitUsed: 10000n,
  };

  it("наценка 36 000, 13 000 × 12", () => {
    expect(quote(base)).toEqual(expected);
  });

  it("4б — «равные платежи» дают те же числа", () => {
    expect(quote({ ...base, equalPayments: true })).toEqual(expected);
  });
});

describe("пример 5 — реструктуризация после 2 платежей и 3 000 ₽ третьего", () => {
  it("остаток 25 268 = 4 250 × 5 + 4 018; сумма графика до и после — 42 468", () => {
    const rows = schedule(quote2(), "2026-12-05");
    const paidTwo = allocate(rows, 710000n + 710000n).rows;
    const partial = allocate(paidTwo, 3000n * RUB).rows;
    const r = restructure(partial, { fromSeq: 3, newCount: 6, firstDue: "2027-03-05" });
    expect(r.rest).toBe(2526800n);
    expect(r.rows).toEqual([
      { seq: 1, due: "2026-12-05", amount: 710000n, paid: 710000n },
      { seq: 2, due: "2027-01-05", amount: 710000n, paid: 710000n },
      { seq: 3, due: "2027-02-05", amount: 300000n, paid: 300000n },
      // Номера новых — после всех прежних (№1–6), не после оставшихся (0027).
      { seq: 7, due: "2027-03-05", amount: 425000n, paid: 0n },
      { seq: 8, due: "2027-04-05", amount: 425000n, paid: 0n },
      { seq: 9, due: "2027-05-05", amount: 425000n, paid: 0n },
      { seq: 10, due: "2027-06-05", amount: 425000n, paid: 0n },
      { seq: 11, due: "2027-07-05", amount: 425000n, paid: 0n },
      { seq: 12, due: "2027-08-05", amount: 401800n, paid: 0n },
    ]);
    const sum = (xs: readonly InstallmentRow[]) => xs.reduce((s, x) => s + x.amount, 0n);
    expect(sum(partial)).toBe(4246800n);
    expect(sum(r.rows)).toBe(4246800n);
  });
});

describe("пример 6 — маленькая сумма на длинный срок, кратность 100 ₽", () => {
  it("кратность автоматически уменьшена до 10 ₽: 220 × 11 + 180", () => {
    const q = quote({
      price: 3000n * RUB,
      down: 1000n * RUB,
      termMonths: 12,
      mode: "table",
      base: "financed",
      table,
      minDownBp: 2000,
      maxDownBp: 8000,
      paymentRound: 100n * RUB,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last, q.unitUsed]).toEqual([
      60000n,
      360000n,
      260000n,
      22000n,
      18000n,
      1000n,
    ]);
    expect([q.minDown, q.maxDown]).toEqual([60000n, 240000n]);
  });
});

describe("пример 7 — досрочно после 1-го платежа, магазин прощает 2 000", () => {
  it("остаток 35 368 → к оплате 33 368", () => {
    const rows = allocate(schedule(quote2(), "2026-12-05"), 710000n).rows;
    const left = remainingOf(rows);
    expect(left).toBe(3536800n);
    // Прощение — решение магазина в моменте, не формула договора: вычитается из остатка.
    expect(left - 2000n * RUB).toBe(3336800n);
  });
});

describe("пример 8 — линейная формула 9 % + 3 % × n, минимальная наценка 500 ₽", () => {
  const linear = { baseBp: 900, perMonthBp: 300 };

  it("27 % от 24 000 = 6 480; 5 100 × 5 + 4 980", () => {
    const q = quote({
      price: 30000n * RUB,
      down: 6000n * RUB,
      termMonths: 6,
      mode: "linear",
      base: "financed",
      linear,
      minMarkup: 500n * RUB,
      minDownBp: 2000,
      maxDownBp: 8000,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last]).toEqual([
      648000n,
      3648000n,
      3048000n,
      510000n,
      498000n,
    ]);
  });

  it("8б — на 2 000 ₽ по формуле 288 ₽, сработала минимальная 500 ₽: 700 × 3", () => {
    const q = quote({
      price: 2000n * RUB,
      down: 400n * RUB,
      termMonths: 3,
      mode: "linear",
      base: "financed",
      linear,
      minMarkup: 500n * RUB,
      minDownBp: 2000,
      maxDownBp: 8000,
      paymentRound: 10n * RUB,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last, q.unitUsed]).toEqual([
      50000n,
      250000n,
      210000n,
      70000n,
      70000n,
      1000n,
    ]);
  });
});

describe("пример 9 — фиксированная наценка по диапазону цены", () => {
  it("цена до 20 000 ₽, 4 мес → 3 000 ₽; 4 150 × 3 + 4 050", () => {
    const ranges: PriceRange[] = [
      {
        from: 1n * RUB,
        to: 20000n * RUB,
        amounts: { 3: 2000n * RUB, 4: 3000n * RUB, 6: 4000n * RUB },
      },
      {
        from: 20000n * RUB + 1n,
        to: 60000n * RUB,
        amounts: { 3: 6000n * RUB, 4: 9000n * RUB, 6: 12000n * RUB },
      },
    ];
    const q = quote({
      price: 18500n * RUB,
      down: 5000n * RUB,
      termMonths: 4,
      mode: "price_ranges",
      base: "financed",
      ranges,
      minDownBp: 2000,
      maxDownBp: 8000,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last]).toEqual([
      300000n,
      2150000n,
      1650000n,
      415000n,
      405000n,
    ]);
  });
});

describe("пример 10 — проверка по рекомендациям ДУМ ЧР 2026", () => {
  it("пример 2: 14,09 % от цены при рекомендованных 12 % → предупреждение", () => {
    expect(checkDumChr2026({ price: 4599000n, markup: 647800n, termMonths: 6 })).toEqual({
      shareOfPriceBp: 1409,
      capBp: 1200,
      ok: false,
      warnings: [
        {
          code: "dum_chr_cap",
          text: "Наценка 14,09% от цены — ДУМ ЧР рекомендует до 12% на этот срок",
        },
      ],
    });
  });

  it("тариф «12 % от цены за 6 мес»: 5 519 при потолке 5 518,80 → в пределах", () => {
    const q = quote({
      price: 45990n * RUB,
      down: 10000n * RUB,
      termMonths: 6,
      mode: "table",
      base: "price",
      table: { 6: 1200 },
      minDownBp: 2000,
      maxDownBp: 8000,
    });
    expect([q.markup, q.total, q.remaining, q.regular, q.last]).toEqual([
      551900n,
      5150900n,
      4150900n,
      695000n,
      675900n,
    ]);
    expect(checkDumChr2026({ price: q.price, markup: q.markup, termMonths: 6 })).toEqual({
      shareOfPriceBp: 1200,
      capBp: 1200,
      ok: true,
      warnings: [],
    });
  });

  it("пример 1б на 3 мес: 13,51 % при 6 % → предупреждение", () => {
    expect(checkDumChr2026({ price: 1000000n, markup: 135100n, termMonths: 3 })).toEqual({
      shareOfPriceBp: 1351,
      capBp: 600,
      ok: false,
      warnings: [
        {
          code: "dum_chr_cap",
          text: "Наценка 13,51% от цены — ДУМ ЧР рекомендует до 6% на этот срок",
        },
      ],
    });
  });
});
