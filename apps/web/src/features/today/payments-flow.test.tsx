// E1.5 в кабинете: «Сегодня» → «Принять» → «Принято» (2 нажатия), сторно с
// причиной из карточки договора, фильтры списка договоров в адресе, касса.
import * as api from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import { businessToday, daysBetween } from "@rasrochka/rules";
import { formatDateNear, t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS, USER_ID } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const CONTRACT = "0190a000-0000-7000-8000-0000000000d1";
const PAYMENT = "0190a000-0000-7000-8000-0000000000f1";
const client = {
  personId: "0190a000-0000-7000-8000-0000000000e1",
  lastName: "Аушев",
  firstName: "Мурад",
  phone: "+79380000101",
  mark: MARK_A,
};
const row = (over: object = {}) => ({
  contractId: CONTRACT,
  number: "А-000012",
  client,
  dueKop: 710_000,
  dueDate: "2026-11-04",
  overdueKop: 0,
  overdueDays: 0,
  remainingKop: 4_260_000,
  goods: { name: "Холодильник LG", count: 1, section: null },
  ...over,
});
const payment = (over: object = {}) => ({
  id: PAYMENT,
  contractId: CONTRACT,
  amountKop: 710_000,
  paidOn: "2026-11-04",
  method: "cash",
  source: "merchant",
  status: "confirmed",
  kind: "regular",
  createdAt: "2026-11-04T10:00:00.000Z",
  receivedById: USER_ID,
  receivedByName: "Тимур Арчаков",
  comment: null,
  rejectReason: null,
  reversedAt: null,
  reversalCode: null,
  reversalReason: null,
  hasEvidence: false,
  allocations: [{ seq: 1, amountKop: 710_000 }],
  canReverse: true,
  ...over,
});
const today = (over: object = {}) => ({
  date: "2026-11-04",
  overdue: [],
  dueToday: [row()],
  total: { amountKop: 0, acceptedKop: 0, count: 0, reversedKop: 0, reversedCount: 0, byStaff: [] },
  days: [],
  previousDays: [],
  setup: {
    tariffs: true,
    products: true,
    clients: true,
    contracts: true,
    staff: true,
  },
  disputes: [],
  checks: [],
  // По графику сегодня — один платёж row() 7 100 ₽.
  scheduledTodayKop: 710_000,
  paidToday: [],
  ...over,
});

const collections = {
  date: "2026-11-04",
  weeks: [
    { from: "2026-11-04", to: "2026-11-10", amountKop: 4_260_000, payments: 6 },
    { from: "2026-11-11", to: "2026-11-17", amountKop: 710_000, payments: 1 },
    { from: "2026-11-18", to: "2026-11-24", amountKop: 0, payments: 0 },
    { from: "2026-11-25", to: "2026-12-01", amountKop: 0, payments: 0 },
  ],
  months: [
    { month: "2026-11", from: "2026-11-04", to: "2026-11-30", amountKop: 4_970_000, payments: 7 },
    { month: "2026-12", from: "2026-12-01", to: "2026-12-31", amountKop: 2_130_000, payments: 3 },
    { month: "2027-01", from: "2027-01-01", to: "2027-01-31", amountKop: 0, payments: 0 },
  ],
  aging: [
    { fromDays: 1, toDays: 7, contracts: 1, amountKop: 710_000 },
    { fromDays: 8, toDays: 30, contracts: 0, amountKop: 0 },
    { fromDays: 31, toDays: 90, contracts: 0, amountKop: 0 },
    { fromDays: 91, toDays: null, contracts: 2, amountKop: 1_420_000 },
  ],
  overdueKop: 2_130_000,
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgMembers).mockReturnValue(sdkOk({ items: [] }));
  vi.mocked(api.getCollections).mockReturnValue(sdkOk(collections));
});

