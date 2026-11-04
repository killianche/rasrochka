// E1.5 в кабинете: «Сегодня» → «Принять» → «Принято» (2 нажатия), сторно с
// причиной из карточки договора, фильтры списка договоров в адресе, касса.
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS, USER_ID } from "@/test/fixtures";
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
  claims: [],
  overdue: [],
  dueToday: [row()],
  total: { amountKop: 0, count: 0 },
  setup: {
    tariffs: true,
    paymentDetails: true,
    products: true,
    clients: true,
    contracts: true,
    staff: true,
  },
  disputes: [],
  ...over,
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgMembers).mockReturnValue(sdkOk({ items: [] }));
});

describe("«Сегодня» и приём", () => {
  it("«Это не я» в приложении — блок «Клиент не подтвердил» с причиной и звонком (D-081)", async () => {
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
    const block = await screen.findByRole("region", { name: /Клиент не подтвердил/ });
    expect(
      within(block).getByText(/«Это не я»: не оформлял эту рассрочку · А-000009/),
    ).toBeInTheDocument();
    expect(within(block).getByText("«Я ничего не покупала»")).toBeInTheDocument();
    expect(within(block).getByRole("link", { name: /Позвонить: Мадина А\./ })).toHaveAttribute(
      "href",
      "tel:+79380000107",
    );
  });

  it("новый магазин: «Первые шаги» вместо «никто не должен платить» (цикл 6, В-1)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk(
        today({
          dueToday: [],
          setup: {
            tariffs: true,
            paymentDetails: false,
            products: false,
            clients: false,
            contracts: false,
          },
        }),
      ),
    );
    renderApp("/today");
    const steps = await screen.findByRole("region", { name: "Первые шаги" });
    expect(within(steps).getByText(/До первой рассрочки — 2 шага/)).toBeInTheDocument();
    expect(
      within(steps).getByRole("link", { name: "Задайте условия рассрочки. Сделано" }),
    ).toHaveAttribute("href", "/tariffs");
    expect(within(steps).getByRole("link", { name: /Укажите, как вам платят/ })).toHaveAttribute(
      "href",
      "/payment-details",
    );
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
      await screen.findByRole("heading", { level: 1, name: /^Сегодня, / }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Принять 7\s100\s₽: Мурад А\./ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: "Наличные" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: /^Принять 7\s100\s₽$/ }));
    expect(await screen.findByText("Чек отправлен клиенту")).toBeInTheDocument();
    expect(screen.getByText(/^Осталось 35\s500\s₽$/)).toBeInTheDocument();
    expect(api.acceptPayment).toHaveBeenCalledTimes(1);
    const call = vi.mocked(api.acceptPayment).mock.calls[0]?.[0] as {
      body: unknown;
      headers: Record<string, string>;
    };
    expect(call.body).toEqual({ amountKop: 710_000, method: "cash" });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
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

  it("никого — пустое состояние со ссылкой на договоры", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today({ dueToday: [] })));
    renderApp("/today");
    expect(await screen.findByText("Сегодня никто не должен платить")).toBeInTheDocument();
  });
});

describe("сторно", () => {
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
    await user.click(await screen.findByRole("button", { name: "Сторно" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "Другое" }));
    await user.click(within(dialog).getByRole("button", { name: /^Сторно 7\s100/ }));
    expect(within(dialog).getByText("Опишите причину")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Что случилось")).toHaveFocus();
    expect(api.reversePayment).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("radio", { name: "Принят дважды" }));
    await user.click(within(dialog).getByRole("button", { name: /^Сторно 7\s100/ }));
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
    await user.click(screen.getByRole("checkbox", { name: "С просрочкой" }));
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
        reversedCount: 0,
        byMethod: [{ method: "cash", amountKop: 710_000, count: 1 }],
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
      { seq: 1, dueDate: "2026-12-05", amountKop: 710_000, paidKop: 0, status: "upcoming" },
    ],
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
  };
}
