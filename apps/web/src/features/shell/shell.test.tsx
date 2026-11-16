import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("«Покупатели» (D-132, D-144, 5б): подсвечен пункт «Покупатели»; вместо вкладок — ссылки внизу", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/clients");
    const nav = await menu();
    expect(within(nav).getByRole("link", { name: "Покупатели" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.queryByRole("navigation", { name: "Все покупатели" })).toBeNull();
  });

  it("продавец видит кабинет, но не админку, тарифы и сотрудников", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/today");
    const nav = await menu();
    for (const name of ["Сегодня", "Заявки", "Покупатели", "Товары", "Касса", "Калькулятор"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    }
    // «Все клиенты» — вкладка раздела «Покупатели» (D-132), не пункт меню.
    expect(within(nav).queryByRole("link", { name: "Все покупатели" })).toBeNull();
    // Группы с подписями: главное сверху (D-132).
    expect(within(nav).getByRole("list", { name: "Главное" })).toBeInTheDocument();
    expect(
      within(within(nav).getByRole("list", { name: "Деньги" }))
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Касса", "Калькулятор", "Отчёты"]);
    // «Отчёты» (11.11.2026) — готовы: продавцу открыты, как прогноз.
    expect(within(nav).getByRole("link", { name: /Отчёты/ })).toBeInTheDocument();
    for (const name of ["Варианты рассрочки", "Сотрудники", "Магазины на проверке", "Аудит"]) {
      expect(within(nav).queryByRole("link", { name })).toBeNull();
    }
  });

  it("владелец видит тарифы и сотрудников", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    const nav = await menu();
    expect(within(nav).getByRole("link", { name: "Варианты рассрочки" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Сотрудники" })).toBeInTheDocument();
  });

  it("быстрые действия на ПК — кнопками под магазином: главная синяя, две контурные (14.11)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    const quick = await screen.findByRole("list", { name: "Быстрые действия" });
    const links = within(quick).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("data-variant")])).toEqual([
      ["Новая рассрочка", "primary"],
      ["Принять платёж", "outline"],
      ["Новый покупатель", "outline"],
    ]);
    // Кнопки — не пункты меню: вне навигации по разделам.
    expect(within(await menu()).queryByRole("link", { name: "Новая рассрочка" })).toBeNull();
  });

  it("быстрые действия на ПК — по правам: кассиру только «Принять платёж», главной кнопкой", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    renderApp("/today");
    const quick = await screen.findByRole("list", { name: "Быстрые действия" });
    const links = within(quick).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("data-variant")])).toEqual([
      ["Принять платёж", "primary"],
    ]);
  });

  it("админ платформы видит админку", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    vi.mocked(api.adminOverview).mockReturnValue(
      sdkOk({
        orgs: { pending: 3, active: 2, suspended: 0, blocked: 1, rejected: 0 },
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
    renderApp("/");
    expect(await pageTitle("Обзор")).toBeInTheDocument();
    const nav = await menu();
    // «Журнал уведомлений» — готов с E1.7 (D-134).
    for (const name of ["Обзор", "Магазины", "Аудит", "Люди", "Журнал уведомлений"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    }
    expect(within(nav).queryByRole("link", { name: "Покупатели" })).toBeNull();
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
    expect(screen.getByText(/попросите владельца прислать приглашение/)).toBeInTheDocument();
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

  it("«Отчёты» кассиру закрыты: в меню нет, по адресу — «нет доступа»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    renderApp("/reports");
    const nav = await menu();
    expect(within(nav).queryByRole("link", { name: /Отчёты/ })).toBeNull();
    expect(await screen.findByText(/Раздел «Отчёты» доступен только/)).toBeInTheDocument();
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
    const { user } = renderApp("/reports");
    expect(await screen.findByText("Не удалось загрузить")).toBeInTheDocument();
    expect(screen.getByText(t.network.serverDown)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));
    expect(await pageTitle("Отчёты")).toBeInTheDocument();
  });

  it("нет сети — плашка поверх раздела", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/contracts");
    await pageTitle("Покупатели");
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(
      await screen.findByText(/Нет сети — показываем сохранённое, обновлено в \d\d:\d\d/),
    ).toBeInTheDocument();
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

describe("телефон: без шапки, нижняя панель и «Ещё»", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    // Узкий экран: matchMedia("(min-width: 64rem)") не совпадает.
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("внизу — ровно четыре вкладки «Сегодня · Заявки · Покупатели · Ещё» (D-144); тема и выход — в «Ещё»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user } = renderApp("/products");
    const nav = await menu();
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Сегодня", "Заявки", "Покупатели"]);
    expect(
      within(nav)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Ещё"]);
    // Шапки нет (15.11.2026): ни магазина, ни аватара, ни темы, ни выхода на виду.
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("button", { name: t.shell.userMenu })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Тетрадь" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Выйти" })).toBeNull();

    await user.click(within(nav).getByRole("button", { name: "Ещё" }));
    const sheet = await screen.findByRole("dialog", { name: "Все разделы" });
    expect(within(sheet).getByRole("link", { name: /Отчёты/ })).toBeInTheDocument();
    // Лист — теми же группами, что меню на ПК (D-132).
    for (const name of ["Главное", "Деньги", "Настройки"]) {
      expect(within(sheet).getByRole("list", { name })).toBeInTheDocument();
    }
    // Три темы: «Сейф» (по умолчанию в кабинете, D-144), «Небо», «Тетрадь».
    expect(
      within(sheet)
        .getAllByRole("radio")
        .map((r) => r.closest("label")?.textContent),
    ).toEqual(["Сейф", "День", "Небо", "Тетрадь"]);
    expect(within(sheet).getByRole("radio", { name: "Сейф" })).toBeChecked();
    expect(within(sheet).getByRole("button", { name: "Выйти" })).toBeInTheDocument();
    // Настройки магазина владельцу — в листе, раньше были в меню у аватара.
    const store = within(sheet).getByRole("list", { name: t.shell.nav.storeSettings });
    expect(within(store).getByRole("button", { name: t.org.whatsapp.menu })).toBeInTheDocument();

    await user.click(within(sheet).getByRole("link", { name: "Касса" }));
    expect(await pageTitle("Касса")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Все разделы" })).toBeNull();
  });

  it("настройка магазина из «Ещё»: лист закрывается, открывается настройка", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user } = renderApp("/products");
    await user.click(within(await menu()).getByRole("button", { name: "Ещё" }));
    const sheet = await screen.findByRole("dialog", { name: "Все разделы" });
    await user.click(within(sheet).getByRole("button", { name: t.org.whatsapp.menu }));
    expect(screen.queryByRole("dialog", { name: "Все разделы" })).toBeNull();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("внутри договора нижней панели нет (11.11.2026); в мастере договора — есть", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { unmount } = renderApp("/contracts/0190a000-0000-7000-8000-00000000c001");
    // Панель в разметке есть, но спрятана.
    await waitFor(() => expect(document.querySelector("nav[hidden]")).not.toBeNull());
    expect(screen.queryByRole("navigation", { name: "Разделы" })).toBeNull();
    unmount();
    renderApp("/contracts/new");
    expect(await menu()).toBeInTheDocument();
  });

  it("«Пульт»: быстрые действия по правам роли, без карточки дня", async () => {
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk({
        date: "2026-11-04",
        overdue: [],
        dueToday: [{ dueKop: 500_000 }],
        total: { amountKop: 1_500_000, acceptedKop: 1_500_000, count: 2, reversedKop: 0 },
        days: [],
        previousDays: [],
        disputes: [],
        checks: [],
      } as never),
    );
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    const { user } = renderApp("/products");
    await user.click(within(await menu()).getByRole("button", { name: "Ещё" }));
    const sheet = await screen.findByRole("dialog", { name: "Все разделы" });
    // Карточки дня в листе нет (голос владельца 15.11.2026): деньги дня — на «Сегодня».
    expect(within(sheet).queryByText("Пришло сегодня")).toBeNull();
    // Кассир принимает оплату, но не заводит договоры и клиентов.
    const quick = within(sheet).getByRole("list", { name: "Быстрые действия" });
    expect(
      within(quick)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual(["Принять платёж"]);
    // Кнопкой, как на экранах (14.11.2026), а не плиткой меню.
    expect(within(quick).getByRole("link")).toHaveAttribute("data-slot", "button");
    // 5б: «Принять платёж» — поиск покупателя, а не «Сегодня».
    expect(within(quick).getByRole("link")).toHaveAttribute("href", "/clients?find=pay");
  });

  it("5б: в листе одна быстрая кнопка и нет разделов нижнего меню", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user } = renderApp("/products");
    const bar = await menu();
    const tabs = within(bar)
      .getAllByRole("link")
      .map((l) => l.getAttribute("aria-label"));
    await user.click(within(bar).getByRole("button", { name: "Ещё" }));
    const sheet = await screen.findByRole("dialog", { name: "Все разделы" });
    const quick = within(sheet).getByRole("list", { name: "Быстрые действия" });
    expect(within(quick).getAllByRole("link")).toHaveLength(1);
    for (const title of tabs) {
      expect(within(sheet).queryByRole("link", { name: title as string })).toBeNull();
    }
  });
});

