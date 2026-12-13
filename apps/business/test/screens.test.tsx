// Экраны приложения магазина у прилавка: react-native-web в jsdom, как у
// приложения покупателя (apps/client/test/screens.test.tsx). Вход, магазин и
// часы подменены; очередь отправки — настоящая (@rasrochka/offline) в памяти.
//
// E2.4 «защита на одном телефоне» (вариант А): по договору уже ждёт отправки
// платёж — «Принять» показывает спокойную строку, остаток за вычетом ждущего и
// просит одно подтверждение. «Сегодня»: просрочка — значком и днями под именем.
import { formatRub } from "@rasrochka/core";
import {
  createOutbox,
  type DeviceRow,
  type DeviceToday,
  memoryStorage,
  type Outbox,
  type OutboxEntry,
} from "@rasrochka/offline";
import {
  addDays,
  BUSINESS_SCREENS,
  blockIds,
  businessToday,
  canOrg,
  daysBetween,
  type OrgAction,
  type OrgRole,
} from "@rasrochka/rules";
import { formatDateNear, t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { useSyncExternalStore } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "o1";

/** Договор, как его отдаёт GET /v1/org/contracts/{id} (поля, которые рисует карточка). */
const contractCard = vi.hoisted(() => ({
  id: "c1",
  number: "А-000004",
  status: "active",
  signedOn: "2026-08-05",
  activatedAt: "2026-08-05T09:00:00.000Z",
  createdAt: "2026-08-05T08:00:00.000Z",
  client: {
    id: "k1",
    lastName: "Евлоева",
    firstName: "Зарема",
    middleName: null,
    phone: "+79280000004",
    passportMasked: "26 •• ••••45",
    mark: { letter: "B", reasons: [], stop: null },
  },
  remainingKop: 2_000_000,
  overdueKop: 500_000,
  items: [
    {
      id: "i1",
      productId: null,
      name: "Холодильник Indesit",
      serial: null,
      qty: 1,
      unitPriceKop: 3_000_000,
      amountKop: 3_000_000,
    },
  ],
  schedule: [
    {
      seq: 1,
      dueDate: "2026-09-05",
      amountKop: 500_000,
      paidKop: 500_000,
      waivedKop: 0,
      openKop: 0,
      status: "paid",
      paidOn: "2026-09-10",
      lateDays: 5,
      moved: false,
    },
    {
      seq: 2,
      dueDate: "2026-10-05",
      amountKop: 500_000,
      paidKop: 0,
      waivedKop: 0,
      openKop: 500_000,
      status: "overdue",
      paidOn: null,
      lateDays: 12,
      moved: false,
    },
    {
      seq: 3,
      dueDate: "2099-11-05",
      amountKop: 500_000,
      paidKop: 0,
      waivedKop: 0,
      openKop: 500_000,
      status: "upcoming",
      paidOn: null,
      lateDays: null,
      moved: false,
    },
  ],
  payments: [
    {
      id: "p2",
      amountKop: 500_000,
      paidOn: "2026-09-10",
      method: "cash",
      status: "confirmed",
      kind: "regular",
    },
    {
      id: "p1",
      amountKop: 300_000,
      paidOn: "2026-09-01",
      method: "terminal",
      status: "reversed",
      kind: "regular",
    },
  ],
  documents: [{ id: "d1", kind: "contract_pdf", createdAt: "2026-08-05T10:00:00Z" }],
  guarantors: [],
  delinquency: {
    status: "none",
    reason: null,
    setAt: null,
    setByName: null,
    overdueDays: 37,
    overdueKop: 500_000,
  },
}));
const me = {
  user: { id: "u1", phone: "" },
  org: { id: ORG, role: "owner" as OrgRole },
  orgs: [{ id: ORG, name: "Электроника Назрань", role: "owner" }],
};

const router = {
  navigate: vi.fn(),
  setParams: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
  replace: vi.fn(),
};
let params: Record<string, string> = {};
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));

