// Админка платформы (E1.1б): заявка → карточка → «Подтвердить»; отказ — только
// с причиной; поддержка только смотрит; сотрудник заблокированного магазина
// видит, что случилось, и выбирает другой магазин.
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAccess } from "@/api/adapter";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, SHOP2_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const ORG = {
  id: SHOP_ID,
  name: "Дом и уют Карабулак",
  kind: "store" as const,
  status: "pending" as const,
  inn: "0603012345",
  address: "Карабулак, ул. Осканова, 12",
  createdAt: "2026-11-03T10:00:00.000Z",
  owner: { userId: SHOP2_ID, phone: "+79000000006", displayName: "Аслан Евлоев" },
};
const card = (over: Partial<typeof ORG> & Record<string, unknown> = {}) => ({
  ...ORG,
  phone: null,
  reviewNote: null,
  reviewedAt: null,
  verifiedAt: null,
  counts: { staff: 1, products: 8, tariffs: 1 },
  showcase: { listed: true, trusted: false },
  staff: [
    { phone: "+79280000001", name: "Ибрагим", role: "owner", status: "active", lastLoginAt: null },
  ],
  invites: [],
  innMatches: [] as Array<{ id: string; name: string; status: "blocked" | "rejected" }>,
  history: [
    {
      at: "2026-11-03T10:00:00.000Z",
      action: "org.register",
      actorPhone: "+79000000006",
      actorName: null,
      from: null,
      to: null,
      reason: null,
    },
  ],
  ...over,
});

beforeEach(() => {
  session.signIn(TOKENS);
});

describe("проверка магазинов", () => {
  it("модератор: заявка → карточка → «Подтвердить» → магазин работает", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "moderator" })),
    );
    vi.mocked(api.adminListOrgs).mockReturnValue(sdkOk({ items: [ORG] }));
    vi.mocked(api.adminGetOrg).mockReturnValue(sdkOk(card()));
    vi.mocked(api.adminReviewOrg).mockReturnValue(
      sdkOk(card({ status: "active" as never, verifiedAt: "2026-11-04T10:00:00.000Z" })),
    );
    vi.mocked(api.adminOverview).mockReturnValue(
      sdkOk({
        orgs: { pending: 0, active: 1, suspended: 0, blocked: 0, rejected: 0 },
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
    const { user } = renderApp("/admin/orgs");
    await user.click(await screen.findByRole("link", { name: /Дом и уют Карабулак/ }, SLOW));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Дом и уют Карабулак" }, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+7 (900) 000-00-06" })).toHaveAttribute(
      "href",
      "tel:+79000000006",
    );
    await user.click(screen.getByRole("button", { name: "Подтвердить магазин" }));
    expect(api.adminReviewOrg).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SHOP_ID }, body: { action: "approve" } }),
    );
    // Магазин работает: статус пилюлей, «Заблокировать» — в «⋯», не кнопкой на виду (цикл 12, А-7).
    expect(await screen.findByText("Работает")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Заблокировать" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Ещё действия:/ }));
    expect(await screen.findByRole("menuitem", { name: "Заблокировать" })).toBeInTheDocument();
  });

  it("«Отклонить» — окно с причиной: без причины не отправляет", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    vi.mocked(api.adminGetOrg).mockReturnValue(sdkOk(card()));
    vi.mocked(api.adminReviewOrg).mockReturnValue(
      sdkOk(card({ status: "rejected" as never, reviewNote: "Не дозвонились" })),
    );
    const { user } = renderApp(`/admin/orgs/${SHOP_ID}`);
    await user.click(await screen.findByRole("button", { name: "Отклонить" }, SLOW));
    const dialog = await screen.findByRole("dialog", { name: "Отклонить заявку" });
    await user.click(within(dialog).getByRole("button", { name: "Отклонить" }));
    expect(within(dialog).getByText("Напишите причину")).toBeInTheDocument();
    expect(api.adminReviewOrg).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText(/Причина/), "Не дозвонились");
    await user.click(within(dialog).getByRole("button", { name: "Отклонить" }));
    expect(api.adminReviewOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { action: "reject", reason: "Не дозвонились" } }),
    );
    expect(await screen.findByRole("button", { name: "Вернуть" })).toBeInTheDocument();
  });

  it("поддержка видит карточку, но кнопок решения нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "support" })),
    );
    vi.mocked(api.adminGetOrg).mockReturnValue(sdkOk(card()));
    renderApp(`/admin/orgs/${SHOP_ID}`);
    expect(await screen.findByText(/Решения по магазинам принимают/, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подтвердить магазин" })).toBeNull();
  });

  it("сотрудник магазина в админку не попадает", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp(`/admin/orgs/${SHOP_ID}`);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Нет доступа" }, SLOW),
    ).toBeInTheDocument();
    expect(api.adminGetOrg).not.toHaveBeenCalled();
  });
});

