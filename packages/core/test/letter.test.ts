// Буква клиента (цикл 10, D-090): строится из фактов рейтинга (05 §4.2), а не
// новой формулой. Типовые клиенты эталона — с ожидаемыми буквами; свойства —
// оплата букву не портит, новая просрочка не улучшает.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clientLetter, LETTER_RANK, type RatingFacts } from "../src/index";

const base: Omit<RatingFacts, "matured"> = {
  maxLate12m: 0,
  closed: 0,
  activeOverdueDays: 0,
  procrastinator: 0,
  badDebts: 0,
  reviews: [],
};
const rep = (n: number, late: number) => Array<number>(n).fill(late);

/** Те же персонажи, что в эталоне рейтинга (docs/spec/rating.reference.mjs). */
const PEOPLE: Record<string, { facts: RatingFacts; letter: "A" | "B" | "V" | "N" }> = {
  "Новый клиент": { facts: { ...base, matured: [] }, letter: "N" },
  "3 рассрочки, всё вовремя, отзывы 5★": {
    facts: {
      ...base,
      matured: rep(24, 0),
      closed: 3,
      reviews: [
        { stars: 5, weight: 1 },
        { stars: 5, weight: 1 },
        { stars: 5, weight: 0.8 },
      ],
    },
    letter: "A",
  },
  "Первая рассрочка, 4 из 4 вовремя (67 баллов)": {
    facts: { ...base, matured: rep(4, 0) },
    letter: "A",
  },
  "Часто опаздывает на 3–5 дней (69 баллов)": {
    facts: {
      ...base,
      matured: [...rep(6, 0), 3, 4, 5, 3, 5, 4],
      maxLate12m: 5,
      closed: 1,
      reviews: [{ stars: 3, weight: 1 }],
    },
    letter: "B",
  },
  "Один раз опоздал на 45 дней, в остальном отлично": {
    facts: {
      ...base,
      matured: [...rep(19, 0), 45],
      maxLate12m: 45,
      closed: 2,
      reviews: [
        { stars: 4, weight: 1 },
        { stars: 5, weight: 1 },
      ],
    },
    letter: "A",
  },
  "Хорошая история, но сейчас просрочка 15 дней": {
    facts: {
      ...base,
      matured: [...rep(16, 0), 2, 15],
      maxLate12m: 15,
      closed: 2,
      activeOverdueDays: 15,
      reviews: [{ stars: 5, weight: 1 }],
    },
    letter: "B",
  },
  "Трудности: отсрочка, новый график вовремя": {
    facts: { ...base, matured: rep(10, 0) },
    letter: "A",
  },
  "Систематически опаздывает на 2–4 недели": {
    facts: {
      ...base,
      matured: [...rep(3, 0), 14, 20, 25, 18, 28, 21, 16, 22, 26],
      maxLate12m: 28,
      closed: 1,
      reviews: [
        { stars: 2, weight: 1 },
        { stars: 3, weight: 1 },
      ],
    },
    letter: "V",
  },
  "Те же опоздания 2 года назад; последний год — вовремя": {
    facts: {
      ...base,
      matured: [
        ...rep(12, 0),
        ...[14, 20, 25, 18, 28, 21, 16, 22, 26].map((late) => ({ late, old: true })),
      ],
      closed: 2,
      reviews: [{ stars: 4, weight: 1 }],
    },
    letter: "A",
  },
  "Злостная просрочка, долг не вернул": {
    facts: {
      ...base,
      matured: [...rep(5, 0), 10, 20, 30, 60, 90],
      maxLate12m: 90,
      closed: 1,
      procrastinator: 1,
      badDebts: 1,
      reviews: [{ stars: 1, weight: 1 }],
    },
    letter: "V",
  },
};

