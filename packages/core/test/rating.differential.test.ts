// Рейтинг: ядро = эталон на случайных фактах; балл всегда в 0–100.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type RatingFacts, score } from "../src/index";
import { refRating } from "./reference";

const RUNS = 3000;
const days = fc.oneof(
  { arbitrary: fc.constant(0), weight: 4 },
  { arbitrary: fc.integer({ min: 1, max: 40 }), weight: 3 },
  { arbitrary: fc.integer({ min: 41, max: 400 }), weight: 1 },
);

const randomFactsArb: fc.Arbitrary<RatingFacts> = fc.record({
  matured: fc.array(
    fc.oneof(days, fc.record({ late: days, old: fc.boolean() }), fc.record({ late: days })),
    { maxLength: 40 },
  ),
  maxLate12m: days,
  closed: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 10 })),
  activeOverdueDays: days,
  procrastinator: fc.oneof(
    { arbitrary: fc.constant(0), weight: 5 },
    fc.integer({ min: 1, max: 3 }),
  ),
  badDebts: fc.oneof({ arbitrary: fc.constant(0), weight: 5 }, fc.integer({ min: 1, max: 3 })),
  reviews: fc.array(
    fc.record({
      stars: fc.integer({ min: 1, max: 5 }),
      weight: fc.double({ min: 0, max: 1, noNaN: true }),
    }),
    { maxLength: 6 },
  ),
});

/** Чистая история: без случайных фактов «Отличная» почти не выпадает (≈ 1 из 3000). */
const cleanFactsArb: fc.Arbitrary<RatingFacts> = fc.record({
  matured: fc.array(
    fc.oneof(
      { arbitrary: fc.constant(0), weight: 9 },
      { arbitrary: fc.integer({ min: 1, max: 7 }), weight: 1 },
    ),
    { maxLength: 40 },
  ),
  maxLate12m: fc.integer({ min: 0, max: 7 }),
  closed: fc.integer({ min: 0, max: 5 }),
  activeOverdueDays: fc.constant(0),
  procrastinator: fc.constant(0),
  badDebts: fc.constant(0),
  reviews: fc.array(
    fc.record({
      stars: fc.integer({ min: 3, max: 5 }),
      weight: fc.double({ min: 0, max: 1, noNaN: true }),
    }),
    { maxLength: 4 },
  ),
});

const factsArb = fc.oneof(
  { arbitrary: randomFactsArb, weight: 3 },
  { arbitrary: cleanFactsArb, weight: 1 },
);

describe("рейтинг: ядро = эталон", () => {
  it("тот же балл, уровень и причины", () => {
    const tiers = new Set<string>();
    fc.assert(
      fc.property(factsArb, (facts) => {
        const result = score(facts);
        expect(result).toEqual(refRating.score(structuredClone(facts)));
        tiers.add(result.tier);
      }),
      { numRuns: RUNS },
    );
    expect([...tiers].sort()).toEqual(["excellent", "fair", "good", "new", "risky", "weak"]);
  });
});

describe("рейтинг: инварианты", () => {
  it("балл — целое в 0–100, у нового клиента балла нет", () => {
    fc.assert(
      fc.property(factsArb, (facts) => {
        const r = score(facts);
        if (r.tier === "new") {
          expect(r.score).toBeNull();
          return;
        }
        expect(Number.isInteger(r.score)).toBe(true);
        expect(r.score).toBeGreaterThanOrEqual(0);
        expect(r.score).toBeLessThanOrEqual(100);
      }),
      { numRuns: RUNS },
    );
  });
});