describe("результат проверки у магазина", () => {
  it("владелец видит отказ с причиной, кнопки правки товаров скрыты", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(
        meResponse({
          role: "owner",
          orgs: [
            {
              id: SHOP_ID,
              name: "Дом и уют Карабулак",
              role: "owner",
              status: "rejected",
              reviewNote: "ИНН не совпадает",
            },
          ],
        }),
      ),
    );
    vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [], nextCursor: null }));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.listImports).mockReturnValue(sdkOk({ items: [] }));
    renderApp("/products");
    expect(await screen.findByText(/Заявка магазина отклонена/, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText(/«ИНН не совпадает»/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Добавить товар/ })).toBeNull();
  });

  it("перезагрузка после блокировки: refresh без магазина, не выход на вход", async () => {
    const orgs = [
      {
        id: SHOP_ID,
        name: "Электроника Назрань",
        role: "manager" as const,
        status: "blocked" as const,
      },
      { id: SHOP2_ID, name: "Мебель Магас", role: "manager" as const },
    ];
    // Вкладку перезагрузили: access в памяти нет, есть refresh и выбранный магазин.
    session.signIn(TOKENS);
    session.setAccess(null);
    session.setOrg(SHOP_ID);
    vi.mocked(api.refreshSession).mockImplementation(((options: { body: { orgId?: string } }) =>
      options.body.orgId === SHOP_ID
        ? sdkFail(403, "auth.org_blocked", "Магазин заблокирован администрацией платформы")
        : sdkOk(TOKENS)) as never);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null, orgs })));
    // Настоящий клиент зовёт refreshAccess сам (getAccessToken); в тестах SDK подменён.
    expect(await refreshAccess()).toBe(TOKENS.accessToken);
    renderApp("/products");
    expect(
      await screen.findByText(/в котором вы работали, заблокирован/, {}, SLOW),
    ).toBeInTheDocument();
    expect(session.hasSession()).toBe(true);
    expect(session.orgId()).toBeNull();
  });

  it("магазин заблокировали — профиль без него, выбор показывает блокировку", async () => {
    const orgs = [
      {
        id: SHOP_ID,
        name: "Электроника Назрань",
        role: "manager" as const,
        status: "blocked" as const,
      },
      { id: SHOP2_ID, name: "Мебель Магас", role: "manager" as const },
    ];
    session.setOrg(SHOP_ID);
    session.setAccess("access-with-blocked-shop");
    vi.mocked(api.getMe)
      .mockReturnValueOnce(
        sdkFail(403, "auth.org_blocked", "Магазин заблокирован администрацией платформы"),
      )
      .mockReturnValue(sdkOk(meResponse({ role: null, orgs })));
    vi.mocked(api.refreshSession).mockReturnValue(sdkOk(TOKENS));
    const { user } = renderApp("/products");
    expect(
      await screen.findByText(/в котором вы работали, заблокирован/, {}, SLOW),
    ).toBeInTheDocument();
    expect(session.orgId()).toBeNull();
    const blocked = screen.getByRole("button", { name: /Электроника Назрань/ });
    expect(blocked).toBeDisabled();
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP2_ID, role: "manager" },
      }),
    );
    await user.click(screen.getByRole("button", { name: /Мебель Магас/ }));
    expect(api.switchOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { orgId: SHOP2_ID } }),
    );
  });
});

describe("«Люди» (03 1.20, цикл 8)", () => {
  const PERSON = "0190a000-0000-7000-8000-0000000000c1";
  it("поддержка: номер → человек → договоры (чтение), коды без самих кодов, отметка просрочки", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "support" })),
    );
    vi.mocked(api.adminPeopleSearch).mockReturnValue(
      sdkOk({
        kind: "phone",
        items: [
          {
            id: PERSON,
            lastName: "Евлоева",
            firstName: "Зарема",
            middleName: null,
            birthYear: 1990,
            phones: ["+79380000102"],
            stores: 1,
            contracts: 2,
          },
        ],
      }),
    );
    vi.mocked(api.adminGetPerson).mockReturnValue(
      sdkOk({
        id: PERSON,
        lastName: "Евлоева",
        firstName: "Зарема",
        middleName: null,
        birthYear: 1990,
        phones: ["+79380000102"],
        hasApp: true,
        stores: [
          { orgId: SHOP_ID, name: "Электроника Назрань", since: "2026-11-05T03:00:00.000Z" },
        ],
        contracts: [
          {
            id: "0190a000-0000-7000-8000-0000000000d1",
            number: "А-000007",
            store: "Электроника Назрань",
            status: "active",
            remainingKop: 5_041_400,
            overdueKop: 1_500_000,
            overdueDays: 40,
            createdAt: "2026-09-01T10:00:00.000Z",
            clientConfirmed: true,
            clientDisputed: false,
            delinquency: "hardship",
          },
        ],
        logins: [
          {
            app: "client",
            at: "2026-11-05T03:00:00.000Z",
            lastUsedAt: "2026-11-05T03:00:00.000Z",
            revoked: false,
            identityVerified: true,
          },
        ],
        codes: [
          {
            phone: "+79380000102",
            purpose: "login",
            at: "2026-11-05T02:59:00.000Z",
            attempts: 1,
            state: "expired",
          },
        ],
      }),
    );
    const { user } = renderApp("/admin/people");
    const field = await screen.findByRole("searchbox", { name: "Номер или ФИО" }, SLOW);
    await user.type(field, "+79380000102");
    await user.click(await screen.findByRole("link", { name: /Евлоева Зарема/ }, SLOW));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Евлоева Зарема" }, SLOW),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Только чтение: админка не меняет договоры и деньги."),
    ).toBeInTheDocument();
    expect(screen.getByText("Трудности")).toBeInTheDocument();
    expect(screen.getByText(/истёк, не введён/)).toBeInTheDocument();
    expect(api.adminGetPerson).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: PERSON } }),
    );
  });
});

