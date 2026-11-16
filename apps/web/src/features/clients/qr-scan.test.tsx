// «Сканировать QR» на «Клиентах» (E2.8, D-123): код из поля (ручной сканер)
// или с камеры → свой клиент — карточка; не клиент — «нет среди ваших» и
// «Новый клиент» без сведений о человеке; чужой QR — не уходит на сервер;
// устаревший — понятный текст и «Сканировать ещё»; наблюдатель кнопки не видит.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const S = t.clientQr.scan;
const CODE = `rq1.${"A".repeat(43)}`;
const PERSON = "0190a000-0000-7000-8000-0000000000e1";
const CARD = {
  id: PERSON,
  lastName: "Котиев",
  firstName: "Ислам",
  middleName: null,
  phone: "+79381234567",
  passportMasked: "•••• ••0042",
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: null,
  address: null,
  note: "платит по пятницам",
  createdHere: true,
  history: [],
  debt: { remainingKop: 0, overdueKop: 0, overdueDays: 0, activeContracts: 0, next: null },
};

beforeEach(() => {
  session.signIn(TOKENS);
  // Договоров нет — «Покупатели» без стопок, прежним списком (этап 5 «Сейфа»).
  vi.mocked(api.listContracts).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
  vi.mocked(api.scanClientQr).mockReset();
  vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [CARD], total: 1, pageSize: 50 }));
  vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
});

async function openScanner(role: "owner" | "cashier" = "owner") {
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role })));
  const view = renderApp("/clients");
  // 5б «Сейфа»: QR, Excel и «Добавить» — в меню «+» шапки.
  await view.user.click(await screen.findByRole("button", { name: t.clients.addMenu }, SLOW));
  await view.user.click(await screen.findByRole("menuitem", { name: S.open }));
  expect(await screen.findByRole("dialog", { name: S.title })).toBeInTheDocument();
  return view;
}

describe("скан QR покупателя", () => {
  it("кассир: код ручным сканером → карточка своего покупателя; камеры нет — так и сказано", async () => {
    vi.mocked(api.scanClientQr).mockReturnValue(sdkOk({ result: "client", personId: PERSON }));
    const { user } = await openScanner("cashier");
    expect(screen.getByText(S.cameraOff)).toBeInTheDocument();
    await user.type(screen.getByLabelText(S.field), `${CODE}{Enter}`);
    expect(await screen.findByText("платит по пятницам", undefined, SLOW)).toBeInTheDocument();
    expect(vi.mocked(api.scanClientQr).mock.calls[0]?.[0]).toMatchObject({ body: { code: CODE } });
    expect(screen.queryByRole("dialog", { name: S.title })).not.toBeInTheDocument();
  });

  it("не покупатель: «нет среди ваших покупателей» и «Новый покупатель», ни имени, ни телефона", async () => {
    vi.mocked(api.scanClientQr).mockReturnValue(sdkOk({ result: "not_client" }));
    const { user } = await openScanner();
    await user.type(screen.getByLabelText(S.field), `${CODE}{Enter}`);
    expect(await screen.findByText(S.notClient)).toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: S.title });
    expect(dialog.querySelector("a")?.getAttribute("href")).toBe("/clients/new");
    expect(dialog).not.toHaveTextContent("+7");
    await user.click(screen.getByRole("button", { name: S.again }));
    expect(screen.getByLabelText(S.field)).toHaveValue("");
  });

  it("ручной сканер в русской раскладке — код всё равно уходит латиницей", async () => {
    vi.mocked(api.scanClientQr).mockReturnValue(sdkOk({ result: "not_client" }));
    const { user } = await openScanner();
    await user.type(screen.getByLabelText(S.field), `кй1ю${"Ф".repeat(43)}{Enter}`);
    expect(await screen.findByText(S.notClient)).toBeInTheDocument();
    expect(vi.mocked(api.scanClientQr).mock.calls[0]?.[0]).toMatchObject({ body: { code: CODE } });
  });

  it("чужой QR (ссылка, другой код) — на сервер не уходит", async () => {
    const { user } = await openScanner();
    await user.type(screen.getByLabelText(S.field), "https://example.ru/pay{Enter}");
    expect(await screen.findByText(S.wrongCode)).toBeInTheDocument();
    expect(api.scanClientQr).not.toHaveBeenCalled();
  });

  it("устаревший код — текст сервера и «Сканировать ещё»", async () => {
    vi.mocked(api.scanClientQr).mockReturnValue(
      sdkFail(404, "client_qr.expired", t.api.clientQr.expired),
    );
    const { user } = await openScanner();
    await user.type(screen.getByLabelText(S.field), `${CODE}{Enter}`);
    expect(await screen.findByText(t.api.clientQr.expired)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: S.again })).toBeInTheDocument();
  });

  it("камеру запретили — так и сказано, поле работает", async () => {
    const getUserMedia = vi.fn(() => Promise.reject(new DOMException("нет", "NotAllowedError")));
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    try {
      await openScanner();
      expect(await screen.findByText(S.cameraDenied)).toBeInTheDocument();
      expect(getUserMedia).toHaveBeenCalledWith({
        video: { facingMode: "environment" },
        audio: false,
      });
      expect(screen.getByLabelText(S.field)).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    }
  });

  it("наблюдатель кнопки не видит", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    renderApp("/clients");
    expect(await screen.findByRole("link", { name: /Котиев Ислам/ }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.open })).not.toBeInTheDocument();
  });
});
