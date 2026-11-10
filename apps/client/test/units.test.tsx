// Хранилище токенов, строки графика, подтверждение личности (D-079).

import { createMemoryStore } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { describe, expect, it, vi } from "vitest";
import { scheduleItems } from "@/ui/schedule";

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

describe("строки графика", () => {
  it("оплаченные, ближайший, просрочка, частичная, будущие — из статусов базы", () => {
    const items = scheduleItems({
      schedule: [
        {
          seq: 1,
          dueDate: "2026-10-05",
          amountKop: 100,
          paidKop: 100,
          waivedKop: 0,
          status: "paid",
        },
        {
          seq: 2,
          dueDate: "2026-11-01",
          amountKop: 100,
          paidKop: 30,
          waivedKop: 0,
          status: "overdue",
        },
        {
          seq: 3,
          dueDate: "2026-12-05",
          amountKop: 100,
          paidKop: 0,
          waivedKop: 0,
          status: "upcoming",
        },
      ],
    } as never);
    expect(items.map((i) => i.status)).toEqual(["paid", "overdue", "future"]);
    expect(items[1]?.paidKop).toBe(30n);
  });

  it("списанное магазином не входит в сумму строки и видно отдельно", () => {
    const items = scheduleItems({
      schedule: [
        {
          seq: 1,
          dueDate: "2026-12-05",
          amountKop: 893_000,
          paidKop: 0,
          waivedKop: 200_000,
          status: "upcoming",
        },
      ],
    } as never);
    expect(items[0]?.amountKop).toBe(693_000n);
    expect(items[0]?.waivedKop).toBe(200_000n);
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
