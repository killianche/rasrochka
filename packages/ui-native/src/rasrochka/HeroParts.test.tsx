// Подвал героя договора «Следующий платёж» — один у покупателя и магазина:
// значок, подпись, когда, сколько и «в месяц …».
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { HeroNextDue } from "./HeroParts";

describe("HeroNextDue", () => {
  it("подпись «Следующий платёж», дата, сумма и пометка — одной строкой для диктора", () => {
    const r = renderWithTheme(
      <HeroNextDue value="12 декабря" amount="7 100 ₽" note="в месяц 20 200 ₽" />,
    );
    const row = r.getByTestId("hero-next");
    expect(row.getAttribute("aria-label")).toBe(
      "Следующий платёж, 12 декабря, 7 100 ₽, в месяц 20 200 ₽",
    );
    expect(r.getByText("Следующий платёж")).toBeTruthy();
  });

  it("без пометки — только дата и сумма", () => {
    const r = renderWithTheme(<HeroNextDue value="Сегодня" amount="7 100 ₽" note={null} />);
    expect(r.getByTestId("hero-next").getAttribute("aria-label")).toBe(
      "Следующий платёж, Сегодня, 7 100 ₽",
    );
  });
});
