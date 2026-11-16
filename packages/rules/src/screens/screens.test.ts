import { describe, expect, it } from "vitest";
import {
  type BlockIdOf,
  BUSINESS_SCREENS,
  BUSINESS_TABS,
  blockIds,
  businessHref,
  CLIENT_SCREENS,
  CLIENT_TABS,
  clientHref,
  expoRouteName,
  fillPath,
  MENU_GROUPS,
  menuOf,
  modalScreens,
  renderBlocks,
  SCREENS,
  type ScreenDef,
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

  it("меню кабинета — по порядку из реестра: главное сверху (D-132)", () => {
    expect(menuOf(WEB_SCREENS, "cabinet")).toEqual([
      "today",
      "requests",
      // «Покупатели» — третьим (D-156); «Рассрочки» — внутри них, своего пункта нет.
      "clients",
      "contracts",
      "products",
      "cash",
      "calculator",
      "reports",
      "tariffs",
      "staff",
    ]);
    expect(menuOf(WEB_SCREENS, "admin")[0]).toBe("admin-overview");
  });

  it("группы меню кабинета — у каждого пункта, подряд и в порядке MENU_GROUPS (D-132)", () => {
    const screens: Record<string, ScreenDef> = WEB_SCREENS;
    const groups = menuOf(WEB_SCREENS, "cabinet").map((id) => screens[id]?.menu?.group);
    expect(groups.every((g) => g !== undefined)).toBe(true);
    // Порядок групп в меню — как в MENU_GROUPS, без чередования.
    const firsts = groups.filter((g, i) => g !== groups[i - 1]);
    expect(firsts).toEqual([...MENU_GROUPS]);
    // Вкладка внутри раздела — в группе раздела.
    for (const s of Object.values(screens)) {
      const inside = s.menu?.inside;
      if (inside) expect(s.menu?.group).toBe(screens[inside]?.menu?.group);
    }
    // Админка и вкладки приложений — без групп кабинета.
    for (const app of Object.values(SCREENS)) {
      for (const s of Object.values(app as Record<string, ScreenDef>)) {
        if (s.menu?.area !== "cabinet") expect(s.menu?.group).toBeUndefined();
      }
    }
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

describe("реестр окон: блоки главных окон (фаза 2)", () => {
  it("у трёх главных окон есть список блоков (порядок — в реестре, тесты экранов сверяют его)", () => {
    for (const screen of [CLIENT_SCREENS.home, BUSINESS_SCREENS.today, WEB_SCREENS.today]) {
      expect(blockIds(screen.blocks).length).toBeGreaterThan(0);
    }
  });

  it("id блоков окна не повторяются (и в группах)", () => {
    for (const screens of Object.values(SCREENS)) {
      for (const [key, screen] of Object.entries(screens)) {
        const ids = blockIds(screen.blocks);
        expect(new Set(ids).size, key).toBe(ids.length);
      }
    }
  });

  it("id блоков — тип из реестра: опечатка не соберётся", () => {
    const group: BlockIdOf<typeof CLIENT_SCREENS.home> = "summary";
    const inner: BlockIdOf<typeof WEB_SCREENS.today> = "late";
    // @ts-expect-error — такого блока нет
    const missing: BlockIdOf<typeof BUSINESS_SCREENS.today> = "nope";
    expect([group, inner, missing]).toHaveLength(3);
  });

  it("blockIds: группа, затем её блоки; без блоков — пусто", () => {
    expect(blockIds(["a", { id: "g", blocks: ["b", "c"] }, "d"])).toEqual([
      "a",
      "g",
      "b",
      "c",
      "d",
    ]);
    expect(blockIds(undefined)).toEqual([]);
  });

  it("renderBlocks: порядок из списка, группа получает свои блоки, ступенька — среди поднимающихся", () => {
    const out = renderBlocks(
      ["a", { id: "g", blocks: ["b", "c", "d"] }, "e"],
      {
        a: { rises: true, render: (_ctx: string, { step }) => `a${step}` },
        g: { render: (ctx, { inner }) => `${ctx}[${inner.join(",")}]` },
        b: { rises: true, render: (_ctx, { step }) => `b${step}` },
        c: { render: (_ctx, { step }) => `c${step}` },
        d: { rises: true, render: (_ctx, { step }) => `d${step}` },
        e: { rises: true, render: (_ctx, { step }) => `e${step}` },
      },
      "x",
      (id, node) => `${id}:${node}`,
    );
    expect(out).toEqual(["a:a0", "g:x[b:b0,c:c1,d:d1]", "e:e1"]);
  });

  it("renderBlocks: блок без кода — ошибка", () => {
    expect(() => renderBlocks(["a"], {} as never, null, (_id, node) => node)).toThrow(/block a/);
  });
});
