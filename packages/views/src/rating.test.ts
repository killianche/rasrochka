import { RATING_TIERS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";
import { ratingTierView } from "./rating";

describe("уровень рейтинга (E2.2)", () => {
  it("слово и тон на каждый уровень; новый — не минус", () => {
    expect(RATING_TIERS.map((tier) => ratingTierView(tier).tone)).toEqual([
      "neutral",
      "good",
      "good",
      "neutral",
      "warning",
      "danger",
    ]);
    for (const tier of RATING_TIERS) expect(ratingTierView(tier).label).toBe(t.rating.tiers[tier]);
  });
});
