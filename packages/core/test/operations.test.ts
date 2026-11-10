// Операции над договором после подписи (04 §7, D-083): досрочное погашение со
// скидкой, прощение и уменьшение цены с конца, возврат всего товара, отсрочка с
// учётом списанного. Главное свойство: после любой операции долг не больше, чем
// до неё, а сумма графика — ровно подписанная.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  CoreError,
  earlyPayoff,
  type InstallmentRow,
  openSummary,
  remainingOf,
  restructure,
  returnFull,
  waiveFromEnd,
} from "../src/index";

const RUB = 100n;
const R = (rub: number) => BigInt(rub) * RUB;

/** 6 платежей по 7 000 ₽, последний 6 500 ₽; первые `paid` оплачены. */
function plan(paid = 0, extra: Partial<Record<number, Partial<InstallmentRow>>> = {}) {
  const dues = ["2026-12-05", "2027-01-05", "2027-02-05", "2027-03-05", "2027-04-05", "2027-05-05"];
  return dues.map((due, i): InstallmentRow => {
    const amount = i === 5 ? R(6500) : R(7000);
    return { seq: i + 1, due, amount, paid: i < paid ? amount : 0n, ...extra[i + 1] };
  });
}

const total = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + r.amount, 0n);
const waived = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + (r.waived ?? 0n), 0n);
const paidOf = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + r.paid, 0n);

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof CoreError) return e.code;
    throw e;
  }
  return undefined;
}

describe("досрочное погашение (пример 11)", () => {
  it("после первого платежа: скидка 2 000 ₽ — с последнего платежа, остальное — платёж", () => {
    const rows = plan(1);
    const r = earlyPayoff(rows, R(2000));
    expect(remainingOf(rows)).toBe(R(34500));
    expect(r.pay).toBe(R(32500));
    expect(r.discount).toBe(R(2000));
    expect(r.waivers).toEqual([{ seq: 6, amount: R(2000) }]);
    expect(r.allocations).toEqual([
      { seq: 2, amount: R(7000) },
      { seq: 3, amount: R(7000) },
      { seq: 4, amount: R(7000) },
      { seq: 5, amount: R(7000) },
      { seq: 6, amount: R(4500) },
    ]);
    expect(remainingOf(r.rows)).toBe(0n);
    expect(total(r.rows)).toBe(total(rows));
    expect(rows[5]?.waived).toBeUndefined();
  });

  it("без скидки — весь остаток платежом", () => {
    const r = earlyPayoff(plan(4));
    expect(r.pay).toBe(R(13500));
    expect(r.waivers).toEqual([]);
  });

  it("скидка больше последнего платежа ложится на два последних", () => {
    const r = earlyPayoff(plan(1), R(8000));
    expect(r.waivers).toEqual([
      { seq: 6, amount: R(6500) },
      { seq: 5, amount: R(1500) },
    ]);
  });

  it("скидка — меньше остатка и не отрицательная; закрытый договор — нечего платить", () => {
    expect(codeOf(() => earlyPayoff(plan(1), R(34500)))).toBe("discount_out_of_range");
    expect(codeOf(() => earlyPayoff(plan(1), -1n))).toBe("discount_out_of_range");
    expect(codeOf(() => earlyPayoff(plan(6)))).toBe("nothing_to_pay");
  });

  it("частично оплаченный и частично прощённый платёж учитываются", () => {
    const rows = plan(1, { 2: { paid: R(3000) }, 6: { waived: R(500) } });
    const r = earlyPayoff(rows, R(1000));
    expect(r.waivers).toEqual([{ seq: 6, amount: R(1000) }]);
    expect(r.allocations[0]).toEqual({ seq: 2, amount: R(4000) });
    expect(r.pay + r.discount).toBe(remainingOf(rows));
    expect(r.rows[5]?.waived).toBe(R(1500));
  });
});

describe("прощение и уменьшение цены с конца (пример 12)", () => {
  it("3 000 ₽ — с последнего платежа, ближайшие не меняются", () => {
    const r = waiveFromEnd(plan(2), R(3000));
    expect(r.waivers).toEqual([{ seq: 6, amount: R(3000) }]);
    expect(r.closes).toBe(false);
    expect(r.rows.slice(0, 5)).toEqual(plan(2).slice(0, 5));
    expect(remainingOf(r.rows)).toBe(remainingOf(plan(2)) - R(3000));
  });

  it("весь остаток — договор закрывается", () => {
    const rows = plan(4);
    const r = waiveFromEnd(rows, remainingOf(rows));
    expect(r.closes).toBe(true);
    expect(r.waivers).toEqual([
      { seq: 6, amount: R(6500) },
      { seq: 5, amount: R(7000) },
    ]);
  });

  it("сумма — больше нуля и не больше остатка", () => {
    expect(codeOf(() => waiveFromEnd(plan(1), 0n))).toBe("amount_not_positive");
    expect(codeOf(() => waiveFromEnd(plan(1), R(34501)))).toBe("amount_exceeds_remaining");
    expect(codeOf(() => waiveFromEnd(plan(6), R(1)))).toBe("nothing_to_pay");
  });
});