describe("«Сегодня» и приём", () => {
  it("«Это не я» в приложении — блок «Покупатель не подтвердил» с причиной и звонком (D-081)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(
        today({
          dueToday: [],
          disputes: [
            {
              contractId: "c-disputed",
              number: "А-000009",
              client: { lastName: "Ахильгова", firstName: "Мадина", phone: "+79380000107" },
              reason: "not_me",
              comment: "Я ничего не покупала",
              at: "2026-11-05T09:00:00.000Z",
            },
          ],
        }),
      ),
    );
    renderApp("/today");
    const block = await screen.findByRole("region", { name: /Покупатель не подтвердил/ });
    // Цикл 15: причина — красной меткой (Tag), номер договора — тихим текстом рядом.
    const reason = within(block).getByText(/^«Это не я»: покупатель не оформлял эту рассрочку$/);
    expect(reason).toHaveClass("bg-danger-soft", "text-danger-ink", "rounded-full");
    expect(within(block).getByText("А-000009")).toHaveClass("text-mute");
    expect(within(block).getByText("«Я ничего не покупала»")).toBeInTheDocument();
    const call = within(block).getByRole("link", { name: /Позвонить: Мадина А\./ });
    expect(call).toHaveAttribute("href", "tel:+79380000107");
    // Редизайн 10.11.2026: звонок — круглая кнопка-иконка, подпись — aria-label и подсказка.
    expect(call).toHaveAttribute("title", expect.stringMatching(/^Позвонить: Мадина А\./));
  });

  it("новый магазин: «Первые шаги» вместо «никто не должен платить» (цикл 6, В-1)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(
        today({
          dueToday: [],
          days: [],
          previousDays: [],
          setup: {
            tariffs: true,
            products: false,
            clients: false,
            contracts: false,
          },
        }),
      ),
    );
    renderApp("/today");
    const steps = await screen.findByRole("region", { name: "Первые шаги" });
    expect(within(steps).getByText(/До первой рассрочки — 1 шаг/)).toBeInTheDocument();
    expect(
      within(steps).getByRole("link", { name: "Задайте варианты рассрочки. Сделано" }),
    ).toHaveAttribute("href", "/tariffs");
    // Реквизитов для оплаты больше нет (D-097) — и шага о них тоже.
    expect(within(steps).queryByRole("link", { name: /как вам платят/ })).toBeNull();
    expect(within(steps).getByRole("link", { name: /Оформите первый договор/ })).toHaveAttribute(
      "href",
      "/contracts/new",
    );
    expect(screen.queryByText("Сегодня никто не должен платить")).not.toBeInTheDocument();
  });

  it("строка «Ждём сегодня» → «Принять» → «Принять 7 100 ₽» → «Принято»; ключ повтора — один", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today()));
    vi.mocked(api.acceptPayment).mockReturnValue(
      sdkOk({
        payment: payment(),
        remainingKop: 3_550_000,
        completed: false,
        receiptSent: true,
        receipt: "sent",
        replay: false,
      }),
    );
    const { user } = renderApp("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: /^Сегодня \d/ }),
    ).toBeInTheDocument();
    const accept = screen.getByRole("button", { name: /Принять 7\s100\s₽: Мурад А\./ });
    // Редизайн 10.11.2026: «Принять» в строке «Ждём сегодня» — словом (единственная
    // залитая кнопка экрана), полное «Принять 7 100 ₽: Мурад А.» — в aria-label.
    expect(within(accept).getByText(/^Принять \d/)).toBeInTheDocument();
    await user.click(accept);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: "Наличные" })).toBeChecked();
    // 5б: товар договора — одной строкой под именем (однофамильцы).
    expect(dialog).toHaveTextContent("Холодильник LG");
    await user.click(within(dialog).getByRole("button", { name: /^Принять 7\s100\s₽$/ }));
    expect(await screen.findByText("Чек отправлен покупателю")).toBeInTheDocument();
    // Экран успеха (цикл 12): «Платёж принят», сумма и остаток одной строкой, одна кнопка.
    expect(screen.getByRole("heading", { name: "Платёж принят" })).toBeInTheDocument();
    expect(screen.getByText(/^7\s100\s₽ · Осталось 35\s500\s₽$/)).toBeInTheDocument();
    // 5б: «Ошиблись? Исправить» — в договор, где отменяют платёж.
    expect(screen.getByRole("link", { name: t.payments.accept.doneFix })).toHaveAttribute(
      "href",
      `/contracts/${CONTRACT}`,
    );
    expect(api.acceptPayment).toHaveBeenCalledTimes(1);
    const call = vi.mocked(api.acceptPayment).mock.calls[0]?.[0] as {
      body: unknown;
      headers: Record<string, string>;
    };
    expect(call.body).toEqual({ amountKop: 710_000, method: "cash" });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("необычная сумма (цикл 13): сначала «Проверьте сумму», запрос — только после «Да, принять»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today()));
    vi.mocked(api.acceptPayment).mockReturnValue(
      sdkOk({
        payment: payment(),
        remainingKop: 1_000,
        completed: false,
        receiptSent: true,
        receipt: "sent",
        replay: false,
      }),
    );
    const { user } = renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Принять 7\s100\s₽: Мурад А\./ }));
    const dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByLabelText("Сумма, ₽");
    await user.clear(field);
    await user.type(field, "35000");
    await user.click(within(dialog).getByRole("button", { name: /^Принять 35\s000\s₽$/ }));
    expect(
      await within(dialog).findByText(/в 4 раза больше, чем к оплате сейчас/),
    ).toBeInTheDocument();
    expect(api.acceptPayment).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: /^Да, принять 35\s000\s₽$/ }));
    expect(await screen.findByText("Чек отправлен покупателю")).toBeInTheDocument();
    const call = vi.mocked(api.acceptPayment).mock.calls[0]?.[0] as { body: unknown };
    expect(call.body).toEqual({ amountKop: 3_500_000, method: "cash", confirmUnusual: true });
  });

  it("сумма больше остатка — ошибка у поля, запрос не уходит", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today()));
    const { user } = renderApp("/today");
    await user.click(await screen.findByRole("button", { name: /Принять 7\s100\s₽/ }));
    const dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByLabelText("Сумма, ₽");
    await user.clear(field);
    await user.type(field, "99999");
    await user.click(within(dialog).getByRole("button", { name: /^Принять/ }));
    expect(await within(dialog).findByText(/Больше остатка/)).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(api.acceptPayment).not.toHaveBeenCalled();
  });

  it("просрочка — «Позвонить» ссылкой tel:; наблюдатель не видит «Принять»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(today({ dueToday: [], overdue: [row({ overdueKop: 710_000, overdueDays: 12 })] })),
    );
    renderApp("/today");
    const call = await screen.findByRole("link", { name: /Позвонить/ });
    expect(call).toHaveAttribute("href", "tel:+79380000101");
    expect(screen.getByText(/12 дней/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Принять/ })).toBeNull();
  });

  it("«Просрочено» (этап 4 «Сейфа»): стопка от свежей к давней, давняя внизу раскрыта; нажатие на шапку раскрывает другую", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const overdue = [40, 10, 20].map((days, i) =>
      row({
        contractId: `c-${i}`,
        number: `А-0000${10 + i}`,
        // У просрочки API отдаёт к оплате сумму просрочки (dueKop = overdueKop).
        dueKop: 100_000 * (i + 1),
        overdueKop: 100_000 * (i + 1),
        overdueDays: days,
        client: { ...client, personId: `p-${i}`, firstName: `Имя${i}` },
      }),
    );
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today({ dueToday: [], overdue })));
    const { user } = renderApp("/today");
    const stack = await screen.findByRole("region", { name: /^Просрочено/ });
    const heads = within(stack).getAllByRole("button", { expanded: false });
    // Свежие сверху (10, 20 дн.), самая давняя (40 дн.) — внизу и раскрыта.
    expect(heads.map((h) => h.textContent)).toEqual([
      expect.stringContaining("Имя1 Аушев"),
      expect.stringContaining("Имя2 Аушев"),
    ]);
    // У раскрытой шапка — имя-ссылка в карточку покупателя (5б), не кнопка.
    expect(within(stack).queryByRole("button", { expanded: true })).toBeNull();
    expect(within(stack).getByRole("link", { name: "Имя0 Аушев" })).toHaveAttribute(
      "href",
      "/clients/p-0",
    );
    // Тело свёрнутой — inert (jsdom его не прячет из дерева): живые — вне [inert].
    const live = (els: HTMLElement[]) => els.filter((e) => !e.closest("[inert]"));
    expect(live(within(stack).getAllByRole("button", { name: /^Принять/ }))).toHaveLength(1);
    // Шапка — кнопка с aria-controls на тело; нажатие раскрывает её, прежняя сворачивается.
    const second = heads[1] as HTMLElement;
    expect(document.getElementById(second.getAttribute("aria-controls") ?? "")).not.toBeNull();
    await user.click(second);
    expect(within(stack).getByRole("button", { name: /Имя0 Аушев/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(
      live(within(stack).getAllByRole("button", { name: /^Принять/ })).map((b) =>
        b.getAttribute("aria-label"),
      ),
    ).toEqual([expect.stringMatching(/^Принять 3\s000\s₽: Имя2 А\./)]);
    // На кнопке — сумма; имя раскрытой — ссылка; отдельной ссылки «К покупателю» нет.
    expect(live(within(stack).getAllByRole("button", { name: /^Принять/ }))[0]).toHaveTextContent(
      /Принять 3\s000\s₽/,
    );
    const links = live(within(stack).getAllByRole("link")).filter(
      (a) => !a.getAttribute("href")?.startsWith("tel:"),
    );
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/clients/p-2"]);
    // Прогноза и кассы на «Сегодня» больше нет — их окна свои.
    expect(screen.queryByRole("link", { name: /^Придёт по графику/ })).toBeNull();
    expect(screen.queryByRole("link", { name: new RegExp(`^${t.today.toCash}`) })).toBeNull();
  });

  it("кассир: прогноз не запрашивается — только стопка, звонок и приём", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(today({ dueToday: [], overdue: [row({ overdueKop: 710_000, overdueDays: 12 })] })),
    );
    vi.mocked(api.getCollections).mockClear();
    renderApp("/today");
    const stack = await screen.findByRole("region", { name: /^Просрочено/ });
    expect(within(stack).getByRole("link", { name: /^Позвонить/ })).toBeInTheDocument();
    expect(within(stack).getByRole("button", { name: /^Принять/ })).toBeInTheDocument();
    expect(api.getCollections).not.toHaveBeenCalled();
  });

  it("никого — пустое состояние со ссылкой на договоры", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today({ dueToday: [] })));
    renderApp("/today");
    expect(await screen.findByText("Сегодня никто не должен платить")).toBeInTheDocument();
  });

  it("итог дня со сторно вчерашнего — «Пришло сегодня» не ниже нуля, план — «из … по графику»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(
        today({
          total: {
            amountKop: -710_000,
            acceptedKop: 0,
            count: 0,
            reversedKop: 710_000,
            reversedCount: 1,
            byStaff: [],
          },
        }),
      ),
    );
    renderApp("/today");
    const hero = await screen.findByRole("region", { name: t.today.web.received });
    expect(hero.textContent).toContain(formatRub(0n));
    expect(hero.textContent).not.toContain(formatRub(-710_000n));
    expect(hero.textContent).toContain(`${t.today.web.day.scheduleWord}`);
    expect(within(hero).getByRole("img")).toHaveAccessibleName(
      t.today.web.day.scheduleBar(formatRub(0n), formatRub(710_000n)),
    );
  });
});

