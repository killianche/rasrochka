// Разностные тесты: ядро на bigint даёт то же, что эталон на number, на случайных входах.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  allocate,
  checkDumChr2026,
  earlyPayoff,
  markup,
  type Quote,
  quote,
  restructure,
  returnFull,
  schedule,
  split,
  waiveFromEnd,
} from "../src/index";
import {
  dateArb,
  laterDateArb,
  leftOfRef,
  paymentArb,
  quoteInputArb,
  type RefQuoteInput,
  roundArb,
  rowsArb,
  rowsWithWaivedArb,
  termArb,
  toCoreQuoteInput,
  toCoreRows,
} from "./arbitraries";
import { codeForReferenceError, type Outcome, sameAsReference } from "./compare";
import { ref } from "./reference";

const RUNS = 2000;

/** Счётчик исходов: разностный тест без успешных сравнений ничего не доказывает. */
function outcomes() {
  const seen: Record<Outcome, number> = { same: 0, both_threw: 0 };
  return {
    seen,
    add: (o: Outcome) => {
      seen[o] += 1;
      return o;
    },
  };
}

const unitArb = fc.oneof(
  fc.constantFrom(1, 100, 1000, 5000, 10000),
  fc.integer({ min: 1, max: 20000 }),
);

/** Какие ветви котировки встретились среди успешных сравнений. */
function quoteFeatures(input: RefQuoteInput, q: Quote): string[] {
  const features = [`mode:${input.mode}`, `base:${input.base}`];
  if (input.equalPayments) features.push("equalPayments");
  if (input.allowZeroDown) features.push("allowZeroDown");
  if (!input.equalPayments && input.minMarkup && q.markup === BigInt(input.minMarkup)) {
    features.push("minMarkup");
  }
  if (q.unitUsed < BigInt(input.paymentRound ?? 5000)) features.push("unitFallback");
  return features;
}

