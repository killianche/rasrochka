// Экраны приложения покупателя (E1.6б): данные — через сгенерированный клиент
// (здесь подменён), состояния — загрузка, пусто, ошибка, нет сети; главное
// действие ведёт куда надо; тексты — из каталога. Реквизитов и «я оплатил» нет
// (D-097), «трудно платить» — тоже; «Оплатить» онлайн — только если магазин
// подключил ЮKassa (D-135).
import { formatRub } from "@rasrochka/core";
import { addDays, blockIds, businessToday, CLIENT_SCREENS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() };
let params: Record<string, string> = {};
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn(async () => true) }));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: vi.fn() }));

const sdk = vi.hoisted(() => ({
  listFavorites: vi.fn(() =>
    Promise.resolve({
      data: { items: [] as unknown[], nextCursor: null },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  setFavorite: vi.fn(),
  listMyContracts: vi.fn(),
  getMyContract: vi.fn(),
  listMyPayments: vi.fn(),
  confirmMyContract: vi.fn(),
  disputeMyContract: vi.fn(),
  getAccountDeletion: vi.fn(),
  startAccountDeletion: vi.fn(),
  deleteMyAccount: vi.fn(),
  getMyLegal: vi.fn(),
  acceptMyLegal: vi.fn(),
  // Запросов истории по умолчанию нет (E2.1): плашки на «Главной» нет.
  listMyLookups: vi.fn(() =>
    Promise.resolve({
      data: { pending: [] as unknown[], log: [] as unknown[] },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  approveMyLookup: vi.fn(),
  denyMyLookup: vi.fn(),
  // Поручительств по умолчанию нет (E2.4): плашки на «Главной» и строки в «Профиле» нет.
  listMyGuarantees: vi.fn(() =>
    Promise.resolve({
      data: { items: [] as unknown[] },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  getMyGuarantee: vi.fn(),
  // Онлайн-оплата (D-135).
  startOnlinePayment: vi.fn(),
  getMyOnlinePayment: vi.fn(),
  confirmMyGuarantee: vi.fn(),
  declineMyGuarantee: vi.fn(),
  revokeMyLookup: vi.fn(),
  reopenMyLookup: vi.fn(),
  createMyQr: vi.fn(),
  getMyQr: vi.fn(),
  getMe: vi.fn(() =>
    Promise.resolve({
      data: { user: { phone: "+79280000000" } },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  listMyMarks: vi.fn(() =>
    Promise.resolve({ data: { items: [] }, response: new Response("{}", { status: 200 }) }),
  ),
  // Напоминания (E1.7): всё включено.
  getNotificationPrefs: vi.fn(() =>
    Promise.resolve({
      data: {
        items: [
          { code: "payment.reminder_before", enabled: true },
          { code: "notifications.amounts", enabled: true },
        ],
      },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  setNotificationPref: vi.fn((o: { path: { code: string }; body: { enabled: boolean } }) =>
    Promise.resolve({
      data: { code: o.path.code, enabled: o.body.enabled },
      response: new Response("{}", { status: 200 }),
    }),
  ),
}));
vi.mock("@/api/session", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  signOut: vi.fn(async () => {}),
}));
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...sdk,
}));

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response("{}", { status: 200 }) });
const offline = () => Promise.reject(new TypeError("fetch failed"));

function renderScreen(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <ThemeProvider initialReduceMotion>
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

const row = {
  id: "c1",
  number: "А-000001",
  status: "active",
  store: { id: "s1", name: "Электроника Назрань" },
  title: "Samsung Galaxy A55",
  itemsCount: 1,
  installmentsTotalKop: 4_246_800,
  paidKop: 710_000,
  waivedKop: 0,
  downPaidKop: 0,
  remainingKop: 3_536_800,
  installmentsCount: 6,
  installmentsPaid: 1,
  nextDueDate: "2026-12-05",
  nextDueKop: 710_000,
  overdueKop: 0,
  overdueDays: 0,
  activatedAt: "2026-11-04T10:00:00+00:00",
  closedAt: null,
  awaitsMe: false,
};

const card = {
  ...row,
  dealType: "store_installment",
  buyerLastName: "Аушев",
  prices: {
    cashPriceKop: 4_599_000,
    downPaymentKop: 1_000_000,
    markupKop: 647_800,
    totalPriceKop: 5_246_800,
    termMonths: 6,
  },
  store: {
    id: "s1",
    name: "Электроника Назрань",
    address: "Назрань, пр. Базоркина, 12",
    phone: "+79000001001",
  },
  items: [{ name: "Samsung Galaxy A55", qty: 1, amountKop: 4_599_000 }],
  schedule: [
    {
      seq: 1,
      dueDate: "2026-11-05",
      amountKop: 710_000,
      paidKop: 710_000,
      waivedKop: 0,
      status: "paid",
    },
    {
      seq: 2,
      dueDate: "2026-12-05",
      amountKop: 710_000,
      paidKop: 0,
      waivedKop: 0,
      status: "upcoming",
    },
  ],
  payments: [
    {
      id: "p1",
      amountKop: 100_000,
      paidOn: "2026-11-04",
      method: "cash",
      source: "merchant",
      status: "reversed",
      kind: "regular",
      reversalCode: "wrong_amount",
      createdAt: "2026-11-04T10:00:00+00:00",
      confirmedAt: "2026-11-04T10:00:00+00:00",
      reversedAt: "2026-11-04T11:00:00+00:00",
    },
  ],
  documents: [],
  operations: [],
  delinquency: { status: "none", setAt: null },
  terms: {
    shariaProfile: "shafii",
    markupShareBp: null,
    clauses: [],
    guarantors: [],
    confirmation: {
      isBuyer: true,
      confirmed: true,
      method: "otp",
      confirmedAt: "2026-11-04T10:00:00Z",
      disputedAt: null,
      disputeReason: null,
      documentSha256: "c".repeat(64),
    },
  },
  // Онлайн-оплата (D-135): по умолчанию магазин не подключил — кнопки нет.
  onlinePay: { available: false, minKop: 100 },
};

/** Договор ждёт подтверждения в приложении (E1.6г). */
const awaiting = {
  ...card,
  status: "awaiting_signature",
  awaitsMe: true,
  payments: [],
  terms: {
    ...card.terms,
    shariaProfile: "dum_chr_2026",
    markupShareBp: 1409,
    clauses: ["acceleration"],
    confirmation: { ...card.terms.confirmation, confirmed: false, method: null, confirmedAt: null },
  },
};

// Экраны грузятся заранее: первая загрузка под нагрузкой полного прогона дольше
// 5 с и съедала бы время первого теста.
beforeAll(async () => {
  await import("../app/(tabs)/index");
  await import("../app/(tabs)/installments");
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  params = {};
});

describe("«Рассрочки»", () => {
  const next = {
    contractId: "c1",
    number: row.number,
    date: "2026-12-05",
    amountKop: 710_000,
    store: row.store.name,
  };

  it("герой — ближайший платёж (11.11.2026), ведёт в договор; остаток по всем — в подвале", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 3_536_800,
          overdueKop: 0,
          overdueDays: 0,
          next,
        },
        contracts: [row],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.buyer.home.remainingAllLabel)).toBeTruthy();
    expect(screen.getByText(t.buyer.home.activeCount(1))).toBeTruthy();
    expect(screen.getByText(t.buyer.home.nextWhere("5 декабря", row.store.name))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Ближайший платёж: 5 декабря/ }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1");
  });

  it("карточка рассрочки: товар, магазин, ближайший платёж со сроком, лента «Оплачено 1 из 6»", async ({
    onTestFinished,
  }) => {
    // Срок в примере — 5 декабря. Проверяем карточку за три дня до платежа.
    vi.setSystemTime(new Date("2026-12-02T12:00:00+03:00"));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { default: Home } = await import("../app/(tabs)/installments");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 3_536_800, overdueKop: 0, overdueDays: 0, next },
        contracts: [row],
      }),
    );
    const r = renderScreen(<Home />);
    const card = await screen.findByRole("button", { name: /^Samsung Galaxy A55, Электроника/ });
    const label = card.getAttribute("aria-label") ?? "";
    expect(label).toContain(t.buyer.card.paidCount(1, 6));
    expect(label).toContain("Через 3 дня");
    expect(screen.getByTestId("installment-next")).toBeTruthy();
    expect(r.container.textContent?.replace(/\s/g, " ")).toContain("осталось 35 368 ₽");
    // Лента «отрезок = платёж» (CHARTS.md): 1 внесён, 5 впереди.
    expect(screen.getAllByTestId("segment-paid")).toHaveLength(1);
    expect(screen.getAllByTestId("segment-next")).toHaveLength(1);
    fireEvent.click(card);
    expect(router.push).toHaveBeenCalledWith("/contract/c1");
  });

  it("просрочка во вкладке «Рассрочки»: красная плитка «К оплате сейчас» в карточке", async () => {
    const { default: Tab } = await import("../app/(tabs)/installments");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 3_536_800, overdueKop: 710_000, overdueDays: 3, next },
        contracts: [{ ...row, overdueKop: 710_000, overdueDays: 3 }],
      }),
    );
    renderScreen(<Tab />);
    expect(await screen.findByTestId("installment-overdue")).toBeTruthy();
    expect(screen.getByText(t.buyer.home.dueNow)).toBeTruthy();
  });

  it("просрочка (Х-8): в карточке «К оплате сейчас» с суммой просрочки, а не срок через месяц", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 3_536_800,
          overdueKop: 710_000,
          overdueDays: 3,
          next,
        },
        contracts: [{ ...row, overdueKop: 710_000, overdueDays: 3 }],
      }),
    );
    renderScreen(<Home />);
    // «К оплате сейчас» — на герое «Главной»; карточки рассрочек — во вкладке (D-107).
    expect((await screen.findAllByText(t.buyer.home.dueNow)).length).toBe(1);
    // Редизайн 10.11.2026: главное — сумма к оплате на герое с чипом дней
    // (диктору — «Просрочка · 3 дня»); спокойная строка «Сумма не вырастет»;
    // «Осталось всего» — в подвале героя.
    expect(screen.getByText(t.buyer.overdue.days(3))).toBeTruthy();
    expect(screen.getByText(t.buyer.home.notGrow)).toBeTruthy();
    expect(screen.getByText(/^Осталось всего 35\s?368/)).toBeTruthy();
    expect(screen.queryByText(t.buyer.home.next)).toBeNull();
    // Одно действие — герой целиком открывает договор; ни «Как оплатить», ни «трудно платить» (D-097).
    const hero = screen.getAllByRole("button", { name: /^К оплате сейчас/ });
    expect(hero).toHaveLength(1);
    expect(hero[0]?.getAttribute("aria-label")).toContain(
      t.buyer.overdue.pill(t.buyer.overdue.days(3)),
    );
    expect(screen.queryByRole("button", { name: /Как оплатить|трудно платить/ })).toBeNull();
    fireEvent.click(hero[0] as HTMLElement);
    expect(router.push).toHaveBeenCalledWith("/contract/c1");
  });

  it("договоров нет — пустое состояние с объяснением", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.buyer.home.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.home.howItWorks }));
    expect(screen.getByText(t.buyer.home.howItWorksText)).toBeTruthy();
  });

  it("нет сети — «Нет сети» и «Повторить», а не пустой экран", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockImplementation(offline);
    renderScreen(<Home />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.common.retry })).toBeTruthy();
  });
});

