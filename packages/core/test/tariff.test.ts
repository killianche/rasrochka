// Тариф магазина целиком (04 §3, 03 US-03, D-043): котировка по условиям
// тарифа, таблица калькулятора по всем срокам, честное «от X ₽/мес» и
// проверка тарифа перед сохранением. Числа — копейки, как в эталоне 04 §4.5.
import { describe, expect, it } from "vitest";
import {
  CoreError,
  type CoreErrorCode,
  lowestMonthly,
  quoteAllTerms,
  quoteTariff,
  RUB,
  suggestOptions,
  type Tariff,
  type TariffIssueCode,
  tariffFromKop,
  validateTariff,
} from "../src/index";

const rub = (n: number) => BigInt(n) * RUB;

/** Пример 2 из 04 §4.5: «таблица», 18 % за 6 мес. Плюс 3 и 10 мес. */
const standard: Tariff = {
  priceMin: rub(1_000),
  priceMax: rub(1_000_000),
  terms: [3, 6, 10],
  rule: { mode: "table", table: { 3: 1000, 6: 1800, 10: 2600 } },
  base: "financed",
  minMarkup: 0n,
  minDownBp: 2000,
  maxDownBp: 8000,
  allowZeroDown: false,
  paymentRound: rub(50),
  equalPayments: false,
};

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

const codes = (t: Tariff): TariffIssueCode[] => validateTariff(t).map((i) => i.code);

describe("quoteTariff", () => {
  it("пример 2: 45 990 ₽, взнос 10 000, 6 мес — 7 100 × 5 + 6 968", () => {
    const q = quoteTariff(standard, { price: rub(45_990), down: rub(10_000), termMonths: 6 });
    expect(q).toMatchObject({
      markup: rub(6_478),
      total: rub(52_468),
      regular: rub(7_100),
      last: rub(6_968),
    });
  });

  it("без взноса — минимальный по тарифу (20 % от цены, вверх до рубля)", () => {
    const q = quoteTariff(standard, { price: rub(45_990), termMonths: 6 });
    expect(q.down).toBe(rub(9_198));
    expect(q.minDown).toBe(rub(9_198));
  });

  it("цена вне границ тарифа и срок не из списка — понятные отказы", () => {
    expectCode(
      () => quoteTariff(standard, { price: rub(999), termMonths: 6 }),
      "price_out_of_tariff",
    );
    expectCode(
      () => quoteTariff(standard, { price: rub(1_000_001), termMonths: 6 }),
      "price_out_of_tariff",
    );
    expectCode(
      () => quoteTariff(standard, { price: rub(45_990), termMonths: 12 }),
      "term_not_in_tariff",
    );
  });

  it("равные платежи и «без взноса» передаются в расчёт", () => {
    const equal = quoteTariff(
      { ...standard, equalPayments: true },
      { price: rub(45_990), down: rub(10_000), termMonths: 6 },
    );
    expect(equal).toMatchObject({ markup: rub(6_610), regular: rub(7_100), last: rub(7_100) });
    const zero = quoteTariff(
      { ...standard, allowZeroDown: true },
      { price: rub(45_990), termMonths: 6 },
    );
    expect(zero.down).toBe(0n);
  });

  it("диапазоны цены: пример 9 — 18 500 ₽, 4 мес → наценка 3 000", () => {
    const ranges: Tariff = {
      ...standard,
      terms: [4],
      rule: {
        mode: "price_ranges",
        ranges: [{ from: rub(100), to: rub(20_000), amounts: { 4: rub(3_000) } }],
      },
      minDownBp: 0,
    };
    const q = quoteTariff(ranges, { price: rub(18_500), down: rub(5_000), termMonths: 4 });
    expect(q).toMatchObject({ markup: rub(3_000), regular: rub(4_150), last: rub(4_050) });
  });
});

