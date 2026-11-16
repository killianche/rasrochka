// Мастер договора (E1.4): из калькулятора — товар и условия уже выбраны;
// итог на экране — ядро до копейки, то же уходит на сервер; черновик на
// сервере переживает перезагрузку; подтверждение кодом (провайдер dev) →
// взнос с ключом повтора → «Договор оформлен». Клиент с просрочкой — плашка,
// продавцу дальше нельзя.
import * as api from "@rasrochka/api-client";
import { formatRub, quoteTariff, schedule, tariffFromKop } from "@rasrochka/core";
import { CONTRACTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { PRESET, toBody } from "@/features/tariffs/tariff-form";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";
import { encodeItems, firstDueByDefault } from "./contract-form";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 4000 };
const PERSON = "0190a000-0000-7000-8000-0000000000d1";
const CONTRACT = "0190a000-0000-7000-8000-0000000000f1";
const tariff = {
  ...(toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>),
  id: "0190a000-0000-7000-8000-0000000000a9",
  sort: 1,
  productCount: 0,
  updatedAt: "2026-11-03T10:00:00.000Z",
};
const CLIENT = {
  id: PERSON,
  lastName: "Котиев",
  firstName: "Ислам",
  middleName: null,
  phone: "+79381234567",
  passportMasked: "•••• ••0042",
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: "1990-05-01",
  address: null,
  note: null,
  createdHere: true,
  history: [],
};
const PRICE = 4_599_000;
const TERM = tariff.terms[1] as number;
const due = firstDueByDefault();
const quote = quoteTariff(tariffFromKop(tariff), { price: BigInt(PRICE), termMonths: TERM });
const rows = schedule(quote, due);

function card(over: Record<string, unknown> = {}) {
  return {
    id: CONTRACT,
    number: "А-000007",
    status: "draft",
    createdAt: "2026-11-04T10:00:00.000Z",
    updatedAt: "2026-11-04T10:00:00.000Z",
    activatedAt: null,
    signedOn: null,
    closedAt: null,
    createdByName: null,
    client: { ...CLIENT },
    tariffId: tariff.id,
    tariffName: tariff.name,
    shariaProfile: "shafii",
    priceKop: PRICE,
    downKop: Number(quote.down),
    financedKop: Number(quote.financed),
    markupKop: Number(quote.markup),
    totalKop: Number(quote.total),
    remainingKop: Number(quote.remaining),
    termMonths: TERM,
    paymentDay: Number(due.slice(8)),
    firstDueDate: due,
    markupShareBp: null,
    overdueKop: 0,
    clauses: [],
    goodsInspectedAt: null,
    confirmationMethod: null,
    confirmedByClient: false,
    items: [
      {
        id: "0190a000-0000-7000-8000-0000000000e9",
        productId: null,
        name: "Samsung Galaxy A55",
        serial: null,
        qty: 1,
        unitPriceKop: PRICE,
        amountKop: PRICE,
      },
    ],
    schedule: rows.map((r) => ({
      seq: r.seq,
      dueDate: r.due,
      amountKop: Number(r.amount),
      paidKop: 0,
      waivedKop: 0,
      openKop: Number(r.amount),
      status: "upcoming",
    })),
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
    delinquency: {
      status: "none",
      reason: null,
      setAt: null,
      setByName: null,
      overdueDays: 0,
      overdueKop: 0,
    },
    ...over,
  };
}

const rub = (kop: bigint) => new RegExp(formatRub(kop).replace(/[\s ]/g, "[\\s\\u00a0\\u202f]"));

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [tariff] }));
  vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [CLIENT], total: 1, pageSize: 50 }));
  vi.mocked(api.getClient).mockReturnValue(sdkOk(CLIENT));
  vi.mocked(api.listContracts).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
  vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [], nextCursor: null }));
});