// Сервер не отвечает: экраны показывают то, что уже лежит в кэше react-query.
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  switchOrg: vi.fn(async () => ({
    data: { accessToken: "fixture", org: { id: "o2", role: "cashier" } },
  })),
  listOrgProductRequests: vi.fn(async () => ({
    data: {
      items: [{ id: "r1", buyerName: "Муса", title: "Стол", priceKop: 1000000, status: "new" }],
      unhandled: 1,
      nextCursor: null,
    },
  })),
  getCashDay: vi.fn(async () => ({
    data: {
      date: "2026-12-09",
      onlyOwn: false,
      count: 3,
      totalKop: 4850000,
      reversedCount: 1,
      reversedKop: 1000000,
      netKop: 3850000,
      receipts: [
        {
          paymentId: "p1",
          contractId: "c1",
          number: "А-000004",
          goods: "Холодильник",
          amountKop: 1000000,
          method: "cash",
          kind: "regular",
          at: "2026-12-09T10:00:00Z",
        },
        {
          paymentId: "p2",
          contractId: "c2",
          number: "А-000021",
          goods: "Телевизор",
          amountKop: 1450000,
          method: "terminal",
          kind: "regular",
          at: "2026-12-09T09:45:00Z",
        },
        {
          paymentId: "p3",
          contractId: "c3",
          number: "А-000022",
          goods: "Диван",
          amountKop: 2400000,
          method: "cash",
          kind: "down_payment",
          at: "2026-12-09T06:10:00Z",
        },
      ],
      reversals: [
        {
          paymentId: "p1",
          contractId: "c1",
          number: "А-000004",
          amountKop: 1000000,
          reason: "Ошибка в сумме",
          at: "2026-12-09T10:01:00Z",
        },
      ],
    },
  })),
  listProducts: vi.fn(async () => ({
    data: {
      items: [
        {
          id: "pr1",
          title: "Телевизор LG",
          priceKop: 4999000,
          sku: "ЭН-0301",
          stockStatus: "in_stock",
          status: "active",
          moderation: { status: "listed" },
          photos: [],
          tariffIds: [],
          installmentEnabled: true,
        },
        {
          id: "pr2",
          title: "Чайник",
          priceKop: 499000,
          sku: "ЭН-0302",
          stockStatus: "out",
          status: "active",
          moderation: { status: "rejected", reason: "Уточните название" },
          photos: [],
          tariffIds: [],
          installmentEnabled: false,
        },
      ],
      nextCursor: null,
    },
  })),
  updateProduct: vi.fn(async () => ({ data: {} })),
  getReports: vi.fn(async () => ({
    data: {
      date: "2026-12-09",
      months: [
        { month: "2026-11", collectedKop: 0, scheduledKop: 3560000, newContracts: 0 },
        { month: "2026-12", collectedKop: 23800000, scheduledKop: 40000000, newContracts: 3 },
      ],
      monthToDate: { paymentsKop: 23800000, downPaymentsKop: 0 },
      restOfMonth: { until: "2026-12-31", waitKop: 3050000 },
    },
  })),
  getCollections: vi.fn(async () => ({
    data: {
      date: "2026-12-09",
      weeks: [
        { from: "2026-12-08", to: "2026-12-14", amountKop: 450000, payments: 1 },
        { from: "2026-12-15", to: "2026-12-21", amountKop: 1800000, payments: 3 },
        { from: "2026-12-22", to: "2026-12-28", amountKop: 0, payments: 0 },
        { from: "2026-12-29", to: "2027-01-04", amountKop: 820000, payments: 2 },
        { from: "2027-01-05", to: "2027-01-11", amountKop: 5400000, payments: 5 },
        { from: "2027-01-12", to: "2027-01-18", amountKop: 520000, payments: 1 },
      ],
      months: [{ from: "2027-02-01", to: "2027-02-28", amountKop: 0, payments: 0 }],
      aging: [
        { fromDays: 8, toDays: 30, amountKop: 600000, contracts: 1 },
        { fromDays: 31, toDays: 60, amountKop: 1900000, contracts: 1 },
      ],
      overdueKop: 2500000,
    },
  })),
  getForecastRows: vi.fn(async ({ query }: { query: { from: string; to: string } }) => ({
    data: {
      ...query,
      totalKop: 820000,
      items: [
        {
          contractId: "c1",
          number: "А-000004",
          dueDate: query.from,
          amountKop: 300000,
          client: { firstName: "Муса", lastName: "Ганиев" },
        },
        {
          contractId: "c2",
          number: "А-000021",
          dueDate: query.to,
          amountKop: 520000,
          client: { firstName: "Мадина", lastName: "Алиева" },
        },
      ],
    },
  })),
  listClients: vi.fn(async () => ({
    data: {
      items: [{ id: "b1", firstName: "Муса", lastName: "Ганиев", middleName: null, phone: null }],
      total: 1,
      pageSize: 20,
    },
  })),
  listTariffs: vi.fn(async () => ({
    data: { items: [{ id: "t1", name: "Стандарт", isActive: true, appliesTo: "all" }] },
  })),
  quoteTariff: vi.fn(async () => ({
    data: {
      warnings: [],
      options: [
        {
          termMonths: 3,
          ok: true,
          quote: {
            priceKop: 4000000,
            totalKop: 4000000,
            downKop: 1000000,
            remainingKop: 3000000,
            regularKop: 1000000,
            lastKop: 1000000,
            termMonths: 3,
          },
        },
      ],
    },
  })),
  getToday: vi.fn(() => new Promise(() => {})),
  listContracts: vi.fn(async () => ({
    data: {
      total: 1,
      items: [
        { ...contractCard, goods: { name: "Холодильник" }, overdueKop: 500_000, overdueDays: 9 },
      ],
    },
    response: { ok: true },
  })),
  acceptPayment: vi.fn(() => new Promise(() => {})),
  getContract: vi.fn(async () => ({ data: contractCard, response: { ok: true } })),
}));

/** Права сотрудника: по умолчанию всё; кассира без приёма — denied. */
const denied = vi.hoisted(() => new Set<string>());
vi.mock("@/gate", () => ({
  BusinessGate: ({ children }: { children: ReactNode }) => children,
  useMe: () => me,
  useCan: (action: OrgAction) => canOrg(me.org.role, action) && !denied.has(action),
}));

vi.mock("@/device", () => ({
  clearCache: vi.fn(),
  clock: { subscribe: () => () => {}, skewMs: () => 0 },
  getDeviceId: async () => "d1",
}));

const boxRef = vi.hoisted(() => ({ current: null as Outbox | null }));
vi.mock("@/outbox", () => ({
  outboxFor: () => boxRef.current,
  useOutbox: () => {
    const box = boxRef.current as Outbox;
    const entries = useSyncExternalStore(box.subscribe, box.list, box.list);
    return { box, entries };
  },
}));

