// Рейтинг клиента v2 (05 §4.2, D-040). Ожидания — литералы из вывода эталона.
import { describe, expect, it } from "vitest";
import {
  FORMULA_VERSION,
  type RatingFacts,
  type RatingResult,
  rate,
  ratingReasonText,
  score,
} from "../src/index";
import { refRating } from "./reference";

const base: Omit<RatingFacts, "matured"> = {
  maxLate12m: 0,
  closed: 0,
  activeOverdueDays: 0,
  procrastinator: 0,
  badDebts: 0,
  reviews: [],
};
const rep = (n: number, late: number) => Array<number>(n).fill(late);

describe("FORMULA_VERSION", () => {
  it("действует версия 3 (E2.2: порог существенности в фактах)", () => {
    expect(FORMULA_VERSION).toBe(3);
    expect(FORMULA_VERSION).toBe(refRating.FORMULA_VERSION);
  });
});

describe("персонажи эталона", () => {
  const expected: Record<string, RatingResult> = {
    "Новый клиент": { tier: "new", score: null, reasons: ["Пока нет истории на платформе"] },
    "3 рассрочки, всё вовремя, отзывы 5★": {
      tier: "excellent",
      score: 100,
      reasons: [
        "Вовремя 24 из 24 платежей",
        "Закрыто рассрочек: 3",
        "Оценка магазинов 5,0 из 5 (3)",
      ],
    },
    "Первая рассрочка, 4 платежа из 4 вовремя": {
      tier: "fair",
      score: 67,
      reasons: ["Вовремя 4 из 4 платежей"],
    },
    "Платит, но часто опаздывает на 3–5 дней": {
      tier: "fair",
      score: 69,
      reasons: [
        "Вовремя 6 из 12 платежей",
        "Закрыто рассрочек: 1",
        "Оценка магазинов 3,0 из 5 (1)",
      ],
    },
    "Хорошая история, но сейчас просрочка 15 дней": {
      tier: "weak",
      score: 45,
      reasons: [
        "Сейчас просрочка 15 дн.",
        "Вовремя 16 из 18 платежей",
        "Закрыто рассрочек: 2",
        "Оценка магазинов 5,0 из 5 (1)",
      ],
    },
    "Один раз сильно опоздал (45 дн.), в остальном отлично": {
      tier: "good",
      score: 75,
      reasons: [
        "Вовремя 19 из 20 платежей",
        "Опоздание больше 30 дней за последний год",
        "Закрыто рассрочек: 2",
        "Оценка магазинов 4,5 из 5 (2)",
      ],
    },
    "Трудности: магазин дал отсрочку (инзар), новый график платит вовремя": {
      tier: "good",
      score: 77,
      reasons: ["Вовремя 10 из 10 платежей"],
    },
    "Злостная просрочка (мумтали), долг не вернул": {
      tier: "risky",
      score: 10,
      reasons: [
        "Не вернул долг: 1",
        "Магазин отметил злостную просрочку",
        "Вовремя 5 из 10 платежей",
        "Опоздание больше 30 дней за последний год",
        "Закрыто рассрочек: 1",
        "Оценка магазинов 1,0 из 5 (1)",
      ],
    },
    "Систематически опаздывает на 2–4 недели": {
      tier: "risky",
      score: 25,
      reasons: [
        "Вовремя 3 из 12 платежей",
        "Закрыто рассрочек: 1",
        "Оценка магазинов 2,5 из 5 (2)",
      ],
    },
    "Те же опоздания, но 2 года назад; последний год — вовремя": {
      tier: "fair",
      score: 67,
      reasons: [
        "Вовремя 12 из 21 платежа",
        "Закрыто рассрочек: 2",
        "Оценка магазинов 4,0 из 5 (1)",
      ],
    },
  };

  it("в эталоне те же 10 персонажей", () => {
    expect(refRating.personas.map(([name]) => name)).toEqual(Object.keys(expected));
  });

  for (const [name, facts] of refRating.personas) {
    it(name, () => {
      expect(score(facts)).toEqual(expected[name]);
    });
  }
});

