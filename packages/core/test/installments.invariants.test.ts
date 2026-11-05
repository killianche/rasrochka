// Инварианты движка (04 §11 п. 2, D-027): проверяются на ядре без эталона.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  allocate,
  CoreError,
  type InstallmentRow,
  onlyLater,
  type Quote,
  quote,
  replayPayments,
  restructure,
  schedule,
} from "../src/index";
import {
  dateArb,
  laterDateArb,
  quoteInputArb,
  roundArb,
  rowsArb,
  termArb,
  toCoreQuoteInput,
  toCoreRows,
} from "./arbitraries";

const RUNS = 1000;

const validDateArb = dateArb.filter((d) => Number(d.slice(8)) <= 28);
const total = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + r.amount, 0n);
const paidTotal = (rows: readonly InstallmentRow[]) => rows.reduce((s, r) => s + r.paid, 0n);
const leftOf = (rows: readonly InstallmentRow[]) => total(rows) - paidTotal(rows);

/** Номера строк уникальны, строки идут по (дата, номер). */
function expectUniqueSortedSeq(rows: readonly InstallmentRow[]): void {
  const seqs = rows.map((r) => r.seq);
  expect(new Set(seqs).size).toBe(seqs.length);
  const keys = rows.map((r) => `${r.due}#${String(r.seq).padStart(6, "0")}`);
  expect(keys).toEqual([...keys].sort());
}

/** Реструктуризация или undefined, если переносить нечего или остаток мал для числа платежей. */
function tryRestructure(
  rows: readonly InstallmentRow[],
  opts: Parameters<typeof restructure>[1],
): ReturnType<typeof restructure> | undefined {
  try {
    return restructure(rows, opts);
  } catch (e) {
    expect(e).toBeInstanceOf(CoreError);
    expect(["nothing_to_restructure", "split_failed", "restructure_earlier_forbidden"]).toContain(
      (e as CoreError).code,
    );
    return undefined;
  }
}

/** Котировка или undefined, если вход вне правил тарифа (тогда ядро бросает CoreError). */
function tryQuote(input: Parameters<typeof toCoreQuoteInput>[0]): Quote | undefined {
  try {
    return quote(toCoreQuoteInput(input));
  } catch (e) {
    expect(e).toBeInstanceOf(CoreError);
    return undefined;
  }
}

/** Платежи долями остатка (‰) в случайном порядке разнесения. */
const paymentsArb = fc.array(
  fc.tuple(
    fc.integer({ min: 1, max: 1000 }),
    fc.constantFrom("fifo" as const, "from_end" as const),
  ),
  { maxLength: 12 },
);

function pay(rows: InstallmentRow[], payments: [number, "fifo" | "from_end"][]): InstallmentRow[] {
  let current = rows;
  for (const [permille, order] of payments) {
    const left = leftOf(current);
    if (left === 0n) break;
    const share = (left * BigInt(permille)) / 1000n;
    current = allocate(current, share > 0n ? share : 1n, order).rows;
  }
  return current;
}

describe("инварианты котировки и графика", () => {
  it("итог = цена + наценка; остаток = итог − взнос; 0 < последний ≤ обычного", () => {
    fc.assert(
      fc.property(quoteInputArb, (input) => {
        const q = tryQuote(input);
        if (!q) return;
        expect(q.total).toBe(q.price + q.markup);
        expect(q.remaining).toBe(q.total - q.down);
        expect(q.last > 0n).toBe(true);
        expect(q.last <= q.regular).toBe(true);
        expect(q.regular % q.unitUsed).toBe(0n);
      }),
      { numRuns: RUNS },
    );
  });

  it("сумма графика = остатку, все платежи > 0, номера 1…n", () => {
    fc.assert(
      fc.property(quoteInputArb, validDateArb, (input, firstDue) => {
        const q = tryQuote(input);
        if (!q) return;
        const rows = schedule(q, firstDue);
        expect(total(rows)).toBe(q.remaining);
        expect(rows.every((r) => r.amount > 0n && r.paid === 0n)).toBe(true);
        expect(rows.map((r) => r.seq)).toEqual(rows.map((_, i) => i + 1));
      }),
      { numRuns: RUNS },
    );
  });
});

