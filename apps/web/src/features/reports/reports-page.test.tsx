// Отчёт магазина (этап 8 «Сейфа», FINANCE.md §4.4, макет ux2/smes/6-report):
// «Собрали по графику» — сроки с 1-го по вчера, с людьми; «Пришло» — платежи и
// взносы; просрочено по срокам с именами; ждём до конца месяца; должны магазину.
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

const S = t.reports.seyf;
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
    people: [
      {
        personId: "p1",
        firstName: "Петимат",
        lastName: "А",
        firstDue: "2026-11-03",
        dueKop: 500_000,
        paidKop: 500_000,
      },
      {
        personId: "p2",
        firstName: "Фатима",
        lastName: "Б",
        firstDue: "2026-11-05",
        dueKop: 440_000,
        paidKop: 220_000,
      },
      {
        personId: "p3",
        firstName: "Хадижат",
        lastName: "В",
        firstDue: "2026-11-01",
        dueKop: 420_000,
        paidKop: 0,
      },
    ],
    closedContracts: 0,
    newFinancedKop: 1_200_000,
  },
  restOfMonth: {
    until: "2026-11-30",
    waitKop: 5_960_000,
    fromLateKop: 1_600_000,
    fromLatePeople: 1,
  },
  overduePeople: [
    { personId: "p4", firstName: "Зарема", lastName: "Г", overdueKop: 1_500_000, overdueDays: 40 },
    { personId: "p5", firstName: "Магомед", lastName: "Д", overdueKop: 1_600_000, overdueDays: 20 },
    { personId: "p3", firstName: "Хадижат", lastName: "В", overdueKop: 420_000, overdueDays: 14 },
    { personId: "p6", firstName: "Беслан", lastName: "Е", overdueKop: 600_000, overdueDays: 10 },
  ],
  onTime: { days: 90, due: 10, onTime: 7, late: 1, unpaid: 2 },
  staff: [],
  aging: [],
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  vi.mocked(api.getReports).mockReturnValue(sdkOk(reports));
});

const section = (title: string | RegExp) =>
  screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;

describe("отчёт: месяц", () => {
  it("«Собрали по графику 7 200 из 28 600 · 25 %» с людьми: не оплатившие сверху", async () => {
    renderApp("/reports");
    await screen.findByRole("heading", { name: S.collected }, SLOW);
    const box = section(S.collected);
    const text = flat(box.textContent);
    // HeroAmount: цифры и знак рубля — отдельными узлами.
    expect(text).toMatch(/7 200 ?₽/);
    expect(text).toContain(flat(S.collectedOf(rub(2_860_000), 25)));
    // План всего месяца сюда не попадает.
    expect(text).not.toContain(flat(rub(10_470_000)));
    const rows = box.querySelectorAll("li");
    expect(flat(rows[0]?.textContent)).toContain("Хадижат");
    expect(flat(rows[0]?.textContent)).toContain(S.unpaid);
    expect(flat(rows[1]?.textContent)).toContain(flat(S.partly(rub(220_000))));
    expect(flat(rows[2]?.textContent)).toContain(S.paid);
  });

  it("пришло, просрочено по срокам с именами, ждём до 30 ноября, должны магазину", async () => {
    renderApp("/reports");
    await screen.findByRole("heading", { name: S.came("ноябре") }, SLOW);
    expect(flat(section(S.came("ноябре")).textContent)).toContain(
      flat(S.cameSplit(rub(2_370_000), rub(299_000))),
    );
    const late = flat(section(S.late).textContent);
    expect(late).toMatch(/41 200 ?₽/);
    expect(late).toContain("Хадижат, Беслан");
    expect(late).toContain("Магомед");
    expect(late).toContain("Зарема");
    const wait = flat(section(S.wait("30 ноября")).textContent);
    expect(wait).toContain(flat(S.waitLate(rub(1_600_000), 1)));
    const owed = flat(section(S.owed).textContent);
    expect(owed).toContain(flat(S.owedText(4, 3)));
    expect(owed).toContain(S.issuedValue(1));
  });

  it("1-е число — по графику ещё ничего, без «0 из 0»", async () => {
    vi.mocked(api.getReports).mockReturnValue(
      sdkOk({
        ...reports,
        monthToDate: {
          ...reports.monthToDate,
          scheduledKop: 0,
          paidKop: 0,
          paymentsKop: 0,
          people: [],
        },
      }),
    );
    renderApp("/reports");
    await screen.findByRole("heading", { name: S.collected }, SLOW);
    expect(flat(section(S.collected).textContent)).toContain(flat(S.noPlan));
  });
});