describe("ветви формулы", () => {
  it("нет наступивших платежей, но есть закрытые договоры — балл без «Вовремя …»", () => {
    expect(score({ ...base, matured: [], closed: 1 })).toEqual({
      tier: "fair",
      score: 64,
      reasons: ["Закрыто рассрочек: 1"],
    });
  });

  it("всё плохо — балл не уходит ниже 0", () => {
    const facts: RatingFacts = {
      ...base,
      matured: rep(12, 60),
      maxLate12m: 60,
      reviews: [
        { stars: 1, weight: 1 },
        { stars: 1, weight: 1 },
        { stars: 1, weight: 1 },
      ],
    };
    expect(score(facts)).toEqual({
      tier: "risky",
      score: 0,
      reasons: [
        "Вовремя 0 из 12 платежей",
        "Опоздание больше 30 дней за последний год",
        "Оценка магазинов 1,0 из 5 (3)",
      ],
    });
  });

  it("текущая просрочка 1–7 дн. — не выше 60; больше 30 дн. — не выше 30", () => {
    const good: RatingFacts = { ...base, matured: rep(24, 0), closed: 3 };
    expect(score({ ...good, activeOverdueDays: 3 })).toEqual({
      tier: "fair",
      score: 60,
      reasons: ["Сейчас просрочка 3 дн.", "Вовремя 24 из 24 платежей", "Закрыто рассрочек: 3"],
    });
    expect(score({ ...good, activeOverdueDays: 31 }).score).toBe(30);
  });

  it("злостная просрочка без безнадёжного долга — не выше 30", () => {
    const r = score({ ...base, matured: rep(24, 0), closed: 3, procrastinator: 1 });
    expect(r.score).toBe(30);
    expect(r.reasons[0]).toBe("Магазин отметил злостную просрочку");
  });

  it("отзывы с нулевым весом не учитываются", () => {
    const r = score({ ...base, matured: rep(4, 0), reviews: [{ stars: 1, weight: 0 }] });
    expect(r).toEqual({ tier: "fair", score: 67, reasons: ["Вовремя 4 из 4 платежей"] });
  });

  it("«из N платежа», если N оканчивается на 1, но не на 11; иначе «платежей»", () => {
    const onTime = (n: number) => score({ ...base, matured: rep(n, 0) }).reasons[0];
    expect(onTime(1)).toBe("Вовремя 1 из 1 платежа");
    expect(onTime(11)).toBe("Вовремя 11 из 11 платежей");
    expect(onTime(21)).toBe("Вовремя 21 из 21 платежа");
    expect(onTime(22)).toBe("Вовремя 22 из 22 платежей");
    expect(onTime(101)).toBe("Вовремя 101 из 101 платежа");
    expect(onTime(111)).toBe("Вовремя 111 из 111 платежей");
  });

  it("средняя оценка — через запятую: «4,5 из 5»", () => {
    const r = score({
      ...base,
      matured: [0],
      reviews: [
        { stars: 4, weight: 0.5 },
        { stars: 5, weight: 0.5 },
      ],
    });
    expect(r.reasons).toEqual(["Вовремя 1 из 1 платежа", "Оценка магазинов 4,5 из 5 (2)"]);
  });

  it("безнадёжный долг без статуса «злостная просрочка» не снижает балл (D-040)", () => {
    expect(score({ ...base, matured: rep(12, 0), closed: 3, badDebts: 1 })).toEqual({
      tier: "excellent",
      score: 92,
      reasons: ["Вовремя 12 из 12 платежей", "Закрыто рассрочек: 3"],
    });
  });

  it("давние платежи весят вдвое меньше: объект без old — как свежий", () => {
    const fresh = score({ ...base, matured: [...rep(12, 0), { late: 20 }] });
    const plainLate = score({ ...base, matured: [...rep(12, 0), 20] });
    expect(fresh).toEqual(plainLate);
    const old = score({ ...base, matured: [...rep(12, 0), { late: 20, old: true }] });
    expect(old.score).toBeGreaterThan(fresh.score ?? 0);
  });
});

describe("причины кодами (E2.2, D-117)", () => {
  it("rate даёт те же баллы и уровень, причины — кодами; текст — ratingReasonText", () => {
    const f: RatingFacts = {
      ...base,
      matured: [...rep(16, 0), 2, 15],
      maxLate12m: 45,
      closed: 2,
      activeOverdueDays: 15,
      procrastinator: 1,
      badDebts: 1,
      reviews: [{ stars: 5, weight: 1 }],
    };
    const r = rate(f);
    const s = score(f);
    expect(r.score).toBe(s.score);
    expect(r.tier).toBe(s.tier);
    expect(r.reasons).toEqual([
      { code: "badDebts", n: 1 },
      { code: "malicious" },
      { code: "overdueNow", days: 15 },
      { code: "onTime", onTime: 16, total: 18 },
      { code: "lateYear" },
      { code: "closed", n: 2 },
      { code: "reviews", avg: 5, count: 1 },
    ]);
    expect(r.reasons.map(ratingReasonText)).toEqual(s.reasons);
    expect(rate({ ...base, matured: [] })).toEqual({
      tier: "new",
      score: null,
      reasons: [{ code: "noHistory" }],
    });
  });
});
