import { describe, expect, it } from "vitest";
import { readThemePreference, setThemePreference } from "./theme";

describe("тема: светлая или тёмная («Строгий»)", () => {
  it("по умолчанию — светлая, атрибута data-theme нет", () => {
    expect(readThemePreference()).toBe("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("выбор тёмной ставит data-theme и запоминается", () => {
    setThemePreference("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readThemePreference()).toBe("dark");
  });

  it("возврат к светлой снимает атрибут", () => {
    setThemePreference("dark");
    setThemePreference("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readThemePreference()).toBe("light");
  });
});
