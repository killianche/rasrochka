import * as api from "@rasrochka/api-client";
import { act, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { CODE_CHALLENGE, meResponse, OTP_ID, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOffline, sdkOk, sdkProxyDown } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const phoneField = () => screen.findByLabelText("Номер телефона");
const codeField = () => screen.findByLabelText("Код из SMS");

async function requestCode(user: ReturnType<typeof renderApp>["user"]) {
  await user.type(await phoneField(), "89281234567");
  await user.click(screen.getByRole("button", { name: "Получить код" }));
}

describe("вход по коду", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("телефон → код → кабинет; единственный магазин выбирается сам", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOk(CODE_CHALLENGE));
    vi.mocked(api.verifyOtp).mockReturnValue(sdkOk(TOKENS));
    // Сразу после входа магазин в токене не выбран — веб выбирает единственный.
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk({ ...meResponse({ role: "manager" }), org: null }))
      .mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP_ID, role: "manager" },
      }),
    );

    const { user } = renderApp("/login");
    await user.type(await phoneField(), "89281234567");
    expect(await phoneField()).toHaveValue("+7 (928) 123-45-67");
    await user.click(screen.getByRole("button", { name: "Получить код" }));

    expect(api.startOtp).toHaveBeenCalledWith(
      expect.objectContaining({ body: { phone: "+79281234567" } }),
    );
    await user.type(await codeField(), "123456");

    expect(
      await screen.findByRole("heading", { level: 1, name: /^Сегодня/ }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(api.verifyOtp).toHaveBeenCalledWith(
      expect.objectContaining({ body: { otpId: OTP_ID, code: "123456", app: "business" } }),
    );
    expect(api.switchOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { orgId: SHOP_ID } }),
    );
    expect(session.accessToken()).toBe("access-2");
    expect(session.refreshToken()).toBe(TOKENS.refreshToken);
    expect(localStorage.getItem("rasrochka.refresh")).toBe(TOKENS.refreshToken);
  });

  it("сессия кончилась на странице — после входа обратно на неё, с адресом (цикл 6, В-11)", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOk(CODE_CHALLENGE));
    vi.mocked(api.verifyOtp).mockReturnValue(sdkOk(TOKENS));
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user, router } = renderApp("/calculator?price=4599000");
    // Входа нет — на вход; адрес калькулятора запомнен.
    await requestCode(user);
    await user.type(await codeField(), "123456");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Калькулятор" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(router.state.location.href).toBe("/calculator?price=4599000");
  });

  it("ссылка на раздел в новой вкладке: магазин выбирается сам, страница та же (цикл 6, В-2)", async () => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk({ ...meResponse({ role: "owner" }), org: null }))
      .mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP_ID, role: "owner" },
      }),
    );
    const { router } = renderApp("/calculator");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Калькулятор" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(api.switchOrg).toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/calculator");
  });

  it("вставка номера в любом формате", async () => {
    const { user } = renderApp("/login");
    const field = await phoneField();
    await user.click(field);
    await user.paste("8 (928) 123-45-67");
    expect(field).toHaveValue("+7 (928) 123-45-67");
  });

  it("неверный код — сообщение сервера и оставшиеся попытки, остаёмся на шаге кода", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOk(CODE_CHALLENGE));
    vi.mocked(api.verifyOtp).mockReturnValue(
      sdkFail(400, "auth.code_invalid", "Неверный код", { details: { attemptsLeft: 2 } }),
    );
    const { user } = renderApp("/login");
    await requestCode(user);
    await user.type(await codeField(), "000000");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Неверный код");
    expect(alert).toHaveTextContent("Осталось попыток: 2");
    // Поле очищено и в фокусе — можно сразу набрать код заново.
    expect(await codeField()).toHaveValue("");
    expect(await codeField()).toHaveFocus();
    expect(session.hasSession()).toBe(false);
  });

  it("429 при отправке кода — обратный отсчёт по Retry-After, кнопка ждёт", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(api.startOtp).mockReturnValue(
      sdkFail(429, "auth.rate_limited", "Слишком часто. Попробуйте через 42 с", {
        headers: { "retry-after": "42" },
      }),
    );
    const { user } = renderApp("/login");
    await requestCode(user);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Повторить можно через 0:42");
    const submit = screen.getByRole("button", { name: /Получить код/ });
    expect(submit).toBeDisabled();
    // Номер верный — поле не красим, ждём только время.
    expect(await phoneField()).not.toHaveAttribute("aria-invalid");

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(within(alert).getByText(/0:4[01]/)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(41_000);
    });
    expect(screen.getByRole("button", { name: "Получить код" })).toBeEnabled();
  });

  it("нет сети — говорим об этом, а не «ошибка»", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOffline());
    const { user } = renderApp("/login");
    await requestCode(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Нет сети");
  });

  it("сервер недоступен (502 от прокси) — «Сервер недоступен»", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkProxyDown(502));
    const { user } = renderApp("/login");
    await requestCode(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Сервер недоступен");
  });

  it("код разработки из ответа API показывается подсказкой", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOk({ ...CODE_CHALLENGE, devCode: "424242" }));
    const { user } = renderApp("/login");
    await requestCode(user);
    expect(await screen.findByText(/424242/)).toBeInTheDocument();
  });

  it("админ: после кода SMS — второй шаг (TOTP); верный код открывает админку", async () => {
    vi.mocked(api.startOtp).mockReturnValue(sdkOk(CODE_CHALLENGE));
    vi.mocked(api.verifyOtp).mockReturnValue(sdkOk(TOKENS));
    vi.mocked(api.getMe)
      .mockReturnValueOnce(
        sdkOk(
          meResponse({ role: null, orgs: [], platformRole: "superadmin", secondStep: "required" }),
        ),
      )
      .mockReturnValue(sdkOk(meResponse({ role: null, orgs: [], platformRole: "superadmin" })));
    vi.mocked(api.secondStepDemoCode).mockReturnValue(
      sdkFail(404, "route.not_found", "Такого адреса в API нет"),
    );
    vi.mocked(api.verifySecondStep).mockReturnValue(sdkOk({ platformRole: "superadmin" }));
    vi.mocked(api.adminOverview).mockReturnValue(
      sdkOk({
        orgs: { pending: 1, active: 2, suspended: 0, blocked: 0, rejected: 0 },
        oldestPendingAt: null,
        weeks: [],
        disputes: [],
        checks: [],
        broken: {
          adminStepFailed: 0,
          notificationsFailed: 0,
          notificationsSent: 0,
          codesLocked: 0,
        },
      }),
    );
    const { user } = renderApp("/login");
    await requestCode(user);
    await user.type(await codeField(), "123456");

    const field = await screen.findByLabelText("Код из приложения");
    expect(screen.queryByRole("heading", { level: 1, name: "Обзор" })).toBeNull();
    // В рабочем режиме демо-кода нет — и строки «Демо» нет.
    expect(screen.queryByText(/Демо — код/)).toBeNull();
    await user.type(field, "654321");
    expect(api.verifySecondStep).toHaveBeenCalledWith(
      expect.objectContaining({ body: { code: "654321" } }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Обзор" }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it("демо: код второго шага на экране с пометкой «Демо»", async () => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(
        meResponse({ role: null, orgs: [], platformRole: "moderator", secondStep: "required" }),
      ),
    );
    vi.mocked(api.secondStepDemoCode).mockReturnValue(sdkOk({ code: "112233", expiresInSec: 20 }));
    renderApp("/");
    expect(await screen.findByText("112233")).toBeInTheDocument();
    expect(screen.getByText(/Демо — код из приложения/)).toBeInTheDocument();
  });
});
