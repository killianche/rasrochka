// E1.10 в кабинете: «Просят отсрочку» в «Сегодня» (кому можно), метка в
// очереди, «Отказать» с причиной («другое» — с текстом), «Дать отсрочку» ведёт
// на экран E1.9; карточка: заявление и «Отметка просрочки» по правам и дням.
import * as api from "@rasrochka/api-client";
import { DELINQUENCY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const CONTRACT = "0190a000-0000-7000-8000-0000000000d7";
const REQUEST = "0190a000-0000-7000-8000-0000000000a7";
const H = t.hardship;
// Первое ожидание — с запасом: «Сегодня» грузит части лениво, под нагрузкой turbo дольше 1 с.
const SLOW = { timeout: 3000 };

const request = {
  id: REQUEST,
  contractId: CONTRACT,
  status: "open",
  reasonCode: "health",
  message: "Лежу в больнице до 20-го",
  messageErased: false,
  createdAt: "2026-11-01T10:00:00.000Z",
  decidedAt: null,
  decisionCode: null,
  decisionNote: null,
  adjustmentId: null,
  waitingDays: 4,
};

const list = {
  count: 1,
  lateCount: 1,
  overdueKop: 1_500_000,
  items: [
    {
      ...request,
      number: "А-000007",
      clientName: "Зарема Е.",
      clientMark: MARK_A,
      overdueKop: 1_500_000,
      overdueDays: 40,
      remainingKop: 5_041_400,
      restructures: 0,
      late: true,
    },
  ],
};

const today = {
  date: "2026-11-05",
  claims: [],
  overdue: [
    {
      contractId: CONTRACT,
      number: "А-000007",
      client: {
        personId: "p7",
        lastName: "Евлоева",
        firstName: "Зарема",
        phone: "+79380000102",
        mark: MARK_A,
      },
      dueKop: 1_500_000,
      dueDate: "2026-11-27",
      overdueKop: 1_500_000,
      overdueDays: 40,
      remainingKop: 5_041_400,
      hardshipOpen: true,
      remindedToday: 0,
    },
  ],
  dueToday: [],
  total: { amountKop: 0, acceptedKop: 0, count: 0, reversedKop: 0, reversedCount: 0, byStaff: [] },
  days: [],
  previousDays: [],
  setup: {
    tariffs: true,
    paymentDetails: true,
    products: true,
    clients: true,
    contracts: true,
    staff: true,
  },
  disputes: [],
  checks: [],
};

function card(over: { overdueDays?: number; requests?: unknown[]; status?: string } = {}) {
  return {
    id: CONTRACT,
    number: "А-000007",
    status: "active",
    createdAt: "2026-09-01T10:00:00.000Z",
    updatedAt: "2026-11-04T10:00:00.000Z",
    activatedAt: "2026-09-01T10:00:00.000Z",
    cancelUntil: null,
    signedOn: "2026-09-01",
    closedAt: null,
    createdByName: null,
    client: {
      id: "p7",
      lastName: "Евлоева",
      firstName: "Зарема",
      middleName: null,
      phone: "+79380000102",
      passportMasked: null,
      mark: MARK_A,
    },
    tariffId: null,
    tariffName: null,
    shariaProfile: "shafii",
    priceKop: 5_299_000,
    downKop: 529_900,
    financedKop: 4_769_100,
    markupKop: 572_300,
    totalKop: 5_871_300,
    remainingKop: 5_041_400,
    termMonths: 6,
    paymentDay: 26,
    firstDueDate: "2026-09-26",
    markupShareBp: null,
    overdueKop: 1_500_000,
    clauses: [],
    goodsInspectedAt: null,
    confirmationMethod: "otp",
    confirmedByClient: true,
    clientDispute: null,
    items: [],
    schedule: [
      {
        seq: 1,
        dueDate: "2026-09-26",
        amountKop: 900_000,
        paidKop: 300_000,
        waivedKop: 0,
        openKop: 600_000,
        status: "overdue",
      },
      {
        seq: 2,
        dueDate: "2026-10-27",
        amountKop: 900_000,
        paidKop: 0,
        waivedKop: 0,
        openKop: 900_000,
        status: "overdue",
      },
    ],
    guarantors: [],
    signatures: [],
    documents: [],
    payments: [],
    events: [],
    operations: [],
    hardship: {
      requests: over.requests ?? [request],
      delinquency: { status: "none", reason: null, setAt: null, setByName: null },
      overdueDays: over.overdueDays ?? 40,
      overdueKop: 1_500_000,
    },
  };
}

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgMembers).mockReturnValue(sdkOk({ items: [] }));
  vi.mocked(api.getCollections).mockReturnValue(
    sdkOk({ date: "2026-11-05", weeks: [], months: [], aging: [], overdueKop: 0 }),
  );
  vi.mocked(api.getToday).mockReturnValue(sdkOk(today));
  vi.mocked(api.listOrgHardship).mockReturnValue(sdkOk(list));
  vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
});