describe("«Платежи» (11.11.2026): календарь по месяцам", () => {
  const today = businessToday();
  const due = (seq: number, dueDate: string, status: string, amountKop = 710_000) => ({
    contractId: "c1",
    number: row.number,
    store: row.store.name,
    seq,
    dueDate,
    amountKop,
    status,
  });

  it("ближайшие: месяц с итогом, товар и магазин, срок словом — просрочка, сегодня, скоро", async () => {
    const { default: Payments } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [row],
      }),
    );
    sdk.listMyPayments.mockReturnValue(
      ok({
        due: [
          due(1, addDays(today, -3), "overdue"),
          due(2, today, "due"),
          due(3, addDays(today, 2), "upcoming", 100_000),
        ],
        history: [],
      }),
    );
    const r = renderScreen(<Payments />);
    expect((await screen.findAllByText(row.title)).length).toBe(3);
    expect(screen.getAllByText(row.store.name).length).toBe(3);
    expect(screen.getByText(t.buyer.due.overdue(3))).toBeTruthy();
    expect(screen.getByText(t.buyer.due.today)).toBeTruthy();
    expect(screen.getByText(t.buyer.due.inDays(2))).toBeTruthy();
    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
    // Итог месяца — сумма строк этого месяца.
    expect(r.container.textContent?.replace(/\s/g, " ")).toMatch(/К оплате \d[\d ]* ₽/);
    fireEvent.click(
      screen.getAllByRole("button", { name: new RegExp(row.title) })[0] as HTMLElement,
    );
    expect(router.push).toHaveBeenCalledWith("/contract/c1");
  });

  it("история: чем и как внесено, «Принято», отменённый — с причиной и не в итоге месяца", async () => {
    const { default: Payments } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [row],
      }),
    );
    const paid = {
      id: "p1",
      contractId: "c1",
      number: row.number,
      store: row.store.name,
      amountKop: 710_000,
      paidOn: "2026-11-05",
      method: "cash",
      source: "merchant",
      status: "confirmed",
      kind: "regular",
      reversalCode: null,
      createdAt: "2026-11-05T10:00:00Z",
    };
    sdk.listMyPayments.mockReturnValue(
      ok({
        due: [],
        history: [
          paid,
          {
            ...paid,
            id: "p2",
            amountKop: 100_000,
            status: "reversed",
            reversalCode: "wrong_amount",
          },
        ],
      }),
    );
    const r = renderScreen(<Payments />);
    expect(await screen.findByText(t.buyer.paymentStatus.confirmed)).toBeTruthy();
    const text = r.container.textContent?.replace(/\s/g, " ") ?? "";
    expect(text).toContain(t.buyer.feed.how(t.payments.method.cash, t.buyer.feed.source.merchant));
    expect(text).toContain(t.buyer.reversedBecause(t.payments.reverse.reasons.wrong_amount));
    expect(text).toContain("Внесено 7 100 ₽");
  });
});