describe("ядро = эталон", () => {
  it("split: остаток, число платежей, кратность", () => {
    const o = outcomes();
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 10_000_000_000 }),
        termArb,
        unitArb,
        (remaining, n, unit) => {
          o.add(
            sameAsReference(
              () => ref.split(remaining, n, unit),
              () => split(BigInt(remaining), n, BigInt(unit)),
            ),
          );
        },
      ),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS * 0.8);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("markup: все режимы, база, минимальная наценка, округление", () => {
    const o = outcomes();
    fc.assert(
      fc.property(quoteInputArb, (input) => {
        const financed = input.price - input.down;
        const coreInput = { ...toCoreQuoteInput(input), financed: BigInt(financed) };
        if (financed <= 0) {
          // Ядро строже эталона: нечего продавать в рассрочку — вход отклоняется.
          expect(() => markup(coreInput)).toThrowError(
            expect.objectContaining({ code: "invalid_argument" }),
          );
          return;
        }
        o.add(
          sameAsReference(
            () => ref.markup({ ...input, financed }),
            () => markup(coreInput),
          ),
        );
      }),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS * 0.7);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("quote: все режимы наценки, равные платежи, без взноса", () => {
    const runs = 4000;
    const o = outcomes();
    const features = new Set<string>();
    let shortTerms = 0;
    fc.assert(
      fc.property(quoteInputArb, (input) => {
        const coreInput = toCoreQuoteInput(input);
        if (input.termMonths < 3) shortTerms += 1;
        if (
          o.add(
            sameAsReference(
              () => ref.quote(input),
              () => quote(coreInput),
            ),
          ) === "same"
        ) {
          for (const f of quoteFeatures(input, quote(coreInput))) features.add(f);
        }
      }),
      { numRuns: runs },
    );
    expect(o.seen.same).toBeGreaterThan(runs * 0.4);
    expect(o.seen.both_threw).toBeGreaterThan(0);
    // Сроки 1–2 мес. (D-030) встречаются, и коды ошибок сверены внутри sameAsReference.
    expect(shortTerms).toBeGreaterThan(0);
    expect([...features].sort()).toEqual([
      "allowZeroDown",
      "base:financed",
      "base:price",
      "equalPayments",
      "minMarkup",
      "mode:fixed",
      "mode:linear",
      "mode:per_month",
      "mode:price_ranges",
      "mode:table",
      "unitFallback",
    ]);
  });

  it("schedule: график по котировке и дате первого платежа", () => {
    const o = outcomes();
    fc.assert(
      fc.property(quoteInputArb, dateArb, (input, firstDue) => {
        let refQuote: ReturnType<typeof ref.quote>;
        try {
          refQuote = ref.quote(input);
        } catch {
          return;
        }
        const coreQuote = quote(toCoreQuoteInput(input));
        o.add(
          sameAsReference(
            () => ref.schedule(refQuote, firstDue),
            () => schedule(coreQuote, firstDue),
          ),
        );
      }),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS * 0.3);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("allocate: FIFO и «с конца», ядро не мутирует вход", () => {
    const o = outcomes();
    const input = rowsArb.chain((rows) =>
      fc.tuple(
        fc.constant(rows),
        paymentArb(leftOfRef(rows)),
        fc.constantFrom(undefined, "fifo" as const, "from_end" as const),
      ),
    );
    fc.assert(
      fc.property(input, ([rows, amount, order]) => {
        const refRows = structuredClone(rows);
        const coreRows = toCoreRows(rows);
        const snapshot = structuredClone(coreRows);
        o.add(
          sameAsReference(
            // Эталон мутирует строки — сравниваем их состояние после разнесения.
            () => {
              const allocations = ref.allocate(refRows, amount, order);
              return { rows: refRows, allocations };
            },
            () => allocate(coreRows, BigInt(amount), order),
            // По оплаченному графику эталон говорит «больше остатка 0», ядро — «нечего платить».
            (e) =>
              amount > 0 && leftOfRef(rows) === 0 ? "nothing_to_pay" : codeForReferenceError(e),
          ),
        );
        expect(coreRows).toEqual(snapshot);
      }),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS * 0.6);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("restructure: любой этап оплаты, любой fromSeq, ядро не мутирует вход", () => {
    const o = outcomes();
    // fromSeq — в пределах графика и на один дальше (тогда переносить нечего).
    // Дата — случайная (часто раньше прежнего срока: оба отказывают) или позже графика.
    const rowsAndFrom = rowsWithWaivedArb.chain((rows) =>
      fc.tuple(
        fc.constant(rows),
        fc.integer({ min: 0, max: rows.length + 1 }),
        fc.oneof(dateArb, laterDateArb(rows)),
      ),
    );
    fc.assert(
      fc.property(
        rowsAndFrom,
        termArb,
        roundArb,
        ([rows, fromSeq, firstDue], newCount, paymentRound) => {
          const coreRows = toCoreRows(rows);
          const snapshot = structuredClone(coreRows);
          o.add(
            sameAsReference(
              () =>
                ref.restructure(structuredClone(rows), {
                  fromSeq,
                  newCount,
                  firstDue,
                  paymentRound,
                }),
              () =>
                restructure(coreRows, {
                  fromSeq,
                  newCount,
                  firstDue,
                  paymentRound: paymentRound === undefined ? undefined : BigInt(paymentRound),
                }),
              // Переносить нечего: эталон падает на делении нуля, ядро говорит прямо.
              (e) =>
                rows.some((r) => r.seq >= fromSeq && r.paid + (r.waived ?? 0) < r.amount)
                  ? codeForReferenceError(e)
                  : "nothing_to_restructure",
            ),
          );
          expect(coreRows).toEqual(snapshot);
        },
      ),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS * 0.5);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("операции после подписи (D-083): досрочка, прощение, возврат — то же, что эталон", () => {
    const o = outcomes();
    fc.assert(
      fc.property(rowsWithWaivedArb, fc.integer({ min: -10, max: 20_000_000 }), (rows, amount) => {
        const coreRows = toCoreRows(rows);
        const snapshot = structuredClone(coreRows);
        const cases: [() => unknown, () => unknown][] = [
          [
            () => ref.earlyPayoff(structuredClone(rows), amount),
            () => earlyPayoff(coreRows, BigInt(amount)),
          ],
          [() => ref.earlyPayoff(structuredClone(rows)), () => earlyPayoff(coreRows)],
          [
            () => ref.waiveFromEnd(structuredClone(rows), amount),
            () => waiveFromEnd(coreRows, BigInt(amount)),
          ],
          [
            () => ref.returnFull(structuredClone(rows), amount),
            () => returnFull(coreRows, BigInt(amount)),
          ],
        ];
        for (const [runRef, runCore] of cases) o.add(sameAsReference(runRef, runCore));
        expect(coreRows).toEqual(snapshot);
      }),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBeGreaterThan(RUNS);
    expect(o.seen.both_threw).toBeGreaterThan(0);
  });

  it("checkDumChr2026: доля, потолок, предупреждения и их тексты", () => {
    const o = outcomes();
    const codes = new Set<string>();
    const input = fc.integer({ min: 1, max: 10_000_000_000 }).chain((price) =>
      fc.tuple(
        fc.constant(price),
        fc.oneof(
          fc.integer({ min: 0, max: 2000 }).map((k) => Math.floor((price * k) / 1000)),
          fc.integer({ min: 0, max: 100_000_000_000 }),
        ),
        fc.integer({ min: -3, max: 60 }),
      ),
    );
    fc.assert(
      fc.property(input, ([price, m, termMonths]) => {
        o.add(
          sameAsReference(
            () => ref.checkDumChr2026({ price, markup: m, termMonths }),
            () => checkDumChr2026({ price: BigInt(price), markup: BigInt(m), termMonths }),
          ),
        );
        for (const w of ref.checkDumChr2026({ price, markup: m, termMonths }).warnings) {
          codes.add(w.code);
        }
      }),
      { numRuns: RUNS },
    );
    expect(o.seen.same).toBe(RUNS);
    expect([...codes].sort()).toEqual(["dum_chr_cap", "dum_chr_term", "dum_chr_third"]);
  });
});