describe("«Просят отсрочку» в «Сегодня»", () => {
  it("владелец: блок со сроком, объяснением и суммой; метка в очереди; «Дать отсрочку» — экран E1.9", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    const block = await screen.findByRole("region", { name: /Просят отсрочку/ }, SLOW);
    expect(within(block).getByText("Зарема Е.")).toBeInTheDocument();
    expect(within(block).getByText(H.org.waiting(4))).toHaveClass("text-danger-ink");
    expect(within(block).getByText("«Лежу в больнице до 20-го»")).toBeInTheDocument();
    expect(within(block).getByText(H.buyerReasons.health)).toBeInTheDocument();
    expect(within(block).getByRole("link", { name: H.org.grant })).toHaveAttribute(
      "href",
      `/contracts/${CONTRACT}/change/restructure`,
    );
    const queue = screen.getByRole("region", { name: /С кого начинать/ });
    expect(within(queue).getByText(H.org.queueLabel)).toBeInTheDocument();
  });

  it("кассиру блока нет (объяснение личное), метка в очереди — есть", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    renderApp("/today");
    expect(
      await screen.findByRole("region", { name: /С кого начинать/ }, SLOW),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Просят отсрочку/ })).not.toBeInTheDocument();
    expect(api.listOrgHardship).not.toHaveBeenCalled();
  });

  it("«Отказать»: «другое» без текста — ошибка; с причиной — уходит с ключом повтора", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.declineOrgHardship).mockReturnValue(
      sdkOk({ ...request, status: "declined", decisionCode: "call_store", replay: false }),
    );
    const { user } = renderApp("/today");
    const block = await screen.findByRole("region", { name: /Просят отсрочку/ }, SLOW);
    await user.click(within(block).getByRole("button", { name: H.org.decline }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: H.decision.other }));
    await user.click(within(dialog).getByRole("button", { name: H.org.declineConfirm }));
    expect(await within(dialog).findByText(H.org.errors.reason)).toBeInTheDocument();
    expect(api.declineOrgHardship).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("radio", { name: H.decision.call_store }));
    await user.click(within(dialog).getByRole("button", { name: H.org.declineConfirm }));
    expect(await screen.findByText(H.org.declined)).toBeInTheDocument();
    const call = vi.mocked(api.declineOrgHardship).mock.calls[0]?.[0] as {
      path: { requestId: string };
      body: unknown;
      headers: Record<string, string>;
    };
    expect(call.path.requestId).toBe(REQUEST);
    expect(call.body).toEqual({ decisionCode: "call_store", note: null });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});

/** «Отметить просрочку» — пункт меню «Ещё» договора (цикл 11, А-7). */
async function openMark(user: ReturnType<typeof renderApp>["user"]) {
  await user.click(await screen.findByRole("button", { name: t.operations.menu.label }));
  await user.click(await screen.findByRole("menuitem", { name: H.delinquency.set }));
}