describe("сторно", () => {
  it("герой договора: «Осталось», «из …» справа и следующий платёж; без долга — без красной карточки", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(cardOf()));
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [payment()] }));
    renderApp(`/contracts/${CONTRACT}`);
    expect(await screen.findByText(t.contracts.card.heroNext)).toBeInTheDocument();
    expect(screen.getByText(/^из\s/)).toBeInTheDocument();
    expect(screen.queryByTestId("contract-overdue")).not.toBeInTheDocument();
    // Без долга «Принять платёж» — синей кнопкой под героем, в потоке.
    const accept = screen.getByRole("button", { name: t.payments.accept.openFull });
    expect(accept.dataset.variant).toBe("primary");
    expect(accept.parentElement?.className).not.toMatch(/sticky|fixed/);
  });

  it("договор с просрочкой: красная карточка над героем — дни, с какого числа, сумма и кнопка (макет «А1», 12.11.2026)", async () => {
    const card = cardOf();
    const overdueRow = {
      seq: 1,
      dueDate: "2026-10-05",
      amountKop: 710_000,
      paidKop: 0,
      waivedKop: 0,
      openKop: 710_000,
      status: "overdue",
    };
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(
      sdkOk({
        ...card,
        overdueKop: 710_000,
        schedule: [overdueRow, ...card.schedule.map((r) => ({ ...r, seq: 2 }))],
      }),
    );
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
    renderApp(`/contracts/${CONTRACT}`);
    const box = await screen.findByTestId("contract-overdue");
    const days = daysBetween("2026-10-05", businessToday());
    // toHaveTextContent сводит пробелы (и неразрывные) к обычному — так же и в образце.
    const flat = (x: string) => x.replace(/\s+/g, " ");
    expect(box).toHaveTextContent(flat(t.contracts.card.overdueTitle(days)));
    expect(box).toHaveTextContent(
      flat(
        t.contracts.card.overdueSince(formatDateNear("2026-10-05", businessToday().slice(0, 4))),
      ),
    );
    expect(box).toHaveTextContent(/7\s100\s?₽/);
    // Кнопка одна — внутри карточки долга, красная.
    const accept = within(box).getByRole("button", { name: t.payments.accept.openFull });
    expect(accept.dataset.variant).toBe("alert");
    expect(screen.getAllByRole("button", { name: t.payments.accept.openFull })).toHaveLength(1);
  });

  it("«другое» без текста — ошибка и фокус; с причиной из списка — уходит", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(cardOf()));
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [payment()] }));
    vi.mocked(api.reversePayment).mockReturnValue(
      sdkOk({
        payment: payment({ status: "reversed" }),
        remainingKop: 4_260_000,
        completed: false,
        receiptSent: true,
        receipt: "sent",
        replay: false,
      }),
    );
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    // Платежи — своя вкладка карточки (11.11.2026).
    await user.click(await screen.findByRole("tab", { name: t.contracts.card.tab.payments }));
    // Сторно — в «⋯» строки платежа (цикл 12, А-4), а не кнопкой на виду.
    expect(screen.queryByRole("button", { name: "Отменить платёж" })).toBeNull();
    await user.click(await screen.findByRole("button", { name: /^Ещё действия: 7\s100/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Отменить платёж" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "Другое" }));
    await user.click(within(dialog).getByRole("button", { name: /^Отменить платёж 7\s100/ }));
    expect(within(dialog).getByText("Опишите причину")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Что случилось")).toHaveFocus();
    expect(api.reversePayment).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("radio", { name: "Принят дважды" }));
    await user.click(within(dialog).getByRole("button", { name: /^Отменить платёж 7\s100/ }));
    expect(await screen.findByText(/Платёж отменён/)).toBeInTheDocument();
    expect(api.reversePayment).toHaveBeenCalledWith(
      expect.objectContaining({ body: { reason: "duplicate", text: null } }),
    );
  });
});

