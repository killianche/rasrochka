import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { ScreenHeader } from "./ScreenHeader";

describe("ScreenHeader detail", () => {
  it("короткий заголовок — в строку с «Назад»; длинный — отдельной строкой, не налезает", () => {
    const short = renderWithTheme(
      <ScreenHeader variant="detail" title="Как оплатить" onBack={() => {}} />,
    );
    const shortRow = short.getByRole("heading", { name: "Как оплатить" })
      .parentElement as HTMLElement;
    expect(getComputedStyle(shortRow).flexDirection).toBe("row");
    short.unmount();
    const long = renderWithTheme(
      <ScreenHeader variant="detail" title="Мне сейчас трудно платить" onBack={() => {}} />,
    );
    const longBox = long.getByRole("heading", { name: "Мне сейчас трудно платить" })
      .parentElement as HTMLElement;
    expect(getComputedStyle(longBox).flexDirection).not.toBe("row");
  });
});