describe("карточка договора: заявление и отметка просрочки", () => {
  it("продавец: заявление с «Дать отсрочку»; «злостной» в выборе нет; «злостная» у владельца при заявлении — нельзя", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    expect(
      await screen.findByRole("heading", { name: new RegExp(H.org.cardTitle) }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: H.org.grant })).toBeInTheDocument();
    await openMark(user);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("radio", { name: H.delinquency.status.hardship }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("radio", { name: H.delinquency.status.procrastinator }),
    ).not.toBeInTheDocument();
  });

  it("владелец: «злостная» при открытом заявлении — подсказка и кнопка недоступна; без заявления, но рано — «Можно с 30 дней»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    const { user, unmount } = renderApp(`/contracts/${CONTRACT}`);
    await openMark(user);
    let dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("radio", { name: H.delinquency.status.procrastinator }),
    );
    expect(within(dialog).getByText(H.delinquency.blockedByHardship)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: H.delinquency.save })).toBeDisabled();
    unmount();

    vi.mocked(api.getContract).mockReturnValue(sdkOk(card({ requests: [], overdueDays: 12 })));
    const second = renderApp(`/contracts/${CONTRACT}`);
    await openMark(second.user);
    dialog = await screen.findByRole("dialog");
    await second.user.click(
      within(dialog).getByRole("radio", { name: H.delinquency.status.procrastinator }),
    );
    expect(
      within(dialog).getByText(H.delinquency.tooEarly(DELINQUENCY.minOverdueDays.procrastinator)),
    ).toBeInTheDocument();
  });

  it("«Трудности» с причиной — уходит с ключом; без причины — ошибка, запроса нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card({ requests: [] })));
    vi.mocked(api.setContractDelinquency).mockReturnValue(
      sdkOk({ status: "hardship", setAt: "2026-11-05T10:00:00.000Z", replay: false }),
    );
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    await openMark(user);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: H.delinquency.save }));
    expect(
      await within(dialog).findByText(
        H.delinquency.errors.reason(DELINQUENCY.reason.min, DELINQUENCY.reason.max),
      ),
    ).toBeInTheDocument();
    expect(api.setContractDelinquency).not.toHaveBeenCalled();
    await user.type(
      within(dialog).getByLabelText(H.delinquency.reasonLabel),
      "Потерял работу, ищет",
    );
    await user.click(within(dialog).getByRole("button", { name: H.delinquency.save }));
    await vi.waitFor(() => expect(api.setContractDelinquency).toHaveBeenCalledTimes(1));
    const call = vi.mocked(api.setContractDelinquency).mock.calls[0]?.[0] as {
      body: unknown;
      headers: Record<string, string>;
    };
    expect(call.body).toEqual({ status: "hardship", reason: "Потерял работу, ищет" });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});

/** «Напомнить» в очереди — пункт меню строки «Ещё» (цикл 11, угол А). */
async function remindFromQueue(
  user: { click: (el: Element) => Promise<void> },
  queue: HTMLElement,
  who: string,
) {
  await user.click(within(queue).getByRole("button", { name: t.common.moreActions(who) }));
  await user.click(await screen.findByRole("menuitem", { name: t.reminders.buttonLabel(who) }));
}

