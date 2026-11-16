// Текст public/theme-init.js — скрипта, который index.html грузит до первой отрисовки.

import { afterEach, describe, expect, it } from "vitest";
import INIT from "../../public/theme-init.js?raw";
import { defaultTheme, readThemePreference, setThemePreference, syncThemeWithPath } from "./theme";

/** Запускает public/theme-init.js на адресе `path` и возвращает поставленную тему. */
function initTheme(path: string): string {
  window.history.replaceState(null, "", path);
  delete document.documentElement.dataset.theme;
  new Function(INIT)();
  return document.documentElement.dataset.theme ?? "nebo";
}

afterEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  delete document.documentElement.dataset.theme;
});

describe("тема веба: «Сейф» в кабинете по умолчанию (D-144), «Небо» и «Тетрадь» — по выбору", () => {
  it("без выбора: кабинет — «Сейф», админка и открытые страницы — «Небо»", () => {
    for (const path of ["/", "/today", "/contracts/42", "/login", "/demo/owner"]) {
      expect({ path, theme: defaultTheme(path) }).toEqual({ path, theme: "seyf" });
    }
    for (const path of ["/admin", "/admin/orgs/1", "/photo", "/proverka"]) {
      expect({ path, theme: defaultTheme(path) }).toEqual({ path, theme: "nebo" });
    }
    // «/photos» — не «/photo»: сравнивается весь первый кусок адреса.
    expect(defaultTheme("/photos")).toBe("seyf");
  });

  it("выбор «Тетради» ставит data-theme и запоминается везде", () => {
    setThemePreference("tetrad");
    expect(document.documentElement.dataset.theme).toBe("tetrad");
    expect(readThemePreference("/today")).toBe("tetrad");
    expect(readThemePreference("/admin")).toBe("tetrad");
  });

  it("выбор «Неба» в кабинете запоминается: атрибута нет, «Сейф» не возвращается", () => {
    setThemePreference("nebo");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    syncThemeWithPath("/today");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readThemePreference("/today")).toBe("nebo");
  });

  it("без выбора тема следует за адресом: кабинет → админка → кабинет", () => {
    syncThemeWithPath("/today");
    expect(document.documentElement.dataset.theme).toBe("seyf");
    syncThemeWithPath("/admin/orgs");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    syncThemeWithPath("/contracts");
    expect(document.documentElement.dataset.theme).toBe("seyf");
  });

  it("theme-init.js ставит ту же тему, что и правило в коде", () => {
    for (const path of [
      "/",
      "/today",
      "/admin",
      "/admin/people",
      "/photo",
      "/proverka",
      "/login",
    ]) {
      expect({ path, theme: initTheme(path) }).toEqual({ path, theme: defaultTheme(path) });
    }
    localStorage.setItem("rasrochka.theme", "tetrad");
    expect(initTheme("/today")).toBe("tetrad");
    localStorage.setItem("rasrochka.theme", "nebo");
    expect(initTheme("/today")).toBe("nebo");
    // «Сейф · день» (D-147) — тоже выбор человека, держится и в админке.
    localStorage.setItem("rasrochka.theme", "seyfDay");
    expect(initTheme("/today")).toBe("seyfDay");
    expect(initTheme("/admin")).toBe("seyfDay");
    localStorage.setItem("rasrochka.theme", "dark");
    expect(initTheme("/today")).toBe("seyf");
  });
});
