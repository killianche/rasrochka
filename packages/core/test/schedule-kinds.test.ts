// Виды графика (D-139): раз в 2 недели и свой (сезонный). Цена от вида не
// зависит; сумма графика = остатку до копейки; даты — календарь без времени.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsClamped,
  biweeklySchedule,
  CoreError,
  type CoreErrorCode,
  customSchedule,
  earlyPayoff,
  fillRemainder,
  type Quote,
  quote,
  RUB,
  scheduleFor,
  waiveFromEnd,
  weightedSplit,
} from "../src/index";
import { quoteInputArb, toCoreQuoteInput } from "./arbitraries";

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

const table = { 3: 1000, 6: 1800, 12: 3000 };

/** Пример 2 (04 §4.5): 45 990, взнос 10 000, 6 мес, 18 % — R 42 468 ₽. */
const quote2 = (termMonths = 6): Quote =>
  quote({
    price: 45990n * RUB,
    down: 10000n * RUB,
    termMonths,
    mode: "table",
    base: "financed",
    table,
    minDownBp: 2000,
    maxDownBp: 8000,
  });

const sum = (rows: readonly { amount: bigint }[]) => rows.reduce((s, r) => s + r.amount, 0n);

describe("даты без времени", () => {
  it("addDays: через февраль високосного и не високосного года, через год", () => {
    expect(addDays("2027-02-20", 14)).toBe("2027-03-06");
    expect(addDays("2028-02-20", 14)).toBe("2028-03-05");
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2027-01-31", 0)).toBe("2027-01-31");
  });

  it("addMonthsClamped: 31-е → последний день короткого месяца", () => {
    expect(addMonthsClamped("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsClamped("2027-03-31", 1)).toBe("2027-04-30");
    expect(addMonthsClamped("2026-11-15", 7)).toBe("2027-06-15");
  });

  it("нет такой даты — ошибка, а не тихий сдвиг", () => {
    expectCode(() => addDays("2027-02-30", 1), "invalid_date");
    expectCode(() => addMonthsClamped("2027-13-01", 1), "invalid_date");
    expectCode(() => addDays("15.11.2026", 1), "invalid_date");
  });
});

describe("раз в 2 недели", () => {
  it("2 × срок платежей через 14 дней, обычный вверх до кратности, последний добирает остаток", () => {
    const q = quote2();
    const rows = biweeklySchedule(q, "2027-01-29");
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.due).slice(0, 4)).toEqual([
      "2027-01-29",
      "2027-02-12",
      "2027-02-26",
      "2027-03-12",
    ]);
    expect(rows.at(-1)?.due).toBe("2027-07-02");
    expect(rows.slice(0, 11).every((r) => r.amount === 355000n)).toBe(true);
    expect(rows.at(-1)?.amount).toBe(341800n);
    expect(sum(rows)).toBe(q.remaining);
  });

  it("29–31 число и февраль: дата не прыгает, шаг ровно 14 дней", () => {
    const rows = biweeklySchedule(quote2(3), "2028-01-31");
    expect(rows.map((r) => r.due)).toEqual([
      "2028-01-31",
      "2028-02-14",
      "2028-02-28",
      "2028-03-13",
      "2028-03-27",
      "2028-04-10",
    ]);
  });

  it("помесячный график 31-го не принимает, раз в 2 недели — принимает", () => {
    expectCode(
      () => scheduleFor("monthly", quote2(), { firstDue: "2027-01-31", today: "2026-12-20" }),
      "due_day_out_of_range",
    );
    expect(
      scheduleFor("biweekly", quote2(), { firstDue: "2027-01-31", today: "2026-12-20" }),
    ).toHaveLength(12);
  });

  it("цена та же, что помесячно: сумма графика = остаток для случайных условий", () => {
    fc.assert(
      fc.property(quoteInputArb, (input) => {
        let q: Quote;
        try {
          q = quote(toCoreQuoteInput(input));
        } catch {
          return;
        }
        const monthly = scheduleFor("monthly", q, { firstDue: "2027-01-10", today: "2026-12-20" });
        let biweekly: ReturnType<typeof scheduleFor>;
        try {
          biweekly = scheduleFor("biweekly", q, { firstDue: "2027-01-30", today: "2026-12-20" });
        } catch (e) {
          // Копеечный остаток на десятки платежей не делится «последний ≤ обычного»
          // (697 коп. на 42) — честный отказ, а не другой график.
          expect((e as CoreError).code).toBe("split_failed");
          expect(q.remaining < BigInt(q.termMonths * 2) ** 2n).toBe(true);
          return;
        }
        expect(sum(biweekly)).toBe(sum(monthly));
        expect(sum(biweekly)).toBe(q.remaining);
        expect(biweekly).toHaveLength(q.termMonths * 2);
        const last = biweekly.at(-1)?.amount ?? 0n;
        expect(last > 0n && last <= (biweekly[0]?.amount ?? 0n)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});

describe("свой график", () => {
  const today = "2026-11-15";
  const limits = (remaining: bigint, termMonths = 6) => ({ remaining, termMonths, today });
  const rows = (...pairs: [string, number][]) =>
    pairs.map(([due, rub]) => ({ due, amount: BigInt(Math.round(rub * 100)) }));

  it("сезонный: суммы разные, сумма = остаток до копейки — договор принят как есть", () => {
    const q = quote2();
    const input = rows(
      ["2026-12-15", 3000],
      ["2027-01-15", 3000],
      ["2027-02-15", 3000],
      ["2027-03-15", 3000],
      ["2027-04-30", 15234],
      ["2027-05-31", 15234],
    );
    const out = customSchedule(input, limits(q.remaining));
    expect(out.map((r) => [r.seq, r.due, r.amount])).toEqual(
      input.map((r, i) => [i + 1, r.due, r.amount]),
    );
    expect(sum(out)).toBe(q.remaining);
  });

  it("на копейку больше или меньше остатка — отказ (скрытой наценки нет)", () => {
    const base = rows(["2026-12-15", 10000], ["2027-01-15", 10000], ["2027-02-15", 22468]);
    const ok = customSchedule(base, limits(4246800n, 3));
    expect(sum(ok)).toBe(4246800n);
    const plus = base.map((r, i) => (i === 2 ? { ...r, amount: r.amount + 1n } : r));
    expectCode(() => customSchedule(plus, limits(4246800n, 3)), "schedule_sum_mismatch");
    const minus = base.map((r, i) => (i === 2 ? { ...r, amount: r.amount - 1n } : r));
    expectCode(() => customSchedule(minus, limits(4246800n, 3)), "schedule_sum_mismatch");
  });

  it("меньше 3 платежей и больше предела строк — отказ", () => {
    expectCode(
      () => customSchedule(rows(["2026-12-15", 100], ["2027-02-15", 100]), limits(20000n)),
      "schedule_rows_count",
    );
    const many = Array.from({ length: 61 }, (_, i) => ({
      due: addDays("2026-11-16", i * 3),
      amount: 100n,
    }));
    expectCode(() => customSchedule(many, limits(6100n, 12)), "schedule_rows_count");
  });

  it("даты строго по возрастанию: равные и обратные — отказ", () => {
    expectCode(
      () =>
        customSchedule(
          rows(["2026-12-15", 100], ["2026-12-15", 100], ["2027-02-15", 100]),
          limits(30000n),
        ),
      "schedule_dates_order",
    );
    expectCode(
      () =>
        customSchedule(
          rows(["2027-01-15", 100], ["2026-12-15", 100], ["2027-02-15", 100]),
          limits(30000n),
        ),
      "schedule_dates_order",
    );
  });

  it("первая дата — от завтра до 60 дней", () => {
    const tail: [string, number][] = [
      ["2027-02-15", 100],
      ["2027-03-15", 100],
    ];
    expectCode(
      () => customSchedule(rows(["2026-11-15", 100], ...tail), limits(30000n)),
      "schedule_first_due",
    );
    expectCode(
      () => customSchedule(rows(["2027-01-15", 100], ...tail), limits(30000n)),
      "schedule_first_due",
    );
    expect(customSchedule(rows(["2026-11-16", 100], ...tail), limits(30000n))).toHaveLength(3);
    expect(customSchedule(rows(["2027-01-14", 100], ...tail), limits(30000n))).toHaveLength(3);
  });

  it("полное погашение позже 60 дней (D-030): 60-й день — отказ, 61-й — можно", () => {
    const at = (last: string) =>
      customSchedule(rows(["2026-11-20", 100], ["2026-12-20", 100], [last, 100]), limits(30000n));
    expectCode(() => at(addDays(today, 60)), "schedule_too_short");
    expect(at(addDays(today, 61))).toHaveLength(3);
  });

  it("не дольше срока условий + 1 месяц от сегодня", () => {
    const at = (last: string) =>
      customSchedule(
        rows(["2026-12-15", 100], ["2027-02-15", 100], [last, 100]),
        limits(30000n, 3),
      );
    expect(at("2027-03-15")).toHaveLength(3);
    expectCode(() => at("2027-03-16"), "schedule_too_long");
  });

  it("каждый платёж — от 1 ₽", () => {
    expectCode(
      () =>
        customSchedule(
          [
            { due: "2026-12-15", amount: 99n },
            { due: "2027-01-15", amount: 100n },
            { due: "2027-02-15", amount: 101n },
          ],
          limits(300n),
        ),
      "schedule_amount_min",
    );
  });

  it("не дата — отказ", () => {
    expectCode(
      () =>
        customSchedule(
          rows(["2026-12-15", 100], ["2027-02-30", 100], ["2027-03-15", 100]),
          limits(30000n),
        ),
      "invalid_date",
    );
  });

  it("scheduleFor custom: без строк — ошибка, со строками — проверенный график", () => {
    const q = quote2(3);
    expectCode(
      () => scheduleFor("custom", q, { firstDue: "2026-12-15", today }),
      "schedule_rows_count",
    );
    const custom = rows(["2026-12-15", 10000], ["2027-01-15", 10000], ["2027-02-15", 0]);
    custom[2] = { due: "2027-02-15", amount: q.remaining - 2_000_000n };
    expect(sum(scheduleFor("custom", q, { firstDue: "2026-12-15", rows: custom, today }))).toBe(
      q.remaining,
    );
  });

  it("досрочное погашение и списание магазином — с последних строк неровного графика", () => {
    const g = customSchedule(
      rows(["2026-12-15", 1000], ["2027-01-15", 1000], ["2027-03-15", 8000], ["2027-04-15", 500]),
      limits(1050000n),
    );
    const paidFirst = g.map((r, i) => (i === 0 ? { ...r, paid: r.amount } : r));
    const payoff = earlyPayoff(paidFirst, 50000n);
    expect(payoff.pay).toBe(950000n - 50000n);
    expect(payoff.rows.at(-1)?.waived).toBe(50000n);
    const waived = waiveFromEnd(paidFirst, 70000n);
    expect(waived.rows.map((r) => r.waived ?? 0n)).toEqual([0n, 0n, 20000n, 50000n]);
    expect(sum(waived.rows)).toBe(sum(g));
  });
});

describe("распределить остаток и сезонный помощник", () => {
  it("weightedSplit: доли по весам вниз до кратности, остаток — на последнюю", () => {
    expect(weightedSplit(4246800n, [2, 2, 4, 4, 2, 1], 5000n)).toEqual([
      565000n,
      565000n,
      1130000n,
      1130000n,
      565000n,
      291800n,
    ]);
    const out = weightedSplit(100001n, [1, 1, 1], 100n);
    expect(out.reduce((s, x) => s + x, 0n)).toBe(100001n);
    expect(out.at(-1)).toBe(33401n);
  });

  it("weightedSplit: последний ушёл бы в ноль — кратность мельче", () => {
    const out = weightedSplit(300n, [1, 1, 1], 5000n);
    expect(out).toEqual([100n, 100n, 100n]);
  });

  it("weightedSplit: пустые веса, ноль и отрицательные — ошибка", () => {
    expectCode(() => weightedSplit(100n, [], 100n), "invalid_argument");
    expectCode(() => weightedSplit(100n, [1, 0], 100n), "invalid_argument");
    expectCode(() => weightedSplit(0n, [1], 100n), "amount_not_positive");
    expectCode(() => weightedSplit(100n, [1], 0n), "invalid_argument");
    expectCode(() => weightedSplit(2n, [1, 1, 1], 1n), "split_failed");
  });

  it("fillRemainder: разница поровну на пустые строки, копейки — на последнюю пустую", () => {
    expect(fillRemainder(1000050n, [300000n, null, 100000n, null], 5000n)).toEqual([
      300000n,
      300000n,
      100000n,
      300050n,
    ]);
  });

  it("fillRemainder: пустых нет — разница на последнюю строку", () => {
    expect(fillRemainder(1000n, [300n, 300n, 300n], 100n)).toEqual([300n, 300n, 400n]);
  });

  it("fillRemainder: уже лишнее — ошибка, а не отрицательный платёж", () => {
    expectCode(() => fillRemainder(500n, [300n, 300n, null], 100n), "amount_exceeds_remaining");
    expect(fillRemainder(500n, [300n, 300n], 100n)).toEqual([300n, 200n]);
    expectCode(() => fillRemainder(300n, [300n, 300n], 100n), "amount_exceeds_remaining");
    expectCode(() => fillRemainder(300n, [], 100n), "invalid_argument");
  });
});
