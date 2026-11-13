import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";
import { HISTORY_FACT_LABELS, historySummaryView } from "./history";

const base = {
  closed: 3,
  closedKop: 18_600_000,
  active: 1,
  monthlyLoadKop: 710_000,
  fresh: 0,
  overdueNow: false,
  seriousLate: false,
  ratingTier: "good" as const,
  reviews: { count: 0, average: null, tags: [], debtPaid: 0 },
  malicious: 0,
  maliciousRepaid: 0,
};

describe("сводка истории (E2.1)", () => {
  it("нагрузка — главная цифра; строки по порядку, без сумм долга", () => {
    const v = historySummaryView(base);
    expect(v.hero).toEqual({ label: t.history.facts.load, amount: formatRub(710_000n) });
    expect(v.facts.map((f) => f.id)).toEqual([
      "rating",
      "closed",
      "active",
      "fresh",
      "overdue",
      "late",
      "reviews",
      "malicious",
    ]);
    expect(v.facts[0]).toMatchObject({
      label: t.rating.summaryLabel,
      value: "Хорошая",
      tone: "good",
    });
    expect(v.facts[1]?.value).toBe(t.history.facts.closedValue(3, formatRub(18_600_000n)));
    expect(v.facts.find((f) => f.id === "overdue")).toMatchObject({ value: "Нет", tone: "good" });
    expect(v.empty).toBe(false);
  });
  it("просрочка — фактом и красным, опоздания — жёлтым; пусто — не минус", () => {
    const v = historySummaryView({ ...base, overdueNow: true, seriousLate: true });
    expect(v.facts.find((f) => f.id === "overdue")).toMatchObject({
      value: "Есть",
      tone: "danger",
    });
    expect(v.facts.find((f) => f.id === "late")).toMatchObject({ value: "Были", tone: "warning" });
    expect(historySummaryView({ ...base, closed: 0, closedKop: 0, active: 0 }).empty).toBe(true);
  });
  it("покупатель видит те же подписи, что магазин", () => {
    const v = historySummaryView(base);
    expect(HISTORY_FACT_LABELS).toEqual([v.hero.label, ...v.facts.map((f) => f.label)]);
  });
});

describe("отзывы и «злостная» в сводке (E2.3)", () => {
  it("оценка и число, метки с числами и тоном; без отзывов — «Нет»", () => {
    expect(historySummaryView(base).facts.find((f) => f.id === "reviews")).toMatchObject({
      value: t.reviews.summary.reviewsNone,
      tone: "neutral",
    });
    const v = historySummaryView({
      ...base,
      reviews: {
        count: 3,
        average: 4.3,
        tags: [
          { tag: "onTime", n: 2 },
          { tag: "late", n: 1 },
        ],
        debtPaid: 0,
      },
    });
    expect(v.facts.find((f) => f.id === "reviews")).toMatchObject({
      value: "4,3 ★ · 3",
      tone: "good",
    });
    expect(v.reviewTags).toEqual([
      { label: t.reviews.tags.onTime, n: 2, tone: "good" },
      { label: t.reviews.tags.late, n: 1, tone: "warning" },
    ]);
  });
  it("«злостная» — красным; «долг погашен» — отдельной строкой рядом, тем же размером (D-047)", () => {
    const v = historySummaryView({ ...base, malicious: 1, maliciousRepaid: 1 });
    expect(v.facts.find((f) => f.id === "malicious")).toMatchObject({ tone: "danger" });
    const ids = v.facts.map((f) => f.id);
    expect(ids.indexOf("debtPaid")).toBe(ids.indexOf("malicious") + 1);
    expect(v.facts.find((f) => f.id === "debtPaid")).toMatchObject({
      label: t.reviews.summary.debtPaid,
      tone: "good",
    });
    expect(historySummaryView(base).facts.some((f) => f.id === "debtPaid")).toBe(false);
  });
});