describe("quoteAllTerms — таблица калькулятора", () => {
  it("по каждому сроку по возрастанию, при минимальном взносе", () => {
    const options = quoteAllTerms({ ...standard, terms: [10, 3, 6] }, rub(45_990));
    expect(options.map((o) => o.termMonths)).toEqual([3, 6, 10]);
    expect(options.every((o) => o.ok)).toBe(true);
    const six = options[1];
    expect(six?.ok && six.quote.down).toBe(rub(9_198));
  });

  it("срок, по которому посчитать нельзя, — с причиной, остальные считаются", () => {
    const ranges: Tariff = {
      ...standard,
      terms: [3, 6],
      rule: {
        mode: "price_ranges",
        ranges: [{ from: rub(1_000), to: rub(100_000), amounts: { 3: rub(2_000) } }],
      },
    };
    const options = quoteAllTerms(ranges, rub(30_000));
    expect(options[0]?.ok).toBe(true);
    expect(options[1]).toMatchObject({ termMonths: 6, ok: false, code: "no_markup_for_term" });
  });

  it("взнос можно задать: вне границ — отказ по каждому сроку", () => {
    const options = quoteAllTerms(standard, rub(45_990), rub(100));
    expect(options.every((o) => !o.ok && o.code === "down_out_of_range")).toBe(true);
  });

  it("не ошибку ядра не глотает", () => {
    const broken = { ...standard, rule: { mode: "table", table: null } } as unknown as Tariff;
    expect(() => quoteAllTerms(broken, rub(45_990))).toThrow(TypeError);
  });
});

describe("lowestMonthly — «от X ₽/мес»", () => {
  it("наименьший обычный платёж — со сроком и взносом, при которых он такой", () => {
    expect(lowestMonthly(standard, rub(45_990))).toEqual({
      termMonths: 10,
      down: rub(9_198),
      regular: rub(4_650),
    });
  });

  it("при равном платеже — более короткий срок", () => {
    // 3 000 ₽ без взноса: 3 мес без наценки — 1 000 ₽; 6 мес с наценкой
    // 3 000 ₽ (10 000 bp) — тоже 6 000 / 6 = 1 000 ₽.
    const tie: Tariff = {
      ...standard,
      terms: [6, 3],
      rule: { mode: "table", table: { 3: 0, 6: 10_000 } },
      minDownBp: 0,
      paymentRound: RUB,
    };
    expect(lowestMonthly(tie, rub(3_000))).toEqual({
      termMonths: 3,
      down: 0n,
      regular: rub(1_000),
    });
  });

  it("цена вне условий — null: «от X» не показываем", () => {
    expect(lowestMonthly(standard, rub(10))).toBeNull();
  });
});

