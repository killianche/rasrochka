import * as api from "@rasrochka/api-client";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, SHOP2_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const menu = () => screen.findByRole("navigation", { name: "Разделы" });
const pageTitle = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("раскладка по ролям", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("продавец видит кабинет, но не админку, тарифы и сотрудников", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/today");
    const nav = await menu();
    for (const name of ["Сегодня", "Договоры", "Клиенты", "Отчёты"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    }
    for (const name of ["Условия рассрочки", "Сотрудники", "Магазины на проверке", "Аудит"]) {
      expect(within(nav).queryByRole("link", { name })).toBeNull();
    }
  });

  it("владелец видит тарифы и сотрудников", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    const nav = await menu();
    expect(within(nav).getByRole("link", { name: "Условия рассрочки" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Сотрудники" })).toBeInTheDocument();
  });

  it("админ платформы видит админку", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    renderApp("/");
    expect(await pageTitle("Магазины на проверке")).toBeInTheDocument();
    const nav = await menu();
    for (const name of ["Магазины на проверке", "Поиск людей", "Журнал уведомлений", "Аудит"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    }
    expect(within(nav).queryByRole("link", { name: "Договоры" })).toBeNull();
  });

  it("кассир по адресу /staff получает «Нет доступа», а не пустую страницу", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    renderApp("/staff");
    expect(await pageTitle("Нет доступа")).toBeInTheDocument();
    expect(screen.getByText(/только владельцу магазина/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Перейти к «Сегодня»" })).toBeInTheDocument();
  });

  it("продавец по адресу админки — «Нет доступа»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/admin/audit");
    expect(await pageTitle("Нет доступа")).toBeInTheDocument();
  });

  it("без магазина и без роли платформы — предлагаем зарегистрировать магазин (D-051)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    renderApp("/");
    expect(await pageTitle("Магазина пока нет")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Зарегистрировать магазин" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.getByText(/пригласить вас по номеру/)).toBeInTheDocument();
  });

  it("без входа — на страницу входа", async () => {
    session.signOut();
    renderApp("/contracts");
    expect(await screen.findByLabelText("Номер телефона")).toBeInTheDocument();
  });
});

describe("состояния экрана", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("пустой раздел — честное пустое состояние без выдуманных данных", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/contracts");
    expect(await pageTitle("Договоры")).toBeInTheDocument();
    expect(screen.getByText("Договоров пока нет")).toBeInTheDocument();
    expect(screen.getByText(/Здесь появятся договоры/)).toBeInTheDocument();
  });

  it("загрузка — скелетон", async () => {
    vi.mocked(api.getMe).mockReturnValue(new Promise(() => {}) as never);
    renderApp("/contracts");
    expect(await screen.findByRole("status", { name: "Загрузка" })).toBeInTheDocument();
  });

  it("ошибка — «Повторить» запрашивает снова и показывает раздел", async () => {
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkFail(503, "internal", "Внутренняя ошибка сервера"))
      .mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user } = renderApp("/contracts");
    expect(await screen.findByText("Не удалось загрузить")).toBeInTheDocument();
    expect(screen.getByText("Сервер недоступен. Попробуйте через минуту")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));
    expect(await screen.findByText("Договоров пока нет")).toBeInTheDocument();
  });

  it("нет сети — плашка поверх раздела", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/contracts");
    await pageTitle("Договоры");
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(await screen.findByText(/Нет связи — показаны данные на \d\d:\d\d/)).toBeInTheDocument();
  });
});

describe("переключатель магазина", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("несколько магазинов — выбор другого зовёт switch-org и запоминает магазин", async () => {
    const orgs = [
      { id: SHOP_ID, name: "Электроника Назрань", role: "owner" as const },
      { id: SHOP2_ID, name: "Мебель Магас", role: "manager" as const },
    ];
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk(meResponse({ role: "owner", orgs })))
      .mockReturnValue(
        sdkOk({ ...meResponse({ role: "manager", orgs }), org: { id: SHOP2_ID, role: "manager" } }),
      );
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-shop-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP2_ID, role: "manager" },
      }),
    );
    const { user } = renderApp("/today");
    await user.click(await screen.findByRole("button", { name: /Электроника Назрань/ }));
    await user.click(await screen.findByRole("menuitemradio", { name: /Мебель Магас/ }));

    expect(api.switchOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { orgId: SHOP2_ID } }),
    );
    expect(await screen.findByRole("button", { name: /Мебель Магас/ })).toBeInTheDocument();
    expect(session.accessToken()).toBe("access-shop-2");
    expect(session.orgId()).toBe(SHOP2_ID);
  });

  it("один магазин — переключателя нет, только название", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    await menu();
    expect(screen.queryByRole("button", { name: /Электроника Назрань/ })).toBeNull();
    expect(screen.getByText("Электроника Назрань")).toBeInTheDocument();
  });
});
