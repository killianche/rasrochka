// Карта окон (D-115) — правда: реестр окон = файлы маршрутов Expo, переходы
// в коде = links окна, строкой мимо реестра никто не ходит, сгенерированная
// карта не отстала. Маршруты веба сверяет apps/web/src/access/screen-map.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  blockIds,
  menuOf,
  SCREENS,
  type ScreenDef,
  WEB_DEV_SCREENS,
  WEB_SCREENS,
} from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";
import {
  closure,
  type ExpoApp,
  hrefTargets,
  layoutsAbove,
  navigationLiterals,
  rawNavigation,
  routeFiles,
  routePath,
} from "./expo";
import { ROOT, SITE_MAP_HTML, SITE_MAP_MD } from "./files";
import { blockTitle } from "./model";
import { renderHtml, renderMarkdown } from "./render";
import { WEB_COMPUTED_LINKS, webRoutes } from "./web";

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

describe("переход строкой ловится в любом виде", () => {
  const paths = (source: string) => navigationLiterals(source).map((h) => h.path);
  // Вставка «${id}» внутри проверяемого кода (в строке теста — без подстановки).
  const id = ["$", "{id}"].join("");

  it("вызов на несколько строк и тернарный оператор", () => {
    expect(paths('router.push(\n  "/x",\n);')).toEqual(["/x"]);
    expect(paths(`router.push(c ? \`/accept/${id}\` : "/home");`)).toEqual(["/accept/", "/home"]);
    expect(paths('router.replace(\n  { pathname:\n "/contract/[id]", params },\n);')).toEqual([
      "/contract/[id]",
    ]);
  });

  it("dismissTo, Redirect, Link и href", () => {
    expect(paths('router.dismissTo("/");')).toEqual(["/"]);
    expect(paths('<Redirect href="/login" />')).toEqual(["/login"]);
    expect(paths('<Link\n  href={\n "/legal"}\n>')).toEqual(["/legal"]);
    expect(paths(`<Link href={\`/store/${id}\`} />`)).toEqual(["/store/"]);
  });

  it("веб: to=, navigate({ to }), объект ссылки, склейка строк", () => {
    expect(paths('<Link\n  to="/contracts/new"\n/>')).toEqual(["/contracts/new"]);
    expect(paths('navigate({\n  to:\n    "/clients/$personId",\n  params,\n});')).toEqual([
      "/clients/$personId",
    ]);
    expect(paths('const steps = [{ to: "/tariffs", title }];')).toEqual(["/tariffs"]);
    expect(paths('throw redirect({ to: "/login" });')).toEqual(["/login"]);
    expect(paths('push("/contract/" + id);')).toEqual(["/contract/"]);
  });

  it('адрес в константе: FORECAST_PATH = "/today/forecast"', () => {
    expect(paths('export const FORECAST_PATH = "/today/forecast";')).toEqual(["/today/forecast"]);
    expect(paths('const backPath: string = "/clients";')).toEqual(["/clients"]);
    expect(paths('const apiUrl = "/v1/me";')).toEqual([]);
  });

  it("строка находится с номером своей строки", () => {
    expect(navigationLiterals('a();\nrouter.push(\n  "/x");')).toEqual([{ path: "/x", line: 3 }]);
  });

  it("ссылки через реестр и прочие строки — не переходы", () => {
    expect(paths('router.push(clientHref("contract", { id }));')).toEqual([]);
    expect(paths('<Link to={webPath("contracts")} />')).toEqual([]);
    expect(paths('fetch("/v1/me"); const a = "/x"; label("/");')).toEqual([]);
    expect(paths('<Link href="https://example.com" />')).toEqual([]);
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
        // Общие входы корневого _layout (push, виджет) есть и у самого окна-цели.
        const declared = new Set<string>(screen.links);
        declared.delete(key);
        const extra = [...found].filter((k) => !declared.has(k));
        const missing = [...declared].filter((k) => !found.has(k));
        if (extra.length || missing.length) {
          mismatches.push(`${key}: в коде без links [${extra}], в links без кода [${missing}]`);
        }
      }
      expect(mismatches).toEqual([]);
    });

    it(`переходов строкой нет — только ${app.hrefFn}`, () => {
      expect(rawNavigation(app.root)).toEqual([]);
    });
  });
}

describe("web: реестр окон = код", () => {
  const web: ExpoApp = { root: join(ROOT, "apps/web"), hrefFn: "webPath" };
  const sections = [...menuOf(WEB_SCREENS, "cabinet"), ...menuOf(WEB_SCREENS, "admin")];
  const routes = webRoutes(web, join(web.root, "src/router.tsx"), sections);
  const dev = new Set<string>(Object.keys(WEB_DEV_SCREENS));

  it("у каждого окна есть маршрут в router.tsx", () => {
    expect([...routes.keys()].sort()).toEqual(Object.keys(SCREENS.web).sort());
  });

  it("переходы в коде окна (страница, её импорты, маршрут) = links окна", () => {
    const mismatches: string[] = [];
    for (const [key, screen] of Object.entries(SCREENS.web) as [string, ScreenDef][]) {
      const found = new Set([
        ...(routes.get(key)?.targets ?? []),
        ...(WEB_COMPUTED_LINKS[key] ?? []),
      ]);
      found.delete(key);
      // Окна демо-сборки — не переходы рабочих окон (их нет в рабочей сборке).
      if (!dev.has(key)) for (const k of dev) found.delete(k);
      const declared = new Set(screen.links);
      const extra = [...found].filter((k) => !declared.has(k));
      const missing = [...declared].filter((k) => !found.has(k));
      if (extra.length || missing.length) {
        mismatches.push(`${key}: в коде без links [${extra}], в links без кода [${missing}]`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("переходов строкой нет — только webPath", () => {
    expect(rawNavigation(web.root, ["src"])).toEqual([]);
  });
});

describe("блоки окон на карте (фаза 2)", () => {
  it("у каждого блока — название в каталоге текстов", () => {
    for (const app of ["client", "business", "web"] as const) {
      for (const [key, screen] of Object.entries(SCREENS[app]) as [string, ScreenDef][]) {
        for (const id of blockIds(screen.blocks)) {
          expect(() => blockTitle(app, key, id), `${app}.${key}.${id}`).not.toThrow();
        }
      }
    }
  });

  it("карта показывает блоки окна по порядку, группы — с их блоками", () => {
    // Строка блоков идёт сразу под окном «Сегодня» кабинета (`/today`).
    const lines = renderMarkdown().split("\n");
    const line = lines[lines.findIndex((l) => l.includes("`/today`")) + 1] ?? "";
    expect(line).toContain(t.screens.map.blocks);
    const titles = blockIds(SCREENS.web.today.blocks).map((id) => blockTitle("web", "today", id));
    const at = titles.map((title) => line.indexOf(title));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const html = renderHtml();
    expect(html).toContain(`<ol class="blocks">`);
    expect(html).toContain(blockTitle("client", "home", "payments"));
  });
});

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
