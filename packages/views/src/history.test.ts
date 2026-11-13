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