describe("инварианты разнесения", () => {
  it("раскладывается ровно сумма платежа, paid не больше суммы строки, оплачено + остаток = R", () => {
    fc.assert(
      fc.property(quoteInputArb, paymentsArb, (input, payments) => {
        const q = tryQuote(input);
        if (!q) return;
        let rows = schedule(q, "2027-01-15");
        for (const [permille, order] of payments) {
          const left = leftOf(rows);
          if (left === 0n) break;
          const share = (left * BigInt(permille)) / 1000n;
          const amount = share > 0n ? share : 1n;
          const result = allocate(rows, amount, order);
          expect(result.allocations.reduce((s, a) => s + a.amount, 0n)).toBe(amount);
          expect(result.allocations.every((a) => a.amount > 0n)).toBe(true);
          expect(result.rows.every((r) => r.paid >= 0n && r.paid <= r.amount)).toBe(true);
          expect(paidTotal(result.rows)).toBe(paidTotal(rows) + amount);
          expect(total(result.rows)).toBe(q.remaining);
          rows = result.rows;
        }
        // Больше остатка не разносится; по оплаченному графику — «нечего платить».
        const left = leftOf(rows);
        expect(() => allocate(rows, left + 1n)).toThrowError(
          expect.objectContaining({
            code: left === 0n ? "nothing_to_pay" : "amount_exceeds_remaining",
          }),
        );
      }),
      { numRuns: RUNS },
    );
  });
});

