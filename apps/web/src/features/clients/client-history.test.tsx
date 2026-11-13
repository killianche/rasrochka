// «История платежей» в карточке клиента (E2.1, D-116): одна кнопка «Запросить
// историю» → код клиента → сводка: нагрузка крупно, факты, водяной знак;
// кассир блока не видит; на проверке — только пояснение.
import * as api from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
/** Неразрывные пробелы в суммах — обычными: сравниваем смысл, а не байты. */
const norm = (s: string) => s.replace(/\s/g, " ");
const PERSON = "0190a000-0000-7000-8000-0000000000d3";
const H = t.history;
const CARD = {
  id: PERSON,
  lastName: "Котиев",
  firstName: "Ислам",
  middleName: null,
  phone: "+79380000101",
  passportMasked: "•••• ••0101",
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: null,
  address: null,
  note: null,
  createdHere: true,
  history: [],
  debt: { remainingKop: 0, overdueKop: 0, overdueDays: 0, activeContracts: 0, next: null },
};
const STATE = {
  status: "none",
  requestId: null,
  method: null,
  expiresAt: null,
  validUntil: null,
  byContract: false,
  hasApp: false,
  phoneAllowed: true,
  leftToday: 30,
};
const SUMMARY = {
  closed: 3,
  closedKop: 18_600_000,
  active: 2,
  monthlyLoadKop: 1_420_000,
  fresh: 1,
  overdueNow: true,
  seriousLate: false,
  ratingTier: "good" as const,
  reviews: { count: 0, average: null, tags: [], debtPaid: 0 },
  malicious: 0,
  maliciousRepaid: 0,
  watermark: { store: "Мебель Магас", staff: "Магомед Цороев", at: "2026-11-13T07:42:00.000Z" },
  viewUntil: "2026-11-14T07:42:00.000Z",
  consentUntil: "2026-12-13T07:42:00.000Z",
  byContract: false,
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
});

async function open(role: "owner" | "cashier", status: "active" | "pending" = "active") {
  vi.mocked(api.getMe).mockReturnValue(
    sdkOk(meResponse({ role, orgs: [{ id: SHOP_ID, name: "Мебель Магас", role, status }] })),
  );
  const view = renderApp(`/clients/${PERSON}`);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Котиев Ислам" }, SLOW),
  ).toBeInTheDocument();
  return view;
}

describe("история платежей в карточке клиента", () => {
  it("нет приложения, номер подтвердил клиент: «Запросить историю» → код → «Показать историю» → сводка", async () => {
    vi.mocked(api.requestClientHistory).mockReturnValue(
      sdkOk(
        {
          state: { ...STATE, status: "pending", method: "phone" },
          check: {
            method: "code",
            otpId: "0190a000-0000-7000-8000-0000000000f1",
            expiresInSec: 300,
            clientPhoneMasked: "+7 ••• ••• ••-01",
            devCode: "123456",
          },
        },
        201,
      ),
    );
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk(STATE));
    vi.mocked(api.verifyClientHistory).mockReturnValue(
      sdkOk({ ...STATE, status: "approved", method: "phone", validUntil: SUMMARY.consentUntil }),
    );
    vi.mocked(api.getClientHistorySummary).mockReturnValue(sdkOk(SUMMARY));
    const { user } = await open("owner");
    await user.click(await screen.findByRole("button", { name: H.request }, SLOW));
    expect(vi.mocked(api.requestClientHistory).mock.calls[0]?.[0]).toMatchObject({
      path: { personId: PERSON },
      body: { method: "phone" },
    });
    await user.type(await screen.findByLabelText(H.codeLabel), "123456");
    await user.click(screen.getByRole("button", { name: H.codeSubmit }));
    // Сводка открывается только по нажатию: каждый просмотр видит клиент (D-047).
    const show = await screen.findByRole("button", { name: H.open }, SLOW);
    expect(api.getClientHistorySummary).not.toHaveBeenCalled();
    await user.click(show);
    const summary = await screen.findByTestId("history-summary", {}, SLOW);
    const text = norm(summary.textContent ?? "");
    expect(text).toContain(norm(formatRub(1_420_000n)));
    expect(text).toContain(norm(H.facts.closedValue(3, formatRub(18_600_000n))));
    expect(text).toContain(`${H.facts.overdue}${H.facts.yes}`);
    // Рейтинг (E2.2): только уровень, без баллов.
    expect(text).toContain(`${t.rating.summaryLabel}${t.rating.tiers.good}`);
    expect(text).toContain("Запросил: Мебель Магас, Магомед Цороев");
  });

  it("есть приложение: запрос уходит туда, ждём ответа; по телефону — нельзя", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk({ ...STATE, hasApp: true }));
    vi.mocked(api.requestClientHistory).mockReturnValue(
      sdkOk(
        {
          state: {
            ...STATE,
            hasApp: true,
            status: "pending",
            method: "app",
            expiresAt: "2026-11-14T07:42:00.000Z",
          },
          check: null,
        },
        201,
      ),
    );
    const { user } = await open("owner");
    await user.click(await screen.findByRole("button", { name: H.request }, SLOW));
    expect(vi.mocked(api.requestClientHistory).mock.calls[0]?.[0]).toMatchObject({
      body: { method: "app" },
    });
    expect(await screen.findByText(H.waitApp)).toBeInTheDocument();
    // С приложением — только там: по телефону нельзя (ревью безопасности E2.1).
    expect(screen.queryByRole("button", { name: /телефон/ })).toBeNull();
  });

  it("нет приложения и номера от самого клиента — кнопки нет, понятно, что делать", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk({ ...STATE, phoneAllowed: false }));
    await open("owner");
    expect(await screen.findByText(H.noWay, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.request })).toBeNull();
  });

  it("согласие есть — сводка не грузится сама, только по «Показать историю»", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(
      sdkOk({ ...STATE, status: "approved", validUntil: SUMMARY.consentUntil }),
    );
    vi.mocked(api.getClientHistorySummary).mockReturnValue(sdkOk(SUMMARY));
    const { user } = await open("owner");
    const show = await screen.findByRole("button", { name: H.open }, SLOW);
    expect(screen.getByText(H.openHint)).toBeInTheDocument();
    expect(api.getClientHistorySummary).not.toHaveBeenCalled();
    await user.click(show);
    expect(await screen.findByTestId("history-summary", {}, SLOW)).toBeInTheDocument();
    expect(api.getClientHistorySummary).toHaveBeenCalledTimes(1);
  });

  it("кассир блока не видит", async () => {
    await open("cashier");
    expect(screen.queryByRole("heading", { name: H.title })).toBeNull();
  });

  it("магазин на проверке — без кнопки", async () => {
    await open("owner", "pending");
    expect(await screen.findByText(H.onlyActive, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.request })).toBeNull();
  });
});
