// «История платежей» в карточке клиента (E2.1, D-116, D-119): паспорт ввёл
// этот магазин → клиент подтверждает в приложении → «Показать историю» →
// сводка: нагрузка крупно, факты, водяной знак. Паспорт не вводили — истории
// нет; «не давал» — понятно сказано; кассир блока не видит; на проверке —
// только пояснение.
import * as api from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import { formatDate, t } from "@rasrochka/texts";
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
  status: "pending",
  requestId: "0190a000-0000-7000-8000-0000000000f1",
  expiresAt: "2026-12-13T07:42:00.000Z",
  approvedAt: null,
  hasApp: true,
  passportEntered: true,
  canAsk: false,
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
  watermark: { store: "Мебель Магас", staff: "Магомед Цороев", at: "2026-11-13T07:42:00.000Z" },
  viewUntil: "2026-11-14T07:42:00.000Z",
  consentSince: "2026-11-13T07:40:00.000Z",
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

describe("история платежей в карточке покупателя", () => {
  it("ввёл паспорт — ждём ответа в приложении; покупатель подтвердил → «Показать историю» → сводка", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk(STATE));
    vi.mocked(api.getClientHistorySummary).mockReturnValue(sdkOk(SUMMARY));
    const { user } = await open("owner");
    expect(await screen.findByText(H.waitApp, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.again })).toBeNull();
    vi.mocked(api.getClientHistoryState).mockReturnValue(
      sdkOk({ ...STATE, status: "approved", approvedAt: SUMMARY.consentSince }),
    );
    // Опрос: клиент ответил «Да, я дал».
    const show = await screen.findByRole("button", { name: H.open }, { timeout: 6000 });
    expect(api.getClientHistorySummary).not.toHaveBeenCalled();
    await user.click(show);
    const summary = await screen.findByTestId("history-summary", {}, SLOW);
    const text = norm(summary.textContent ?? "");
    expect(text).toContain(norm(formatRub(1_420_000n)));
    expect(text).toContain(norm(H.facts.closedValue(3, formatRub(18_600_000n))));
    expect(text).toContain(`${H.facts.overdue}${H.facts.yes}`);
    expect(text).toContain(`${t.rating.summaryLabel}${t.rating.tiers.good}`);
    expect(text).toContain("Запросил: Мебель Магас, Магомед Цороев");
    // Доступ бессрочный: срока нет, только когда клиент подтвердил.
    expect(text).toContain(norm(H.consentSince(formatDate(SUMMARY.consentSince))));
  }, 15_000);

  it("паспорт не вводили — истории нет, кнопки нет", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(
      sdkOk({ ...STATE, status: "none", requestId: null, passportEntered: false }),
    );
    await open("owner");
    expect(await screen.findByText(H.noPassport, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.again })).toBeNull();
  });

  it("покупатель ответил «не давал» — так и сказано, спросить снова нельзя", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk({ ...STATE, status: "denied" }));
    await open("owner");
    expect(await screen.findByText(H.denied, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.again })).toBeNull();
  });

  it("покупатель закрыл доступ — так и сказано, спросить снова нельзя", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk({ ...STATE, status: "revoked" }));
    await open("owner");
    expect(await screen.findByText(H.revoked, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.again })).toBeNull();
    expect(screen.queryByRole("button", { name: H.open })).toBeNull();
  });

  it("нет приложения — кабинет просит установить его", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(sdkOk({ ...STATE, hasApp: false }));
    await open("owner");
    expect(await screen.findByText(H.noApp, {}, SLOW)).toBeInTheDocument();
  });

  it("вопрос истёк — «Спросить снова»", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(
      sdkOk({ ...STATE, status: "expired", canAsk: true }),
    );
    vi.mocked(api.requestClientHistory).mockReturnValue(sdkOk({ state: STATE }, 201));
    const { user } = await open("owner");
    await user.click(await screen.findByRole("button", { name: H.again }, SLOW));
    expect(vi.mocked(api.requestClientHistory).mock.calls[0]?.[0]).toMatchObject({
      path: { personId: PERSON },
    });
    expect(await screen.findByText(H.waitApp)).toBeInTheDocument();
  });

  it("согласие есть — сводка не грузится сама, только по «Показать историю»", async () => {
    vi.mocked(api.getClientHistoryState).mockReturnValue(
      sdkOk({ ...STATE, status: "approved", approvedAt: SUMMARY.consentSince }),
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
    expect(screen.queryByRole("button", { name: H.again })).toBeNull();
  });
});
