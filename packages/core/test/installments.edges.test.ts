// Границы и ошибки движка рассрочки (04 §11 п. 3–4). Числа — литералы, в копейках.
import { describe, expect, it } from "vitest";
import {
  allocate,
  CoreError,
  type CoreErrorCode,
  checkDumChr2026,
  type InstallmentRow,
  markup,
  type QuoteInput,
  quote,
  RUB,
  restructure,
  schedule,
  split,
} from "../src/index";

const NB = " ";

function expectCode(run: () => unknown, code: CoreErrorCode): void {
  let caught: unknown;
  try {
    run();
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(CoreError);
  expect((caught as CoreError).code).toBe(code);
}

const row = (seq: number, amount: bigint, paid = 0n): InstallmentRow => ({
  seq,
  due: `2027-0${seq}-10`,
  amount,
  paid,
});

describe("split", () => {
  it("обычный платёж вверх до кратности, последний добирает остаток", () => {
    expect(split(885100n, 3, RUB)).toEqual({ regular: 295100n, last: 294900n, unitUsed: 100n });
  });

  it("кратность не из ряда: 30 ₽ → 10 ₽ → 1 ₽", () => {
    expect(split(1000n, 3, 3000n)).toEqual({ regular: 400n, last: 200n, unitUsed: 100n });
  });

  it("крайний шаг — 1 копейка", () => {
    expect(split(10n, 4, 5000n)).toEqual({ regular: 3n, last: 1n, unitUsed: 1n });
  });

  it("один платёж: последний — весь остаток", () => {
    expect(split(12345n, 1, 5000n)).toEqual({ regular: 15000n, last: 12345n, unitUsed: 5000n });
  });

  it("остаток не делится даже по копейке — split_failed", () => {
    expectCode(() => split(5n, 4, 1n), "split_failed");
    expectCode(() => split(0n, 3, RUB), "split_failed");
  });

  it("число платежей не целое ≥ 1 или кратность ≤ 0 — invalid_argument", () => {
    expectCode(() => split(1000n, 0, RUB), "invalid_argument");
    expectCode(() => split(1000n, 1.5, RUB), "invalid_argument");
    expectCode(() => split(1000n, 3, 0n), "invalid_argument");
  });
});

describe("markup", () => {
  const common = { financed: 750000n, price: 1000000n, termMonths: 3 } as const;

  it("база «цена» и база «сумма в рассрочку»", () => {
    const rule = { mode: "table", table: { 3: 1000 } } as const;
    expect(markup({ ...common, ...rule, base: "price" })).toBe(100000n);
    expect(markup({ ...common, ...rule, base: "financed" })).toBe(75000n);
  });

  it("округление наценки до кратности markupRound", () => {
    const rule = { mode: "per_month", perMonthBp: 333 } as const;
    // 750 000 × 999 / 10 000 = 74 925 коп.
    expect(markup({ ...common, ...rule, base: "financed", markupRound: 1n })).toBe(74925n);
    expect(markup({ ...common, ...rule, base: "financed" })).toBe(74900n);
    expect(markup({ ...common, ...rule, base: "financed", markupRound: 1000n })).toBe(75000n);
  });

  it("fixed — введённая сумма, округлённая до рубля", () => {
    expect(markup({ ...common, base: "financed", mode: "fixed", fixed: 123450n })).toBe(123500n);
    expect(markup({ ...common, base: "financed", mode: "fixed", fixed: 123449n })).toBe(123400n);
  });

  it("минимальная наценка поднимает маленькую", () => {
    const rule = { mode: "fixed", fixed: 10000n } as const;
    expect(markup({ ...common, ...rule, base: "financed", minMarkup: 50000n })).toBe(50000n);
    expect(markup({ ...common, ...rule, base: "financed", minMarkup: 5000n })).toBe(10000n);
  });

  it("срока нет в таблице — no_markup_for_term", () => {
    expectCode(
      () => markup({ ...common, base: "financed", mode: "table", table: { 6: 1800 } }),
      "no_markup_for_term",
    );
  });

  it("price_ranges: границы включительно, первый подходящий диапазон", () => {
    const ranges = [
      { from: 100n, to: 1000000n, amounts: { 3: 200000n } },
      { from: 1000001n, to: 2000000n, amounts: { 3: 600000n } },
    ];
    const at = (price: bigint) =>
      markup({ ...common, price, base: "financed", mode: "price_ranges", ranges });
    expect(at(100n)).toBe(200000n);
    expect(at(1000000n)).toBe(200000n);
    expect(at(1000001n)).toBe(600000n);
    expect(at(2000000n)).toBe(600000n);
    expectCode(() => at(99n), "price_out_of_ranges");
    expectCode(() => at(2000001n), "price_out_of_ranges");
  });

  it("price_ranges: в диапазоне нет суммы для срока — no_markup_for_term", () => {
    const ranges = [{ from: 1n, to: 2000000n, amounts: { 6: 400000n } }];
    expectCode(
      () => markup({ ...common, base: "financed", mode: "price_ranges", ranges }),
      "no_markup_for_term",
    );
  });

  it("неизвестный режим (например, из старого снимка тарифа) — unknown_markup_mode", () => {
    const input = { ...common, base: "financed", mode: "annual", annualBp: 2400 };
    expectCode(
      () => markup(input as unknown as Parameters<typeof markup>[0]),
      "unknown_markup_mode",
    );
  });

  it("цена или сумма в рассрочку ≤ 0, минимальная наценка < 0, кратность ≤ 0 — invalid_argument", () => {
    const rule = { ...common, base: "financed", mode: "fixed", fixed: 10000n } as const;
    expectCode(() => markup({ ...rule, price: 0n }), "invalid_argument");
    expectCode(() => markup({ ...rule, financed: 0n }), "invalid_argument");
    expectCode(() => markup({ ...rule, financed: -1n }), "invalid_argument");
    expectCode(() => markup({ ...rule, minMarkup: -1n }), "invalid_argument");
    expectCode(() => markup({ ...rule, markupRound: 0n }), "invalid_argument");
    expect(markup({ ...rule, minMarkup: 0n })).toBe(10000n);
  });

  it("дробные базисные пункты — invalid_argument", () => {
    expectCode(
      () => markup({ ...common, base: "financed", mode: "per_month", perMonthBp: 1.5 }),
      "invalid_argument",
    );
  });
});

describe("quote: первый взнос", () => {
  const input: QuoteInput = {
    price: 4599000n,
    down: 1000000n,
    termMonths: 6,
    mode: "table",
    base: "financed",
    table: { 6: 1800 },
    minDownBp: 2000,
    maxDownBp: 8000,
  };

  it("границы включительно: 9 198 и 36 792 ₽", () => {
    expect(quote({ ...input, down: 919800n }).down).toBe(919800n);
    expect(quote({ ...input, down: 3679200n }).down).toBe(3679200n);
  });

  it("на копейку меньше минимума или больше максимума — down_out_of_range", () => {
    expectCode(() => quote({ ...input, down: 919799n }), "down_out_of_range");
    expectCode(() => quote({ ...input, down: 3679201n }), "down_out_of_range");
  });

  it("минимум — вверх до рубля, максимум — вниз до рубля", () => {
    // 10 001 коп. × 25 % = 2 500,25 коп. → минимум 26 ₽; × 80 % = 8 000,8 → максимум 80 ₽
    const q = quote({ ...input, price: 10001n, down: 2600n, minDownBp: 2500, maxDownBp: 8000 });
    expect([q.minDown, q.maxDown]).toEqual([2600n, 8000n]);
  });

  it("allowZeroDown — минимум 0 при любом minDownBp", () => {
    const q = quote({ ...input, down: 0n, minDownBp: 3000, allowZeroDown: true });
    expect(q.minDown).toBe(0n);
    expect(q.financed).toBe(4599000n);
  });

  it("кратность платежа по умолчанию — 50 ₽", () => {
    expect(quote(input).unitUsed).toBe(5000n);
  });
});

describe("quote: проверка входа", () => {
  const input: QuoteInput = {
    price: 4599000n,
    down: 1000000n,
    termMonths: 6,
    mode: "table",
    base: "financed",
    table: { 6: 1800 },
    minDownBp: 2000,
    maxDownBp: 8000,
  };

  it("цена ≤ 0 и отрицательный взнос — invalid_argument", () => {
    expectCode(() => quote({ ...input, price: 0n, down: 0n, minDownBp: 0 }), "invalid_argument");
    expectCode(() => quote({ ...input, price: -100n }), "invalid_argument");
    expectCode(() => quote({ ...input, down: -1n, allowZeroDown: true }), "invalid_argument");
  });

  it("границы взноса вне 0–10 000 bp или минимум больше максимума — invalid_argument", () => {
    expectCode(() => quote({ ...input, minDownBp: -1 }), "invalid_argument");
    expectCode(() => quote({ ...input, maxDownBp: 10001 }), "invalid_argument");
    expectCode(() => quote({ ...input, minDownBp: 5000, maxDownBp: 4000 }), "invalid_argument");
    expect(quote({ ...input, down: 919800n, minDownBp: 2000, maxDownBp: 2000 }).maxDown).toBe(
      919800n,
    );
  });

  it("взнос — вся цена: в рассрочку нечего — invalid_argument", () => {
    expectCode(
      () => quote({ ...input, down: 4599000n, minDownBp: 0, maxDownBp: 10000 }),
      "invalid_argument",
    );
  });

  it("отрицательная минимальная наценка и нулевая кратность наценки — invalid_argument", () => {
    expectCode(() => quote({ ...input, minMarkup: -1n }), "invalid_argument");
    expectCode(() => quote({ ...input, markupRound: 0n }), "invalid_argument");
  });

  it("меньше 3 ежемесячных платежей (D-030) — term_too_short", () => {
    expectCode(() => quote({ ...input, termMonths: 2, table: { 2: 600 } }), "term_too_short");
    expectCode(() => quote({ ...input, termMonths: 1, table: { 1: 300 } }), "term_too_short");
    expect(quote({ ...input, termMonths: 3, table: { 3: 1000 } }).termMonths).toBe(3);
  });

  it("произведения больше 2^53 считаются точно", () => {
    // Цена 2^53 − 1 коп.; цена × 3333 bp ≈ 3·10^19 — в number так уже не посчитать.
    const q = quote({
      price: 9007199254740991n,
      down: 0n,
      allowZeroDown: true,
      termMonths: 12,
      mode: "table",
      base: "financed",
      table: { 12: 3333 },
      minDownBp: 0,
      maxDownBp: 8000,
    });
    expect(q).toEqual({
      price: 9007199254740991n,
      down: 0n,
      financed: 9007199254740991n,
      markup: 3002099511605200n,
      total: 12009298766346191n,
      remaining: 12009298766346191n,
      regular: 1000774897200000n,
      last: 1000774897146191n,
      termMonths: 12,
      minDown: 0n,
      maxDown: 7205759403792700n,
      unitUsed: 5000n,
    });
    expect(
      checkDumChr2026({ price: q.price, markup: q.markup, termMonths: 12 }).shareOfPriceBp,
    ).toBe(3333);
  });
});

describe("schedule: даты", () => {
  const q = { termMonths: 3, regular: 100n, last: 100n, remaining: 300n };

  it("день 28 и февраль: дата не прыгает", () => {
    expect(schedule(q, "2027-01-28").map((r) => r.due)).toEqual([
      "2027-01-28",
      "2027-02-28",
      "2027-03-28",
    ]);
  });

  it("36 платежей — три года вперёд", () => {
    const rows = schedule(
      { termMonths: 36, regular: 10n, last: 10n, remaining: 360n },
      "2026-11-15",
    );
    expect(rows.at(-1)).toEqual({ seq: 36, due: "2029-10-15", amount: 10n, paid: 0n });
  });

  it("день 29–31 и 00 — due_day_out_of_range", () => {
    expectCode(() => schedule(q, "2027-01-29"), "due_day_out_of_range");
    expectCode(() => schedule(q, "2027-01-31"), "due_day_out_of_range");
    expectCode(() => schedule(q, "2027-01-00"), "due_day_out_of_range");
  });

  it("не дата YYYY-MM-DD или месяц вне 01–12 — invalid_date", () => {
    expectCode(() => schedule(q, "2027-1-05"), "invalid_date");
    expectCode(() => schedule(q, "05.01.2027"), "invalid_date");
    expectCode(() => schedule(q, "2027-13-05"), "invalid_date");
    expectCode(() => schedule(q, "2027-00-05"), "invalid_date");
  });

  it("платежей меньше одного или не целое число — invalid_argument", () => {
    expectCode(
      () => schedule({ termMonths: 0, regular: 0n, last: 0n, remaining: 0n }, "2027-01-05"),
      "invalid_argument",
    );
    expectCode(() => schedule({ ...q, termMonths: 1.5 }, "2027-01-05"), "invalid_argument");
  });

  it("последний платёж ≤ 0 или больше обычного — invalid_argument", () => {
    expectCode(
      () => schedule({ termMonths: 2, regular: 300n, last: -100n, remaining: 200n }, "2027-01-05"),
      "invalid_argument",
    );
    expectCode(
      () => schedule({ termMonths: 2, regular: 300n, last: 0n, remaining: 300n }, "2027-01-05"),
      "invalid_argument",
    );
    expectCode(
      () => schedule({ termMonths: 2, regular: 100n, last: 200n, remaining: 300n }, "2027-01-05"),
      "invalid_argument",
    );
  });

  it("сумма графика не равна остатку — schedule_sum_mismatch", () => {
    expectCode(() => schedule({ ...q, remaining: 301n }, "2027-01-05"), "schedule_sum_mismatch");
  });
});

describe("allocate", () => {
  const rows = (): InstallmentRow[] => [row(1, 1000n, 1000n), row(2, 1000n, 400n), row(3, 500n)];

  it("FIFO пропускает оплаченные и дозаполняет частичный", () => {
    expect(allocate(rows(), 900n)).toEqual({
      rows: [row(1, 1000n, 1000n), row(2, 1000n, 1000n), row(3, 500n, 300n)],
      allocations: [
        { seq: 2, amount: 600n },
        { seq: 3, amount: 300n },
      ],
    });
  });

  it("«с конца»: сначала первый открытый, потом с конца графика", () => {
    expect(allocate(rows(), 900n, "from_end").allocations).toEqual([
      { seq: 2, amount: 600n },
      { seq: 3, amount: 300n },
    ]);
    const four = [...rows(), row(4, 700n)];
    expect(allocate(four, 1000n, "from_end").allocations).toEqual([
      { seq: 2, amount: 600n },
      { seq: 4, amount: 400n },
    ]);
  });

  it("ровно остаток — всё оплачено", () => {
    const result = allocate(rows(), 1100n);
    expect(result.rows.map((r) => r.paid)).toEqual([1000n, 1000n, 500n]);
  });

  it("не мутирует вход", () => {
    const input = rows();
    const before = structuredClone(input);
    const result = allocate(input, 900n, "from_end");
    expect(input).toEqual(before);
    expect(result.rows[1]).not.toBe(input[1]);
  });

  it("сумма ≤ 0 — amount_not_positive", () => {
    expectCode(() => allocate(rows(), 0n), "amount_not_positive");
    expectCode(() => allocate(rows(), -100n), "amount_not_positive");
  });

  it("больше остатка — amount_exceeds_remaining (это досрочное погашение)", () => {
    expectCode(() => allocate(rows(), 1101n), "amount_exceeds_remaining");
  });

  it("график оплачен или пуст — nothing_to_pay, без совета о досрочном погашении", () => {
    expectCode(() => allocate([row(1, 1000n, 1000n)], 100n), "nothing_to_pay");
    expectCode(() => allocate([], 100n), "nothing_to_pay");
    expect(() => allocate([row(1, 1000n, 1000n)], 100n)).not.toThrow(/досрочн/);
  });
});

describe("restructure", () => {
  const rows = (): InstallmentRow[] => [
    row(1, 10000n, 10000n),
    row(2, 10000n, 2500n),
    row(3, 10000n),
  ];

  it("частичный закрывается на оплаченную сумму, остаток — в новый график", () => {
    const r = restructure(rows(), {
      fromSeq: 2,
      newCount: 2,
      firstDue: "2027-05-10",
      paymentRound: RUB,
    });
    expect(r).toEqual({
      rest: 17500n,
      rows: [
        row(1, 10000n, 10000n),
        row(2, 2500n, 2500n),
        // Номера новых — после всех прежних, включая перенесённый №3 (0027).
        { seq: 4, due: "2027-05-10", amount: 8800n, paid: 0n },
        { seq: 5, due: "2027-06-10", amount: 8700n, paid: 0n },
      ],
    });
  });

  it("кратность по умолчанию — 50 ₽", () => {
    const r = restructure([row(1, 1000000n)], { fromSeq: 1, newCount: 3, firstDue: "2027-05-10" });
    expect(r.rows.map((x) => x.amount)).toEqual([335000n, 335000n, 330000n]);
  });

  it("не мутирует вход и не отдаёт его объекты", () => {
    const input = rows();
    const before = structuredClone(input);
    const r = restructure(input, { fromSeq: 2, newCount: 2, firstDue: "2027-05-10" });
    expect(input).toEqual(before);
    expect(r.rows[0]).not.toBe(input[0]);
  });

  it("нечего переносить — nothing_to_restructure", () => {
    const opts = { newCount: 2, firstDue: "2027-05-10" };
    expectCode(() => restructure(rows(), { ...opts, fromSeq: 4 }), "nothing_to_restructure");
    expectCode(
      () => restructure([row(1, 100n, 100n)], { ...opts, fromSeq: 1 }),
      "nothing_to_restructure",
    );
    expectCode(() => restructure([], { ...opts, fromSeq: 1 }), "nothing_to_restructure");
  });

  it("после разнесения «с конца»: оставшиеся сохраняют номера, новые — после наибольшего", () => {
    // Пример 3 «с конца»: №1 оплачен, №6 оплачен на 2 900 ₽; переносим с №2.
    const rows6 = [
      { seq: 1, due: "2026-12-05", amount: 710000n, paid: 710000n },
      { seq: 2, due: "2027-01-05", amount: 710000n, paid: 0n },
      { seq: 3, due: "2027-02-05", amount: 710000n, paid: 0n },
      { seq: 4, due: "2027-03-05", amount: 710000n, paid: 0n },
      { seq: 5, due: "2027-04-05", amount: 710000n, paid: 0n },
      { seq: 6, due: "2027-05-05", amount: 696800n, paid: 290000n },
    ];
    const r = restructure(rows6, { fromSeq: 2, newCount: 6, firstDue: "2027-02-05" });
    expect(r).toEqual({
      rest: 3246800n,
      rows: [
        { seq: 1, due: "2026-12-05", amount: 710000n, paid: 710000n },
        { seq: 7, due: "2027-02-05", amount: 545000n, paid: 0n },
        { seq: 8, due: "2027-03-05", amount: 545000n, paid: 0n },
        { seq: 9, due: "2027-04-05", amount: 545000n, paid: 0n },
        { seq: 6, due: "2027-05-05", amount: 290000n, paid: 290000n },
        { seq: 10, due: "2027-05-05", amount: 545000n, paid: 0n },
        { seq: 11, due: "2027-06-05", amount: 545000n, paid: 0n },
        { seq: 12, due: "2027-07-05", amount: 521800n, paid: 0n },
      ],
    });
  });

  it("после сторно №1 при оплаченном №2: номера не повторяются", () => {
    const reversed = [
      { seq: 1, due: "2027-01-05", amount: 500000n, paid: 0n },
      { seq: 2, due: "2027-02-05", amount: 500000n, paid: 500000n },
      { seq: 3, due: "2027-03-05", amount: 500000n, paid: 0n },
    ];
    const r = restructure(reversed, { fromSeq: 1, newCount: 4, firstDue: "2027-04-05" });
    expect(r.rows.map((x) => [x.seq, x.due, x.amount])).toEqual([
      [2, "2027-02-05", 500000n],
      [4, "2027-04-05", 250000n],
      [5, "2027-05-05", 250000n],
      [6, "2027-06-05", 250000n],
      [7, "2027-07-05", 250000n],
    ]);
  });

  it("долг после больше, чем до, — debt_increase_forbidden", () => {
    // Испорченные данные: отрицательная оплата раздувает остаток.
    const broken = [row(1, 10000n, -500n)];
    expectCode(
      () => restructure(broken, { fromSeq: 1, newCount: 2, firstDue: "2027-05-10" }),
      "debt_increase_forbidden",
    );
  });
});

describe("checkDumChr2026: сетка и тексты", () => {
  it("потолок по сроку: ≤3 — 6 %, ≤6 — 12 %, ≤12 — 18 %, ≤24 — 33 %, дальше — нет", () => {
    const cap = (termMonths: number) =>
      checkDumChr2026({ price: 1000000n, markup: 0n, termMonths }).capBp;
    expect([3, 4, 6, 7, 12, 13, 24, 25].map(cap)).toEqual([
      600,
      1200,
      1200,
      1800,
      1800,
      3300,
      3300,
      null,
    ]);
  });

  it("срок больше 24 мес и наценка больше трети цены — два предупреждения", () => {
    expect(checkDumChr2026({ price: 300000n, markup: 100001n, termMonths: 30 })).toEqual({
      shareOfPriceBp: 3333,
      capBp: null,
      ok: false,
      warnings: [
        { code: "dum_chr_term", text: "Срок больше 24 месяцев — вне рекомендаций ДУМ ЧР" },
        { code: "dum_chr_third", text: "Наценка больше трети цены товара" },
      ],
    });
  });

  it("ровно треть цены — не предупреждение о трети", () => {
    const c = checkDumChr2026({ price: 300000n, markup: 100000n, termMonths: 30 });
    expect(c.warnings.map((w) => w.code)).toEqual(["dum_chr_term"]);
  });

  it("доля с одним знаком после запятой: «12,5%»", () => {
    const c = checkDumChr2026({ price: 1000000n, markup: 125000n, termMonths: 6 });
    expect(c.warnings[0]?.text).toBe(
      "Наценка 12,5% от цены — ДУМ ЧР рекомендует до 12% на этот срок",
    );
  });

  it("доля меньше 1 %: «0,13%»; тысячи — через неразрывный пробел", () => {
    expect(checkDumChr2026({ price: 800n, markup: 1n, termMonths: 3 }).warnings[0]?.text).toBe(
      "Наценка 0,13% от цены — ДУМ ЧР рекомендует до 6% на этот срок",
    );
    expect(checkDumChr2026({ price: 100n, markup: 2000n, termMonths: 3 }).warnings[0]?.text).toBe(
      `Наценка 2${NB}000% от цены — ДУМ ЧР рекомендует до 6% на этот срок`,
    );
  });

  it("цена ≤ 0 — invalid_argument с понятным текстом", () => {
    expectCode(
      () => checkDumChr2026({ price: 0n, markup: 100n, termMonths: 3 }),
      "invalid_argument",
    );
    expect(() => checkDumChr2026({ price: -1n, markup: 100n, termMonths: 3 })).toThrow(/Цена/);
  });
});

describe("к оплате сейчас (цикл 13)", () => {
  const row = (seq: number, due: string, amount: bigint, paid = 0n) => ({ seq, due, amount, paid });
  it("просроченное и сегодняшнее — вместе; нет такого — ближайший; всё оплачено — 0", async () => {
    const { dueNowOf } = await import("../src");
    const rows = [
      row(1, "2026-10-01", 1000n, 1000n),
      row(2, "2026-11-01", 1000n, 300n),
      row(3, "2026-11-08", 1000n),
      row(4, "2026-12-01", 1000n),
    ];
    expect(dueNowOf(rows, "2026-11-08")).toBe(1700n);
    expect(dueNowOf(rows, "2026-10-15")).toBe(700n);
    expect(dueNowOf([row(1, "2026-10-01", 10n, 10n)], "2026-11-08")).toBe(0n);
  });
});
