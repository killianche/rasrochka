// Экраны приложения покупателя (E1.6б): данные — через сгенерированный клиент
// (здесь подменён), состояния — загрузка, пусто, ошибка, нет сети; главное
// действие ведёт куда надо; тексты — из каталога.
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
  listMyContracts: vi.fn(),
  getMyContract: vi.fn(),
  listMyPayments: vi.fn(),
  claimPayment: vi.fn(),
  confirmMyContract: vi.fn(),
  disputeMyContract: vi.fn(),
  requestMyHardship: vi.fn(),
  getAccountDeletion: vi.fn(),
  startAccountDeletion: vi.fn(),
  deleteMyAccount: vi.fn(),
  getMyLegal: vi.fn(),
  acceptMyLegal: vi.fn(),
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
  remainingKop: 3_536_800,
  installmentsCount: 6,
  installmentsPaid: 1,
  nextDueDate: "2026-12-05",
  nextDueKop: 710_000,
  overdueKop: 0,
  overdueDays: 0,
  pendingKop: 0,
  hardshipBlock: null,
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
    payment: {
      sbpPhone: "+79000000001",
      sbpBank: "Т-Банк",
      recipient: "Ибрагим М.",
      cardNumber: null,
      cashAddress: "Назрань, пр. Базоркина, 12",
      cashHours: "9:00–19:00",
      note: null,
    },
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
      rejectReason: null,
      hasScreenshot: false,
      createdAt: "2026-11-04T10:00:00+00:00",
      confirmedAt: "2026-11-04T10:00:00+00:00",
      reversedAt: "2026-11-04T11:00:00+00:00",
    },
  ],
  documents: [],
  operations: [],
  hardship: { requests: [], block: null, delinquency: { status: "none", setAt: null } },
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

  it("осталось, ближайший платёж ведёт в «Как оплатить»", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 3_536_800,
          overdueKop: 0,
          overdueDays: 0,
          pendingKop: 710_000,
          next,
        },
        contracts: [row],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.buyer.home.remaining)).toBeTruthy();
    expect(document.body.textContent).toContain(t.buyer.home.pending("7 100 ₽"));
    fireEvent.click(screen.getByRole("button", { name: /^Ближайший платёж: 5 декабря/ }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1/pay");
  });

  it("просрочка (Х-8): в карточке «К оплате сейчас» с суммой просрочки, а не срок через месяц", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 3_536_800,
          overdueKop: 710_000,
          overdueDays: 3,
          pendingKop: 0,
          next,
        },
        contracts: [{ ...row, overdueKop: 710_000, overdueDays: 3 }],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.buyer.home.dueNow)).toBeTruthy();
    // Цикл 12: главное — сумма к оплате с пилюлей просрочки; предупреждение не
    // пропало, а стало одной строкой под суммой; «Осталось всего» — тихо.
    expect(screen.getByText(t.buyer.overdue.pill(t.buyer.overdue.days(3)))).toBeTruthy();
    expect(screen.getByText(t.buyer.overdue.calmLine)).toBeTruthy();
    expect(screen.getByText(/^Осталось всего 35\s?368/)).toBeTruthy();
    expect(screen.queryByText(t.buyer.home.next)).toBeNull();
    // Одна главная кнопка; «Мне сейчас трудно платить» — тихая ссылка.
    expect(screen.getAllByRole("button", { name: t.buyer.pay.title })).toHaveLength(1);
    expect(screen.getByRole("button", { name: t.hardship.buyer.button })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.pay.title }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1/pay");
  });

  it("договоров нет — пустое состояние с объяснением", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, pendingKop: 0, next: null },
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
    expect(await screen.findByText(t.native.offline.title)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.common.retry })).toBeTruthy();
  });
});