vi.mock("@/saved", () => ({ useSeedFromDevice: () => {} }));

vi.mock("@/notification-prefs", () => ({
  NotificationPrefs: ({ codes }: { codes: string[] }) => <span>{codes.join(",")}</span>,
}));
vi.mock("@/demo-offline", () => ({ DemoOfflineSwitch: () => null }));
vi.mock("@/push", () => ({ forgetPush: vi.fn() }));
vi.mock("@/session", () => ({ app: { store: { setAccess: vi.fn() }, setOrg: vi.fn() } }));

import { switchOrg } from "@rasrochka/api-client";
import { clearCache } from "@/device";
import { chooseStore, keys } from "@/queries";
import FindScreen from "../app/(tabs)/find";
import TodayScreen from "../app/(tabs)/index";
import MoreScreen from "../app/(tabs)/more";
import AcceptRoute from "../app/accept/[id]";
import Calculator from "../app/calculator";
import ContractRoute from "../app/contract/[id]";
import Requests from "../app/requests";
import { storeTabs } from "../src/workspace-tabs";

const A = t.payments.accept;
const B = t.business.accept;
const rub = (kop: number) => formatRub(BigInt(kop));
/** Точный текст узла: в суммах неразрывные пробелы, обычный поиск их схлопывает. */
const exact = (text: string) => (_: string, node: Element | null) =>
  node?.textContent === text && [...(node?.children ?? [])].every((c) => c.textContent !== text);

const row = (over: Partial<DeviceRow> = {}): DeviceRow => ({
  contractId: "c1",
  number: "А-000004",
  client: { lastName: "Евлоева", firstName: "Зарема", phone: null, mark: null },
  dueKop: 710_000,
  dueDate: "2026-11-01",
  overdueKop: 710_000,
  overdueDays: 9,
  remainingKop: 3_536_800,
  ...over,
});

const today = (over: Partial<DeviceToday> = {}): DeviceToday => ({
  date: "2026-11-10",
  overdue: [row()],
  dueToday: [],
  total: { amountKop: 0, count: 0 },
  ...over,
});

/**
 * Номер договора, очередной платёж и остаток (редизайн 10.11.2026: числа
 * подписями под клиентом, а не строкой «А-000004 · Очередной платёж … · осталось …»).
 */
function expectFacts(dueKop: number, leftKop: number) {
  expect(screen.getByText(row().number)).toBeTruthy();
  expect(screen.getByText(B.dueLabel)).toBeTruthy();
  expect(screen.getByTestId("biz-accept-due").textContent).toBe(rub(dueKop));
  expect(screen.getByText(B.leftLabel)).toBeTruthy();
  expect(screen.getByTestId("biz-accept-left").textContent).toBe(rub(leftKop));
}

/** Когда «Сегодня» сохранено на телефоне (dataUpdatedAt кэша). */
const CACHE_AT = Date.parse("2026-11-10T09:00:00.000Z");
const at = (minutes: number) => new Date(CACHE_AT + minutes * 60_000).toISOString();

/** Принят через `createdMin` минут после сохранения кэша (по умолчанию — позже кэша). */
const queued = (contractId: string, amountKop: number, createdMin = 5): OutboxEntry => ({
  contractId,
  number: "А-000004",
  clientName: "Евлоева Зарема",
  amountKop,
  method: "cash",
  key: `k-${contractId}-${amountKop}-${createdMin}`,
  acceptedAt: at(createdMin),
  deviceAt: at(createdMin),
  createdAt: at(createdMin),
  status: "queued",
  attempts: 0,
});

const sent = (contractId: string, amountKop: number, sentMin: number): OutboxEntry => ({
  ...queued(contractId, amountKop, sentMin - 1),
  status: "sent",
  attempts: 1,
  paymentId: "p1",
  sentAt: at(sentMin),
});

async function useBox(entries: OutboxEntry[]) {
  const box = createOutbox({
    storage: memoryStorage(entries),
    // Сеть есть, но отправка не отвечает: ждущее остаётся ждущим.
    send: () => new Promise(() => {}),
    newKey: () => "k-new",
  });
  await box.ready();
  boxRef.current = box;
  return box;
}

function renderScreen(ui: ReactElement, data: DeviceToday) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["business", ORG, "today"], data, { updatedAt: CACHE_AT });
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

beforeEach(() => {
  params = {};
  denied.clear();
  me.org.role = "owner";
  vi.clearAllMocks();
});