describe("договор: онлайн-оплата (D-135)", () => {
  it("магазин не подключил — кнопки «Оплатить» нет", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok(card));
    renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.home.remaining)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Оплатить/ })).toBeNull();
  });

  it("подключил — «Оплатить 7 100 ₽»: очередной платёж, ключ повтора, переход на страницу оплаты", async () => {
    params = { id: "c1" };
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, assign },
    });
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok({ ...card, onlinePay: { available: true, minKop: 100 } }));
    sdk.startOnlinePayment.mockReturnValue(
      ok({
        id: "0190a000-0000-7000-8000-0000000000a1",
        contractId: "c1",
        amountKop: 710_000,
        status: "pending",
        confirmationUrl: "https://yoomoney.test/pay/1",
        paymentId: null,
        problem: null,
        replay: false,
      }),
    );
    renderScreen(<Contract />);
    const open = await screen.findByRole("button", {
      name: t.onlinePay.buyer.payAmount(formatRub(710_000n)),
    });
    fireEvent.click(open);
    const buttons = await screen.findAllByRole("button", {
      name: t.onlinePay.buyer.payAmount(formatRub(710_000n)),
    });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://yoomoney.test/pay/1"));
    const call = sdk.startOnlinePayment.mock.calls[0]?.[0] as {
      body: { amountKop: number };
      headers: Record<string, string>;
    };
    expect(call.body).toEqual({ amountKop: 710_000 });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("вернулся со страницы оплаты — «Оплачено»", async () => {
    params = { id: "c1", pay: "0190a000-0000-7000-8000-0000000000a1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok(card));
    sdk.getMyOnlinePayment.mockReturnValue(
      ok({
        id: "0190a000-0000-7000-8000-0000000000a1",
        contractId: "c1",
        amountKop: 710_000,
        status: "succeeded",
        confirmationUrl: null,
        paymentId: "0190a000-0000-7000-8000-0000000000b1",
        problem: null,
      }),
    );
    renderScreen(<Contract />);
    expect(await screen.findByText(t.onlinePay.buyer.paid)).toBeTruthy();
    expect(document.body.textContent).toContain(t.onlinePay.buyer.paidText(formatRub(710_000n)));
  });
});

describe("договор", () => {
  it("отменённый платёж — «Отменён», с причиной из каталога, без слова «Сторно»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok(card));
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.paymentStatus.reversed)).toBeTruthy();
    expect(r.container.textContent).toContain(
      t.buyer.reversedBecause(t.payments.reverse.reasons.wrong_amount),
    );
    expect(r.container.textContent).not.toMatch(/сторно/i);
  });

  it("история (E1.9): старый «Магазин перенёс платежи», «уменьшил долг на …»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        operations: [
          {
            id: "o1",
            kind: "restructure",
            amountKop: 0,
            refundKop: null,
            createdAt: "2026-11-05T10:00:00.000Z",
            reasonCode: null,
            documentId: null,
          },
          {
            id: "o2",
            kind: "forgive",
            amountKop: 200_000,
            refundKop: null,
            createdAt: "2026-11-05T11:00:00.000Z",
            reasonCode: null,
            documentId: null,
          },
        ],
      }),
    );
    renderScreen(<Contract />);
    expect(await screen.findByText(t.operations.history.restructure)).toBeTruthy();
    expect(screen.getByText(/Магазин уменьшил долг на 2\s000\s₽/)).toBeTruthy();
  });

  it("простил магазин (разбор цикла 9): «Оплачено» — только деньги, списанное — отдельной строкой и не в сумме", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({ ...card, paidKop: 710_000, waivedKop: 111_111, remainingKop: 3_425_689 }),
    );
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(/Магазин списал 1\s111,11\s₽/)).toBeTruthy();
    // Из суммы к оплате — без списанного, как в кабинете: 42 468 − 1 111,11.
    expect(r.container.textContent?.replace(/\s/g, " ")).toContain(
      "Оплачено 7 100 ₽ из 41 356,89 ₽",
    );
  });

  it("герой (12.11.2026): «Осталось», лента месяцев со следующим, «Следующий платёж» с суммой; следующий выделен в графике", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        schedule: [
          card.schedule[0],
          { ...card.schedule[1], dueDate: "2099-12-05", paidKop: 210_000 },
        ],
        payments: [
          ...card.payments,
          {
            ...card.payments[0],
            id: "p2",
            amountKop: 710_000,
            paidOn: "2026-11-05",
            status: "confirmed",
            reversalCode: null,
            reversedAt: null,
          },
        ],
      }),
    );
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.contracts.card.heroNext)).toBeTruthy();
    expect(screen.getByText(t.buyer.home.remaining)).toBeTruthy();
    // «Последнего платежа» у покупателя больше нет — когда платил, видно в ленте и графике.
    expect(screen.queryByText(t.contracts.card.heroLast)).toBeNull();
    // Следующий — дата и остаток строки (7 100 − 2 100); не как в месяц — «в месяц 7 100 ₽».
    const next = screen.getByTestId("hero-next");
    expect(next.textContent?.replace(/\s/g, " ")).toBe(
      "Следующий платёж5 декабря 2099 г.5 000 ₽в месяц 7 100 ₽",
    );
    // Лента: по части на строку графика, следующий — своей частью.
    expect(r.getAllByTestId("ribbon-part")).toHaveLength(1);
    expect(r.getByTestId("ribbon-next")).toBeTruthy();
    expect(screen.getByRole("img", { name: /Следующий платёж 5\s+декабря\s+2099/ })).toBeTruthy();
    // В графике следующий — выделенной строкой «Ждём оплату».
    expect(r.getByTestId("payment-line-next").textContent).toContain(t.contracts.card.awaitingPay);
  });

  it("первый взнос (11.11.2026): в «Оплачено» героя и первой строкой графика, «Последний платёж» без него не нужен", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        paidKop: 0,
        installmentsPaid: 0,
        remainingKop: 4_246_800,
        schedule: [{ ...card.schedule[0], paidKop: 0, status: "upcoming", dueDate: "2099-11-05" }],
        payments: [
          {
            ...card.payments[0],
            id: "down",
            amountKop: 1_000_000,
            paidOn: "2026-11-04",
            status: "confirmed",
            kind: "down_payment",
            reversalCode: null,
            reversedAt: null,
          },
        ],
      }),
    );
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.contracts.card.heroNext)).toBeTruthy();
    const text = r.container.textContent?.replace(/\s/g, " ") ?? "";
    // Взнос 10 000 + график 42 468 = 52 468.
    expect(text).toContain("Оплачено 10 000 ₽ из 52 468 ₽");
    expect(screen.getAllByText(t.buyer.downPayment).length).toBeGreaterThan(0);
    // Лишнего нет: ни «Последний платёж», ни «ещё не было», ни «Осталось N платежей».
    expect(screen.queryByText(t.contracts.card.heroLast)).toBeNull();
    expect(text).not.toContain(t.contracts.card.heroNoPayments);
    expect(text).not.toMatch(/Осталось \d+ плат/);
  });

  it("отменённый договор: ни «Осталось», ни «Оплачено 0 ₽ из …»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        status: "cancelled",
        paidKop: 0,
        remainingKop: 0,
        nextDueDate: null,
        nextDueKop: null,
      }),
    );
    const r = renderScreen(<Contract />);
    expect((await screen.findAllByText(/Отменён/)).length).toBeGreaterThan(0);
    expect(r.container.textContent).not.toMatch(/Оплачено 0/);
    expect(r.container.textContent).not.toMatch(/Осталось/);
  });

  it("оплат в приложении нет (D-097): ни «Как оплатить», ни «Я оплатил», ни «трудно платить»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok({ ...card, overdueKop: 600_000, overdueDays: 9 }));
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.contract.store)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /оплатить|оплатил|трудно платить/i })).toBeNull();
    expect(r.container.textContent).not.toMatch(/Как оплатить|Я оплатил|трудно платить/);
  });
});