// Сторно (04 §6.2, E1.5): платёж отменяют — остальные разносятся заново.
describe("инварианты повторного разнесения и сторно", () => {
  /** Суммы платежей по долям остатка; каждый — не больше того, что осталось. */
  function amountsFor(rows: readonly InstallmentRow[], permilles: readonly number[]): bigint[] {
    let left = leftOf(rows);
    const out: bigint[] = [];
    for (const permille of permilles) {
      if (left === 0n) break;
      const share = (left * BigInt(permille)) / 1000n;
      const amount = share > 0n ? share : 1n;
      out.push(amount);
      left -= amount;
    }
    return out;
  }

  it("повтор платежей по порядку = их приём по одному; сумма до = сумма после", () => {
    fc.assert(
      fc.property(
        quoteInputArb,
        paymentsArb,
        fc.constantFrom("fifo", "from_end"),
        (input, ps, order) => {
          const q = tryQuote(input);
          if (!q) return;
          const fresh = schedule(q, "2027-01-15");
          const amounts = amountsFor(
            fresh,
            ps.map(([p]) => p),
          );
          let oneByOne = fresh;
          const expected = amounts.map((amount) => {
            const r = allocate(oneByOne, amount, order);
            oneByOne = r.rows;
            return r.allocations;
          });
          const payments = amounts.map((amount, i) => ({ id: `p${i}`, amount }));
          const replay = replayPayments(oneByOne, payments, order);
          expect(replay.rows).toEqual(oneByOne);
          expect(replay.payments.map((p) => p.allocations)).toEqual(expected);
          expect(paidTotal(replay.rows)).toBe(amounts.reduce((s, a) => s + a, 0n));
          expect(total(replay.rows)).toBe(total(fresh));
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("сторно: без отменённого платежа оплачено ровно на его сумму меньше, строки в пределах", () => {
    fc.assert(
      fc.property(
        quoteInputArb,
        paymentsArb,
        fc.nat(),
        fc.constantFrom("fifo", "from_end"),
        (input, ps, pick, order) => {
          const q = tryQuote(input);
          if (!q) return;
          const fresh = schedule(q, "2027-01-15");
          const amounts = amountsFor(
            fresh,
            ps.map(([p]) => p),
          );
          if (amounts.length === 0) return;
          const payments = amounts.map((amount, i) => ({ id: `p${i}`, amount }));
          const before = replayPayments(fresh, payments, order);
          const cut = pick % payments.length;
          const after = replayPayments(
            fresh,
            payments.filter((_, i) => i !== cut),
            order,
          );
          const reversed = payments[cut]?.amount ?? 0n;
          expect(paidTotal(after.rows)).toBe(paidTotal(before.rows) - reversed);
          expect(after.rows.every((r) => r.paid >= 0n && r.paid <= r.amount)).toBe(true);
          for (const p of after.payments) {
            const amount = payments.find((x) => x.id === p.id)?.amount;
            expect(p.allocations.reduce((s, a) => s + a.amount, 0n)).toBe(amount);
          }
          // Отменили и снова приняли ту же сумму последней — оплачено как до сторно.
          const again = replayPayments(
            fresh,
            [...payments.filter((_, i) => i !== cut), payments[cut]!],
            order,
          );
          expect(paidTotal(again.rows)).toBe(paidTotal(before.rows));
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("пустой список платежей — график без оплат", () => {
    const rows: InstallmentRow[] = [
      { seq: 1, due: "2027-01-15", amount: 100n, paid: 100n },
      { seq: 2, due: "2027-02-15", amount: 100n, paid: 30n },
    ];
    expect(replayPayments(rows, []).rows.map((r) => r.paid)).toEqual([0n, 0n]);
  });
});

describe("инварианты реструктуризации", () => {
  it("долг не растёт, оплаченное и остаток сохраняются", () => {
    fc.assert(
      fc.property(
        quoteInputArb,
        paymentsArb,
        fc.integer({ min: 1, max: 37 }),
        termArb,
        validDateArb,
        roundArb,
        (input, payments, fromSeq, newCount, firstDue, paymentRound) => {
          const q = tryQuote(input);
          if (!q) return;
          const rows = pay(schedule(q, "2027-01-15"), payments);
          const result = tryRestructure(rows, {
            fromSeq,
            newCount,
            firstDue,
            paymentRound: paymentRound === undefined ? undefined : BigInt(paymentRound),
          });
          if (!result) return;
          expect(total(result.rows) <= total(rows)).toBe(true);
          expect(paidTotal(result.rows)).toBe(paidTotal(rows));
          expect(leftOf(result.rows)).toBe(leftOf(rows));
          // Отсрочка — не ускорение: к любой дате открыто не больше, чем было (ревью цикла 7).
          expect(onlyLater(rows, result.rows)).toBe(true);
          expect(result.rows.every((r) => r.amount > 0n && r.paid <= r.amount)).toBe(true);
          expectUniqueSortedSeq(result.rows);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("номера строк уникальны при любом состоянии оплаты (в т. ч. «с конца» и после сторно)", () => {
    // rowsArb оплачивает строки в любом порядке: поздние оплачены, ранние открыты.
    const input = rowsArb.chain((rows) =>
      fc.tuple(
        fc.constant(rows),
        fc.integer({ min: 1, max: rows.length }),
        fc.oneof(validDateArb, laterDateArb(rows)),
      ),
    );
    let checked = 0;
    fc.assert(
      fc.property(input, termArb, ([rows, fromSeq, firstDue], newCount) => {
        const result = tryRestructure(toCoreRows(rows), { fromSeq, newCount, firstDue });
        if (!result) return;
        checked += 1;
        expectUniqueSortedSeq(result.rows);
      }),
      { numRuns: RUNS },
    );
    expect(checked).toBeGreaterThan(RUNS * 0.5);
  });
});

describe("график по календарю (цикл 6, угол 2а)", () => {
  // Любой день 1–28, любой месяц, срок до 60 платежей: каждый платёж — то же
  // число следующего месяца, дата существует в календаре (февраль, 29 февраля
  // високосного года не нужен — число ≤ 28), год переходит в январе.
  it("то же число каждый месяц, настоящие даты, переход года", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2024, max: 2040 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 60 }),
        (year, month, day, n) => {
          const first = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const rows = schedule(
            { termMonths: n, regular: 100n, last: 100n, remaining: 100n * BigInt(n) },
            first,
          );
          rows.forEach((r, i) => {
            const at = new Date(Date.UTC(year, month - 1 + i, day));
            expect(r.due).toBe(at.toISOString().slice(0, 10));
            expect(Number(r.due.slice(8))).toBe(day);
          });
        },
      ),
      { numRuns: 3000 },
    );
  });

  it("29, 30, 31 число — не день платежа (D-021): ошибка, а не сдвиг", () => {
    for (const d of ["2027-01-29", "2027-01-30", "2027-01-31", "2028-02-29"]) {
      expect(() =>
        schedule({ termMonths: 3, regular: 100n, last: 100n, remaining: 300n }, d),
      ).toThrow();
    }
  });
});
