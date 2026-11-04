// Свойства (fast-check): договор, который сервер пишет в базу, — это та же
// котировка, что в калькуляторе, на тысячах случайных условий: график договора =
// график котировки, сумма платежей = итог − взнос, итог = цена + наценка.
import type { ContractDraftBody, TariffDto } from "@rasrochka/contracts";
import { CoreError, downRange, quoteTariff, schedule, tariffFromKop } from "@rasrochka/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { draftPayload, itemsTotal, priceContract } from "./pricing";

const termsArb = fc.uniqueArray(fc.integer({ min: 3, max: 60 }), { minLength: 1, maxLength: 6 });

const tariffArb = termsArb.chain((terms) =>
  fc.record({
    terms: fc.constant(terms.sort((a, b) => a - b)),
    table: fc.tuple(...terms.map(() => fc.integer({ min: 0, max: 20_000 }))),
    downMinBp: fc.integer({ min: 0, max: 5_000 }),
    extraDownBp: fc.integer({ min: 0, max: 4_000 }),
    allowZeroDown: fc.boolean(),
    paymentRoundKop: fc.constantFrom(100, 1000, 5000, 10000),
    equalPayments: fc.boolean(),
    markupBase: fc.constantFrom("financed" as const, "price" as const),
  }),
);

const itemsArb = fc.array(
  fc.record({
    name: fc.constant("Товар"),
    qty: fc.integer({ min: 1, max: 5 }),
    // Целые рубли и копейки — от 1 ₽ до 500 000 ₽ за штуку.
    unitPriceKop: fc.oneof(
      fc.integer({ min: 1, max: 500_000 }).map((r) => r * 100),
      fc.integer({ min: 100, max: 50_000_000 }),
    ),
  }),
  { minLength: 1, maxLength: 5 },
);

const dueArb = fc
  .record({
    year: fc.integer({ min: 2026, max: 2030 }),
    month: fc.integer({ min: 1, max: 12 }),
    day: fc.integer({ min: 1, max: 28 }),
  })
  .map((d) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`);

type TariffRaw = typeof tariffArb extends fc.Arbitrary<infer T> ? T : never;

function toTariff(t: TariffRaw): TariffDto {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    name: "Условия",
    description: null,
    isActive: true,
    sort: 0,
    terms: t.terms,
    markup: {
      mode: "table",
      table: Object.fromEntries(t.terms.map((term, i) => [String(term), t.table[i] ?? 0])),
    },
    markupBase: t.markupBase,
    minMarkupKop: 0,
    priceMinKop: 100,
    priceMaxKop: 100_000_000_000,
    downMinBp: t.downMinBp,
    downMaxBp: t.downMinBp + t.extraDownBp,
    allowZeroDown: t.allowZeroDown,
    paymentRoundKop: t.paymentRoundKop as TariffDto["paymentRoundKop"],
    equalPayments: t.equalPayments,
    graceDays: 3,
    allocationOrder: "fifo",
    guarantorsRequired: 0,
    appliesTo: "all",
    productCount: 0,
    updatedAt: "2026-11-04T00:00:00.000Z",
  };
}

describe("договор = котировка (свойства)", () => {
  it("график договора = график котировки; сумма платежей = итог − взнос; итог = цена + наценка", () => {
    let checked = 0;
    fc.assert(
      fc.property(
        tariffArb,
        itemsArb,
        fc.nat(),
        fc.double({ min: 0, max: 1, noNaN: true }),
        dueArb,
        (raw, items, termPick, downPick, firstDueDate) => {
          const tariff = toTariff(raw);
          const termMonths = tariff.terms[termPick % tariff.terms.length] as number;
          const price = itemsTotal(items);
          const core = tariffFromKop(tariff);
          const { minDown, maxDown } = downRange({
            price,
            minDownBp: core.minDownBp,
            maxDownBp: core.maxDownBp,
            allowZeroDown: core.allowZeroDown,
          });
          if (maxDown < minDown) return;
          const span = maxDown - minDown;
          const down = minDown + (span * BigInt(Math.floor(downPick * 1000))) / 1000n;
          const body: ContractDraftBody = {
            personId: "00000000-0000-0000-0000-000000000002",
            tariffId: tariff.id,
            items,
            termMonths,
            downKop: Number(down),
            firstDueDate,
            clauses: [],
          };
          let p: ReturnType<typeof priceContract>;
          try {
            p = priceContract(tariff, body);
          } catch (error) {
            // Взнос не на целый рубль и т. п. — условие отвергнуто так же, как в калькуляторе.
            expect(error).toBeInstanceOf(CoreError);
            expect(() => quoteTariff(core, { price, termMonths, down })).toThrow(CoreError);
            return;
          }
          const q = quoteTariff(core, { price, termMonths, down });
          expect(p.quote).toEqual(q);
          expect(p.rows).toEqual(schedule(q, firstDueDate));
          const sum = p.rows.reduce((s, r) => s + r.amount, 0n);
          expect(sum).toBe(q.total - q.down);
          expect(q.total).toBe(price + q.markup);
          expect(p.rows).toHaveLength(termMonths);
          // То, что уходит в базу, — те же числа.
          const payload = draftPayload(tariff, body, p);
          expect(BigInt(payload.terms.cashPrice) + BigInt(payload.terms.markupAmount)).toBe(
            q.total,
          );
          expect(payload.schedule.reduce((s, r) => s + BigInt(r.amount), 0n)).toBe(
            BigInt(payload.terms.cashPrice) +
              BigInt(payload.terms.markupAmount) -
              BigInt(payload.terms.downPayment),
          );
          expect(payload.schedule.map((r) => r.due)).toEqual(p.rows.map((r) => r.due));
          checked++;
        },
      ),
      { numRuns: 3_000 },
    );
    // Большая часть случаев — настоящие договоры, а не отказы.
    expect(checked).toBeGreaterThan(1_500);
  });
});
