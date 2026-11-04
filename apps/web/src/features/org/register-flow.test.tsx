// Регистрация магазина в веб-кабинете (E1.1, 03 US-02, D-051).
import * as api from "@rasrochka/api-client";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const NEW_SHOP = { id: SHOP_ID, name: "Электроника Назрань", role: "owner" as const };

describe("регистрация магазина", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("нет магазина → форма → магазин выбран и «На проверке»", async () => {
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk(meResponse({ role: null })))
      .mockReturnValue(
        sdkOk(meResponse({ role: "owner", orgs: [{ ...NEW_SHOP, status: "pending" }] })),
      );
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkOk({ org: { id: SHOP_ID, name: NEW_SHOP.name, kind: "store", status: "pending" } }, 201),
    );
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP_ID, role: "owner" },
      }),
    );

    const { user } = renderApp("/");
    await user.click(await screen.findByRole("link", { name: "Зарегистрировать магазин" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Регистрация магазина" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Магазин/ })).toBeChecked();

    await user.type(screen.getByLabelText("Название"), "  Электроника Назрань ");
    await user.type(screen.getByLabelText(/^ИНН/), "06-01-012345");
    await user.type(screen.getByLabelText(/^Телефон магазина/), "89281112233");
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Калькулятор" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(api.registerOrg).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          kind: "store",
          name: "Электроника Назрань",
          inn: "0601012345",
          phone: "+79281112233",
        },
      }),
    );
    expect(api.switchOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { orgId: SHOP_ID } }),
    );
    expect(session.orgId()).toBe(SHOP_ID);
    expect(screen.getByText("Магазин на проверке.")).toBeInTheDocument();
    expect(screen.getAllByText("На проверке").length).toBeGreaterThan(0);
  });

  it("магазин создан, а выбрать его не удалось — второй не создаём, кабинет выбирает сам", async () => {
    const pending = [{ ...NEW_SHOP, status: "pending" as const }];
    // Экран регистрации профиль не запрашивает: первый /v1/me — уже после неё,
    // магазин в токене не выбран (выбор упал).
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk({ ...meResponse({ role: "owner", orgs: pending }), org: null }))
      .mockReturnValue(sdkOk(meResponse({ role: "owner", orgs: pending })));
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkOk({ org: { id: SHOP_ID, name: NEW_SHOP.name, kind: "store", status: "pending" } }, 201),
    );
    vi.mocked(api.switchOrg)
      .mockReturnValueOnce(sdkOffline())
      .mockReturnValue(
        sdkOk({
          accessToken: "access-2",
          accessExpiresAt: TOKENS.accessExpiresAt,
          org: { id: SHOP_ID, role: "owner" },
        }),
      );

    const { user } = renderApp("/register");
    await user.type(await screen.findByLabelText("Название"), NEW_SHOP.name);
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Калькулятор" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(api.registerOrg).toHaveBeenCalledTimes(1);
    expect(api.switchOrg).toHaveBeenCalledTimes(2);
  });

  it("пустое название — ошибка у поля и фокус на нём, запроса нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    const { user } = renderApp("/register");
    await user.click(await screen.findByRole("button", { name: "Зарегистрировать" }));
    expect(await screen.findByText("Введите название магазина")).toBeInTheDocument();
    const name = screen.getByLabelText("Название");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAttribute("aria-required", "true");
    expect(name).toHaveFocus();
    // Ошибку у поля читают вместе с полем, а не отдельным объявлением.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api.registerOrg).not.toHaveBeenCalled();
  });

  it("ИНН с пробелами вставляется целиком: 12 цифр ИП не обрезаются", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    const { user } = renderApp("/register");
    await user.click(await screen.findByLabelText(/^ИНН/));
    await user.paste("0601 0123 4567");
    expect(screen.getByLabelText(/^ИНН/)).toHaveValue("060101234567");
  });

  it("429 — называем, когда повторить", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkFail(429, "request.rate_limited", "Слишком много запросов", {
        headers: { "retry-after": "120" },
      }),
    );
    const { user } = renderApp("/register");
    await user.type(await screen.findByLabelText("Название"), "Мебель Магас");
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Слишком много попыток/);
  });

  it("после правки поля устаревшая ошибка сервера уходит", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkFail(409, "org.too_many_pending", "У вас уже 3 заявки на проверке"),
    );
    const { user } = renderApp("/register");
    await user.type(await screen.findByLabelText("Название"), "Мебель Магас");
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Название"), "!");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("уже 3 заявки на проверке — объясняем под формой", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkFail(
        409,
        "org.too_many_pending",
        "У вас уже 3 заявки на проверке. Дождитесь проверки или напишите в поддержку",
      ),
    );
    const { user } = renderApp("/register");
    await user.type(await screen.findByLabelText("Название"), "Мебель Магас");
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("У вас уже 3 заявки на проверке");
    expect(api.switchOrg).not.toHaveBeenCalled();
  });

  it("сервер отклонил поле — ошибка у этого поля", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    vi.mocked(api.registerOrg).mockReturnValue(
      sdkFail(400, "request.invalid", "Неверные данные запроса", {
        details: [{ field: "body.address", message: "Too big" }],
      }),
    );
    const { user } = renderApp("/register");
    await user.type(await screen.findByLabelText("Название"), "Мебель Магас");
    await user.type(screen.getByLabelText(/^Адрес/), "Магас");
    await user.click(screen.getByRole("button", { name: "Зарегистрировать" }));
    expect(await screen.findByText("Не длиннее 300 символов")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Адрес/)).toHaveAttribute("aria-invalid", "true");
  });

  it("без входа — на страницу входа", async () => {
    session.signOut();
    renderApp("/register");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Вход в кабинет" }),
    ).toBeInTheDocument();
  });
});
