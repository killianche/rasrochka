// Карта окон (D-115): маршруты веба и адреса в ссылках — только из реестра
// окон packages/rules/src/screens/web.ts. Новый маршрут без окна в реестре
// или ссылка на адрес, которого нет в реестре, — красный тест.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { WEB_DEV_SCREENS, WEB_SCREENS } from "@rasrochka/rules";
import { describe, expect, it, vi } from "vitest";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

// Тесты запускаются из apps/web (vitest, turbo).
const SRC = join(process.cwd(), "src/");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const registered = (dev: boolean) =>
  [...Object.values(WEB_SCREENS), ...(dev ? Object.values(WEB_DEV_SCREENS) : [])]
    .map((s) => s.path)
    .sort();

describe("веб: маршруты = реестр окон", () => {
  it("рабочая сборка: у каждого маршрута есть окно, у каждого окна — маршрут", async () => {
    const { createAppRouter } = await import("@/router");
    const { createAppQueryClient } = await import("@/query-client");
    const router = createAppRouter({ queryClient: createAppQueryClient() });
    expect(Object.keys(router.routesByPath).sort()).toEqual(registered(false));
  });

  it("демо-сборка: плюс вход по ссылке и витрина компонентов", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_DEMO_LOGIN", "1");
    const { createAppRouter } = await import("@/router");
    const { createAppQueryClient } = await import("@/query-client");
    const router = createAppRouter({ queryClient: createAppQueryClient() });
    expect(Object.keys(router.routesByPath).sort()).toEqual(registered(true));
    vi.unstubAllEnvs();
  });

  it('каждый адрес в ссылке to="/…" — окно реестра', () => {
    const paths = new Set<string>(registered(true));
    const misses: string[] = [];
    for (const file of sources(SRC)) {
      for (const m of readFileSync(file, "utf8").matchAll(/\bto(?:=|: )"(\/[^"]*)"/g)) {
        if (!paths.has(m[1] as string)) misses.push(`${file.slice(SRC.length)}: ${m[1]}`);
      }
    }
    expect(misses).toEqual([]);
  });
});
