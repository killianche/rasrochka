import { describe, expect, it } from "vitest";
import { readThemePreference, setThemePreference } from "./theme";

describe("тема: система или выбор человека", () => {
  it("по умолчанию — как в системе, атрибута data-theme нет", () => {
    expect(readThemePreference()).toBe("system");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("выбор тёмной ставит data-theme и запоминается", () => {
    setThemePreference("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readThemePreference()).toBe("dark");
  });

  it("возврат к системной снимает атрибут", () => {
    setThemePreference("light");
    setThemePreference("system");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readThemePreference()).toBe("system");
  });
});
