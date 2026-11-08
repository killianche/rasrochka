// Операции над договором (E1.9): «Ещё» по правам роли → экран → «было / станет»
// от сервера и итог крупно → причина → одна кнопка с ключом повтора → «Готово»
// и лист для печати. Отмена после срока — пункт серым с причиной.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

// На занятом сервере экран операции (предпросмотр, ленты) открывается дольше 4 с.
const SLOW = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });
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
      mark: MARK_A,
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
      waivedKop: 0,
      openKop: 692_000,
      status: "upcoming",
    })),
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
    operations: [],
    hardship: {
      requests: [],
      delinquency: { status: "none", reason: null, setAt: null, setByName: null },
      overdueDays: 0,
      overdueKop: 0,
    },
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

// Сценарии длинные (карточка → меню → экран → предпросмотр): под нагрузкой полного
// прогона 5 с по умолчанию не хватает.
describe("«Ещё» в карточке договора", { timeout: 20_000 }, () => {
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

    // Пока предпросмотр пересчитывается, кнопка выключена — под нагрузкой ждём её.
    const submit = screen.getByRole("button", { name: "Разбить остаток на 4 платежа" });
    await vi.waitFor(() => expect(submit).toBeEnabled(), SLOW);
    await user.click(submit);
    expect(await screen.findByRole("heading", { name: "Готово" }, SLOW)).toBeInTheDocument();
    expect(screen.getByText("Клиенту отправлено SMS")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Распечатать лист" })).toBeInTheDocument();
    const call = vi.mocked(api.restructureContract).mock.calls[0]?.[0];
    expect(call?.body).toMatchObject({ expectedRemainingKop: 2_768_000 });
    expect(call?.headers).toMatchObject({
      "idempotency-key": expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it("досрочка закрывает договор — всё равно «Готово», а не «только у действующего» (ревью цикла 7)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.previewContractOperation).mockReturnValue(
      sdkOk({
        kind: "early_payoff",
        before: summary(4, 692_000, "2027-03-05"),
        after: { ...summary(0, 0, "2027-03-05"), remainingKop: 0, count: 0 },
        beforeRows: [row(1, "2026-12-05", 692_000)],
        afterRows: [],
        debtDecreaseKop: 0,
        payKop: 2_768_000,
        refundKop: null,
        closes: true,
        lastDueMax: null,
      }),
    );
    vi.mocked(api.earlyPayoffContract).mockReturnValue(
      sdkOk({
        result: {
          adjustmentId: "0190a000-0000-7000-8000-0000000000a2",
          kind: "early_payoff",
          amountKop: 0,
          remainingKop: 0,
          status: "completed",
          payKop: 2_768_000,
          refundKop: null,
          documentId: null,
          noticeSent: true,
          replay: false,
        },
        card: card({ status: "completed", remainingKop: 0, closedAt: "2026-11-05T10:00:00.000Z" }),
      }),
    );
    const user = userEvent.setup();
    renderApp(`/contracts/${ID}/change/early_payoff`);
    const submit = await screen.findByRole("button", { name: /и закрыть договор/ }, SLOW);
    await user.click(submit);
    expect(await screen.findByRole("heading", { name: "Готово" }, SLOW)).toBeInTheDocument();
    expect(screen.getByText("Оплачен досрочно")).toBeInTheDocument();
    expect(screen.queryByText("Операции — только у действующего договора")).toBeNull();
  });

  it("списанное — с сервера: «списано» в графике, в отсрочке — открытая часть, списанный целиком — нет (ревью цикла 7)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const schedule = card().schedule.map((r) =>
      r.seq === 4
        ? { ...r, waivedKop: 692_000, openKop: 0, status: "waived" }
        : r.seq === 3
          ? { ...r, waivedKop: 200_000, openKop: 492_000 }
          : r,
    );
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card({ schedule, remainingKop: 1_876_000 })));
    renderApp(`/contracts/${ID}`);
    expect(await screen.findByText(/списано 2\s000\s₽/, {}, SLOW)).toBeInTheDocument();
    renderApp(`/contracts/${ID}/change/restructure`);
    const from = await screen.findByRole("combobox", { name: "С какого платежа перенести" }, SLOW);
    const options = within(from)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toHaveLength(3);
    expect(options.at(-1)).toMatch(/4\s920\s₽/);
  });

  it("кассир видит только «Досрочное погашение»; наблюдатель — ни одной операции", async () => {
    // С цикла 12 в «Ещё» и печать с напоминанием (были кнопками на виду) — по правам роли.
    const OPS: string[] = Object.values(t.operations.menu).filter((v) => typeof v === "string");
    const ops = () =>
      screen
        .getAllByRole("menuitem")
        .map((m) => m.textContent ?? "")
        .filter((x) => OPS.includes(x));
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    const user = userEvent.setup();
    const { unmount } = renderApp(`/contracts/${ID}`);
    await user.click(await screen.findByRole("button", { name: "Ещё действия с договором" }, SLOW));
    expect(ops()).toEqual(["Досрочное погашение"]);
    unmount();
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    renderApp(`/contracts/${ID}`);
    expect(await screen.findByRole("heading", { name: /А-000031/ }, SLOW)).toBeInTheDocument();
    const more = screen.queryByRole("button", { name: "Ещё действия с договором" });
    if (more) {
      await user.click(more);
      expect(ops()).toEqual([]);
    }
  });
});
