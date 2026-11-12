// Хранилище токенов, строки графика, подтверждение личности (D-079).

import { createMemoryStore } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { describe, expect, it, vi } from "vitest";
import { monthlyKop, paymentSegments, scheduleLines } from "@/ui/schedule";

vi.mock("expo-router", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));
const sdk = vi.hoisted(() => ({ getIdentity: vi.fn(), verifyIdentity: vi.fn() }));
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...sdk,
}));
vi.mock("@/auth", () => ({ useSignedIn: () => true }));

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response("{}", { status: 200 }) });

describe("хранилище токенов", () => {
  it("refresh читается при запуске и пишется в хранилище платформы; выход — стирает", async () => {
    const saved: (string | null)[] = [];
    const store = createMemoryStore({
      load: async () => "r0",
      save: async (v) => {
        saved.push(v);
      },
    });
    expect(store.hasSession()).toBe(false);
    await store.hydrate();
    expect(store.refreshToken()).toBe("r0");
    store.signIn({ accessToken: "a1", refreshToken: "r1" });
    expect(store.accessToken()).toBe("a1");
    store.signOut();
    expect(store.hasSession()).toBe(false);
    expect(saved).toEqual(["r1", null]);
  });
});

describe("строки графика (11.11.2026)", () => {
  const row = (r: object) => ({
    amountKop: 100,
    paidKop: 0,
    waivedKop: 0,
    status: "upcoming",
    lateDays: null,
    ...r,
  });

  it("оплачен, просрочка с днями из базы, частичная, сегодня, скоро, позже", () => {
    const lines = scheduleLines(
      {
        schedule: [
          row({ seq: 1, dueDate: "2026-10-05", paidKop: 100, status: "paid", lateDays: 2 }),
          row({ seq: 2, dueDate: "2026-11-01", paidKop: 30, status: "overdue" }),
          row({ seq: 3, dueDate: "2026-11-11", status: "due" }),
          row({ seq: 4, dueDate: "2026-11-13" }),
          row({ seq: 5, dueDate: "2026-12-05" }),
        ],
      } as never,
      "2026-11-11",
    );
    expect(lines.map((l) => (l.due === "paid" ? "paid" : l.due.kind))).toEqual([
      "paid",
      "overdue",
      "today",
      "soon",
      "later",
    ]);
    expect(lines[1]?.due).toEqual({ kind: "overdue", days: 10 });
    expect(lines[0]?.title).toBe(t.buyer.feed.installment(1, 5));
    expect(lines[0]?.subtitle).toBe(t.native.schedule.paidLate(2));
    expect(lines[1]?.subtitle?.replace(/\s/g, " ")).toBe("Оплачено 0,30 ₽ из 1 ₽");
  });

  it("списанное магазином не входит в сумму строки и видно отдельно", () => {
    const [line] = scheduleLines(
      {
        schedule: [row({ seq: 1, dueDate: "2026-12-05", amountKop: 893_000, waivedKop: 200_000 })],
      } as never,
      "2026-11-11",
    );
    expect(line?.amountKop).toBe(693_000n);
    expect(line?.subtitle?.replace(/\s/g, " ")).toBe("списано 2 000 ₽");
  });
});

describe("платёж в месяц и части полосы (12.11.2026)", () => {
  it("в месяц — сумма, что чаще в графике: меньшая последняя строка не сбивает", () => {
    expect(
      monthlyKop([{ amountKop: 1_260_000 }, { amountKop: 1_260_000 }, { amountKop: 1_259_000 }]),
    ).toBe(1_260_000);
    expect(monthlyKop([{ amountKop: 700 }, { amountKop: 690 }])).toBe(700);
    expect(monthlyKop([])).toBeNull();
  });

  it("части: взнос первой, дальше строки — оплачено и списано", () => {
    const row = {
      seq: 1,
      dueDate: "2099-01-01",
      status: "upcoming",
      amountKop: 1000,
      paidKop: 300,
      waivedKop: 200,
    };
    expect(paymentSegments({ schedule: [row] } as never, 500)).toEqual([
      { paidKop: 500n, totalKop: 500n, down: true },
      { paidKop: 500n, totalKop: 1000n },
    ]);
    expect(paymentSegments({ schedule: [row] } as never, 0)).toHaveLength(1);
  });
});

describe("«Подтвердите, что это вы»", () => {
  it("маска имени, 4 цифры паспорта; не совпало — сколько попыток осталось", async () => {
    const { default: Identity } = await import("../app/identity");
    sdk.getIdentity.mockReturnValue(
      ok({
        verified: false,
        linked: false,
        found: true,
        maskedName: "М*** А***",
        check: "passport",
        attemptsLeft: 5,
      }),
    );
    sdk.verifyIdentity.mockReturnValue(ok({ ok: false, attemptsLeft: 4 }));
    render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}
      >
        <ThemeProvider initialReduceMotion>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <Identity />
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(await screen.findByText(t.buyer.identity.found("М*** А***"))).toBeTruthy();
    fireEvent.change(screen.getByLabelText(t.buyer.identity.passportLabel), {
      target: { value: "1234" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: t.buyer.identity.submit }));
    });
    expect(sdk.verifyIdentity.mock.calls[0]?.[0].body).toEqual({ passportTail: "1234" });
    expect(await screen.findByText(t.buyer.identity.wrong(4))).toBeTruthy();
  });
});