describe("фильтры договоров и касса", () => {
  it("фильтры — из адреса страницы и в запрос", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listContracts).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
    const { user, router } = renderApp("/contracts?status=active&overdue=1&from=2026-11-01");
    expect(await screen.findByText("Ничего не нашли")).toBeInTheDocument();
    expect(api.listContracts).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ status: "active", overdue: "1", from: "2026-11-01" }),
      }),
    );
    // «Просрочка» — пилюлей над списком (цикл 13); «Все» снимает фильтр.
    await user.click(screen.getByRole("radio", { name: /^Все · / }));
    expect(router.state.location.search).not.toHaveProperty("overdue");
    await user.click(screen.getByRole("button", { name: "Сбросить фильтры" }));
    expect(router.state.location.search).toEqual({});
  });

  it("касса кассира — только своя строка с пояснением", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getCashDay).mockReturnValue(
      sdkOk({
        date: "2026-11-04",
        onlyOwn: true,
        totalKop: 710_000,
        count: 1,
        reversedKop: 0,
        netKop: 710_000,
        reversedCount: 0,
        byMethod: [{ method: "cash", amountKop: 710_000, count: 1 }],
        reversals: [],
        byStaff: [
          {
            userId: USER_ID,
            name: "Хадижат Белхароева",
            role: "cashier",
            amountKop: 710_000,
            count: 1,
          },
        ],
      }),
    );
    renderApp("/cash");
    expect(await screen.findByText(/Вы видите свои платежи/)).toBeInTheDocument();
    expect(screen.getByText("Хадижат Белхароева")).toBeInTheDocument();
  });
});

