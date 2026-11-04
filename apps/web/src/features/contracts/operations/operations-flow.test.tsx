// Операции над договором (E1.9): «Ещё» по правам роли → экран → «было / станет»
// от сервера и итог крупно → причина → одна кнопка с ключом повтора → «Готово»
// и лист для печати. Отмена после срока — пункт серым с причиной.
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 4000 };
const ID = "0190a000-0000-7000-8000-0000000000f7";
const DOC = "0190a000-0000-7000-8000-0000000000d7";

function card(over: Record<string, unknown> = {}) {
  return {
    id: ID,
    number: "А-000031",
    status: "active",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
    activatedAt: "2026-11-01T10:00:00.000Z",
    cancelUntil: null,
    signedOn: "2026-11-01",
    closedAt: null,
    createdByName: null,
    client: {
      id: "0190a000-0000-7000-8000-0000000000d1",
      lastName: "Котиев",
      firstName: "Бекхан",
      middleName: null,
      phone: "+79381234567",
      passportMasked: null,
    },
    tariffId: null,
    tariffName: null,
    shariaProfile: "shafii",
    priceKop: 3_000_000,
    downKop: 500_000,
    financedKop: 2_500_000,
    markupKop: 268_000,
    totalKop: 3_268_000,
    remainingKop: 2_768_000,
    termMonths: 4,
    paymentDay: 5,
    firstDueDate: "2026-12-05",
    markupShareBp: null,
    overdueKop: 0,
    clauses: [],
    goodsInspectedAt: null,
    confirmationMethod: "otp",
    confirmedByClient: true,
    clientDispute: null,
    items: [],
    schedule: [1, 2, 3, 4].map((seq) => ({
      seq,
      dueDate: `202${seq < 2 ? 6 : 7}-${["12", "01", "02", "03"][seq - 1]}-05`,
      amountKop: 692_000,
      paidKop: 0,
      status: "upcoming",
    })),
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
    operations: [],
    ...over,
  };
}

const row = (seq: number, dueDate: string, amountKop: number, fresh = false) => ({
  seq,
  dueDate,
  amountKop,
  paidKop: 0,
  waivedKop: 0,
  fresh,
  changed: fresh,
});
const summary = (count: number, regularKop: number, lastDue: string) => ({
  count,
  remainingKop: 2_768_000,
  regularKop,
  lastKop: regularKop,
  nextDue: null,
  lastDue,
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
  vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
});

describe("«Ещё» в карточке договора", () => {
  it("владелец: отсрочка — было / станет, «Сумма долга не изменилась», Перенести → Готово и лист", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.previewContractOperation).mockReturnValue(
      sdkOk({
        kind: "restructure",
        before: summary(4, 692_000, "2027-03-05"),
        after: summary(8, 346_000, "2027-08-10"),
        beforeRows: [row(1, "2026-12-05", 692_000)],
        afterRows: [row(5, "2027-01-10", 346_000, true)],
        debtDecreaseKop: 0,
        payKop: null,
        refundKop: null,
        closes: false,
        lastDueMax: "2028-03-05",
      }),
    );
    vi.mocked(api.restructureContract).mockReturnValue(
      sdkOk({
        result: {
          adjustmentId: "0190a000-0000-7000-8000-0000000000a1",
          kind: "restructure",
          amountKop: 0,
          remainingKop: 2_768_000,
          status: "active",
          payKop: null,
          refundKop: null,
          documentId: DOC,
          noticeSent: true,
          replay: false,
        },
        card: card({
          documents: [{ id: DOC, kind: "schedule_pdf", createdAt: "2026-11-05T10:00:00.000Z" }],
        }),
      }),
    );
    const user = userEvent.setup();
    renderApp(`/contracts/${ID}`);
    await user.click(await screen.findByRole("button", { name: "Ещё действия с договором" }, SLOW));
    expect(screen.getByRole("menuitem", { name: "Досрочное погашение" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Простить часть долга" })).toBeInTheDocument();
    // Срок отмены прошёл — пункт серым с причиной.
    expect(screen.getByRole("menuitem", { name: "Отменить договор" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByText("Прошло больше 24 часов — только возврат")).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Отсрочка" }));

    expect(
      await screen.findByRole("heading", { name: "Отсрочка", level: 1 }, SLOW),
    ).toBeInTheDocument();
    const verdict = await screen.findByRole("status", {}, SLOW);
    expect(within(verdict).getByText(/Сумма долга не изменилась/)).toBeInTheDocument();
    expect(screen.getByText(/8 платежей по 3\s460\s₽/)).toBeInTheDocument();
    const body = vi.mocked(api.previewContractOperation).mock.calls.at(-1)?.[0]?.body;
    expect(body).toMatchObject({
      kind: "restructure",
      fromSeq: 1,
      payments: 4,
      reason: "hardship",
    });

    await user.click(screen.getByRole("button", { name: "Перенести платежи" }));
    expect(await screen.findByRole("heading", { name: "Готово" }, SLOW)).toBeInTheDocument();
    expect(screen.getByText("Клиенту отправлено SMS")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Распечатать лист" })).toBeInTheDocument();
    const call = vi.mocked(api.restructureContract).mock.calls[0]?.[0];
    expect(call?.body).toMatchObject({ expectedRemainingKop: 2_768_000 });
    expect(call?.headers).toMatchObject({
      "idempotency-key": expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it("кассир видит только «Досрочное погашение»; наблюдатель — меню нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    const user = userEvent.setup();
    const { unmount } = renderApp(`/contracts/${ID}`);
    await user.click(await screen.findByRole("button", { name: "Ещё действия с договором" }, SLOW));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual([
      "Досрочное погашение",
    ]);
    unmount();
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    renderApp(`/contracts/${ID}`);
    expect(await screen.findByRole("heading", { name: /А-000031/ }, SLOW)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ещё действия с договором" }),
    ).not.toBeInTheDocument();
  });
});
