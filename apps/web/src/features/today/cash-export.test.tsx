// Выгрузка для бухгалтера и проверка справки «Долга нет» (цикл 11, этап 3):
// кнопка — только у тех, кому можно cash.export; месяц по умолчанию — прошлый;
// страница /proverka без входа: настоящая, не найдена, неверный формат кода.
import * as api from "@rasrochka/api-client";
import { businessToday } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";
import { exportMonths } from "./cash-export";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const E = t.cash.export;
const K = t.contracts.payoff.check;

const cashDay = {
  date: "2026-11-04",
  onlyOwn: false,
  totalKop: 0,
  count: 0,
  reversedKop: 0,
  netKop: 0,
  reversedCount: 0,
  byMethod: [],
  reversals: [],
  byStaff: [],
};

beforeEach(() => {
  vi.mocked(api.getCashDay).mockReturnValue(sdkOk(cashDay));
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  session.signOut();
});

describe("«Выгрузить за месяц»", () => {
  it("месяцы: текущий и прошлые по правилу, без повторов", () => {
    const months = exportMonths("2026-01-15");
    expect(months[0]).toBe("2026-01");
    expect(months[1]).toBe("2025-12");
    expect(new Set(months).size).toBe(months.length);
  });

  it("владелец: окно с прошлым месяцем по умолчанию → файл за этот месяц", async () => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.exportCashMonth).mockReturnValue(
      sdkOk({ fileName: "Касса.xlsx", contentBase64: "eA==" }),
    );
    const { user } = renderApp("/cash");
    await user.click(await screen.findByRole("button", { name: E.open }, SLOW));
    const dialog = await screen.findByRole("dialog");
    const month = exportMonths(businessToday())[1];
    expect(within(dialog).getByRole("combobox", { name: E.month })).toHaveValue(month);
    await user.click(within(dialog).getByRole("button", { name: E.submit }));
    await vi.waitFor(() => expect(api.exportCashMonth).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.exportCashMonth).mock.calls[0]?.[0]).toMatchObject({ query: { month } });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("кассир и продавец: кнопки нет", async () => {
    session.signIn(TOKENS);
    for (const role of ["cashier", "manager"] as const) {
      vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role })));
      const { unmount } = renderApp("/cash");
      expect(
        await screen.findByRole("heading", { name: /Касса/, level: 1 }, SLOW),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: E.open })).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe("проверка справки /proverka (без входа)", () => {
  it("настоящая: магазин, договор, даты; код — без дефисов и строчными тоже", async () => {
    vi.mocked(api.checkPayoffCertificate).mockReturnValue(
      sdkOk({
        store: "Электроника Назрань",
        number: "А-000002",
        closedOn: "2026-11-05",
        issuedOn: "2026-11-06",
      }),
    );
    const { user } = renderApp("/proverka");
    await user.type(await screen.findByLabelText(K.label, {}, SLOW), "7k2m9qxap4tdh3wn");
    await user.click(screen.getByRole("button", { name: K.submit }));
    const status = await screen.findByRole("status");
    expect(within(status).getByText(K.valid)).toBeInTheDocument();
    expect(within(status).getByText("Электроника Назрань")).toBeInTheDocument();
    expect(vi.mocked(api.checkPayoffCertificate).mock.calls[0]?.[0]).toMatchObject({
      path: { code: "7k2m9qxap4tdh3wn" },
    });
  });

  it("нет такой — «Справки с таким кодом нет»; неверный формат — ошибка у поля, запроса нет", async () => {
    vi.mocked(api.checkPayoffCertificate).mockReturnValue(
      sdkFail(404, "contract.payoff_not_found", "Справки с таким кодом нет"),
    );
    const { user } = renderApp("/proverka");
    const field = await screen.findByLabelText(K.label, {}, SLOW);
    await user.type(field, "123");
    await user.click(screen.getByRole("button", { name: K.submit }));
    expect(await screen.findByText(K.invalidFormat)).toBeInTheDocument();
    expect(api.checkPayoffCertificate).not.toHaveBeenCalled();
    await user.clear(field);
    await user.type(field, "0000-0000-0000-0000");
    await user.click(screen.getByRole("button", { name: K.submit }));
    expect(await screen.findByText(K.notFound)).toBeInTheDocument();
  });

  it("долг вернулся после справки — «Справка недействительна»", async () => {
    vi.mocked(api.checkPayoffCertificate).mockReturnValue(
      sdkFail(410, "contract.payoff_revoked", "Справка недействительна"),
    );
    const { user } = renderApp("/proverka");
    await user.type(await screen.findByLabelText(K.label, {}, SLOW), "7K2M-9QXA-P4TD-H3WN");
    await user.click(screen.getByRole("button", { name: K.submit }));
    expect(await screen.findByText(K.revoked)).toBeInTheDocument();
  });
});
