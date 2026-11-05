// Вход по демо-ссылке: есть только в сборке демо (VITE_DEMO_LOGIN=1). В
// рабочей сборке маршрута /demo/$who нет — проверка ниже.
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Роутер и приложение заново: флаг сборки читается при загрузке модуля. */
async function freshApp() {
  vi.resetModules();
  return (await import("@/test/render-app")).renderApp;
}

describe("вход по демо-ссылке", () => {
  it("в рабочей сборке маршрута нет", async () => {
    const { createAppRouter } = await import("@/router");
    const { createAppQueryClient } = await import("@/query-client");
    const router = createAppRouter({ queryClient: createAppQueryClient() });
    expect(Object.keys(router.routesByPath)).not.toContain("/demo/$who");
  });

  it("в демо: ссылка → сразу кабинет нужного магазина", async () => {
    vi.stubEnv("VITE_DEMO_LOGIN", "1");
    const sdk = await import("@rasrochka/api-client");
    vi.mocked(sdk.demoLogin).mockReturnValue(
      sdkOk({ ...TOKENS, orgId: SHOP_ID, next: "home" as const, to: null }),
    );
    vi.mocked(sdk.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const renderApp = await freshApp();
    renderApp("/demo/owner-electronics");
    expect(
      await screen.findByRole("heading", { level: 1, name: /^Сегодня/ }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(sdk.demoLogin).toHaveBeenCalledTimes(1);
    expect(sdk.demoLogin).toHaveBeenCalledWith(
      expect.objectContaining({ body: { who: "owner-electronics" } }),
    );
    const { session: fresh } = await import("@/api/session");
    expect(fresh.orgId()).toBe(SHOP_ID);
    expect(fresh.refreshToken()).toBe(TOKENS.refreshToken);
  });

  it("в демо: неизвестная ссылка — ошибка и вход по номеру", async () => {
    vi.stubEnv("VITE_DEMO_LOGIN", "1");
    const sdk = await import("@rasrochka/api-client");
    vi.mocked(sdk.demoLogin).mockReturnValue(sdkFail(400, "request.invalid", "Неверные данные"));
    const renderApp = await freshApp();
    renderApp("/demo/root");
    expect(await screen.findByText("Не получилось войти по ссылке")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Войти по номеру" })).toBeInTheDocument();
  });
});