describe("возврат всего товара (пример 13)", () => {
  it("после двух платежей: остаток аннулирован, к возврату — взнос и оплаченное", () => {
    const rows = plan(2);
    const r = returnFull(rows, R(5000));
    expect(r.annulled).toBe(R(27500));
    expect(r.refund).toBe(R(19000));
    expect(remainingOf(r.rows)).toBe(0n);
    expect(paidOf(r.rows)).toBe(paidOf(rows));
    expect(r.waivers.map((w) => w.seq)).toEqual([6, 5, 4, 3]);
  });

  it("взнос — не отрицательный", () => {
    expect(codeOf(() => returnFull(plan(2), -1n))).toBe("invalid_argument");
  });

  it("всё уже оплачено — аннулировать нечего, к возврату всё", () => {
    const r = returnFull(plan(6), 0n);
    expect(r.annulled).toBe(0n);
    expect(r.refund).toBe(total(plan(6)));
  });
});

describe("отсрочка с частично оплаченным и прощённым (пример 14)", () => {
  it("оплаченная часть остаётся на своей дате, списанное не теряется", () => {
    const rows = plan(1, { 2: { paid: R(3000) }, 6: { waived: R(500) } });
    const r = restructure(rows, { fromSeq: 2, newCount: 8, firstDue: "2027-01-10" });
    expect(r.rest).toBe(remainingOf(rows));
    expect(r.rows.find((x) => x.seq === 2)).toMatchObject({ amount: R(3000), paid: R(3000) });
    expect(r.rows.find((x) => x.seq === 6)).toMatchObject({ amount: R(500), waived: R(500) });
    expect(total(r.rows)).toBe(total(rows));
    expect(waived(r.rows)).toBe(waived(rows));
    expect(remainingOf(r.rows)).toBe(remainingOf(rows));
  });
});

describe("сводка открытого графика (было / станет)", () => {
  it("число, обычный и последний платёж, ближайшая и последняя дата", () => {
    expect(openSummary(plan(2))).toEqual({
      count: 4,
      remaining: R(27500),
      regular: R(7000),
      last: R(6500),
      nextDue: "2027-02-05",
      lastDue: "2027-05-05",
    });
    expect(openSummary(plan(6))).toEqual({
      count: 0,
      remaining: 0n,
      regular: null,
      last: null,
      nextDue: null,
      lastDue: null,
    });
  });

  it("частично оплаченный — открытой частью", () => {
    expect(openSummary(plan(5, { 6: { paid: R(1000) } })).regular).toBe(R(5500));
  });

  it("первый оплачен частично — обычный платёж по следующим целым строкам", () => {
    const s = openSummary(plan(2, { 3: { paid: R(5100) } }));
    expect(s.regular).toBe(R(7000));
    expect(s.count).toBe(4);
    expect(s.remaining).toBe(R(1900 + 7000 + 7000 + 6500));
  });
});

// ---------------------------------------------------------------- свойства

/** График в любом состоянии: открыт, частично оплачен, оплачен, частично прощён. */
const rowsArb: fc.Arbitrary<InstallmentRow[]> = fc
  .array(
    fc.record({
      amount: fc.integer({ min: 1, max: 10_000_000 }),
      state: fc.constantFrom("open", "open", "partial", "paid", "waived", "mixed"),
      share: fc.integer({ min: 1, max: 999 }),
    }),
    { minLength: 1, maxLength: 36 },
  )
  .map((xs) =>
    xs.map((x, i): InstallmentRow => {
      const amount = BigInt(x.amount);
      const part = (amount * BigInt(x.share)) / 1000n;
      const month = 1 + (i % 12);
      const due = `${2027 + Math.floor(i / 12)}-${String(month).padStart(2, "0")}-05`;
      const row: InstallmentRow = { seq: i + 1, due, amount, paid: 0n };
      if (x.state === "paid") row.paid = amount;
      if (x.state === "partial") row.paid = part;
      if (x.state === "waived") row.waived = part;
      if (x.state === "mixed") {
        row.paid = part / 2n;
        row.waived = part - part / 2n;
      }
      return row;
    }),
  );

/** Оплаченные и прощённые суммы по номеру строки не уменьшились. */
function expectSettledKept(before: readonly InstallmentRow[], after: readonly InstallmentRow[]) {
  for (const b of before) {
    const a = after.find((r) => r.seq === b.seq);
    expect(a).toBeDefined();
    expect(a?.paid).toBe(b.paid);
    expect((a?.waived ?? 0n) >= (b.waived ?? 0n)).toBe(true);
  }
}