describe("договор и «Как оплатить»", () => {
  it("отменённый платёж — «Отменён», с причиной из каталога, без слова «Сторно»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(ok(card));
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.paymentStatus.reversed)).toBeTruthy();
    expect(r.container.textContent).toContain(
      t.buyer.reversedBecause(t.payments.reverse.reasons.wrong_amount),
    );
    expect(r.container.textContent).not.toContain(t.payments.status.reversed);
  });

  it("история (E1.9): «Магазин перенёс платежи. Сумма долга не изменилась», «уменьшил долг на …»", async () => {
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

  it("простил магазин (разбор цикла 9): «Оплачено» — только деньги, списанное — отдельной строкой", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({ ...card, paidKop: 710_000, waivedKop: 111_111, remainingKop: 3_425_689 }),
    );
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(/Магазин списал 1\s111,11\s₽/)).toBeTruthy();
    expect(r.container.textContent?.replace(/\s/g, " ")).toContain("Оплачено 7 100 ₽ из 42 468 ₽");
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

  it("реквизиты с «Скопировать», комментарий «номер, фамилия», «Я оплатил» → форма", async () => {
    params = { id: "c1" };
    const { default: Pay } = await import("../app/contract/[id]/pay");
    sdk.getMyContract.mockReturnValue(ok(card));
    const r = renderScreen(<Pay />);
    expect(await screen.findByText("+7 (900) 000-00-01")).toBeTruthy();
    expect(r.container.textContent).toContain(t.buyer.pay.commentValue("А-000001", "Аушев"));
    fireEvent.click(screen.getByRole("button", { name: t.buyer.pay.claim }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1/claim");
  });
});

describe("«Сообщить об оплате»", () => {
  it("сумма по умолчанию — к оплате; отправка — один ключ повтора; затем «Отправлено»", async () => {
    params = { id: "c1" };
    const { default: Claim } = await import("../app/contract/[id]/claim");
    sdk.getMyContract.mockReturnValue(ok(card));
    sdk.claimPayment.mockReturnValue(ok({ paymentId: "p2" }));
    renderScreen(<Claim />);
    expect(await screen.findByDisplayValue(/^7\s100$/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: t.buyer.claim.submit }));
    });
    await waitFor(() => expect(screen.getByText(t.buyer.claim.doneTitle)).toBeTruthy());
    const call = sdk.claimPayment.mock.calls[0]?.[0];
    expect(call.body).toMatchObject({
      amountKop: 710_000,
      method: "card_transfer",
      screenshot: null,
    });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("больше остатка — ошибка у поля, ничего не отправлено", async () => {
    params = { id: "c1" };
    const { default: Claim } = await import("../app/contract/[id]/claim");
    sdk.getMyContract.mockReturnValue(ok(card));
    renderScreen(<Claim />);
    const amount = await screen.findByDisplayValue(/^7\s100$/);
    fireEvent.change(amount, { target: { value: "999 999" } });
    fireEvent.click(screen.getByRole("button", { name: t.buyer.claim.submit }));
    await waitFor(() =>
      expect(document.body.textContent).toContain(t.buyer.claim.amountTooBig("35 368 ₽")),
    );
    expect(sdk.claimPayment).not.toHaveBeenCalled();
  });
});