describe("мастер договора", () => {
  it("из калькулятора: покупатель → условия (итог = ядро) → черновик → проверка → код → взнос → «Договор оформлен»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.createContractDraft).mockReturnValue(sdkOk(card(), 201));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    vi.mocked(api.markContractGoodsInspected).mockReturnValue(
      sdkOk(card({ goodsInspectedAt: "2026-11-04T10:01:00.000Z" })),
    );
    const signing = card({
      status: "awaiting_signature",
      goodsInspectedAt: "2026-11-04T10:01:00.000Z",
      documents: [
        {
          id: "0190a000-0000-7000-8000-0000000000c9",
          kind: "contract_pdf",
          createdAt: "2026-11-04T10:02:00.000Z",
        },
      ],
    });
    vi.mocked(api.startContractSigning).mockReturnValue(sdkOk(signing));
    vi.mocked(api.startContractConfirm).mockReturnValue(
      sdkOk({
        method: "code",
        otpId: "0190a000-0000-7000-8000-0000000000b9",
        expiresInSec: 300,
        clientPhoneMasked: "+7 ••• ••• ••-67",
        devCode: "424242",
      }),
    );
    const confirmed = { ...signing, confirmedByClient: true, confirmationMethod: "otp" };
    vi.mocked(api.verifyContractConfirm).mockReturnValue(sdkOk(confirmed));
    vi.mocked(api.activateContract).mockReturnValue(
      sdkOk({ ...confirmed, status: "active", activatedAt: "2026-11-04T10:03:00.000Z" }),
    );

    const items = encodeItems([
      { productId: null, name: "Samsung Galaxy A55", serial: null, qty: 1, unitPriceKop: PRICE },
    ]);
    const { user } = renderApp(
      `/contracts/new?items=${encodeURIComponent(items ?? "")}&tariff=${tariff.id}&term=${TERM}&step=client`,
    );
    await user.click(await screen.findByRole("button", { name: /Котиев Ислам/ }, SLOW));
    await user.click(await screen.findByRole("button", { name: "Дальше" }, SLOW));

    // Условия: срок уже выбран, итог справа — ядро до копейки.
    const summary = await screen.findByRole("complementary", { name: "График платежей" }, SLOW);
    expect(within(summary).getByText(rub(quote.total))).toBeInTheDocument();
    expect(within(summary).getByText(rub(quote.markup))).toBeInTheDocument();
    expect(within(summary).getAllByText(rub(quote.regular)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Дальше" }));
    expect(api.createContractDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          personId: PERSON,
          tariffId: tariff.id,
          termMonths: TERM,
          downKop: Number(quote.down),
          firstDueDate: due,
          items: [
            expect.objectContaining({ name: "Samsung Galaxy A55", unitPriceKop: PRICE, qty: 1 }),
          ],
        }),
      }),
    );

    // Поручитель — без поручителя, дальше; проверка.
    await user.click(await screen.findByRole("button", { name: "Дальше" }, SLOW));
    const send = await screen.findByRole("button", { name: "Зафиксировать условия" }, SLOW);
    expect(send).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /Покупатель видел товар/ }));
    expect(api.markContractGoodsInspected).toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Зафиксировать условия" }));
    expect(api.startContractSigning).toHaveBeenCalled();

    // Подтверждение: у провайдера dev — код (на демо он показан).
    expect(await screen.findByText("Демо: код 424242", undefined, SLOW)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Код из сообщения"), "424242");
    await user.click(screen.getByRole("button", { name: "Проверить код" }));
    expect(api.verifyContractConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { otpId: "0190a000-0000-7000-8000-0000000000b9", code: "424242" },
      }),
    );

    // Взнос: ключ повтора в заголовке.
    await user.click(await screen.findByRole("button", { name: "Наличными" }, SLOW));
    expect(api.activateContract).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { downPaymentMethod: "cash" },
        headers: { "idempotency-key": expect.stringMatching(/^[0-9a-f-]{36}$/) },
      }),
    );
    expect(await screen.findByText("Договор оформлен", undefined, SLOW)).toBeInTheDocument();
  });

  it("черновик на сервере: перезагрузка с ?draft= открывает проверку с тем же итогом", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    renderApp(`/contracts/new?draft=${CONTRACT}`);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Договор А-000007" }, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Проверка" })).toBeInTheDocument();
    expect(screen.getAllByText(rub(quote.total)).length).toBeGreaterThan(0);
  });

  it("поручитель ещё не согласился в приложении — взнос не принять; согласился — можно (D-120)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const G = {
      personId: "0190a000-0000-7000-8000-0000000000d2",
      lastName: "Евлоев",
      firstName: "Руслан",
      middleName: null,
      phone: "+79381234500",
      whatsapp: null,
      relation: "Брат",
      status: "invited",
    };
    const waiting = card({
      status: "awaiting_signature",
      confirmedByClient: true,
      guarantors: [G],
    });
    vi.mocked(api.getContract)
      .mockReturnValueOnce(sdkOk(waiting))
      .mockReturnValueOnce(sdkOk(waiting))
      .mockReturnValue(sdkOk({ ...waiting, guarantors: [{ ...G, status: "confirmed" }] }));
    renderApp(`/contracts/new?draft=${CONTRACT}`);
    expect(await screen.findByText(t.guarantees.web.waitTitle, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText(t.status.guarantor.invited)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.contracts.wizard.downCash })).toBeDisabled();
    // Опрос карточки: поручитель согласился — плашка ушла, взнос можно принять.
    await waitFor(
      () => expect(screen.getByRole("button", { name: t.contracts.wizard.downCash })).toBeEnabled(),
      { timeout: CONTRACTS.appConfirmPollSec * 1000 * 3 },
    );
    expect(screen.queryByText(t.guarantees.web.waitTitle)).toBeNull();
  }, 30_000);

  it("никого не нашли: «Добавить «…»» → номер и ФИО уже вписаны → сохранить → снова в договоре", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
    vi.mocked(api.lookupPerson).mockReturnValue(
      sdkOk({ found: false, person: null, leftToday: 49 }),
    );
    vi.mocked(api.createClient).mockReturnValue(sdkOk({ client: CLIENT }, 201));
    const items = encodeItems([
      { productId: null, name: "Samsung Galaxy A55", serial: null, qty: 1, unitPriceKop: PRICE },
    ]);
    const { user } = renderApp(
      `/contracts/new?items=${encodeURIComponent(items ?? "")}&tariff=${tariff.id}&term=${TERM}&step=client`,
    );
    await user.type(
      await screen.findByRole("searchbox", { name: "Найти среди ваших покупателей" }, SLOW),
      "Котиев Ислам 8 938 123-45-67",
    );
    await user.click(
      await screen.findByRole("link", { name: "Добавить «Котиев Ислам 8 938 123-45-67»" }, SLOW),
    );
    expect(await screen.findByLabelText("Телефон покупателя", undefined, SLOW)).toHaveValue(
      "+7 (938) 123-45-67",
    );
    await user.click(screen.getByRole("button", { name: "Найти" }));
    expect(await screen.findByLabelText("Фамилия", undefined, SLOW)).toHaveValue("Котиев");
    expect(screen.getByLabelText("Имя")).toHaveValue("Ислам");
    await user.click(screen.getByRole("button", { name: "Сохранить покупателя" }));
    expect(api.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          lastName: "Котиев",
          firstName: "Ислам",
          phone: "+79381234567",
        }),
      }),
    );
    // Снова мастер на шаге «Клиент» (виден паспорт), товар и срок на месте.
    await user.click(await screen.findByRole("button", { name: "Дальше" }, SLOW));
    expect(
      await screen.findByRole("heading", { level: 2, name: t.contracts.steps.terms }, SLOW),
    ).toBeInTheDocument();
    const summary = screen.getByRole("complementary", { name: "График платежей" });
    expect(within(summary).getByText(rub(quote.total))).toBeInTheDocument();
  });

  it("покупатель с просрочкой в этом магазине: плашка, продавцу дальше нельзя", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.listContracts).mockReturnValue(
      sdkOk({
        items: [
          {
            id: CONTRACT,
            number: "А-000001",
            status: "active",
            client: {
              id: PERSON,
              lastName: "Котиев",
              firstName: "Ислам",
              middleName: null,
              phone: null,
              mark: MARK_A,
            },
            totalKop: 2_000_000,
            downKop: 0,
            remainingKop: 1_500_000,
            waivedKop: 0,
            termMonths: 6,
            nextDueDate: "2026-10-05",
            overdueKop: 350_000,
            createdAt: "2026-06-01T10:00:00.000Z",
          },
        ],
        total: 1,
        pageSize: 50,
      }),
    );
    renderApp(`/contracts/new?client=${PERSON}&step=client`);
    expect(
      await screen.findByText("У покупателя просрочка в вашем магазине", undefined, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByText("Оформить может только владелец магазина.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Дальше" })).toBeDisabled();
  });

  it("из карточки покупателя без срока: срок — первый подходящий, «Дальше» сохраняет черновик", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.createContractDraft).mockReturnValue(sdkOk(card(), 201));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    const items = encodeItems([
      { productId: null, name: "Samsung Galaxy A55", serial: null, qty: 1, unitPriceKop: PRICE },
    ]);
    const { user } = renderApp(
      `/contracts/new?client=${PERSON}&items=${encodeURIComponent(items ?? "")}&step=terms`,
    );
    const next = await screen.findByRole("button", { name: "Дальше" }, SLOW);
    expect(next).toBeEnabled();
    await user.click(next);
    expect(api.createContractDraft).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.objectContaining({ termMonths: tariff.terms[0] }) }),
    );
  });
});

