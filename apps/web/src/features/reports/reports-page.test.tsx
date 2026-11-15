// Отчёт магазина: «Собрали по графику» — сроки с 1-го по вчера, «Пришло» — платежи
// и взносы отдельно (разбор «Сейфа» 5а, FINANCE.md §4.4).
import * as api from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Reports } from "@/api/adapter";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const R = t.reports;
const SLOW = { timeout: 5000 };
const rub = (kop: number) => formatRub(BigInt(kop));
const flat = (x: string | null | undefined) => (x ?? "").replace(/\s+/g, " ");

const reports: Reports = {
  date: "2026-11-15",
  portfolio: {
    activeContracts: 4,
    clients: 3,
    remainingKop: 64_526_000,
    overdueKop: 4_340_000,
    overdueContracts: 2,
    completedContracts: 0,
  },
  // Весь ноябрь по графику — 104 700 ₽: в столбиках, но не в «Собрали по графику».
  months: [
    {
      month: "2026-11",
      collectedKop: 2_669_000,
      scheduledKop: 10_470_000,
      scheduledPaidKop: 2_370_000,
      newContracts: 1,
      newKop: 1_200_000,
    },
  ],
  monthToDate: {
    scheduledKop: 2_860_000,
    paidKop: 720_000,
    paymentsKop: 2_370_000,
    downPaymentsKop: 299_000,
  },
  onTime: { days: 90, due: 10, onTime: 7, late: 1, unpaid: 2 },
  staff: [],
  aging: [],
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  vi.mocked(api.getReports).mockReturnValue(sdkOk(reports));
});

describe("отчёт: месяц", () => {
  it("«Собрали по графику 7 200 из 28 600 по вчера» и «Пришло» = платежи + взносы", async () => {
    renderApp("/reports");
    const label = await screen.findByText(R.month, {}, SLOW);
    const tile = label.closest("[data-tile]") as HTMLElement;
    expect(tile).not.toBeNull();
    const text = flat(tile.textContent);
    // HeroAmount: цифры и знак рубля — отдельными узлами.
    expect(text).toMatch(/7 200 ?₽/);
    expect(text).toContain(flat(R.monthSub(rub(2_860_000))));
    expect(text).toContain(flat(R.monthCame(rub(2_669_000), rub(2_370_000), rub(299_000))));
    // План всего месяца в плитку не попадает.
    expect(text).not.toContain(flat(rub(10_470_000)));
  });

  it("1-е число — по графику ещё ничего, без «0 из 0»", async () => {
    vi.mocked(api.getReports).mockReturnValue(
      sdkOk({
        ...reports,
        monthToDate: { scheduledKop: 0, paidKop: 0, paymentsKop: 0, downPaymentsKop: 299_000 },
      }),
    );
    renderApp("/reports");
    const tile = (await screen.findByText(R.month, {}, SLOW)).closest("[data-tile]") as HTMLElement;
    expect(flat(tile.textContent)).toContain(flat(R.monthNoPlan));
  });
});