// Разбор 2026-11-04-payments-and-session, угол 1: 401 при живой сессии — сбой
// на полпути (обновление сессии оборвалось), а не «войдите заново».
describe("401 от /v1/me", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("сессия цела — не выходим и не отзываем её на сервере, «Повторить»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkFail(401, "auth.required", "Нужно войти"));
    vi.mocked(api.refreshSession).mockReturnValue(
      sdkFail(503, "request.internal", "Сервер недоступен"),
    );
    renderApp("/calculator");
    expect(await screen.findByRole("button", { name: "Повторить" })).toBeInTheDocument();
    expect(session.hasSession()).toBe(true);
    expect(api.logout).not.toHaveBeenCalled();
  });

  it("сервер отозвал сессию — выход на страницу входа", async () => {
    // Клиент API на 401 обновляет сессию; сервер отказал — сессия стёрта.
    vi.mocked(api.getMe).mockImplementation(() => {
      session.signOut();
      return sdkFail(401, "auth.session_revoked", "Сессия завершена — войдите заново");
    });
    renderApp("/calculator");
    expect(await screen.findByLabelText("Номер телефона")).toBeInTheDocument();
    expect(session.hasSession()).toBe(false);
  });
});

describe("отключили в магазине (E1.8)", () => {
  it("отказ «вы больше не работаете» в разделе — причина и «Выйти», а не «Повторить»", async () => {
    session.signIn(TOKENS);
    vi.mocked(api.getToday).mockReturnValue(
      sdkFail(403, "auth.org_forbidden", "Вы больше не работаете в этом магазине"),
    );
    vi.mocked(api.getMe)
      .mockReturnValueOnce(sdkOk(meResponse({ role: "cashier" })))
      .mockReturnValueOnce(
        sdkFail(403, "auth.org_forbidden", "Вы больше не работаете в этом магазине"),
      )
      .mockReturnValue(sdkOk(meResponse({ role: null })));
    renderApp("/today");
    expect(
      await screen.findByRole("heading", { name: "Доступ к магазину отключён" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Повторить" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Выйти" })).toBeInTheDocument();
  });
});