describe("подтверждение договора (E1.6г, D-081)", () => {
  it("ждёт меня — плашка на «Рассрочках» ведёт на подтверждение", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [{ ...row, status: "awaiting_signature", awaitsMe: true }],
      }),
    );
    renderScreen(<Home />);
    expect(
      await screen.findByRole("heading", { name: t.buyer.confirm.awaitingTitle }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.open }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1/confirm");
  });

  it("подтвердил — «Оформляется в магазине», без сводки «Все рассрочки оплачены»", async () => {
    const { default: Home } = await import("../app/(tabs)/installments");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [{ ...row, status: "awaiting_signature", awaitsMe: false }],
      }),
    );
    const r = renderScreen(<Home />);
    expect((await screen.findAllByText(t.buyer.contract.awaitingStore)).length).toBeGreaterThan(0);
    expect(r.container.textContent).not.toContain(t.buyer.home.allPaid);
    expect(r.container.textContent).not.toContain(t.contracts.status.awaiting_signature);
  });

  it("условия словами договора, «= X % от цены» для ДУМ ЧР; «Подтверждаю» — с хэшем PDF", async () => {
    params = { id: "c1" };
    const { default: Confirm } = await import("../app/contract/[id]/confirm");
    sdk.getMyContract.mockReturnValue(ok(awaiting));
    sdk.confirmMyContract.mockReturnValue(ok({ already: false, method: "in_app" }));
    const r = renderScreen(<Confirm />);
    expect(await screen.findByText(t.domain.installment.markupTotal)).toBeTruthy();
    const text = r.container.textContent ?? "";
    for (const label of [
      t.domain.installment.price,
      t.domain.installment.downPayment,
      t.domain.installment.totalPrice,
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toContain(t.contracts.summary.markupShare("14,09%"));
    expect(text).toContain(t.contracts.clauses.acceleration.title);
    expect(text).toContain(t.buyer.confirm.noGuarantors);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.submit }));
    });
    await waitFor(() => expect(screen.getByText(t.buyer.confirm.confirmedTitle)).toBeTruthy());
    expect(sdk.confirmMyContract.mock.calls[0]?.[0]).toMatchObject({
      path: { id: "c1" },
      body: { documentSha256: "c".repeat(64) },
    });
  });

  it("«Это не я»: причина, «другое» — только с текстом; после — плашка, кнопок нет", async () => {
    params = { id: "c1" };
    const { default: Confirm } = await import("../app/contract/[id]/confirm");
    sdk.getMyContract.mockReturnValueOnce(ok(awaiting)).mockReturnValue(
      ok({
        ...awaiting,
        terms: {
          ...awaiting.terms,
          confirmation: {
            ...awaiting.terms.confirmation,
            disputedAt: "2026-11-05T10:00:00Z",
            disputeReason: "not_me",
          },
        },
      }),
    );
    sdk.disputeMyContract.mockReturnValue(ok({ already: false }));
    renderScreen(<Confirm />);
    fireEvent.click(await screen.findByRole("button", { name: t.buyer.confirm.notMe }));
    fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.reasons.other }));
    fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.send }));
    expect(await screen.findByText(t.buyer.confirm.commentRequired)).toBeTruthy();
    expect(sdk.disputeMyContract).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.reasons.not_me }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: t.buyer.confirm.send }));
    });
    await waitFor(() => expect(screen.getByText(t.buyer.confirm.disputedTitle)).toBeTruthy());
    expect(sdk.disputeMyContract.mock.calls[0]?.[0]).toMatchObject({
      body: { reason: "not_me", comment: null },
    });
    expect(screen.queryByRole("button", { name: t.buyer.confirm.submit })).toBeNull();
  });
});

describe("просрочка и отметка магазина", () => {
  it("два магазина с просрочкой — две плашки, у каждой свой магазин и «Открыть договор»", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    const other = { ...row, id: "c2", store: { id: "s2", name: "Мебель Магас" } };
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 7_000_000,
          overdueKop: 1_000_000,
          overdueDays: 9,
          next: null,
        },
        contracts: [
          { ...row, overdueKop: 600_000, overdueDays: 9 },
          { ...other, overdueKop: 400_000, overdueDays: 3 },
        ],
      }),
    );
    const r = renderScreen(<Home />);
    expect(await screen.findAllByText(t.buyer.overdue.calm)).toHaveLength(2);
    expect(r.container.textContent).toContain(t.buyer.overdue.inStore("Электроника Назрань"));
    expect(r.container.textContent).toContain(t.buyer.overdue.inStore("Мебель Магас"));
    const open = screen.getAllByRole("button", { name: t.buyer.home.openContract });
    fireEvent.click(open[1] as HTMLElement);
    expect(router.push).toHaveBeenCalledWith("/contract/c2");
  });

  it("«злостная» — сообщение сразу, «Связаться с магазином»; слов угроз нет", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        store: { ...card.store, phone: "+79280000000" },
        delinquency: { status: "procrastinator", setAt: "2026-11-05T10:00:00.000Z" },
      }),
    );
    const r = renderScreen(<Contract />);
    expect(
      await screen.findByText(t.delinquency.buyerNotice.title("Электроника Назрань")),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: t.delinquency.buyerNotice.contact })).toBeTruthy();
    expect(r.container.textContent ?? "").not.toMatch(/должник|суд|коллектор|штраф/i);
    r.unmount();
    // Оплаченный договор — без «злостной» (ревью цикла 8).
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        status: "completed",
        delinquency: { status: "procrastinator", setAt: "2026-11-05T10:00:00.000Z" },
      }),
    );
    renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.contract.store)).toBeTruthy();
    expect(screen.queryByText(t.delinquency.buyerNotice.title("Электроника Назрань"))).toBeNull();
  });
});