describe("список договоров", () => {
  it("просрочка в строке — пилюля статуса (цвет + знак + слово), как в «Покупателях» (цикл 15)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listContracts).mockReturnValue(
      sdkOk({
        items: [
          {
            id: CONTRACT,
            number: "А-000001",
            status: "active",
            client: {
              id: PERSON,
              lastName: "Котиев",
              firstName: "Ислам",
              middleName: null,
              phone: null,
              mark: MARK_A,
            },
            totalKop: 2_000_000,
            downKop: 0,
            remainingKop: 1_500_000,
            waivedKop: 0,
            termMonths: 6,
            nextDueDate: "2026-10-05",
            overdueKop: 350_000,
            overdueDays: 10,
            createdAt: "2026-06-01T10:00:00.000Z",
          },
        ],
        total: 1,
        pageSize: 50,
      }),
    );
    renderApp("/contracts");
    const label = t.contracts.list.overdueLine(10, formatRub(350_000n));
    // Сравниваем textContent: в суммах узкие неразрывные пробелы, нормализатор их меняет.
    const matches = await screen.findAllByText(
      (_, el) => el?.textContent === label,
      undefined,
      SLOW,
    );
    // Редизайн 10.11.2026: просрочка — фактом со знаком (цвет + знак + слово), полная
    // строка с днями — для диктора и в подсказке; на виду — «Просрочка 3 500 ₽».
    const text = matches.at(-1);
    expect(text?.closest(".text-danger-ink")).not.toBeNull();
    expect(
      screen.getByText(t.contracts.list.overdueFact(formatRub(350_000n)).replace(/\s/g, " "), {
        normalizer: (v) => v.replace(/\s/g, " "),
      }),
    ).toBeInTheDocument();
    // Полоса оплаты и её подпись для диктора — на месте.
    expect(screen.getByRole("progressbar", { name: /^Оплачено 25 %/ })).toBeInTheDocument();
  });
});