describe("буква клиента — типовые клиенты 05 §4.2", () => {
  for (const [who, { facts, letter }] of Object.entries(PEOPLE)) {
    it(`${who} → ${letter}`, () => {
      expect(clientLetter(facts).letter).toBe(letter);
    });
  }

  it("ловушка эталона: 67 баллов (мало истории) — А, 69 (часто опаздывает) — Б", () => {
    const first = PEOPLE["Первая рассрочка, 4 из 4 вовремя (67 баллов)"];
    const often = PEOPLE["Часто опаздывает на 3–5 дней (69 баллов)"];
    expect(first && clientLetter(first.facts).letter).toBe("A");
    expect(often && clientLetter(often.facts).letter).toBe("B");
  });

  it("просрочка больше 30 дней — В, даже при хорошей истории", () => {
    expect(
      clientLetter({ ...base, matured: [...rep(20, 0), 31], activeOverdueDays: 31 }).letter,
    ).toBe("V");
  });

  it("после погашения просрочки буква возвращается", () => {
    const now = { ...base, matured: [...rep(16, 0), 15], activeOverdueDays: 15 };
    const paid = { ...base, matured: [...rep(16, 0), 15], activeOverdueDays: 0 };
    expect(clientLetter(now).letter).toBe("B");
    expect(clientLetter(paid).letter).toBe("A");
  });

  it("причины: коротко и не больше трёх, с главным первым", () => {
    const r = clientLetter({ ...base, matured: [...rep(16, 0), 15], activeOverdueDays: 15 });
    expect(r.reasons[0]).toBe("Сейчас просрочка 15 дн.");
    expect(r.reasons.length).toBeLessThanOrEqual(3);
    expect(clientLetter({ ...base, matured: rep(19, 0).concat(0) }).reasons).toEqual([
      "Вовремя 20 из 20 платежей",
    ]);
    expect(clientLetter({ ...base, matured: [] }).reasons).toEqual([
      "Платежей по графику ещё не было",
    ]);
  });
});

// ------------------------------------------------------------------ свойства

const lateArb = fc.oneof(
  { arbitrary: fc.constant(0), weight: 6 },
  { arbitrary: fc.integer({ min: 1, max: 7 }), weight: 2 },
  { arbitrary: fc.integer({ min: 8, max: 90 }), weight: 1 },
);
const factsArb: fc.Arbitrary<RatingFacts> = fc
  .record({
    matured: fc.array(fc.oneof(lateArb, fc.record({ late: lateArb, old: fc.boolean() })), {
      maxLength: 30,
    }),
    maxLate12m: fc.integer({ min: 0, max: 120 }),
    closed: fc.integer({ min: 0, max: 5 }),
    activeOverdueDays: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 120 })),
    procrastinator: fc.oneof(
      { arbitrary: fc.constant(0), weight: 8 },
      { arbitrary: fc.constant(1), weight: 1 },
    ),
    badDebts: fc.constant(0),
    reviews: fc.constant([]),
  })
  .map((f) => ({
    ...f,
    maxLate12m: Math.max(
      0,
      ...f.matured.map((m) => (typeof m === "number" ? m : m.old ? 0 : m.late)),
    ),
  }));
const rank = (f: RatingFacts) => LETTER_RANK[clientLetter(f).letter];

describe("буква клиента — свойства", () => {
  it("оплата вовремя ещё одного платежа не ухудшает букву (кроме «истории ещё нет» → А)", () => {
    fc.assert(
      fc.property(factsArb, (f) => {
        const after = { ...f, matured: [...f.matured, 0] };
        expect(rank(after)).toBeGreaterThanOrEqual(Math.min(rank(f), LETTER_RANK.A));
      }),
      { numRuns: 2000 },
    );
    fc.assert(
      fc.property(factsArb, (f) => {
        const after = { ...f, matured: [...f.matured, 0] };
        expect(rank(after)).toBeGreaterThanOrEqual(Math.min(rank(f), LETTER_RANK.A));
      }),
    );
  });

  it("погашение текущей просрочки не ухудшает букву", () => {
    fc.assert(
      fc.property(factsArb, (f) => {
        expect(rank({ ...f, activeOverdueDays: 0 })).toBeGreaterThanOrEqual(rank(f));
      }),
    );
  });

  it("новая или более долгая просрочка не улучшает букву", () => {
    fc.assert(
      fc.property(factsArb, fc.integer({ min: 1, max: 60 }), (f, more) => {
        const worse = { ...f, activeOverdueDays: f.activeOverdueDays + more };
        expect(rank(worse)).toBeLessThanOrEqual(rank(f));
      }),
    );
  });

  it("отметка «злостная» всегда даёт В", () => {
    fc.assert(
      fc.property(factsArb, (f) => {
        expect(clientLetter({ ...f, procrastinator: 1 }).letter).toBe("V");
      }),
    );
  });
});