describe("«Принять»: защита на одном телефоне (E2.4, вариант А)", () => {
  it("без ждущего — ни строки, остаток из кэша", async () => {
    await useBox([]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.queryByTestId("biz-accept-pending")).toBeNull();
    expectFacts(710_000, 3_536_800);
  });

  it("платёж по договору ждёт отправки — строка, остаток меньше, одно подтверждение", async () => {
    const box = await useBox([queued("c1", 710_000), queued("c2", 500_000)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());

    expect(screen.getByTestId("biz-accept-pending").textContent).toBe(B.pendingHere(rub(710_000)));
    // 35 368 − 7 100 = 28 268 ₽; ждущее другого договора не вычитается.
    expectFacts(710_000, 2_826_800);

    fireEvent.click(screen.getByRole("button", { name: A.submit(rub(710_000)) }));
    // Первое нажатие ничего не записывает — только спрашивает.
    expect(box.list()).toHaveLength(2);
    expect(screen.getByText(exact(B.pendingRepeat(rub(710_000), A.fixAmount)))).toBeTruthy();
    const confirm = screen.getByRole("button", { name: B.pendingConfirm(rub(710_000)) });

    fireEvent.click(confirm);
    await waitFor(() => expect(box.list()).toHaveLength(3));
    expect(box.forContract("c1").map((e) => e.amountKop)).toEqual([710_000, 710_000]);
  });

  it("ждущее больше остатка — остаток 0, принять нечего", async () => {
    await useBox([queued("c1", 3_600_000)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expectFacts(710_000, 0);
  });

  it("отправлен после кэша (кэш не перезапросился) — строка «отправлено», остаток меньше, подтверждение", async () => {
    const box = await useBox([sent("c1", 500_000, 3)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-sent").textContent).toBe(B.sentHere(rub(500_000)));
    expectFacts(710_000, 3_036_800);
    fireEvent.click(screen.getByRole("button", { name: A.submit(rub(710_000)) }));
    expect(box.list()).toHaveLength(1);
    expect(screen.getByRole("button", { name: B.pendingConfirm(rub(710_000)) })).toBeTruthy();
  });

  it("отправлен до кэша — кэш его учёл: остаток прежний, строка и подтверждение есть", async () => {
    await useBox([sent("c1", 500_000, -3)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-sent").textContent).toBe(B.sentHere(rub(500_000)));
    expectFacts(710_000, 3_536_800);
  });

  it("ждёт, но принят до кэша (ответ мог потеряться) — остаток не занижается, строка и подтверждение есть", async () => {
    await useBox([queued("c1", 3_536_800, -10)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-pending").textContent).toBe(
      B.pendingHere(rub(3_536_800)),
    );
    expectFacts(710_000, 3_536_800);
    // Нет ложного «больше остатка»: кнопка доступна, просит подтверждение.
    fireEvent.click(screen.getByRole("button", { name: A.submit(rub(710_000)) }));
    expect(screen.getByRole("button", { name: B.pendingConfirm(rub(710_000)) })).toBeTruthy();
  });

  it("необычная сумма и ждущий платёж — обе фразы в одном подтверждении", async () => {
    await useBox([queued("c1", 100_000)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    const big = 3_000_000; // больше 3 очередных платежей (PAYMENTS.unusualDueMultiple)
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "30000" } });
    fireEvent.click(screen.getByRole("button", { name: A.submit(rub(big)) }));
    expect(screen.getByText(exact(B.pendingRepeat(rub(big), A.fixAmount)))).toBeTruthy();
    expect(screen.getByText(exact(A.unusual(rub(big), 4, rub(710_000))))).toBeTruthy();
  });
});

describe("Смена магазина", () => {
  function currentStore() {
    const client = new QueryClient();
    client.setQueryData(keys.me, me);
    client.setQueryData(keys.today(ORG), today());
    return client;
  }

  it("сохраняет очередь и данные при попытке перейти из уведомления", async () => {
    const box = await useBox([queued("c1", 710_000)]);
    const client = currentStore();
    await expect(chooseStore(client, "o2")).rejects.toThrow(t.business.more.pendingBlocks(1));
    expect(switchOrg).not.toHaveBeenCalled();
    expect(clearCache).not.toHaveBeenCalled();
    expect(box.pending()).toHaveLength(1);
    expect(client.getQueryData(keys.today(ORG))).toBeDefined();
  });

  it("после отправки очищает данные старого магазина", async () => {
    await useBox([sent("c1", 710_000, 1)]);
    const client = currentStore();
    await chooseStore(client, "o2");
    expect(clearCache).toHaveBeenCalledOnce();
    expect(client.getQueryData(keys.today(ORG))).toBeUndefined();
    expect(client.getQueryData<typeof me>(keys.me)?.org).toEqual({ id: "o2", role: "cashier" });
  });
});

describe("Права в меню", () => {
  it.each(["owner", "cashier"] as const)(
    "показывает доступные уведомления для %s",
    async (role) => {
      me.org.role = role;
      await useBox([]);
      renderScreen(<MoreScreen />, today());
      expect(screen.getByText(/application.new/).textContent?.includes("digest.daily")).toBe(
        role === "owner",
      );
    },
  );
});

describe("Кабинет после обычного входа", () => {
  it("открывает три вкладки и кассу из обзора", async () => {
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    await screen.findByText("Обзор");
    expect(storeTabs.map((tab) => tab.title)).toEqual(["Обзор", "Рассрочки", "Ещё"]);
    fireEvent.click(screen.getByRole("button", { name: "Касса" }));
    expect(router.push).toHaveBeenCalledWith("/cash-day");
  });

  it("открывает заявку из очереди", async () => {
    renderScreen(<Requests />, today());
    expect(await screen.findByText(/Цена в объявлении/)).toBeTruthy();
    fireEvent.click(await screen.findByText("Муса"));
    expect(router.push).toHaveBeenCalledWith("/request/r1");
  });
  it("рассчитывает с первым взносом и сбрасывает устаревший итог", async () => {
    renderScreen(<Calculator />, today());
    const price = screen.getByLabelText("Цена товара, ₽");
    const down = screen.getByLabelText("Первый взнос, ₽");
    fireEvent.change(price, { target: { value: "40000" } });
    fireEvent.change(down, { target: { value: "10000" } });
    fireEvent.click(await screen.findByText("Рассчитать"));
    const api = await import("@rasrochka/api-client");
    await screen.findByText("Предварительный расчёт");
    expect(api.quoteTariff).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { priceKop: 4000000, downKop: 1000000 },
        path: { id: "t1" },
      }),
    );
    fireEvent.change(down, { target: { value: "42000" } });
    expect(screen.queryByText("Предварительный расчёт")).toBeNull();
    fireEvent.click(screen.getByText("Рассчитать"));
    expect(api.quoteTariff).toHaveBeenCalledTimes(1);
  });
  it("переносит нулевой взнос и неполный последний платёж из калькулятора", async () => {
    const api = await import("@rasrochka/api-client");
    vi.mocked(api.quoteTariff).mockImplementationOnce(async () => ({
      data: {
        warnings: [],
        options: [
          {
            termMonths: 3,
            ok: true,
            quote: {
              priceKop: 2999999,
              financedKop: 2999999,
              markupKop: 0,
              totalKop: 2999999,
              downKop: 0,
              remainingKop: 2999999,
              regularKop: 1000000,
              lastKop: 999999,
              termMonths: 3,
              minDownKop: 0,
              maxDownKop: 2000000,
            },
          },
        ],
      },
      request: new Request("https://example.test"),
      response: new Response(),
    }));
    renderScreen(<Calculator />, today());
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type("Товар", "Кресло");
    type("Цена товара, ₽", "29999,99");
    fireEvent.click(await screen.findByText("Рассчитать"));
    fireEvent.click(await screen.findByText("Оформить на 3 мес."));
    fireEvent.click(await screen.findByText("Ганиев Муса"));
    expect((screen.getByLabelText("Товар") as HTMLInputElement).value).toBe("Кресло");
    const date = `${addDays(businessToday(), 32).slice(0, 7)}-05`;
    type("Первый платёж", date);
    fireEvent.click(screen.getByText("Проверить график"));
    expect(screen.getByText(formatRub(999999n), { normalizer: (v) => v })).toBeTruthy();
    expect(screen.getByText(formatRub(0n), { normalizer: (v) => v })).toBeTruthy();
  });
  it("проверка графика сохраняет товар, цену, взнос и дату при возврате", async () => {
    params = { mode: "new" };
    renderScreen(<Calculator />, today());
    fireEvent.click(await screen.findByText("Ганиев Муса"));
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type("Товар", "Стол");
    type("Цена товара, ₽", "40000");
    type("Первый взнос, ₽", "10000");
    fireEvent.click(await screen.findByText("Рассчитать"));
    fireEvent.click(await screen.findByText("Выбрать срок"));
    const date = `${addDays(businessToday(), 32).slice(0, 7)}-05`;
    type("Первый платёж", date);
    fireEvent.click(screen.getByText("Проверить график"));
    expect(await screen.findByText("График платежей")).toBeTruthy();
    expect(screen.getByText("Стол")).toBeTruthy();
    expect(
      screen.getAllByText(formatRub(1000000n), { normalizer: (v) => v }).length,
    ).toBeGreaterThanOrEqual(3);
    fireEvent.click(screen.getByText("Изменить условия"));
    for (const [label, expected] of [
      ["Товар", "Стол"],
      ["Цена товара, ₽", "40000"],
      ["Первый взнос, ₽", "10000"],
      ["Первый платёж", date],
    ] as const) {
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe(expected);
    }
  });
  it("закрывает прямую ссылку оформления для кассира", () => {
    params = { mode: "new" };
    me.org.role = "cashier";
    renderScreen(<Calculator />, today());
    expect(screen.getByTestId("redirect").textContent).toBe("/");
  });
  it("открывает сервисы из обзора", async () => {
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    await screen.findByText("Обзор");
    for (const [name, href] of [
      ["Калькулятор", "/calculator"],
      ["Новая рассрочка", "/calculator?mode=new"],
      ["Заявки", "/requests"],
    ] as const) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(router.push).toHaveBeenLastCalledWith(href);
    }
  });

  it("не предлагает кассиру создать договор", async () => {
    me.org.role = "cashier";
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    await screen.findByText("Калькулятор");
    expect(screen.queryByText("Новая рассрочка")).toBeNull();
  });

  it("скрывает кассу, если у сотрудника нет права", async () => {
    denied.add("cash.view");
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    await screen.findByText("Все сервисы");
    expect(screen.queryByRole("button", { name: "Касса" })).toBeNull();
  });

  it("открывает реестр с фильтрами вместо прежнего поиска", async () => {
    renderScreen(<FindScreen />, today());
    await screen.findByText("Рассрочки");
    fireEvent.click(screen.getByText("Просрочены"));
    expect(router.setParams).toHaveBeenCalledWith({ status: "overdue" });
    fireEvent.click(screen.getByText("Ждут подписи"));
    expect(router.setParams).toHaveBeenCalledWith({ status: "awaiting_signature" });
  });

  it("показывает товар, номер и срок просрочки одного договора", async () => {
    params = { status: "overdue" };
    renderScreen(<FindScreen />, today());
    await screen.findByText(/Холодильник/);
    expect(screen.getByText(/А-000004/)).toBeTruthy();
    expect(screen.getByText(/Просрочка · 9 дн/)).toBeTruthy();
  });
});

describe("«Сегодня»: строка очереди", () => {
  it("обзор показывает выполнение плана и открывает оформление, подписи и все сервисы", async () => {
    await useBox([]);
    renderScreen(
      <TodayScreen />,
      today({
        total: { amountKop: 11430300, count: 4 },
        dueToday: [row({ contractId: "c2", dueKop: 2020000, overdueKop: 0, overdueDays: 0 })],
      }),
    );
    await screen.findByText("Выполнено 85%");
    fireEvent.click(screen.getByText("Новая рассрочка"));
    expect(router.push).toHaveBeenCalledWith("/calculator?mode=new");
    fireEvent.click(await screen.findByText("На подписи у клиента"));
    expect(router.navigate).toHaveBeenCalledWith({
      pathname: "/find",
      params: { status: "awaiting_signature" },
    });
    fireEvent.click(screen.getByText("Все сервисы"));
    expect(router.navigate).toHaveBeenCalledWith("/more");
  });
  it("просрочка — полным сроком под именем, читалке — «Просрочка · 9 дней»", async () => {
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    const pill = await screen.findByTestId("status-overdue");
    expect(pill.textContent).toBe("Просрочка 9 дней");
    expect(pill.getAttribute("aria-label")).toBe(t.today.overduePill(9));
  });

  it("метка покупателя — буквой в углу аватара, словом — в подписи строки для диктора", async () => {
    await useBox([]);
    renderScreen(
      <TodayScreen />,
      today({
        overdue: [row({ client: { ...row().client, mark: { letter: "V", stop: false } } })],
      }),
    );
    expect((await screen.findByTestId("letter-badge")).textContent).toBe(t.clientMark.letter.V);
    const rowButton = screen.getByRole("button", { name: new RegExp(t.clientMark.short.V) });
    expect(rowButton.getAttribute("aria-label")).toContain("Зарема Е.");
  });

  it("платёж ждёт отправки — вместо дней «ждёт отправки»", async () => {
    await useBox([queued("c1", 710_000)]);
    renderScreen(<TodayScreen />, today());
    await screen.findByText(t.network.pending);
    expect(screen.queryByTestId("status-overdue")).toBeNull();
  });

  it("ждём сегодня (без просрочки) — без пилюли", async () => {
    await useBox([]);
    renderScreen(
      <TodayScreen />,
      today({ overdue: [], dueToday: [row({ overdueDays: 0, overdueKop: 0 })] }),
    );
    await screen.findByText("Зарема Е.");
    expect(screen.queryByTestId("status-overdue")).toBeNull();
  });
});

describe("Договор у прилавка: всё на экране «Принять»", () => {
  it("открывает форму по активному договору из реестра, даже если сегодня платежа нет", async () => {
    await useBox([]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today({ overdue: [], dueToday: [] }));
    expect(await screen.findByRole("button", { name: A.submit(formatRub(500_000n)) })).toBeTruthy();
  });

  it("сразу: товар с датой покупки, «Осталось», форма, ниже график — без вкладок", async () => {
    await useBox([]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    // Шапка дополняется меткой из договора, переход на второй экран не нужен.
    await screen.findByText(t.clientMark.short.B);
    expect(screen.getByText("Холодильник Indesit")).toBeTruthy();
    const bought = B.bought(formatDateNear("2026-08-05", businessToday().slice(0, 4)));
    // В дате неразрывный пробел — сравниваем текст как есть.
    expect(screen.getAllByText((_, el) => el?.textContent === bought).length).toBeGreaterThan(0);
    expect(screen.getByText(t.contracts.card.heroRemaining)).toBeTruthy();
    expect(screen.getByText(t.native.schedule.paidLate(5))).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Договор" })).toBeNull();
    // Герой «Осталось» заменил два числа над формой; сумма — из свежего договора
    // (просрочка 5 000 ₽), а не из кэша «Сегодня» (7 100 ₽): числа не расходятся.
    expect(screen.queryByTestId("biz-accept-due")).toBeNull();
    expect(
      await screen.findByRole("button", { name: t.payments.accept.submit(formatRub(500_000n)) }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.payments.accept.open })).toBeNull();
    expect(screen.getByTestId("contract-overdue")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("календарь показывает взнос и остаток частичного платежа", async () => {
    const { ContractCalendar } = await import("../src/contract-calendar");
    renderScreen(
      <ContractCalendar
        items={[
          { key: "down", date: "2 ноября", amountKop: 1000000n, status: "down" },
          { key: "3", date: "5 января", amountKop: 1000000n, paidKop: 400000n, status: "partial" },
        ]}
      />,
      today(),
    );
    expect(screen.getByText("Первый взнос")).toBeTruthy();
    expect(screen.getByText(formatRub(600000n), { normalizer: (text) => text })).toBeTruthy();
    expect(
      screen.getByText(t.native.schedule.paidOf(formatRub(400000n), formatRub(1000000n)), {
        normalizer: (text) => text,
      }),
    ).toBeTruthy();
  });

  it("карточка: товар, график с опозданиями, платежи; паспорта и документов нет", async () => {
    await useBox([]);
    params = { id: "c1" };
    renderScreen(<ContractRoute />, today());
    await screen.findByText("Холодильник Indesit");
    expect(screen.getByText(t.clientMark.short.B)).toBeTruthy();
    expect(screen.getByText(t.native.schedule.paidLate(5))).toBeTruthy();
    // Дни просрочки строки — от срока до сегодня, как overdueDays в «Сегодня».
    const days = daysBetween("2026-10-05", businessToday());
    expect(screen.getByText(t.native.schedule.overdueDays(days))).toBeTruthy();
    // В сводке просрочка со сроком и кнопкой приёма.
    const box = screen.getByTestId("contract-overdue");
    expect(box.textContent).toContain(t.contracts.card.overdueTitle(days));
    expect(box.textContent).toContain(
      t.contracts.card.overdueSince(formatDateNear("2026-10-05", businessToday().slice(0, 4))),
    );
    expect(box.textContent).toContain(formatRub(500_000n));
    expect(within(box).getByRole("button", { name: t.payments.accept.open })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: t.payments.accept.open })).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "Товар" }));
    expect(screen.getByTestId("biz-contract-goods")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "История" }));
    expect(screen.getByTestId("status-reversed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Клиент · Зарема/ }));
    expect(screen.getByRole("tab", { name: "Клиент" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Финансы" }));
    expect(screen.queryByText(/••/)).toBeNull();
    expect(screen.queryByText(t.contracts.card.documents)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: t.payments.accept.open }));
    expect(router.push).toHaveBeenCalledWith("/accept/c1");
  });

  it("без права приёма — нет «Принять», строка «Сегодня» ведёт в карточку", async () => {
    denied.add("payments.accept");
    await useBox([]);
    params = { id: "c1" };
    const view = renderScreen(<ContractRoute />, today());
    await screen.findByText("Холодильник Indesit");
    expect(screen.queryByRole("button", { name: t.payments.accept.open })).toBeNull();
    view.unmount();
    renderScreen(<TodayScreen />, today());
    fireEvent.click(await screen.findByRole("button", { name: /Зарема Е\./ }));
    expect(router.push).toHaveBeenCalledWith("/contract/c1");
  });

  it("шапка покупателя: WhatsApp рядом со звонком — только если номер указан (D-101)", async () => {
    const label = t.today.whatsappLabel("Зарема Евлоева");
    await useBox([]);
    params = { id: "c1" };
    const view = renderScreen(<ContractRoute />, today());
    await screen.findByText("Холодильник Indesit");
    expect(screen.queryByRole("button", { name: label })).toBeNull();
    view.unmount();

    Object.assign(contractCard.client, { whatsapp: "+79280000044" });
    try {
      renderScreen(<ContractRoute />, today());
      const head = await screen.findByTestId("biz-client-head");
      expect(within(head).getByRole("button", { name: label })).toBeTruthy();
      expect(within(head).getByRole("button", { name: /Позвонить/ })).toBeTruthy();
    } finally {
      Object.assign(contractCard.client, { whatsapp: null });
    }
  });
});

describe("«Сегодня»: блоки по реестру окон (D-115, фаза 2)", () => {
  it("код блоков — ровно блоки окна в реестре", async () => {
    const { TODAY_BLOCKS } = await import("../app/(tabs)/index");
    expect(Object.keys(TODAY_BLOCKS).sort()).toEqual(
      blockIds(BUSINESS_SCREENS.today.blocks).sort(),
    );
  });

  it("порядок на экране — как в реестре (итог дня, пусто, сегодня, просрочка)", async () => {
    const MARK: Record<string, string> = {
      hero: "Поступило сегодня",
      empty: t.business.today.emptyTitle,
      overdue: "Просрочка 9 дней",
      "due-today": "Сегодня · А-000004",
    };
    const markers = (text: string, ids: string[]) =>
      blockIds(BUSINESS_SCREENS.today.blocks)
        .filter((id) => ids.includes(id))
        .map((id) => text.indexOf(MARK[id] as string));
    const sorted = (at: number[]) => [...at].sort((a, b) => a - b);
    await useBox([]);
    const full = renderScreen(
      <TodayScreen />,
      today({ dueToday: [row({ contractId: "c2", overdueKop: 0, overdueDays: 0 })] }),
    );
    await screen.findByText("Просрочка 9 дней");
    const at = markers(full.container.textContent ?? "", ["hero", "overdue", "due-today"]);
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(sorted(at)).toEqual(at);
    full.unmount();

    const empty = renderScreen(<TodayScreen />, today({ overdue: [] }));
    await screen.findByText(t.business.today.emptyTitle);
    const none = markers(empty.container.textContent ?? "", ["hero", "empty"]);
    expect(none.every((i) => i >= 0)).toBe(true);
    expect(sorted(none)).toEqual(none);
  });
});

describe("Карточка покупателя", () => {
  it("не показывает данные сотруднику без доступа к покупателям", async () => {
    const { default: ClientRoute } = await import("../app/clients/[id]");
    params = { id: "person-1" };
    denied.add("clients.view");
    renderScreen(<ClientRoute />, today());

    expect(screen.getByTestId("redirect").textContent).toBe("/more");
  });
});

describe("Отчёты магазина", () => {
  it("месяц без поступлений и возврат к текущему", async () => {
    const { default: Reports } = await import("../app/reports");
    renderScreen(<Reports />, today());
    await screen.findByText("Первые взносы");
    fireEvent.click(screen.getByLabelText("Предыдущий месяц"));
    expect(screen.getByText("Ноябрь 2026")).toBeTruthy();
    expect(screen.queryByText("Первые взносы")).toBeNull();
    fireEvent.click(screen.getByLabelText("Следующий месяц"));
    fireEvent.click(screen.getByText("Прогноз поступлений"));
    expect(router.push).toHaveBeenCalledWith("/forecast");
  });
  it("открывает период через границу года и показывает пустой месяц", async () => {
    const { default: Forecast } = await import("../app/forecast");
    renderScreen(<Forecast />, today());
    fireEvent.click(await screen.findByLabelText(/29 декабря.*4 января/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/forecast-period",
      params: { from: "2026-12-29", to: "2027-01-04" },
    });
    fireEvent.click(screen.getByText("По месяцам"));
    expect(screen.getByText("Нет платежей по графику")).toBeTruthy();
  });
  it("из платежей за период переходит в договор", async () => {
    const { default: Period } = await import("../app/forecast-period");
    params = { from: "2026-12-29", to: "2027-01-04" };
    renderScreen(<Period />, today());
    fireEvent.click(await screen.findByText("Мадина А."));
    expect(router.push).toHaveBeenCalledWith("/contract/c2");
  });
  it("закрывает кассиру прямые ссылки", async () => {
    me.org.role = "cashier";
    for (const Page of [
      (await import("../app/reports")).default,
      (await import("../app/forecast")).default,
      (await import("../app/forecast-period")).default,
    ]) {
      const view = renderScreen(<Page />, today());
      expect(screen.getByTestId("redirect").textContent).toBe("/");
      view.unmount();
    }
  });
});

describe("Лента кассы", () => {
  it("группирует поступления по деловому времени и учитывает отмену один раз", async () => {
    const { default: CashDay } = await import("../app/cash-day");
    await useBox([]);
    renderScreen(<CashDay />, today());
    await screen.findByText("Лента платежей");
    expect(screen.getByText("Отмена платежа")).toBeTruthy();
    expect(screen.getByText("Отменён")).toBeTruthy();
    expect(screen.getByText("День").compareDocumentPosition(screen.getByText("Утро")) & 4).toBe(4);
    expect(screen.getByText(formatRub(3850000n), { normalizer: (v) => v })).toBeTruthy();
    expect(screen.getAllByText(formatRub(1450000n), { normalizer: (v) => v })).toHaveLength(2);
    fireEvent.click(screen.getByText("Телевизор"));
    expect(router.push).toHaveBeenCalledWith("/contract/c2");
  });
});
describe("переход в кассу после оплаты", () => {
  it.each([true, false])("доступ к кассе %s, одна отправка", async (allowed) => {
    if (!allowed) denied.add("cash.view");
    const send = vi.fn(async () => ({
      type: "ok" as const,
      paymentId: "p2",
      replay: false,
      similar: false,
    }));
    const box = createOutbox({ storage: memoryStorage([]), send, newKey: () => "k-result" });
    await box.ready();
    boxRef.current = box;
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    const pay = await screen.findByRole("button", { name: A.submit(formatRub(500_000n)) });
    fireEvent.click(pay);
    fireEvent.click(pay);
    await screen.findByText(A.doneHeading);
    expect(send).toHaveBeenCalledTimes(1);
    if (allowed) {
      fireEvent.click(screen.getByText("Открыть кассу"));
      expect(router.replace).toHaveBeenCalledWith("/cash-day");
    } else expect(screen.queryByText("Открыть кассу")).toBeNull();
  });
});

it("показывает фактический первый взнос в графике и истории", async () => {
  await useBox([]);
  params = { id: "c1" };
  contractCard.payments.push({
    id: "dp",
    amountKop: 1000000,
    paidOn: "2026-08-05",
    method: "cash",
    status: "confirmed",
    kind: "down_payment",
  });
  try {
    renderScreen(<ContractRoute />, today());
    await screen.findByText("Холодильник Indesit");
    expect(document.body.textContent).toContain(formatRub(1000000n));
    fireEvent.click(screen.getByRole("tab", { name: "История" }));
    expect(document.body.textContent).toContain("Первый взнос");
    expect(document.body.textContent).toContain(formatRub(1000000n));
  } finally {
    contractCard.payments.pop();
  }
});

describe("Каталог магазина", () => {
  it("отличает отклонённое объявление от опубликованного и защищает просмотр", async () => {
    const { default: Products } = await import("../app/products");
    denied.add("products.edit");
    renderScreen(<Products />, today());
    await screen.findByText("Телевизор LG");
    fireEvent.click(screen.getByText("Вне витрины"));
    expect(screen.queryByText("Телевизор LG")).toBeNull();
    fireEvent.click(screen.getByText("Чайник"));
    expect(screen.getByText("Уточните название")).toBeTruthy();
    expect(screen.queryByText("Сохранить")).toBeNull();
  });
  it("изменяет цену в копейках с сохранением статуса и артикула", async () => {
    const api = await import("@rasrochka/api-client");
    const { default: Products } = await import("../app/products");
    renderScreen(<Products />, today());
    fireEvent.click(await screen.findByText("Телевизор LG"));
    fireEvent.change(screen.getByLabelText("Цена, ₽"), { target: { value: "45999,50" } });
    fireEvent.click(screen.getByText("Сохранить"));
    await waitFor(() =>
      expect(api.updateProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: "pr1" },
          body: expect.objectContaining({ sku: "ЭН-0301", status: "active", priceKop: 4599950 }),
        }),
      ),
    );
  });
});
