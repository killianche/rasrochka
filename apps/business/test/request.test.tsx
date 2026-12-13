// Заявка в приложении магазина (D-131): касание push ведёт на /request/:id —
// только для push «Новая заявка» с правильным id; экран показывает товар,
// кто, телефон, срок и взнос, и меняет статус по REQUEST_STATUS_NEXT; без
// права разбирать заявки — без кнопок; push из другого своего магазина —
// сначала переключение магазина.
import { businessHref } from "@rasrochka/rules";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const ID = "33333333-3333-4333-8333-333333333333";

const request = vi.hoisted(() => ({
  id: "33333333-3333-4333-8333-333333333333",
  productId: "p1",
  title: "Диван «Мадрид»",
  priceKop: 4_599_000,
  phone: "+79281234567",
  termMonths: 6,
  downKind: "none",
  downKop: null,
  comment: "Позвоните после обеда",
  createdAt: "2026-11-14T09:30:00.000Z",
  cancelledAt: null,
  cancelReason: null,
  status: "new",
  statusAt: null,
  declineReason: null,
  buyerName: null,
  clientPersonId: null,
}));

const me = {
  user: { id: "u1", phone: "" },
  org: { id: "11111111-1111-4111-8111-111111111111", role: "owner" },
  orgs: [
    { id: "11111111-1111-4111-8111-111111111111", name: "Мебель Магас", role: "owner" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Электроника Назрань", role: "cashier" },
  ],
};

const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn() };
let params: Record<string, string> = {};
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));

const api = vi.hoisted(() => ({
  getOrgProductRequest: vi.fn(),
  setOrgProductRequestStatus: vi.fn(),
}));
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getOrgProductRequest: api.getOrgProductRequest,
  setOrgProductRequestStatus: api.setOrgProductRequestStatus,
}));

const denied = vi.hoisted(() => new Set<string>());
vi.mock("@/gate", () => ({
  BusinessGate: ({ children }: { children: ReactNode }) => children,
  useMe: () => me,
  useCan: (action: string) => !denied.has(action),
}));

const chooseStore = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  chooseStore,
}));

import RequestRoute from "../app/request/[id]";
import { pushHref } from "../src/push-href";

const R = t.requests.cabinet;

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <ThemeProvider initialReduceMotion>
        <QueryClientProvider client={client}>
          <RequestRoute />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  params = { id: ID };
  denied.clear();
  vi.clearAllMocks();
  api.getOrgProductRequest.mockResolvedValue({ data: request, response: { ok: true } });
  api.setOrgProductRequestStatus.mockImplementation(
    async ({ body }: { body: { status: string } }) => ({
      data: { ...request, status: body.status },
      response: { ok: true },
    }),
  );
});

describe("касание push", () => {
  it("«Новая заявка» — на экран заявки своего магазина", () => {
    expect(pushHref({ type: "application.new", requestId: ID, orgId: ORG })).toBe(
      `${businessHref("request", { id: ID })}?org=${ORG}`,
    );
    expect(pushHref({ type: "application.new", requestId: ID })).toBe(
      businessHref("request", { id: ID }),
    );
  });

  it("утренняя сводка — на «Сегодня»", () => {
    expect(pushHref({ type: "digest.daily", orgId: ORG })).toBe(businessHref("today"));
  });

  it("чужие данные push никуда не ведут", () => {
    expect(pushHref(null)).toBeNull();
    expect(pushHref({ type: "other", requestId: ID })).toBeNull();
    expect(pushHref({ type: "application.new", requestId: "../contract/1" })).toBeNull();
    expect(pushHref({ type: "application.new", requestId: ID, orgId: "x?y" })).toBe(
      businessHref("request", { id: ID }),
    );
  });
});

describe("экран заявки", () => {
  it("товар, кто, телефон, срок и взнос, комментарий; «Связались» меняет статус", async () => {
    renderScreen();
    expect(await screen.findByText("Диван «Мадрид»")).toBeTruthy();
    expect(screen.getByText("Цена в объявлении")).toBeTruthy();
    const who = `${R.noName} · ${formatPhoneE164("+79281234567")}`;
    expect(screen.getByText(who, { normalizer: (v) => v })).toBeTruthy();
    expect(screen.getByText("6 мес · без взноса")).toBeTruthy();
    expect(screen.getByText("«Позвоните после обеда»")).toBeTruthy();
    expect(api.getOrgProductRequest).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: ID } }),
    );
    fireEvent.click(screen.getByText(R.to.contacted));
    await waitFor(() =>
      expect(api.setOrgProductRequestStatus).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: ID }, body: { status: "contacted", reason: null } }),
      ),
    );
    // Дальше — «Оформили» главной кнопкой.
    expect(await screen.findByText(R.to.converted)).toBeTruthy();
  });

  it("открывает звонок и WhatsApp с номером заявки без изменения статуса", async () => {
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    try {
      renderScreen();
      await screen.findByText("Диван «Мадрид»");
      const phone = formatPhoneE164(request.phone);
      fireEvent.click(screen.getByLabelText(R.call(phone)));
      fireEvent.click(screen.getByLabelText(R.whatsappLabel(phone)));
      expect(open.mock.calls.map(([url]) => url)).toEqual([
        "tel:+79281234567",
        "https://wa.me/79281234567",
      ]);
      expect(api.setOrgProductRequestStatus).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
    }
  });

  it("без права разбирать заявки — без кнопок статуса", async () => {
    denied.add("requests.handle");
    renderScreen();
    expect(await screen.findByText("Диван «Мадрид»")).toBeTruthy();
    expect(screen.queryByText(R.to.contacted)).toBeNull();
    expect(screen.queryByText(R.to.declined)).toBeNull();
  });

  it("push из другого своего магазина — сначала переключение", async () => {
    params = { id: ID, org: OTHER };
    renderScreen();
    expect(await screen.findByText(t.requests.app.switching)).toBeTruthy();
    expect(chooseStore).toHaveBeenCalledWith(expect.anything(), OTHER);
    expect(api.getOrgProductRequest).not.toHaveBeenCalled();
  });

  it("магазин не переключился (нет сети) — ошибка и «Повторить», а не вечная загрузка", async () => {
    params = { id: ID, org: OTHER };
    chooseStore.mockRejectedValueOnce(new Error("offline"));
    renderScreen();
    expect(await screen.findByText(t.requests.app.switchError)).toBeTruthy();
    fireEvent.click(screen.getByText(t.common.retry));
    await waitFor(() => expect(chooseStore).toHaveBeenCalledTimes(2));
  });
});
