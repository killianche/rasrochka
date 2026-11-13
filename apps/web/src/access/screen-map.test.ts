// Карта окон (D-115): маршруты веба и адреса в ссылках — только из реестра
// окон packages/rules/src/screens/web.ts. Новый маршрут без окна в реестре —
// красный тест. Адреса в ссылках (to=, navigate, href) проверяет
// packages/site-map (разбор кода деревом TypeScript, не по строкам).
import { WEB_DEV_SCREENS, WEB_SCREENS } from "@rasrochka/rules";
import { describe, expect, it, vi } from "vitest";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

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
});