describe("«Удалить аккаунт» (1.22, D-089)", () => {
  const A = t.account;
  it("с долгом: «Долг не исчезнет» и сумма по магазину; код → «Удалить» с ключом → «Аккаунт удалён»", async () => {
    const { default: Delete } = await import("../app/account/delete");
    sdk.getAccountDeletion.mockReturnValue(
      ok({
        blocked: null,
        debtsKnown: true,
        debts: [{ store: "Мебель Магас", contracts: 1, remainingKop: 5_923_676, overdueKop: 0 }],
      }),
    );
    sdk.startAccountDeletion.mockReturnValue(
      ok({
        method: "code",
        otpId: "00000000-0000-4000-8000-000000000001",
        expiresInSec: 300,
        phoneMasked: "+7 ••• ••• ••-07",
      }),
    );
    sdk.deleteMyAccount.mockReturnValue(ok({ deleted: true, replay: false }));
    const r = renderScreen(<Delete />);
    expect(await screen.findByText(A.debtTitle)).toBeTruthy();
    expect(r.container.textContent?.replace(/\s/g, " ")).toContain(
      "Осталось заплатить 59 236,76 ₽ в «Мебель Магас»",
    );
    expect(r.container.textContent).toContain(A.erased.devices);
    expect(r.container.textContent).toContain(A.kept.contracts);
    expect(r.container.textContent).not.toMatch(/кредит|суд|коллектор/i);
    fireEvent.click(screen.getByRole("button", { name: A.getCode }));
    const field = await screen.findByLabelText(A.codeLabel);
    fireEvent.change(field, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: A.confirm }));
    await waitFor(() => expect(sdk.deleteMyAccount).toHaveBeenCalledTimes(1));
    const call = sdk.deleteMyAccount.mock.calls[0]?.[0];
    expect(call.body).toEqual({ otpId: "00000000-0000-4000-8000-000000000001", code: "123456" });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText(A.doneTitle)).toBeTruthy();
  });

  it("долгов нет — так и сказано; паспорт не подтверждён — правило, а не «долгов нет»; сотрудник — без кнопки", async () => {
    const { default: Delete } = await import("../app/account/delete");
    sdk.getAccountDeletion.mockReturnValue(ok({ blocked: null, debtsKnown: true, debts: [] }));
    const first = renderScreen(<Delete />);
    expect(await screen.findByText(A.noDebt)).toBeTruthy();
    first.unmount();
    sdk.getAccountDeletion.mockReturnValue(ok({ blocked: null, debtsKnown: false, debts: [] }));
    const second = renderScreen(<Delete />);
    expect(await screen.findByText(A.debtUnknown)).toBeTruthy();
    expect(screen.queryByText(A.noDebt)).toBeNull();
    second.unmount();
    sdk.getAccountDeletion.mockReturnValue(ok({ blocked: "staff", debtsKnown: false, debts: [] }));
    renderScreen(<Delete />);
    expect(await screen.findByText(A.blockedStaff)).toBeTruthy();
    expect(screen.queryByRole("button", { name: A.getCode })).toBeNull();
  });

  it("нет сети — «Нет сети» и «Повторить», а не пустой экран", async () => {
    const { default: Delete } = await import("../app/account/delete");
    sdk.getAccountDeletion.mockImplementation(offline);
    renderScreen(<Delete />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.common.retry })).toBeTruthy();
  });
});

