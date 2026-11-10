import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { ScreenHeader } from "./ScreenHeader";

describe("ScreenHeader detail", () => {
  it("короткий заголовок — в строку с «Назад»; длинный — отдельной строкой, не налезает", () => {
    const short = renderWithTheme(
      <ScreenHeader variant="detail" title="Платежи" onBack={() => {}} />,
    );
    const shortRow = short.getByRole("heading", { name: "Платежи" }).parentElement as HTMLElement;
    expect(getComputedStyle(shortRow).flexDirection).toBe("row");
    short.unmount();
    const long = renderWithTheme(
      <ScreenHeader variant="detail" title="Правила и обработка данных" onBack={() => {}} />,
    );
    const longBox = long.getByRole("heading", { name: "Правила и обработка данных" })
      .parentElement as HTMLElement;
    expect(getComputedStyle(longBox).flexDirection).not.toBe("row");
  });
});
