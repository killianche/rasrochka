import { SCREENS } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import { t } from "./index";
import { screenTitle } from "./screens";

describe("названия окон карты (D-115)", () => {
  it("у каждого окна путь к названию ведёт к строке каталога", () => {
    for (const [app, screens] of Object.entries(SCREENS)) {
      for (const [key, screen] of Object.entries(screens)) {
        expect(screenTitle(screen), `${app}.${key}`).toMatch(/\S/);
      }
    }
  });

  it("вкладки и разделы — их подписи в меню", () => {
    expect(screenTitle(SCREENS.client.home)).toBe(t.buyer.tabs.home);
    expect(screenTitle(SCREENS.business.find)).toBe(t.business.tabs.find);
    expect(screenTitle(SCREENS.web["admin-audit"])).toBe(t.sections["admin-audit"].title);
  });

  it("путь мимо строки — ошибка", () => {
    expect(() => screenTitle({ title: "buyer.tabs" })).toThrow();
    expect(() => screenTitle({ title: "buyer.nope" })).toThrow();
  });
});
