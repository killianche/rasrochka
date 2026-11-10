// Экраны приложения магазина у прилавка: react-native-web в jsdom, как у
// приложения покупателя (apps/client/test/screens.test.tsx). Вход, магазин и
// часы подменены; очередь отправки — настоящая (@rasrochka/offline) в памяти.
//
// E2.4 «защита на одном телефоне» (вариант А): по договору уже ждёт отправки
// платёж — «Принять» показывает спокойную строку, остаток за вычетом ждущего и
// просит одно подтверждение. «Сегодня»: просрочка — короткой пилюлей справа.
import { formatRub } from "@rasrochka/core";
import {
  createOutbox,
  type DeviceRow,
  type DeviceToday,
  memoryStorage,
  type Outbox,
  type OutboxEntry,
} from "@rasrochka/offline";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { useSyncExternalStore } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "o1";
const me = {
  user: { id: "u1", phone: "" },
  org: { id: ORG, role: "owner" },
  orgs: [{ id: ORG, name: "Электроника Назрань", role: "owner" }],
};

const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn() };
let params: Record<string, string> = {};
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));

// Сервер не отвечает: экраны показывают то, что уже лежит в кэше react-query.
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getToday: vi.fn(() => new Promise(() => {})),
  listContracts: vi.fn(() => new Promise(() => {})),
  acceptPayment: vi.fn(() => new Promise(() => {})),
}));

vi.mock("@/gate", () => ({
  BusinessGate: ({ children }: { children: ReactNode }) => children,
  useMe: () => me,
  useCan: () => true,
}));

vi.mock("@/device", () => ({
  clock: { subscribe: () => () => {}, skewMs: () => 0 },
  getDeviceId: async () => "d1",
}));

const boxRef = vi.hoisted(() => ({ current: null as Outbox | null }));
vi.mock("@/outbox", () => ({
  useOutbox: () => {
    const box = boxRef.current as Outbox;
    const entries = useSyncExternalStore(box.subscribe, box.list, box.list);
    return { box, entries };
  },
}));

vi.mock("@/saved", () => ({ useSeedFromDevice: () => {} }));

import TodayScreen from "../app/(tabs)/index";
import AcceptRoute from "../app/accept/[id]";

/** Свойство, которое экран передал в Text React Native (react-native-web не переносит его в DOM). */
function propOf(node: Element, name: string): unknown {
  type Fiber = { memoizedProps?: Record<string, unknown>; return?: Fiber | null };
  const key = Object.keys(node).find((k) => k.startsWith("__reactFiber$"));
  let fiber = key ? ((node as unknown as Record<string, Fiber>)[key] ?? null) : null;
  while (fiber) {
    if (fiber.memoizedProps && name in fiber.memoizedProps) return fiber.memoizedProps[name];
    fiber = fiber.return ?? null;
  }
  return undefined;
}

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
  vi.clearAllMocks();
});

describe("«Принять»: защита на одном телефоне (E2.4, вариант А)", () => {
  it("без ждущего — ни строки, остаток из кэша", async () => {
    await useBox([]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.queryByTestId("biz-accept-pending")).toBeNull();
    expect(
      screen.getByText(
        exact([row().number, A.next(rub(710_000)), A.left(rub(3_536_800))].join(" · ")),
      ),
    ).toBeTruthy();
  });

  it("платёж по договору ждёт отправки — строка, остаток меньше, одно подтверждение", async () => {
    const box = await useBox([queued("c1", 710_000), queued("c2", 500_000)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());

    expect(screen.getByTestId("biz-accept-pending").textContent).toBe(B.pendingHere(rub(710_000)));
    // 35 368 − 7 100 = 28 268 ₽; ждущее другого договора не вычитается.
    expect(
      screen.getByText(
        exact([row().number, A.next(rub(710_000)), A.left(rub(2_826_800))].join(" · ")),
      ),
    ).toBeTruthy();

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
    expect(
      screen.getByText(exact([row().number, A.next(rub(710_000)), A.left(rub(0))].join(" · "))),
    ).toBeTruthy();
  });

  it("отправлен после кэша (кэш не перезапросился) — строка «отправлено», остаток меньше, подтверждение", async () => {
    const box = await useBox([sent("c1", 500_000, 3)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-sent").textContent).toBe(B.sentHere(rub(500_000)));
    expect(
      screen.getByText(
        exact([row().number, A.next(rub(710_000)), A.left(rub(3_036_800))].join(" · ")),
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: A.submit(rub(710_000)) }));
    expect(box.list()).toHaveLength(1);
    expect(screen.getByRole("button", { name: B.pendingConfirm(rub(710_000)) })).toBeTruthy();
  });

  it("отправлен до кэша — кэш его учёл: остаток прежний, строка и подтверждение есть", async () => {
    await useBox([sent("c1", 500_000, -3)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-sent").textContent).toBe(B.sentHere(rub(500_000)));
    expect(
      screen.getByText(
        exact([row().number, A.next(rub(710_000)), A.left(rub(3_536_800))].join(" · ")),
      ),
    ).toBeTruthy();
  });

  it("ждёт, но принят до кэша (ответ мог потеряться) — остаток не занижается, строка и подтверждение есть", async () => {
    await useBox([queued("c1", 3_536_800, -10)]);
    params = { id: "c1" };
    renderScreen(<AcceptRoute />, today());
    expect(screen.getByTestId("biz-accept-pending").textContent).toBe(
      B.pendingHere(rub(3_536_800)),
    );
    expect(
      screen.getByText(
        exact([row().number, A.next(rub(710_000)), A.left(rub(3_536_800))].join(" · ")),
      ),
    ).toBeTruthy();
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

describe("«Сегодня»: строка очереди", () => {
  it("просрочка — короткой пилюлей «9 дн.» справа, читалке — «Просрочка · 9 дней»", async () => {
    await useBox([]);
    renderScreen(<TodayScreen />, today());
    const pill = await screen.findByTestId("status-overdue");
    expect(pill.textContent).toBe(t.today.overdueShort(9));
    expect(pill.getAttribute("aria-label")).toBe(t.today.overduePill(9));
  });

  it("метка клиента — в одну строку на обычном шрифте, строка — в две линии", async () => {
    await useBox([]);
    renderScreen(
      <TodayScreen />,
      today({
        overdue: [row({ client: { ...row().client, mark: { letter: "V", stop: false } } })],
      }),
    );
    const mark = await screen.findByText(t.clientMark.short.V);
    expect(propOf(mark, "numberOfLines")).toBe(1);
  });

  it("платёж ждёт отправки — вместо пилюли «ждёт отправки»", async () => {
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
