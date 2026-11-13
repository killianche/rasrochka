import { describe, expect, it } from "vitest";
import {
  BUSINESS_SCREENS,
  BUSINESS_TABS,
  businessHref,
  CLIENT_SCREENS,
  CLIENT_TABS,
  clientHref,
  expoRouteName,
  fillPath,
  menuOf,
  modalScreens,
  SCREENS,
  WEB_SCREENS,
  webDevHref,
  webPath,
} from "./index";

describe("реестр окон: связи", () => {
  it("каждый переход и родитель ведут в окно того же приложения", () => {
    for (const [app, screens] of Object.entries(SCREENS)) {
      const keys = new Set(Object.keys(screens));
      for (const [key, screen] of Object.entries(screens)) {
        for (const to of screen.links) expect(keys.has(to), `${app}.${key} → ${to}`).toBe(true);
        if (screen.parent) expect(keys.has(screen.parent), `${app}.${key}`).toBe(true);
        if (screen.menu?.inside) expect(keys.has(screen.menu.inside), `${app}.${key}`).toBe(true);
      }
    }
  });

  it("адреса окон одного приложения не повторяются", () => {
    for (const screens of Object.values(SCREENS)) {
      const paths = Object.values(screens).map((s) => s.path);
      expect(new Set(paths).size).toBe(paths.length);
    }
  });

  it("порядок в меню без повторов", () => {
    for (const screens of Object.values(SCREENS)) {
      for (const area of ["tabs", "cabinet", "admin"] as const) {
        const orders = Object.values(screens)
          .filter((s) => s.menu?.area === area)
          .map((s) => s.menu?.order);
        expect(new Set(orders).size).toBe(orders.length);
      }
    }
  });
});

describe("реестр окон: вкладки и меню", () => {
  it("вкладки покупателя — Главная · Рассрочки · Товары · Профиль (D-107)", () => {
    expect(CLIENT_TABS.map((t) => t.key)).toEqual(["home", "installments", "catalog", "profile"]);
    expect(CLIENT_TABS.map((t) => t.route)).toEqual([
      "index",
      "installments",
      "catalog",
      "profile",
    ]);
    expect(CLIENT_TABS[0]?.sf).toBe("house");
  });

  it("вкладки магазина — с правами и иконками", () => {
    expect(BUSINESS_TABS.map((t) => [t.key, t.route, t.action])).toEqual([
      ["today", "index", "today.view"],
      ["find", "find", "contracts.view"],
      ["cash", "cash", "cash.view"],
      ["more", "more", null],
    ]);
    expect(BUSINESS_TABS[1]?.icon).toBe("search");
  });

  it("меню кабинета — по порядку из реестра", () => {
    expect(menuOf(WEB_SCREENS, "cabinet")).toEqual([
      "today",
      "calculator",
      "contracts",
      "clients",
      "cash",
      "requests",
      "products",
      "tariffs",
      "staff",
      "reports",
    ]);
    expect(menuOf(WEB_SCREENS, "admin")[0]).toBe("admin-overview");
  });

  it("имя маршрута Expo — из адреса", () => {
    expect(expoRouteName("/")).toBe("index");
    expect(expoRouteName("/installments")).toBe("installments");
    expect(modalScreens(BUSINESS_SCREENS)).toEqual(["accept/[id]"]);
  });
});

describe("реестр окон: адреса", () => {
  it("строит адрес с параметрами и строкой запроса", () => {
    expect(clientHref("contract", { id: "c1" })).toBe("/contract/c1");
    expect(clientHref("contract-confirm", { id: "c1" })).toBe("/contract/c1/confirm");
    expect(clientHref("installments", { part: "requests" })).toBe("/installments?part=requests");
    expect(clientHref("product", { id: "p1" }, { zeroDown: "1" })).toBe("/product/p1?zeroDown=1");
    expect(clientHref("product", { id: "p1" }, { zeroDown: undefined })).toBe("/product/p1");
    expect(clientHref("home")).toBe("/");
    expect(businessHref("accept", { id: "a b" })).toBe("/accept/a%20b");
    expect(webDevHref("demo-login", { who: "owner" })).toBe("/demo/owner");
  });

  it("без параметра — ошибка, а не «/contract/$id»", () => {
    expect(() => fillPath("/contract/$id", {})).toThrow();
  });

  it("путь веба — литерал TanStack", () => {
    const path: "/contracts/$contractId" = webPath("contract");
    expect(path).toBe("/contracts/$contractId");
    expect(CLIENT_SCREENS.home.path).toBe("/");
    expect(BUSINESS_SCREENS.accept.presentation).toBe("modal");
  });
});