describe("validateTariff — нельзя сохранить неверный тариф (US-03)", () => {
  it("верный тариф — без замечаний", () => {
    expect(validateTariff(standard)).toEqual([]);
  });

  it("сроки: есть, без повторов, от 3 до 60 месяцев, целые", () => {
    expect(codes({ ...standard, terms: [] })).toEqual(["terms_empty"]);
    expect(codes({ ...standard, terms: [2, 3, 6, 10] })).toContain("term_too_short");
    expect(codes({ ...standard, terms: [3, 6, 10, 61] })).toContain("term_too_long");
    expect(codes({ ...standard, terms: [3, 3, 6, 10] })).toContain("term_duplicate");
    expect(codes({ ...standard, terms: [3, 6.5, 10] })).toContain("term_invalid");
  });

  it("таблица: наценка для каждого срока, целая, от 0 до ×11", () => {
    expect(codes({ ...standard, terms: [3, 6, 10, 12] })).toEqual(["no_markup_for_term"]);
    const bad = (bp: number) =>
      codes({ ...standard, rule: { mode: "table", table: { 3: bp, 6: 1800, 10: 2600 } } });
    expect(bad(-1)).toEqual(["markup_out_of_range"]);
    expect(bad(100_001)).toEqual(["markup_out_of_range"]);
    expect(bad(10.5)).toEqual(["markup_out_of_range"]);
  });

  it("в месяц и линейная: доли в своих границах", () => {
    expect(codes({ ...standard, rule: { mode: "per_month", perMonthBp: 600 } })).toEqual([]);
    expect(codes({ ...standard, rule: { mode: "per_month", perMonthBp: 10_001 } })).toEqual([
      "markup_out_of_range",
    ]);
    expect(
      codes({ ...standard, rule: { mode: "linear", linear: { baseBp: 900, perMonthBp: 300 } } }),
    ).toEqual([]);
    expect(
      codes({ ...standard, rule: { mode: "linear", linear: { baseBp: -1, perMonthBp: 300 } } }),
    ).toEqual(["markup_out_of_range"]);
    expect(
      codes({ ...standard, rule: { mode: "linear", linear: { baseBp: 900, perMonthBp: 10_001 } } }),
    ).toEqual(["markup_out_of_range"]);
  });

  it("диапазоны цены: есть, не пересекаются, суммы в целых рублях, все сроки", () => {
    const range = (from: number, to: number, amounts: Record<number, bigint>) => ({
      from: rub(from),
      to: rub(to),
      amounts,
    });
    const all = { 3: rub(1_000), 6: rub(2_000), 10: rub(3_000) };
    const withRanges = (ranges: ReturnType<typeof range>[]) =>
      codes({ ...standard, rule: { mode: "price_ranges", ranges } });

    expect(withRanges([range(1_000, 20_000, all), range(20_001, 1_000_000, all)])).toEqual([]);
    expect(withRanges([])).toEqual(["ranges_empty"]);
    expect(withRanges([range(20_000, 10_000, all)])).toEqual(["range_invalid"]);
    expect(withRanges([range(0, 1_000_000, all)])).toEqual(["range_invalid"]);
    // Порядок не важен: сортируем по «от», одинаковое «от» — тоже пересечение.
    expect(
      withRanges([
        range(50_001, 1_000_000, all),
        range(1_000, 20_000, all),
        range(20_001, 50_000, all),
      ]),
    ).toEqual([]);
    expect(withRanges([range(1_000, 20_000, all), range(1_000, 1_000_000, all)])).toEqual([
      "ranges_overlap",
    ]);
    expect(withRanges([range(20_001, 1_000_000, all), range(1_000, 20_001, all)])).toEqual([
      "ranges_overlap",
    ]);
    expect(withRanges([range(1_000, 1_000_000, { ...all, 6: rub(2_000) + 50n })])).toEqual([
      "amount_not_whole_rubles",
    ]);
    expect(withRanges([range(1_000, 1_000_000, { ...all, 6: -RUB })])).toEqual([
      "amount_not_whole_rubles",
    ]);
    expect(withRanges([range(1_000, 1_000_000, { 3: rub(1_000), 6: rub(2_000) })])).toEqual([
      "no_markup_for_term",
    ]);
  });

  it("диапазоны идут подряд от наименьшей до наибольшей цены товара (04 §4.1)", () => {
    const all = { 3: rub(1_000), 6: rub(2_000), 10: rub(3_000) };
    const withRanges = (...pairs: Array<[number, number]>) =>
      codes({
        ...standard,
        rule: {
          mode: "price_ranges",
          ranges: pairs.map(([from, to]) => ({ from: rub(from), to: rub(to), amounts: all })),
        },
      });
    expect(withRanges([1_000, 2_000])).toEqual(["ranges_gap"]);
    expect(withRanges([2_000, 1_000_000])).toEqual(["ranges_gap"]);
    expect(withRanges([1_000, 20_000], [20_002, 1_000_000])).toEqual(["ranges_gap"]);
    expect(withRanges([500, 20_000], [20_001, 2_000_000])).toEqual([]);
  });

  it("наценка не больше ×11 цены в каждом режиме — защита от лишней цифры", () => {
    const tooBig = ["markup_out_of_range"];
    // 2 000 bp в месяц × 60 мес = 120 000 bp > 100 000
    expect(
      codes({ ...standard, terms: [3, 60], rule: { mode: "per_month", perMonthBp: 2_000 } }),
    ).toEqual(tooBig);
    expect(
      codes({
        ...standard,
        terms: [3, 60],
        rule: { mode: "linear", linear: { baseBp: 50_000, perMonthBp: 1_000 } },
      }),
    ).toEqual(tooBig);
    const range = { from: rub(1_000), to: rub(1_000_000), amounts: { 3: 0n, 6: 0n, 10: 0n } };
    expect(
      codes({
        ...standard,
        rule: {
          mode: "price_ranges",
          ranges: [{ ...range, amounts: { ...range.amounts, 6: rub(10_000_001) } }],
        },
      }),
    ).toEqual(tooBig);
  });

  it("наценка для срока, которого нет в списке, — замечание, а не тихое хранение", () => {
    const issues = validateTariff({
      ...standard,
      rule: { mode: "table", table: { 3: 1000, 6: 1800, 10: 2600, 12: 3000, 24: 5000 } },
    });
    expect(issues).toEqual([
      {
        field: "markup",
        code: "markup_unknown_term",
        message: "Уберите наценку для сроков, которых нет в списке: 12, 24 мес.",
      },
    ]);
    const ranges = codes({
      ...standard,
      rule: {
        mode: "price_ranges",
        ranges: [
          {
            from: rub(1_000),
            to: rub(1_000_000),
            amounts: { 3: 0n, 6: 0n, 10: 0n, 18: 0n },
          },
        ],
      },
    });
    expect(ranges).toEqual(["markup_unknown_term"]);
  });

  it("для диапазонов без нескольких сроков — все они в подсказке, по порядку", () => {
    const issues = validateTariff({
      ...standard,
      rule: {
        mode: "price_ranges",
        ranges: [
          { from: rub(1_000), to: rub(20_000), amounts: { 3: rub(1_000), 6: rub(2_000) } },
          { from: rub(20_001), to: rub(1_000_000), amounts: { 6: rub(2_000) } },
        ],
      },
    });
    expect(issues).toEqual([
      {
        field: "markup",
        code: "no_markup_for_term",
        message: "Укажите наценку для срока: 3, 10 мес.",
      },
    ]);
  });

  it("цена, взнос, минимальная наценка и кратность платежа", () => {
    expect(codes({ ...standard, priceMin: 0n })).toEqual(["price_bounds_invalid"]);
    expect(codes({ ...standard, priceMax: rub(999) })).toEqual(["price_bounds_invalid"]);
    expect(codes({ ...standard, minDownBp: 9000 })).toEqual(["down_bounds_invalid"]);
    expect(codes({ ...standard, maxDownBp: 10_001 })).toEqual(["down_bounds_invalid"]);
    // «До 100 %» — на рассрочку не остаётся ничего.
    expect(codes({ ...standard, maxDownBp: 10_000 })).toEqual(["down_bounds_invalid"]);
    expect(codes({ ...standard, maxDownBp: 9_900 })).toEqual([]);
    expect(codes({ ...standard, minDownBp: -1 })).toEqual(["down_bounds_invalid"]);
    // Взнос «от» — вся цена: платить частями нечего.
    expect(codes({ ...standard, minDownBp: 10_000, maxDownBp: 10_000 })).toEqual([
      "down_bounds_invalid",
    ]);
    expect(codes({ ...standard, minMarkup: 50n })).toEqual(["min_markup_invalid"]);
    expect(codes({ ...standard, minMarkup: -RUB })).toEqual(["min_markup_invalid"]);
    expect(codes({ ...standard, paymentRound: rub(20) })).toEqual(["payment_round_invalid"]);
  });

  it("у каждой ошибки — поле и текст для человека без запрещённых слов", () => {
    const issues = validateTariff({ ...standard, terms: [], priceMin: 0n, paymentRound: 7n });
    expect(issues.map((i) => i.field).sort()).toEqual(["paymentRound", "priceMin", "terms"]);
    for (const issue of issues) {
      expect(issue.message).not.toMatch(/кредит|за[её]м|процент|ставк|переплат|пен[яи]/i);
      expect(issue.message.length).toBeGreaterThan(5);
    }
  });
});