describe("«Правила и обработка данных» (цикл 9)", () => {
  it("суть тремя строками, версия; «Принимаю» — текущие версии, затем «Рассрочки»", async () => {
    const { default: Legal } = await import("../app/legal");
    const current = { terms: t.legal.terms.version, privacy: t.legal.privacy.version };
    sdk.getMyLegal.mockReturnValue(
      ok({ current, accepted: { terms: null, privacy: null }, needed: true }),
    );
    sdk.acceptMyLegal.mockReturnValue(ok({ current, accepted: current, needed: false }));
    renderScreen(<Legal />);
    expect(await screen.findByText(`• ${t.legal.accept.points[0]}`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.legal.accept.button }));
    await waitFor(() => expect(sdk.acceptMyLegal).toHaveBeenCalledTimes(1));
    expect(sdk.acceptMyLegal.mock.calls[0]?.[0].body).toEqual(current);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});

describe("«Главная»: блоки по реестру окон (D-115, фаза 2)", () => {
  it("код блоков — ровно блоки окна в реестре", async () => {
    const { HOME_BLOCKS } = await import("@/home/blocks");
    expect(Object.keys(HOME_BLOCKS).sort()).toEqual(blockIds(CLIENT_SCREENS.home.blocks).sort());
  });

  it("порядок на экране — как в реестре (главный платёж, просрочка по магазинам, договор, платежи)", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    const late = (id: string, store: string) => ({
      ...row,
      id,
      store: { id: `s-${id}`, name: store },
      overdueKop: 710_000,
      overdueDays: 3,
    });
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 7_073_600, overdueKop: 1_420_000, overdueDays: 3, next: null },
        contracts: [
          late("c1", "Электроника Назрань"),
          late("c2", "Мебель Магас"),
          { ...row, id: "c3", status: "awaiting_signature", awaitsMe: true },
        ],
      }),
    );
    sdk.listMyPayments.mockReturnValue(ok({ due: [], history: [] }));
    const r = renderScreen(<Home />);
    await screen.findByText(t.buyer.home.dueNow);
    const text = r.container.textContent ?? "";
    // Порядок — из реестра; до переделки (без реестра) он был тем же — тест
    // прогнан на старом коде. Переставили блок в реестре — тест следует за ним.
    const markers: Record<string, string[]> = {
      hero: [t.buyer.home.dueNow],
      "overdue-stores": [
        t.buyer.overdue.inStore("Электроника Назрань"),
        t.buyer.overdue.inStore("Мебель Магас"),
      ],
      awaiting: [t.buyer.confirm.awaitingTitle],
      payments: [t.buyer.feed.title],
    };
    const at = blockIds(CLIENT_SCREENS.home.blocks)
      .flatMap((id) => markers[id] ?? [])
      .map((marker) => text.indexOf(marker));
    expect(at).toHaveLength(5);
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe("вопрос о паспорте и доступ к истории (E2.1, D-116, D-119)", () => {
  const LOOKUP = {
    id: "l1",
    store: "Мебель Магас",
    createdAt: "2026-11-13T07:00:00.000Z",
    expiresAt: "2026-11-14T07:00:00.000Z",
  };

  it("на «Главной» — плашка «Магазин ввёл ваш паспорт — это вы дали?», «Ответить» ведёт в вопрос", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [row],
      }),
    );
    sdk.listMyLookups.mockReturnValue(ok({ pending: [LOOKUP], access: [], log: [] }));
    renderScreen(<Home />);
    expect(await screen.findByText(t.history.buyer.plate("Мебель Магас"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.open }));
    expect(router.push).toHaveBeenCalledWith("/lookup/l1");
  });

  it("окно вопроса: что увидит магазин; «Да, я дал» — главной кнопкой, потом назад", async () => {
    const { default: Lookup } = await import("../app/lookup/[id]");
    params = { id: "l1" };
    sdk.listMyLookups.mockReturnValue(ok({ pending: [LOOKUP], access: [], log: [] }));
    sdk.approveMyLookup.mockReturnValue(ok({ id: "l1", status: "approved" }));
    renderScreen(<Lookup />);
    expect(await screen.findByText(t.history.buyer.lead("Мебель Магас"))).toBeTruthy();
    expect(screen.getByText(t.history.facts.load)).toBeTruthy();
    expect(screen.getByText(t.history.buyer.notSees)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.allow }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(sdk.approveMyLookup.mock.calls[0]?.[0]).toMatchObject({ path: { id: "l1" } });
    expect(sdk.denyMyLookup).not.toHaveBeenCalled();
  });

  it("запрос уже не действует — так и сказано, кнопок нет", async () => {
    const { default: Lookup } = await import("../app/lookup/[id]");
    params = { id: "gone" };
    sdk.listMyLookups.mockReturnValue(ok({ pending: [], access: [], log: [] }));
    renderScreen(<Lookup />);
    expect(await screen.findByText(t.history.buyer.gone)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.history.buyer.allow })).toBeNull();
  });

  it("«Кто смотрел»: магазин, что было и когда; пусто — объяснение", async () => {
    const { default: Log } = await import("../app/history");
    sdk.listMyLookups.mockReturnValue(
      ok({
        pending: [],
        access: [],
        log: [
          { kind: "view", store: "Электроника Назрань", at: "2026-11-13T07:40:00.000Z" },
          { kind: "approved", store: "Электроника Назрань", at: "2026-11-13T07:39:00.000Z" },
        ],
      }),
    );
    renderScreen(<Log />);
    expect((await screen.findAllByText("Электроника Назрань")).length).toBe(2);
    expect(screen.getByText(new RegExp(t.history.buyer.event.view))).toBeTruthy();
    expect(screen.getByText(new RegExp(t.history.buyer.event.approved))).toBeTruthy();
  });
});

describe("«Нет, не давал» и «Закрыть доступ» (D-119)", () => {
  const LOOKUP = {
    id: "l1",
    store: "Мебель Магас",
    createdAt: "2026-11-13T07:00:00.000Z",
    expiresAt: "2026-12-13T07:00:00.000Z",
  };

  it("«Нет, не давал» — отказ уходит, согласия нет, назад", async () => {
    const { default: Lookup } = await import("../app/lookup/[id]");
    params = { id: "l1" };
    sdk.listMyLookups.mockReturnValue(ok({ pending: [LOOKUP], access: [], log: [] }));
    sdk.denyMyLookup.mockReturnValue(ok({ id: "l1", status: "denied" }));
    renderScreen(<Lookup />);
    expect(await screen.findByText(t.history.buyer.denyHint)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.deny }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(sdk.denyMyLookup.mock.calls[0]?.[0]).toMatchObject({ path: { id: "l1" } });
    expect(sdk.approveMyLookup).not.toHaveBeenCalled();
  });

  it("«Кто смотрел»: у кого доступ; «Закрыть доступ» — переспросить, «Оставить» ничего не шлёт, «Да, закрыть» — закрыть", async () => {
    const { default: Log } = await import("../app/history");
    sdk.listMyLookups.mockReturnValue(
      ok({
        pending: [],
        access: [{ id: "g1", store: "Мебель Магас", since: "2026-11-13T07:39:00.000Z" }],
        log: [],
      }),
    );
    sdk.revokeMyLookup.mockReturnValue(ok({ id: "g1", status: "revoked" }));
    renderScreen(<Log />);
    expect(await screen.findByText(t.history.buyer.access)).toBeTruthy();
    expect(screen.getByText("Мебель Магас")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.revoke }));
    expect(screen.getByText(t.history.buyer.revokeAsk("Мебель Магас"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.revokeNo }));
    expect(sdk.revokeMyLookup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.revoke }));
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.revokeYes }));
    await waitFor(() =>
      expect(sdk.revokeMyLookup.mock.calls[0]?.[0]).toMatchObject({ path: { id: "g1" } }),
    );
  });

  it("закрытый доступ — «Открыть доступ снова»: переспросить, «Оставить» ничего не шлёт, «Да, открыть» — открыть", async () => {
    const { default: Log } = await import("../app/history");
    sdk.listMyLookups.mockReturnValue(
      ok({
        pending: [],
        access: [],
        closed: [{ id: "g2", store: "Электроника Назрань", closedAt: "2026-11-13T09:00:00.000Z" }],
        log: [],
      }),
    );
    sdk.reopenMyLookup.mockReturnValue(ok({ id: "g3", status: "approved" }));
    renderScreen(<Log />);
    expect(await screen.findByText(t.history.buyer.closed)).toBeTruthy();
    expect(screen.getByText("Электроника Назрань")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.reopen }));
    expect(screen.getByText(t.history.buyer.reopenAsk("Электроника Назрань"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.revokeNo }));
    expect(sdk.reopenMyLookup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.reopen }));
    fireEvent.click(screen.getByRole("button", { name: t.history.buyer.reopenYes }));
    await waitFor(() =>
      expect(sdk.reopenMyLookup.mock.calls[0]?.[0]).toMatchObject({ path: { id: "g2" } }),
    );
  });
});

describe("рейтинг самому человеку не показываем (D-119)", () => {
  it("в «Профиле» нет строки «Мой рейтинг», окна рейтинга нет", async () => {
    const { default: Profile } = await import("../app/(tabs)/profile");
    renderScreen(<Profile />);
    expect((await screen.findAllByText(t.buyer.profile.title)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Мой рейтинг/)).toBeNull();
    const { CLIENT_SCREENS } = await import("@rasrochka/rules");
    expect("trust" in CLIENT_SCREENS).toBe(false);
  });
});