describe("подтверждение договора (E1.6г, D-081)", () => {
  it("ждёт меня — плашка на «Рассрочках» ведёт на подтверждение", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, pendingKop: 0, next: null },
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

describe("«Мне сейчас трудно платить» (E1.10, D-085)", () => {
  const request = {
    id: "h1",
    contractId: "c1",
    status: "open",
    reasonCode: "health",
    message: "Лежу в больнице",
    messageErased: false,
    createdAt: "2026-11-05T10:00:00.000Z",
    decidedAt: null,
    decisionCode: null,
    decisionNote: null,
    adjustmentId: null,
    waitingDays: 0,
  };

  it("два магазина с просрочкой — две плашки, у каждой свой магазин, «Как оплатить» и «трудно»", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    const other = { ...row, id: "c2", store: { id: "s2", name: "Мебель Магас" } };
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 7_000_000,
          overdueKop: 1_000_000,
          overdueDays: 9,
          pendingKop: 0,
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
    const pays = screen.getAllByRole("button", { name: t.buyer.pay.title });
    fireEvent.click(pays[1] as HTMLElement);
    expect(router.push).toHaveBeenCalledWith("/contract/c2/pay");
    fireEvent.click(
      screen.getAllByRole("button", { name: t.hardship.buyer.button })[0] as HTMLElement,
    );
    expect(router.push).toHaveBeenCalledWith("/contract/c1/hardship");
  });

  it("заявление уже у магазина (Х-12): на главной вместо кнопки «трудно» — «рассматривает»", async () => {
    const { default: Home } = await import("../app/(tabs)/index");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: {
          remainingKop: 3_536_800,
          overdueKop: 600_000,
          overdueDays: 9,
          pendingKop: 0,
          next: null,
        },
        contracts: [{ ...row, overdueKop: 600_000, overdueDays: 9, hardshipBlock: "open" }],
      }),
    );
    renderScreen(<Home />);
    expect(await screen.findByText(t.hardship.buyer.homeOpen)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.hardship.buyer.button })).toBeNull();
    expect(screen.getByRole("button", { name: t.buyer.pay.title })).toBeTruthy();
  });

  it("экран: можно ничего не выбирать; крупно «Сумма долга не изменится»; отправка с ключом", async () => {
    params = { id: "c1" };
    const { default: Hardship } = await import("../app/contract/[id]/hardship");
    sdk.getMyContract.mockReturnValue(ok({ ...card, overdueKop: 600_000, overdueDays: 9 }));
    sdk.requestMyHardship.mockReturnValue(
      ok({ ...request, reasonCode: "unspecified", message: null, replay: false }),
    );
    renderScreen(<Hardship />);
    expect(await screen.findByText(t.hardship.buyer.promise)).toBeTruthy();
    expect(screen.getByText(t.hardship.buyer.privacy)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.hardship.buyer.send }));
    await waitFor(() => expect(sdk.requestMyHardship).toHaveBeenCalledTimes(1));
    const call = sdk.requestMyHardship.mock.calls[0]?.[0];
    expect(call.body).toEqual({ reasonCode: "unspecified", message: null });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText(t.hardship.buyer.stateTitle.open)).toBeTruthy();
  });

  it("«Другое» без текста — подсказка у поля, ничего не отправлено", async () => {
    params = { id: "c1" };
    const { default: Hardship } = await import("../app/contract/[id]/hardship");
    sdk.getMyContract.mockReturnValue(ok(card));
    renderScreen(<Hardship />);
    fireEvent.click(await screen.findByRole("radio", { name: t.hardship.buyerReasons.other }));
    fireEvent.click(screen.getByRole("button", { name: t.hardship.buyer.send }));
    expect(await screen.findByText(t.hardship.buyer.messageNeeded)).toBeTruthy();
    expect(sdk.requestMyHardship).not.toHaveBeenCalled();
  });

  it("заявление уже у магазина — экран говорит почему, формы нет", async () => {
    params = { id: "c1" };
    const { default: Hardship } = await import("../app/contract/[id]/hardship");
    sdk.getMyContract.mockReturnValue(
      ok({ ...card, hardship: { ...card.hardship, block: "open", requests: [request] } }),
    );
    renderScreen(<Hardship />);
    expect(await screen.findByText(t.hardship.buyer.errors.alreadyOpen)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.hardship.buyer.send })).toBeNull();
  });

  it("договор: «рассматривает», магазин молчит 7 дней — «позвоните»; отказ — причина и «Позвонить»", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        store: { ...card.store, phone: "+79280000000" },
        hardship: { ...card.hardship, block: "open", requests: [{ ...request, waitingDays: 7 }] },
      }),
    );
    const r = renderScreen(<Contract />);
    expect(await screen.findByText(t.hardship.buyer.stateTitle.open)).toBeTruthy();
    expect(r.container.textContent).toContain(t.hardship.buyer.silent(7));
    expect(screen.getByRole("button", { name: t.hardship.buyer.call })).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.hardship.buyer.button })).toBeNull();
    expect(r.container.textContent).toContain(t.hardship.buyer.history.requested);
    r.unmount();

    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        store: { ...card.store, phone: "+79280000000" },
        hardship: {
          ...card.hardship,
          requests: [
            {
              ...request,
              status: "declined",
              decisionCode: "call_store",
              decisionNote: "Позвоните Ибрагиму",
              decidedAt: "2026-11-06T10:00:00.000Z",
            },
          ],
        },
      }),
    );
    const d = renderScreen(<Contract />);
    expect(await screen.findByText(t.hardship.buyer.stateTitle.declined)).toBeTruthy();
    expect(d.container.textContent).toContain("Позвоните Ибрагиму");
    expect(d.container.textContent).toContain(t.hardship.buyer.history.declined);
  });

  it("«злостная» — сообщение сразу, «Связаться с магазином»; слов угроз нет", async () => {
    params = { id: "c1" };
    const { default: Contract } = await import("../app/contract/[id]/index");
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        store: { ...card.store, phone: "+79280000000" },
        hardship: {
          ...card.hardship,
          delinquency: { status: "procrastinator", setAt: "2026-11-05T10:00:00.000Z" },
        },
      }),
    );
    const r = renderScreen(<Contract />);
    expect(
      await screen.findByText(t.hardship.buyer.notice.title("Электроника Назрань")),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: t.hardship.buyer.notice.contact })).toBeTruthy();
    expect(r.container.textContent ?? "").not.toMatch(/должник|суд|коллектор|штраф/i);
    r.unmount();
    // Оплаченный договор — без «злостной» (ревью цикла 8).
    sdk.getMyContract.mockReturnValue(
      ok({
        ...card,
        status: "completed",
        hardship: {
          ...card.hardship,
          block: "not_active",
          delinquency: { status: "procrastinator", setAt: "2026-11-05T10:00:00.000Z" },
        },
      }),
    );
    renderScreen(<Contract />);
    expect(await screen.findByText(t.buyer.contract.store)).toBeTruthy();
    expect(screen.queryByText(t.hardship.buyer.notice.title("Электроника Назрань"))).toBeNull();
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
    expect(r.container.textContent).toContain(A.erased.hardshipMessages);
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
    expect(await screen.findByText(t.native.offline.title)).toBeTruthy();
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