describe("tariffFromKop — условия из API в ядро", () => {
  it("таблица и умолчания: те же числа, что у тарифа ядра", () => {
    const tariff = tariffFromKop({
      priceMinKop: 100_000,
      priceMaxKop: 100_000_000,
      terms: [3, 6, 10],
      markup: { mode: "table", table: { "3": 1000, "6": 1800, "10": 2600 } },
      downMinBp: 2000,
      downMaxBp: 8000,
    });
    expect(tariff).toEqual(standard);
  });

  it("все формы наценки и заданные поля переводятся без потерь", () => {
    const common = {
      priceMinKop: 100_000,
      priceMaxKop: 100_000_000,
      terms: [4],
      markupBase: "price" as const,
      minMarkupKop: 50_000,
      downMinBp: 0,
      downMaxBp: 8000,
      allowZeroDown: true,
      paymentRoundKop: 1_000,
      equalPayments: true,
    };
    expect(
      tariffFromKop({ ...common, markup: { mode: "per_month", perMonthBp: 600 } }),
    ).toMatchObject({
      rule: { mode: "per_month", perMonthBp: 600 },
      base: "price",
      minMarkup: rub(500),
      allowZeroDown: true,
      paymentRound: rub(10),
      equalPayments: true,
    });
    expect(
      tariffFromKop({ ...common, markup: { mode: "linear", baseBp: 900, perMonthBp: 300 } }).rule,
    ).toEqual({ mode: "linear", linear: { baseBp: 900, perMonthBp: 300 } });
    expect(
      tariffFromKop({
        ...common,
        markup: {
          mode: "price_ranges",
          ranges: [{ fromKop: 100_000, toKop: 2_000_000, amountsKop: { "4": 300_000 } }],
        },
      }).rule,
    ).toEqual({
      mode: "price_ranges",
      ranges: [{ from: rub(1_000), to: rub(20_000), amounts: { 4: rub(3_000) } }],
    });
  });
});