function cardOf() {
  return {
    id: CONTRACT,
    number: "А-000012",
    status: "active",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-04T10:00:00.000Z",
    activatedAt: "2026-11-01T10:00:00.000Z",
    signedOn: "2026-11-01",
    closedAt: null,
    createdByName: null,
    client: {
      id: client.personId,
      lastName: "Аушев",
      firstName: "Мурад",
      middleName: null,
      phone: client.phone,
      passportMasked: null,
      mark: MARK_A,
    },
    tariffId: null,
    tariffName: null,
    shariaProfile: "shafii",
    priceKop: 4_599_000,
    downKop: 1_000_000,
    financedKop: 3_599_000,
    markupKop: 661_000,
    totalKop: 5_260_000,
    remainingKop: 4_260_000,
    termMonths: 6,
    paymentDay: 5,
    firstDueDate: "2026-12-05",
    markupShareBp: null,
    overdueKop: 0,
    clauses: [],
    goodsInspectedAt: null,
    confirmationMethod: "otp",
    confirmedByClient: true,
    items: [],
    schedule: [
      {
        seq: 1,
        dueDate: "2026-12-05",
        amountKop: 710_000,
        paidKop: 0,
        waivedKop: 0,
        openKop: 710_000,
        status: "upcoming",
      },
    ],
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
    delinquency: {
      status: "none",
      reason: null,
      setAt: null,
      setByName: null,
      overdueDays: 0,
      overdueKop: 0,
    },
  };
}