describe("карточка договора: покупатель ещё не подтвердил (D-142)", () => {
  const C = t.contracts.card;
  const waiting = () =>
    card({
      status: "awaiting_signature",
      confirmationMethod: null,
      confirmedByClient: false,
      operations: [],
    });

  it("без большой кнопки: тихая метка; «⋯» — «ещё раз» (итог в метке) и «Ввести код покупателя»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(waiting()));
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.requestContractConfirm).mockReturnValue(sdkOk({ result: "sent" }));
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    expect(await screen.findByText(C.notConfirmed, {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: C.continueStart })).toBeNull();
    expect(screen.queryByRole("link", { name: C.continueDraft })).toBeNull();

    await user.click(screen.getByRole("button", { name: t.operations.menu.label }));
    await user.click(await screen.findByRole("menuitem", { name: C.confirmResend }));
    expect(api.requestContractConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: CONTRACT } }),
    );
    expect(await screen.findByText(new RegExp(C.confirmResult.sent))).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t.operations.menu.label }));
    expect(await screen.findByRole("menuitem", { name: C.confirmCode })).toBeInTheDocument();
  });

  it("покупатель подтвердил, взноса нет — метки нет, главная кнопка «Начать договор»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(
      sdkOk({ ...waiting(), confirmationMethod: "otp", confirmedByClient: true }),
    );
    vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
    renderApp(`/contracts/${CONTRACT}`);
    expect(await screen.findByRole("link", { name: C.continueStart }, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(C.notConfirmed)).toBeNull();
  });
});
