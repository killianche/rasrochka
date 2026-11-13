import { formatDate, t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";
import { reviewView } from "./reviews";

const NOW = new Date("2026-11-13T10:00:00Z");
const base = {
  direction: "org_to_person" as const,
  stars: 5,
  tags: ["onTime"],
  hidden: false,
  othersFrom: null,
  dispute: null,
  debtPaid: false,
};

describe("отзыв (E2.3)", () => {
  it("звёзды, метки с тоном; хороший — без строки состояния", () => {
    const v = reviewView(base, NOW);
    expect(v.stars).toBe(5);
    expect(v.starsLabel).toBe(t.reviews.stars(5));
    expect(v.tags).toEqual([{ label: t.reviews.tags.onTime, tone: "good" }]);
    expect(v.negative).toBe(false);
    expect(v.state).toBeNull();
    expect(v.debtPaid).toBeNull();
  });
  it("негатив до 7 дней — «Другие магазины увидят с …»; после — без строки", () => {
    const soon = reviewView(
      { ...base, stars: 2, tags: ["late"], othersFrom: "2026-11-20T10:00:00Z" },
      NOW,
    );
    expect(soon.negative).toBe(true);
    expect(soon.tags[0]).toEqual({ label: t.reviews.tags.late, tone: "warning" });
    expect(soon.state).toEqual({
      text: t.reviews.state.others(formatDate("2026-11-20T10:00:00Z")),
      tone: "warning",
    });
    expect(
      reviewView({ ...base, stars: 2, othersFrom: "2026-11-01T10:00:00Z" }, NOW).state,
    ).toEqual({ text: t.reviews.state.othersNow, tone: "neutral" });
  });
  it("спор, скрыт, «долг погашен»", () => {
    expect(reviewView({ ...base, dispute: { status: "open" } }, NOW).state).toEqual({
      text: t.reviews.state.disputeOpen,
      tone: "warning",
    });
    expect(
      reviewView({ ...base, hidden: true, dispute: { status: "removed" } }, NOW).state,
    ).toEqual({ text: t.reviews.state.hidden, tone: "neutral" });
    expect(reviewView({ ...base, dispute: { status: "upheld" } }, NOW).state?.text).toBe(
      t.reviews.state.disputeUpheld,
    );
    expect(reviewView({ ...base, stars: 1, debtPaid: true }, NOW).debtPaid).toBe(
      t.reviews.debtPaid,
    );
  });
});