function expectRowsSane(rows: readonly InstallmentRow[]) {
  for (const r of rows) {
    expect(r.amount > 0n).toBe(true);
    expect(r.paid >= 0n && (r.waived ?? 0n) >= 0n).toBe(true);
    expect(r.paid + (r.waived ?? 0n) <= r.amount).toBe(true);
  }
}

const RUNS = 1000;

describe("свойства: после любой операции долг не больше, чем до неё (D-083)", () => {
  it("досрочка: всё закрыто, платёж + скидка = остаток, сумма графика та же", () => {
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 0, max: 1000 }), (rows, share) => {
        const left = remainingOf(rows);
        fc.pre(left > 0n);
        const discount = (left * BigInt(share)) / 1001n;
        const snapshot = structuredClone(rows);
        const r = earlyPayoff(rows, discount);
        expect(rows).toEqual(snapshot);
        expect(r.pay + r.discount).toBe(left);
        expect(r.pay > 0n).toBe(true);
        expect(remainingOf(r.rows)).toBe(0n);
        expect(total(r.rows)).toBe(total(rows));
        expect(r.allocations.reduce((s, a) => s + a.amount, 0n)).toBe(r.pay);
        expect(r.waivers.reduce((s, a) => s + a.amount, 0n)).toBe(r.discount);
        expectRowsSane(r.rows);
      }),
      { numRuns: RUNS },
    );
  });

  it("прощение: долг меньше ровно на сумму, оплаченное не тронуто", () => {
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 1, max: 1000 }), (rows, share) => {
        const left = remainingOf(rows);
        fc.pre(left > 0n);
        const amount = (left * BigInt(share)) / 1000n || 1n;
        const r = waiveFromEnd(rows, amount);
        expect(remainingOf(r.rows)).toBe(left - amount);
        expect(r.closes).toBe(amount === left);
        expect(total(r.rows)).toBe(total(rows));
        expectSettledKept(rows, r.rows);
        expectRowsSane(r.rows);
      }),
      { numRuns: RUNS },
    );
  });

  it("возврат: долг 0, к возврату = взнос + оплачено, оплаченное не тронуто", () => {
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 0, max: 10_000_000 }), (rows, down) => {
        const r = returnFull(rows, BigInt(down));
        expect(remainingOf(r.rows)).toBe(0n);
        expect(r.annulled).toBe(remainingOf(rows));
        expect(r.refund).toBe(BigInt(down) + paidOf(rows));
        expectSettledKept(rows, r.rows);
        expectRowsSane(r.rows);
      }),
      { numRuns: RUNS },
    );
  });

  it("отсрочка: сумма графика и долг те же, ни копейкой больше; оплаченные строки не меняются; даты — то же число", () => {
    fc.assert(
      fc.property(
        rowsArb,
        fc.integer({ min: 0, max: 37 }),
        fc.integer({ min: 1, max: 36 }),
        fc.integer({ min: 1, max: 28 }),
        (rows, fromSeq, newCount, day) => {
          fc.pre(rows.some((r) => r.seq >= fromSeq && r.paid + (r.waived ?? 0n) < r.amount));
          const firstDue = `2028-02-${String(day).padStart(2, "0")}`;
          let r: ReturnType<typeof restructure>;
          try {
            r = restructure(rows, { fromSeq, newCount, firstDue, paymentRound: 1n });
          } catch (e) {
            // Остаток меньше числа платежей в копейках — делить нечего.
            expect((e as CoreError).code).toBe("split_failed");
            return;
          }
          expect(total(r.rows)).toBe(total(rows));
          expect(remainingOf(r.rows)).toBe(remainingOf(rows));
          expect(waived(r.rows)).toBe(waived(rows));
          for (const b of rows) {
            if (b.paid + (b.waived ?? 0n) >= b.amount || b.seq < fromSeq) {
              expect(r.rows.find((a) => a.seq === b.seq)).toEqual(b);
            }
          }
          const fresh = r.rows.filter((a) => !rows.some((b) => b.seq === a.seq));
          expect(fresh.every((a) => a.due.endsWith(`-${String(day).padStart(2, "0")}`))).toBe(true);
          expectRowsSane(r.rows);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("цепочка операций: отсрочка → прощение → досрочка — долг только убывает", () => {
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 1, max: 500 }), (rows, share) => {
        const start = remainingOf(rows);
        fc.pre(start > 1000n);
        const moved = restructure(rows, {
          fromSeq: 1,
          newCount: 3,
          firstDue: "2029-01-05",
          paymentRound: 1n,
        }).rows;
        expect(remainingOf(moved)).toBe(start);
        const forgiven = waiveFromEnd(moved, (start * BigInt(share)) / 1000n || 1n).rows;
        expect(remainingOf(forgiven) < start).toBe(true);
        const closed = earlyPayoff(forgiven).rows;
        expect(remainingOf(closed)).toBe(0n);
        expect(total(closed)).toBe(total(rows));
      }),
      { numRuns: 300 },
    );
  });
});