describe("разделы карточки договора (голос владельца 11.11.2026)", () => {
  it("сверху — товар, когда взял и долг; график открыт первым: просрочка и опоздание видны; номер и поручители — в «Товар и условия»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [payment()] }));
    vi.mocked(api.getClient).mockReturnValue(
      sdkOk({ note: "Платит после 10-го, зарплата" } as never),
    );
    const card = cardOf();
    vi.mocked(api.getContract).mockReturnValue(
      sdkOk({
        ...card,
        overdueKop: 710_000,
        items: [
          {
            id: "i1",
            productId: null,
            name: "Холодильник Atlant",
            serial: "SN-77",
            qty: 1,
            unitPriceKop: 4_599_000,
            amountKop: 4_599_000,
          },
        ],
        client: { ...card.client, passportMasked: "26 •• ••••12" },
        schedule: [
          {
            seq: 1,
            dueDate: "2026-09-05",
            amountKop: 710_000,
            paidKop: 710_000,
            waivedKop: 0,
            openKop: 0,
            status: "paid",
            paidOn: "2026-09-12",
            lateDays: 7,
            moved: false,
          },
          {
            seq: 2,
            dueDate: "2026-10-05",
            amountKop: 710_000,
            paidKop: 0,
            waivedKop: 0,
            openKop: 710_000,
            status: "overdue",
            paidOn: null,
            lateDays: null,
            moved: false,
          },
          ...card.schedule.map((r) => ({ ...r, seq: 3 })),
        ],
      }),
    );
    // Другая рассрочка того же клиента — карточкой под шапкой (11.11.2026).
    vi.mocked(api.listContracts).mockReturnValue(
      sdkOk({
        items: [
          {
            id: "0190a000-0000-7000-8000-0000000000e9",
            number: "А-000077",
            status: "active",
            client: { ...card.client },
            totalKop: 2_000_000,
            downKop: 0,
            remainingKop: 1_500_000,
            waivedKop: 0,
            termMonths: 6,
            nextDueDate: "2026-12-05",
            overdueKop: 0,
            overdueDays: 0,
            nextDueKop: 250_000,
            sellerId: null,
            sellerName: null,
            createdAt: "2026-06-01T10:00:00.000Z",
            goods: { name: "Телевизор LG", count: 1 },
            lastPaidOn: null,
            lastPaidKop: null,
          },
        ],
        total: 1,
        pageSize: 50,
      } as never),
    );
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    const C = t.contracts.card;
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "Холодильник Atlant",
    );
    const others = await screen.findByRole("region", { name: new RegExp(`^${C.others.title}`) });
    expect(
      within(others).getByRole("link", { name: /^Телевизор LG: осталось 15\s000/ }),
    ).toHaveAttribute("href", "/contracts/0190a000-0000-7000-8000-0000000000e9");
    // Редизайн 11.11.2026: имя клиента — заголовком и ссылкой на карточку клиента.
    expect(screen.getByRole("link", { name: C.clientLink("Аушев Мурад") })).toBeInTheDocument();
    expect(screen.getByText(/^Взял 1\sноября/)).toBeInTheDocument();
    expect(screen.getByText(C.heroRemaining)).toBeInTheDocument();
    // «Платежи» — выбраны, в бейдже — число просроченных платежей.
    const scheduleTab = screen.getByRole("tab", { name: /^Платежи/ });
    expect(scheduleTab).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel", { name: /^Платежи/ });
    expect(within(panel).getByText(/^Просрочка \d+ дн\.$/)).toBeInTheDocument();
    expect(within(panel).getByText(C.paidLate(7))).toBeInTheDocument();
    // Платежи по порядку: номер для диктора, принятые деньги — под графиком.
    expect(within(panel).getByText(/^Платёж 2 из 3/)).toBeInTheDocument();
    expect(within(panel).getByRole("region", { name: C.received })).toBeInTheDocument();
    // Личные данные — не на первом экране.
    expect(screen.queryByText("26 •• ••••12")).toBeNull();

    // Этап 6 «Сейфа»: заголовок — товар; вкладки «Покупатель» нет (паспорт и заметка —
    // в карточке покупателя), номер и поручители — во вкладке «Товар и условия».
    expect(screen.queryByRole("tab", { name: C.tab.client })).toBeNull();
    expect(within(panel).getByText(/^Принято 7\s100\s₽/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: C.tab.contract }));
    const terms = screen.getByRole("tabpanel", { name: C.tab.contract });
    expect(terms).toHaveTextContent("SN-77");
    expect(terms).toHaveTextContent(C.numberLabel);
    expect(within(terms).getByText(C.noGuarantors)).toBeInTheDocument();

    // Стрелка вправо — следующая вкладка, фокус на ней.
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: C.tab.history })).toHaveFocus();
  });
});