describe("обзор админки (цикл 11, угол Б)", () => {
  const week = (from: string, to: string, over: Record<string, number> = {}) => ({
    from,
    to,
    newOrgs: 0,
    activeContracts: 0,
    receivedKop: 0,
    due: 0,
    onTime: 0,
    ...over,
  });

  it("очередь решений сверху: заявки и «Это не я»; плитки с изменением; мало данных — текст", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    vi.mocked(api.adminOverview).mockReturnValue(
      sdkOk({
        orgs: { pending: 2, active: 3, suspended: 0, blocked: 0, rejected: 1 },
        oldestPendingAt: "2026-11-03T10:00:00.000Z",
        weeks: [
          week("2026-10-23", "2026-10-29", {
            activeContracts: 10,
            receivedKop: 10_000_000,
            due: 10,
            onTime: 8,
          }),
          week("2026-10-30", "2026-11-05", {
            activeContracts: 12,
            receivedKop: 11_200_000,
            due: 5,
            onTime: 5,
          }),
        ],
        historyAlerts: [
          {
            orgId: SHOP_ID,
            store: "Мебель Магас",
            requests: 30,
            noContract: 12,
            limited: true,
            passportDenied: 1,
          },
        ],
        disputes: [
          {
            orgId: SHOP_ID,
            store: "Электроника Назрань",
            number: "А-000012",
            reason: "not_me",
            at: "2026-11-05T07:12:00.000Z",
          },
        ],
        broken: {
          adminStepFailed: 1,
          notificationsFailed: 0,
          notificationsSent: 0,
          codesLocked: 0,
        },
      }),
    );
    renderApp("/admin");
    const decisions = await screen.findByRole("region", { name: "Ждёт решения" }, SLOW);
    expect(within(decisions).getByRole("link", { name: /Заявки магазинов · 2/ })).toHaveAttribute(
      "href",
      "/admin/orgs?filter=pending",
    );
    expect(within(decisions).getByText("«Это не я» · 1")).toBeInTheDocument();
    // Запросы истории (E2.1): упёрся в лимит — ссылка на магазин.
    expect(within(decisions).getByRole("link", { name: /Мебель Магас/ })).toHaveAttribute(
      "href",
      `/admin/orgs/${SHOP_ID}`,
    );
    expect(within(decisions).getByText(/упёрся в лимит/)).toBeInTheDocument();
    expect(
      within(decisions).getByRole("link", { name: /Электроника Назрань · А-000012/ }),
    ).toHaveAttribute("href", `/admin/orgs/${SHOP_ID}`);
    const numbers = screen.getByRole("region", { name: "Главные цифры" });
    expect(within(numbers).getByText(/^112\s000\s₽$/)).toBeInTheDocument();
    expect(within(numbers).getByText("+12 % к прошлой неделе")).toBeInTheDocument();
    expect(within(numbers).getByText("100 %")).toBeInTheDocument();
    expect(within(numbers).getByText(/неделей раньше — 80 %/)).toBeInTheDocument();
    // Новых магазинов за 2 недели не было — не график из нулей.
    expect(within(numbers).getAllByText("Пока мало данных для графика").length).toBeGreaterThan(0);
    const broken = screen.getByRole("region", { name: /Что сломалось/ });
    expect(
      within(broken).getByRole("link", { name: /Неверный код второго шага входа · 1/ }),
    ).toBeInTheDocument();
    expect(within(broken).getByText("Уведомлений ещё не отправляли")).toBeInTheDocument();
    // Ни слова «процент» на экране.
    expect(document.body.textContent).not.toMatch(/процент/i);
  });

  it("журнал: подряд одинаковые входы одного человека — одной строкой «· N раз»", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    const login = (id: number, at: string) => ({
      id,
      at,
      action: "admin.login",
      actor: { phone: "+79000000099", displayName: "Админ", platformRole: "superadmin" },
      org: null,
      entity: "user",
      entityId: null,
      meta: {},
    });
    vi.mocked(api.adminAudit).mockReturnValue(
      sdkOk({
        items: [
          login(3, "2026-11-05T09:00:00.000Z"),
          login(2, "2026-11-05T08:00:00.000Z"),
          login(1, "2026-11-05T07:00:00.000Z"),
        ],
        nextBefore: null,
      }),
    );
    const { user } = renderApp("/admin/audit");
    expect(await screen.findByText(/· 3 раза/, undefined, SLOW)).toBeInTheDocument();
    expect(screen.getAllByText("Вошёл в админку")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Показать все 3" }));
    expect(screen.getByRole("button", { name: "Свернуть" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