describe("напоминания о платеже в «Профиле» (E1.7, D-133)", () => {
  it("«Напоминать заранее» и «Показывать суммы» — переключатели; выключить — запрос с кодом", async () => {
    const { default: Profile } = await import("../app/(tabs)/profile");
    renderScreen(<Profile />);
    expect(await screen.findByText(t.notifications.prefs["payment.reminder_before"])).toBeTruthy();
    expect(screen.getByText(t.notifications.prefs["notifications.amounts"])).toBeTruthy();
    const amounts = await screen.findByRole("switch", {
      name: t.notifications.prefs["notifications.amounts"],
    });
    await waitFor(() => expect((amounts as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(amounts);
    await waitFor(() =>
      expect(sdk.setNotificationPref.mock.calls[0]?.[0]).toMatchObject({
        path: { code: "notifications.amounts" },
        body: { enabled: false },
      }),
    );
  });

  it("касание push: напоминание — договор или «Рассрочки», чужое — никуда", async () => {
    const { pushHref } = await import("../src/push-href");
    const { clientHref } = await import("@rasrochka/rules");
    const id = "0b0d6f6e-5c2a-4c0e-9a51-0d6c3f1d8a11";
    expect(pushHref({ type: "payment.reminder", contractId: id })).toBe(
      clientHref("contract", { id }),
    );
    expect(pushHref({ type: "payment.reminder" })).toBe(clientHref("installments"));
    expect(pushHref({ type: "payment.reminder", contractId: "../admin" })).toBe(
      clientHref("installments"),
    );
    expect(pushHref({ type: "application.new", contractId: id })).toBeNull();
    expect(pushHref(null)).toBeNull();
    // Поручителю (D-134) — окно «Вы поручитель» этого договора.
    expect(pushHref({ type: "guarantor.overdue", contractId: id })).toBe(
      clientHref("guarantee", { id }),
    );
    expect(pushHref({ type: "guarantor.overdue", contractId: "x/../y" })).toBe(
      clientHref("guarantees"),
    );
    // Запрос подтверждения (D-142) — окно подтверждения этого договора.
    expect(pushHref({ type: "contract.confirm", contractId: id })).toBe(
      clientHref("contract-confirm", { id }),
    );
    expect(pushHref({ type: "contract.confirm", contractId: "x/../y" })).toBe(
      clientHref("installments"),
    );
  });
});

describe("«Я поручитель» (E2.4, D-120)", () => {
  const SHA = "a".repeat(64);
  const INVITE = {
    contractId: "c9",
    number: "А-000009",
    store: "Электроника Назрань",
    buyer: "Мурад А.",
    relation: "Брат",
    status: "invited",
    contractStatus: "awaiting_signature",
    installmentsTotalKop: 3_600_000,
    remainingKop: null,
    overdueKop: 0,
    overdueDays: 0,
    alert: false,
  };
  const DETAIL = {
    ...INVITE,
    totalPriceKop: 4_600_000,
    downKop: 1_000_000,
    termMonths: 6,
    liability: "joint",
    limitKop: null,
    items: [{ name: "Samsung Galaxy A55", qty: 1 }],
    schedule: [
      { dueDate: "2026-12-05", amountKop: 600_000 },
      { dueDate: "2027-01-05", amountKop: 600_000 },
    ],
    nextDueDate: null,
    nextDueKop: null,
    documentSha256: SHA,
  };
  const empty = () => ok({ items: [] });

  it("на «Главной» — приглашение «просит вас стать поручителем», «Посмотреть» ведёт в окно", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [],
      }),
    );
    sdk.listMyGuarantees.mockReturnValue(ok({ items: [INVITE] }));
    renderScreen(<Home />);
    expect(
      await screen.findByText(t.guarantees.buyer.plate("Мурад А.", "Электроника Назрань")),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.guarantees.buyer.plateOpen }));
    expect(router.push).toHaveBeenCalledWith("/guarantee/c9");
    sdk.listMyGuarantees.mockImplementation(empty);
  });

  it("просрочка от порога — плашка поручителю на «Главной»", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [],
      }),
    );
    sdk.listMyGuarantees.mockReturnValue(
      ok({
        items: [
          {
            ...INVITE,
            status: "confirmed",
            contractStatus: "active",
            overdueKop: 600_000,
            overdueDays: 9,
            alert: true,
          },
        ],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.guarantees.buyer.alert(9))).toBeTruthy();
    expect(
      screen.queryByText(t.guarantees.buyer.plate("Мурад А.", "Электроника Назрань")),
    ).toBeNull();
    sdk.listMyGuarantees.mockImplementation(empty);
  });

  it("окно: условия, график, что будет при просрочке; «Я поручитель» отправляет хэш PDF", async () => {
    const { default: Guarantee } = await import("../app/guarantee/[id]");
    params = { id: "c9" };
    sdk.getMyGuarantee.mockReturnValue(ok(DETAIL));
    sdk.confirmMyGuarantee.mockReturnValue(ok({ contractId: "c9", status: "confirmed" }));
    renderScreen(<Guarantee />);
    expect(
      await screen.findByText(t.guarantees.buyer.lead("Мурад А.", "Электроника Назрань")),
    ).toBeTruthy();
    expect(screen.getByText("Samsung Galaxy A55")).toBeTruthy();
    expect(screen.getByText(t.guarantees.buyer.ifLateText)).toBeTruthy();
    expect(screen.getByText(t.guarantees.buyer.privacy)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.guarantees.buyer.confirm }));
    await waitFor(() => expect(sdk.confirmMyGuarantee).toHaveBeenCalled());
    expect(sdk.confirmMyGuarantee.mock.calls[0]?.[0]).toMatchObject({
      path: { contractId: "c9" },
      body: { documentSha256: SHA },
    });
    expect(sdk.declineMyGuarantee).not.toHaveBeenCalled();
  });

  it("«Не согласен» — тихой кнопкой; после согласия кнопок нет, виден остаток", async () => {
    const { default: Guarantee } = await import("../app/guarantee/[id]");
    params = { id: "c9" };
    sdk.getMyGuarantee.mockReturnValue(ok(DETAIL));
    sdk.declineMyGuarantee.mockReturnValue(ok({ contractId: "c9", status: "declined" }));
    const first = renderScreen(<Guarantee />);
    fireEvent.click(await screen.findByRole("button", { name: t.guarantees.buyer.decline }));
    await waitFor(() => expect(sdk.declineMyGuarantee).toHaveBeenCalled());
    expect(sdk.confirmMyGuarantee).not.toHaveBeenCalled();
    first.unmount();

    sdk.getMyGuarantee.mockReturnValue(
      ok({
        ...DETAIL,
        status: "confirmed",
        contractStatus: "active",
        remainingKop: 3_000_000,
        documentSha256: null,
      }),
    );
    renderScreen(<Guarantee />);
    expect(await screen.findByText(t.guarantees.buyer.confirmed)).toBeTruthy();
    expect(screen.getByText(t.guarantees.buyer.remaining)).toBeTruthy();
    // Просрочка до порога (alert: false) — строкой в суммах, без красной плашки.
    expect(screen.queryByText(t.guarantees.buyer.alertText("Электроника Назрань"))).toBeNull();
    expect(screen.queryByRole("button", { name: t.guarantees.buyer.confirm })).toBeNull();
  });

  it("«Я поручитель» в «Профиле» — только когда есть договоры; список со статусом", async () => {
    const { default: Profile } = await import("../app/(tabs)/profile");
    sdk.listMyGuarantees.mockReturnValue(ok({ items: [INVITE] }));
    const p = renderScreen(<Profile />);
    fireEvent.click(await screen.findByText(t.guarantees.buyer.listRow(1)));
    expect(router.push).toHaveBeenCalledWith("/guarantees");
    p.unmount();
    const { default: List } = await import("../app/guarantees");
    renderScreen(<List />);
    expect(await screen.findByText("Мурад А.")).toBeTruthy();
    expect(screen.getByText(t.status.guarantor.invited)).toBeTruthy();
    sdk.listMyGuarantees.mockImplementation(empty);
    renderScreen(<List />);
    expect(await screen.findByText(t.guarantees.buyer.listEmpty)).toBeTruthy();
  });
});