describe("справка «Долга нет» в карточке договора (цикл 11)", () => {
  it("закрытый договор — кнопка, справка открывается в новой вкладке; действующий — кнопки нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.getContract).mockReturnValue(
      sdkOk({ ...cardOf(), status: "completed", remainingKop: 0, overdueKop: 0 }),
    );
    vi.mocked(api.issuePayoffCertificate).mockReturnValue(
      sdkOk({
        documentId: PAYMENT,
        number: "А-000012-С",
        verifyCode: "7K2M-9QXA-P4TD-H3WN",
        url: "/v1/contract-documents/x?exp=1&sig=s",
        expiresInSec: 300,
      }),
    );
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as never);
    const { user, unmount } = renderApp(`/contracts/${CONTRACT}`);
    await user.click(
      await screen.findByRole(
        "button",
        { name: t.contracts.payoff.openLabel("А-000012") },
        { timeout: 3000 },
      ),
    );
    await vi.waitFor(() => expect(tab.location.href).toContain("/v1/contract-documents/x"));
    expect(tab.opener).toBeNull();
    expect(vi.mocked(api.issuePayoffCertificate).mock.calls[0]?.[0]).toMatchObject({
      path: { id: CONTRACT },
    });
    open.mockRestore();
    unmount();

    vi.mocked(api.getContract).mockReturnValue(sdkOk(cardOf()));
    renderApp(`/contracts/${CONTRACT}`);
    expect(
      await screen.findByRole("heading", { name: /А-000012/, level: 1 }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t.contracts.payoff.openLabel("А-000012") }),
    ).not.toBeInTheDocument();
  });
});
