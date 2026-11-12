import { describe, expect, it } from "vitest";
import { readThemePreference, setThemePreference } from "./theme";

describe("тема: «Небо» или «Тетрадь» (D-104)", () => {
  it("по умолчанию — «Небо», атрибута data-theme нет", () => {
    expect(readThemePreference()).toBe("nebo");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("выбор «Тетради» ставит data-theme и запоминается", () => {
    setThemePreference("tetrad");
    expect(document.documentElement.dataset.theme).toBe("tetrad");
    expect(readThemePreference()).toBe("tetrad");
  });

  it("возврат к «Небу» снимает атрибут", () => {
    setThemePreference("tetrad");
    setThemePreference("nebo");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readThemePreference()).toBe("nebo");
  });
});