describe("«Мой QR» (E2.8, D-123)", () => {
  const CODE = `rq1.${"A".repeat(43)}`;
  const qr = (id: string, sec = 90) => ({
    id,
    code: CODE,
    expiresAt: new Date(Date.now() + sec * 1000).toISOString(),
    expiresInSec: sec,
  });

  it("показывает QR и сколько он живёт; в коде — только ключ, ни имени, ни телефона", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReturnValue(
      Promise.resolve({ data: qr("q1"), response: new Response("{}", { status: 201 }) }),
    );
    sdk.getMyQr.mockReturnValue(ok({ status: "active", store: null, scannedAt: null }));
    renderScreen(<MyQr />);
    expect(await screen.findByTestId("my-qr-image")).toBeTruthy();
    expect(screen.getByText(t.clientQr.buyer.lead)).toBeTruthy();
    expect(screen.getByTestId("my-qr-left").textContent).toMatch(/Обновится через (89|90) с/);
    expect(sdk.createMyQr).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(sdk.getMyQr.mock.calls[0]?.[0]).toMatchObject({ path: { id: "q1" } }),
    );
  });

  it("магазин отсканировал — его название и «Показать новый» берёт новый код", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr
      .mockReturnValueOnce(
        Promise.resolve({ data: qr("q1"), response: new Response("{}", { status: 201 }) }),
      )
      .mockReturnValueOnce(
        Promise.resolve({ data: qr("q2"), response: new Response("{}", { status: 201 }) }),
      );
    sdk.getMyQr.mockReturnValue(
      ok({ status: "scanned", store: "Электроника Назрань", scannedAt: new Date().toISOString() }),
    );
    renderScreen(<MyQr />);
    expect(await screen.findByText(t.clientQr.buyer.scanned("Электроника Назрань"))).toBeTruthy();
    expect(screen.queryByTestId("my-qr-image")).toBeNull();
    sdk.getMyQr.mockReturnValue(ok({ status: "active", store: null, scannedAt: null }));
    fireEvent.click(screen.getByRole("button", { name: t.clientQr.buyer.again }));
    await waitFor(() => expect(sdk.createMyQr).toHaveBeenCalledTimes(2));
    expect(await screen.findByTestId("my-qr-image")).toBeTruthy();
  });

  it("срок на исходе — код меняется сам", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr
      .mockReturnValueOnce(
        Promise.resolve({ data: qr("q1", 5), response: new Response("{}", { status: 201 }) }),
      )
      .mockReturnValue(
        Promise.resolve({ data: qr("q2"), response: new Response("{}", { status: 201 }) }),
      );
    sdk.getMyQr.mockReturnValue(ok({ status: "active", store: null, scannedAt: null }));
    renderScreen(<MyQr />);
    await waitFor(() => expect(sdk.createMyQr).toHaveBeenCalledTimes(2));
  });

  it("часы телефона спешат на час — срок по ответу сервера, код сам не меняется", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr.mockReturnValue(
      Promise.resolve({
        data: { ...qr("q1"), expiresAt: new Date(Date.now() - 3_600_000).toISOString() },
        response: new Response("{}", { status: 201 }),
      }),
    );
    sdk.getMyQr.mockReturnValue(ok({ status: "active", store: null, scannedAt: null }));
    renderScreen(<MyQr />);
    expect(await screen.findByTestId("my-qr-image")).toBeTruthy();
    expect(screen.getByTestId("my-qr-left").textContent).toMatch(/Обновится через (89|90) с/);
    await new Promise((r) => setTimeout(r, 50));
    expect(sdk.createMyQr).toHaveBeenCalledTimes(1);
  });

  it("новый код не дали (лимит) — текст ошибки, без повторов по кругу", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr
      .mockReturnValueOnce(
        Promise.resolve({ data: qr("q1", 5), response: new Response("{}", { status: 201 }) }),
      )
      .mockReturnValue(
        Promise.resolve({
          data: undefined,
          error: { error: { code: "request.rate_limited", message: t.api.clientQr.tooOften } },
          response: new Response("{}", { status: 429 }),
        }),
      );
    sdk.getMyQr.mockReturnValue(ok({ status: "active", store: null, scannedAt: null }));
    renderScreen(<MyQr />);
    expect(await screen.findByText(t.api.clientQr.tooOften)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 1500));
    expect(sdk.createMyQr).toHaveBeenCalledTimes(2);
  });

  it("код погасил другой телефон — «больше не действует», сам новый не берёт", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr.mockReturnValue(
      Promise.resolve({ data: qr("q1"), response: new Response("{}", { status: 201 }) }),
    );
    sdk.getMyQr.mockReturnValue(ok({ status: "expired", store: null, scannedAt: null }));
    renderScreen(<MyQr />);
    expect(await screen.findByText(t.clientQr.buyer.gone)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(sdk.createMyQr).toHaveBeenCalledTimes(1);
  });

  it("нет сети — «Нет сети», а не пустой экран", async () => {
    const { default: MyQr } = await import("../app/qr");
    sdk.createMyQr.mockReset();
    sdk.createMyQr.mockImplementation(offline);
    renderScreen(<MyQr />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
  });

  it("«Кто смотрел»: скан QR — отдельное событие", async () => {
    const { default: Log } = await import("../app/history");
    sdk.listMyLookups.mockReturnValue(
      ok({
        pending: [],
        access: [],
        log: [{ kind: "qr", store: "Электроника Назрань", at: "2026-11-13T07:40:00.000Z" }],
      }),
    );
    renderScreen(<Log />);
    expect(await screen.findByText(new RegExp(t.history.buyer.event.qr))).toBeTruthy();
  });
});