describe("«Напомнить со своего телефона» (E1.11)", () => {
  const reminder = {
    text: "Здравствуйте, Зарема! Это Ибрагим, «Электроника Назрань». По рассрочке ждём платёж 15 000 ₽ — срок был 26 сентября.",
    phone: "+79380000102",
    remindedToday: 0,
    limit: 3,
  };

  it("ПК: окно с текстом; «Скопировать» пишет «напомнили»; WhatsApp — ссылка wa.me с текстом", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getContractReminder).mockReturnValue(sdkOk(reminder));
    vi.mocked(api.logContractReminder).mockReturnValue(sdkOk({ remindedToday: 1, replay: false }));
    const { user } = renderApp("/today");
    const queue = await screen.findByRole("region", { name: /С кого начинать/ });
    await remindFromQueue(user, queue, "Зарема Е.");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(reminder.text)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: t.reminders.whatsapp })).toHaveAttribute(
      "href",
      `https://wa.me/79380000102?text=${encodeURIComponent(reminder.text)}`,
    );
    await user.click(within(dialog).getByRole("button", { name: t.reminders.copy }));
    await vi.waitFor(() => expect(api.logContractReminder).toHaveBeenCalledTimes(1));
    const call = vi.mocked(api.logContractReminder).mock.calls[0]?.[0] as {
      body: unknown;
      headers: Record<string, string>;
    };
    expect(call.body).toEqual({ channel: "copy" });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("телефон: меню «Поделиться» с готовым текстом, затем «напомнили» (share)", async () => {
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const mm = window.matchMedia;
    // jsdom без matchMedia: только то, что спрашивают кабинет и тема.
    window.matchMedia = ((q: string) => ({
      matches: q === "(pointer: coarse)",
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as never;
    try {
      vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
      vi.mocked(api.getContractReminder).mockReturnValue(sdkOk(reminder));
      vi.mocked(api.logContractReminder).mockReturnValue(
        sdkOk({ remindedToday: 1, replay: false }),
      );
      const { user } = renderApp("/today");
      const queue = await screen.findByRole("region", { name: /С кого начинать/ });
      await remindFromQueue(user, queue, "Зарема Е.");
      await vi.waitFor(() => expect(share).toHaveBeenCalledWith({ text: reminder.text }));
      await vi.waitFor(() =>
        expect(vi.mocked(api.logContractReminder).mock.calls.at(-1)?.[0]).toMatchObject({
          body: { channel: "share" },
        }),
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    } finally {
      window.matchMedia = mm;
      Reflect.deleteProperty(navigator, "share");
    }
  });

  it("наблюдателю кнопки нет; предел за день — «хватит, чтобы не давить»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    const viewer = renderApp("/today");
    expect(
      await screen.findByRole("region", { name: /С кого начинать/ }, SLOW),
    ).toBeInTheDocument();
    // Наблюдатель только звонит: в меню строки ничего нет — и кнопки «Ещё» нет.
    expect(screen.queryByRole("button", { name: t.common.moreActions("Зарема Е.") })).toBeNull();
    viewer.unmount();
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContractReminder).mockReturnValue(sdkOk({ ...reminder, remindedToday: 3 }));
    const { user } = renderApp("/today");
    const queue = await screen.findByRole("region", { name: /С кого начинать/ });
    await remindFromQueue(user, queue, "Зарема Е.");
    expect(await screen.findByText(t.reminders.tooMany(3))).toBeInTheDocument();
  });
});

describe("ревью цикла 8", () => {
  it("второе напоминание — новый ключ повтора, а не повтор первого", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContractReminder).mockReturnValue(
      sdkOk({ text: "Здравствуйте, Зарема!", phone: "+79380000102", remindedToday: 0, limit: 3 }),
    );
    vi.mocked(api.logContractReminder).mockReturnValue(sdkOk({ remindedToday: 1, replay: false }));
    const { user } = renderApp("/today");
    const queue = await screen.findByRole("region", { name: /С кого начинать/ });
    for (let i = 0; i < 2; i += 1) {
      await remindFromQueue(user, queue, "Зарема Е.");
      const dialog = await screen.findByRole("dialog");
      await user.click(within(dialog).getByRole("button", { name: t.reminders.copy }));
      await vi.waitFor(() => expect(api.logContractReminder).toHaveBeenCalledTimes(i + 1));
      await user.keyboard("{Escape}");
    }
    const keys = vi
      .mocked(api.logContractReminder)
      .mock.calls.map(
        (c) => (c[0] as { headers: Record<string, string> }).headers["idempotency-key"],
      );
    expect(new Set(keys).size).toBe(2);
  });

  it("продавец при «злостной» владельца: «Отметить» нет — заменить её он не вправе", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    const c = card({ requests: [] });
    c.hardship.delinquency = {
      status: "procrastinator",
      reason: "Не платит",
      setAt: "2026-11-05T10:00:00.000Z",
      setByName: null,
    } as never;
    vi.mocked(api.getContract).mockReturnValue(sdkOk(c));
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    expect(await screen.findByText(H.delinquency.status.procrastinator)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.delinquency.set })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t.operations.menu.label }));
    expect(screen.queryByRole("menuitem", { name: H.delinquency.set })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.delinquency.clear })).not.toBeInTheDocument();
  });
});