describe("suggestOptions — «подобрать под платёж» (04 §4.4)", () => {
  it("по каждому сроку — наименьший взнос, при котором платёж не больше желаемого", () => {
    const options = suggestOptions(standard, rub(45_990), rub(6_000), 5);
    // 10 мес хватает минимального взноса; 6 и 3 мес — взнос побольше.
    expect(options.map((o) => [o.termMonths, o.quote.down, o.quote.regular])).toEqual([
      [10, rub(9_198), rub(4_650)],
      [6, rub(15_482), rub(6_000)],
      [3, rub(29_626), rub(6_000)],
    ]);
    // Рубль меньше — уже больше желаемого: взнос действительно наименьший.
    const six = quoteTariff(standard, { price: rub(45_990), termMonths: 6, down: rub(15_481) });
    expect(six.regular > rub(6_000)).toBe(true);
  });

  it("на каждом варианте и на случайных ценах: платёж ≤ желаемого, взнос на рубль меньше — уже нет", () => {
    for (let price = 1_000; price <= 400_000; price += 13_777) {
      for (const desired of [500, 2_000, 9_000]) {
        for (const option of suggestOptions(standard, rub(price), rub(desired), 10)) {
          expect(option.quote.regular <= rub(desired)).toBe(true);
          if (option.quote.down > option.quote.minDown) {
            const less = quoteTariff(standard, {
              price: rub(price),
              termMonths: option.termMonths,
              down: option.quote.down - RUB,
            });
            expect(less.regular > rub(desired)).toBe(true);
          }
        }
      }
    }
  });

  it("сначала меньший взнос; при равном — короче срок; не больше limit", () => {
    const cheap: Tariff = {
      ...standard,
      terms: [6, 3, 10],
      rule: { mode: "table", table: { 3: 0, 6: 0, 10: 0 } },
    };
    const options = suggestOptions(cheap, rub(10_000), rub(5_000));
    expect(options.map((o) => o.termMonths)).toEqual([3, 6, 10]);
    expect(options.every((o) => o.quote.down === rub(2_000))).toBe(true);
    expect(suggestOptions(cheap, rub(10_000), rub(5_000), 1)).toHaveLength(1);
  });

  it("цена вне условий, невыполнимый платёж и срок без наценки — пусто или без этого срока", () => {
    expect(suggestOptions(standard, rub(10), rub(1_000))).toEqual([]);
    expect(suggestOptions(standard, rub(45_990), rub(1))).toEqual([]);
    const ranges: Tariff = {
      ...standard,
      terms: [3, 6],
      rule: {
        mode: "price_ranges",
        ranges: [{ from: rub(1_000), to: rub(100_000), amounts: { 3: rub(2_000) } }],
      },
    };
    expect(suggestOptions(ranges, rub(30_000), rub(20_000)).map((o) => o.termMonths)).toEqual([3]);
    const narrow: Tariff = { ...standard, minDownBp: 9_999, maxDownBp: 9_999 };
    expect(suggestOptions(narrow, rub(1_001), rub(1_000))).toEqual([]);
  });

  it("старые условия со взносом до 100 %: варианты есть, взнос всегда меньше цены", () => {
    const full: Tariff = { ...standard, maxDownBp: 10_000 };
    const options = suggestOptions(full, rub(45_990), rub(6_000));
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((o) => o.quote.down < rub(45_990))).toBe(true);
  });

  it("желаемый платёж — больше нуля; не ошибку ядра не глотает", () => {
    expectCode(() => suggestOptions(standard, rub(45_990), 0n), "invalid_argument");
    const broken = { ...standard, rule: { mode: "table", table: null } } as unknown as Tariff;
    expect(() => suggestOptions(broken, rub(45_990), rub(5_000))).toThrow(TypeError);
  });
});
