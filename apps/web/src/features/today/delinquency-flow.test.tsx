// E1.10–E1.11 в кабинете: стопка «Просрочено» на «Сегодня» (метки, «Напомнить со
// своего телефона» в раскрытой карточке; этап 4 «Сейфа»), карточка договора — «Отметка просрочки» по правам и дням.
// Заявления «трудно платить» больше нет (D-097).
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
const D = t.delinquency;
// Первое ожидание — с запасом: «Сегодня» грузит части лениво, под нагрузкой turbo дольше 1 с.
const SLOW = { timeout: 3000 };

const today = {
  date: "2026-11-05",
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
      remindedToday: 0,
      autoReminded: null,
    },
  ],
  dueToday: [],
  total: { amountKop: 0, acceptedKop: 0, count: 0, reversedKop: 0, reversedCount: 0, byStaff: [] },
  days: [],
  previousDays: [],
  setup: {
    tariffs: true,
    products: true,
    clients: true,
    contracts: true,
    staff: true,
  },
  disputes: [],
  checks: [],
  scheduledTodayKop: 0,
  paidToday: [],
};

function card(over: { overdueDays?: number; status?: string } = {}) {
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
    delinquency: {
      status: "none",
      reason: null,
      setAt: null,
      setByName: null,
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
  vi.mocked(api.listContractPayments).mockReturnValue(sdkOk({ items: [] }));
});

describe("стопка «Просрочено»", () => {
  it("напоминали сегодня — метка в раскрытой карточке", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk({ ...today, overdue: today.overdue.map((r) => ({ ...r, remindedToday: 1 })) }),
    );
    renderApp("/today");
    const queue = await screen.findByRole("region", { name: /^Просрочено/ }, SLOW);
    expect(within(queue).getByText(t.reminders.remindedToday)).toBeInTheDocument();
  });

  it("напомнило приложение (E1.7) — метка «напомнили SMS» в раскрытой карточке", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getToday).mockReturnValue(
      sdkOk({
        ...today,
        overdue: today.overdue.map((r) => ({ ...r, autoReminded: "sms" as const })),
      }),
    );
    renderApp("/today");
    const queue = await screen.findByRole("region", { name: /^Просрочено/ }, SLOW);
    expect(within(queue).getByText(t.reminders.autoToday("sms"))).toBeInTheDocument();
    expect(within(queue).getByText(t.reminders.autoShort("sms"))).toBeInTheDocument();
  });

  it("заявлений «трудно платить» больше нет: ни блока, ни запроса (D-097)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/today");
    expect(await screen.findByRole("region", { name: /^Просрочено/ }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Просят/ })).not.toBeInTheDocument();
  });
});

/** «Отметить просрочку» — пункт меню «Ещё» договора (цикл 11, А-7). */
async function openMark(user: ReturnType<typeof renderApp>["user"]) {
  await user.click(await screen.findByRole("button", { name: t.operations.menu.label }, SLOW));
  await user.click(await screen.findByRole("menuitem", { name: D.set }, SLOW));
}

describe("карточка договора: отметка просрочки", () => {
  it("продавец: «злостной» в выборе нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    await openMark(user);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: D.status.hardship })).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("radio", { name: D.status.procrastinator }),
    ).not.toBeInTheDocument();
  });

  it("владелец: «злостная» после порога — можно; рано — «Можно с 30 дней» и кнопка недоступна", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    const { user, unmount } = renderApp(`/contracts/${CONTRACT}`);
    await openMark(user);
    let dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: D.status.procrastinator }));
    expect(within(dialog).getByRole("button", { name: D.save })).toBeEnabled();
    unmount();

    vi.mocked(api.getContract).mockReturnValue(sdkOk(card({ overdueDays: 12 })));
    const second = renderApp(`/contracts/${CONTRACT}`);
    await openMark(second.user);
    dialog = await screen.findByRole("dialog");
    await second.user.click(within(dialog).getByRole("radio", { name: D.status.procrastinator }));
    expect(
      within(dialog).getByText(D.tooEarly(DELINQUENCY.minOverdueDays.procrastinator)),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: D.save })).toBeDisabled();
  });

  it("«Трудности» с причиной — уходит с ключом; без причины — ошибка, запроса нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContract).mockReturnValue(sdkOk(card()));
    vi.mocked(api.setContractDelinquency).mockReturnValue(
      sdkOk({ status: "hardship", setAt: "2026-11-05T10:00:00.000Z", replay: false }),
    );
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    await openMark(user);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: D.save }));
    expect(
      await within(dialog).findByText(
        D.errors.reason(DELINQUENCY.reason.min, DELINQUENCY.reason.max),
      ),
    ).toBeInTheDocument();
    expect(api.setContractDelinquency).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText(D.reasonLabel), "Потерял работу, ищет");
    await user.click(within(dialog).getByRole("button", { name: D.save }));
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
  // Карточка человека в стопке раскрыта (одна — последняя): «Напомнить» — кнопкой в ней.
  await user.click(within(queue).getByRole("button", { name: t.reminders.buttonLabel(who) }));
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
    const queue = await screen.findByRole("region", { name: /^Просрочено/ });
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
      const queue = await screen.findByRole("region", { name: /^Просрочено/ });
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
    expect(await screen.findByRole("region", { name: /^Просрочено/ }, SLOW)).toBeInTheDocument();
    // Наблюдатель только звонит: «Напомнить» в карточке нет.
    expect(screen.queryByRole("button", { name: t.reminders.buttonLabel("Зарема Е.") })).toBeNull();
    expect(screen.getByRole("link", { name: /^Позвонить: Зарема Е\./ })).toBeInTheDocument();
    viewer.unmount();
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getContractReminder).mockReturnValue(sdkOk({ ...reminder, remindedToday: 3 }));
    const { user } = renderApp("/today");
    const queue = await screen.findByRole("region", { name: /^Просрочено/ });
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
    const queue = await screen.findByRole("region", { name: /^Просрочено/ });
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
    const c = card();
    c.delinquency = {
      ...c.delinquency,
      status: "procrastinator",
      reason: "Не платит",
      setAt: "2026-11-05T10:00:00.000Z",
    } as never;
    vi.mocked(api.getContract).mockReturnValue(sdkOk(c));
    const { user } = renderApp(`/contracts/${CONTRACT}`);
    expect(await screen.findByText(D.status.procrastinator)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: D.set })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t.operations.menu.label }));
    expect(screen.queryByRole("menuitem", { name: D.set })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: D.clear })).not.toBeInTheDocument();
  });
});
