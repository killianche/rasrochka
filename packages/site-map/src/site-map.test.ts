// Карта окон (D-115) — правда: реестр окон = файлы маршрутов Expo, переходы
// в коде = links окна, строкой мимо реестра никто не ходит, сгенерированная
// карта не отстала. Маршруты веба сверяет apps/web/src/access/screen-map.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SCREENS, type ScreenDef } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import {
  closure,
  type ExpoApp,
  hrefTargets,
  layoutsAbove,
  rawNavigation,
  routeFiles,
  routePath,
} from "./expo";
import { ROOT, SITE_MAP_HTML, SITE_MAP_MD } from "./files";
import { renderHtml, renderMarkdown } from "./render";

const APPS = {
  client: { root: join(ROOT, "apps/client"), hrefFn: "clientHref" },
  business: { root: join(ROOT, "apps/business"), hrefFn: "businessHref" },
} as const satisfies Record<string, ExpoApp>;

const REGENERATE = "pnpm --filter @rasrochka/site-map generate";

describe("адрес из файла маршрута", () => {
  it("группы и index не входят в адрес, [id] → $id", () => {
    expect(routePath("(tabs)/index.tsx")).toBe("/");
    expect(routePath("(tabs)/_layout.web.tsx")).toBe("/_layout");
    expect(routePath("contract/[id]/index.tsx")).toBe("/contract/$id");
    expect(routePath("contract/[id]/confirm.tsx")).toBe("/contract/$id/confirm");
    expect(routePath("account/delete.tsx")).toBe("/account/delete");
  });
});

for (const [name, app] of Object.entries(APPS)) {
  const screens = SCREENS[name as keyof typeof APPS] as Readonly<Record<string, ScreenDef>>;

  describe(`${name}: реестр окон = код`, () => {
    const files = routeFiles(app);

    it("у каждого файла маршрута есть окно, у каждого окна — файл", () => {
      const registered = Object.values(screens)
        .map((s) => s.path)
        .sort();
      expect([...files.keys()].sort()).toEqual(registered);
    });

    it("переходы в коде окна (с его _layout и импортами) = links окна", () => {
      const mismatches: string[] = [];
      for (const [key, screen] of Object.entries(screens)) {
        const file = files.get(screen.path);
        if (!file) continue;
        const found = hrefTargets(app, closure(app, [file, ...layoutsAbove(app, file)]));
        found.delete(key);
        const declared = new Set(screen.links);
        const extra = [...found].filter((k) => !declared.has(k));
        const missing = [...declared].filter((k) => !found.has(k));
        if (extra.length || missing.length) {
          mismatches.push(`${key}: в коде без links [${extra}], в links без кода [${missing}]`);
        }
      }
      expect(mismatches).toEqual([]);
    });

    it(`переходов строкой нет — только ${app.hrefFn}`, () => {
      expect(rawNavigation(app)).toEqual([]);
    });
  });
}

describe("сгенерированная карта не отстала от реестра", () => {
  it(`docs/site-map.md (пересобрать: ${REGENERATE})`, () => {
    expect(existsSync(SITE_MAP_MD)).toBe(true);
    expect(readFileSync(SITE_MAP_MD, "utf8") === renderMarkdown(), REGENERATE).toBe(true);
  });

  it(`docs/prototype/karta/index.html (пересобрать: ${REGENERATE})`, () => {
    expect(existsSync(SITE_MAP_HTML)).toBe(true);
    expect(readFileSync(SITE_MAP_HTML, "utf8") === renderHtml(), REGENERATE).toBe(true);
  });
});
