// Карточка покупателя в «Сейфе» (этап 6, FINANCE.md §3, макет ux2/smes/3-person):
// первым — ответ «давать ли ещё», «Получить сейчас» с «Принять X ₽» и вариантами,
// подсказка «сколько можно дать», договоры стопкой (закрытые — свёрнуты сверху).
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContractListItem } from "@/api/adapter";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 5000 };
const B = t.clients.buyer;
const PERSON = "0190a000-0000-7000-8000-0000000000e1";
const CARD = {
  id: PERSON,
  lastName: "Цечоев",
  firstName: "Беслан",
  middleName: null,
  phone: "+79287314073",
  passportMasked: "•••• ••0042",
  createdAt: "2024-03-04T10:00:00.000Z",
  mark: { ...MARK_A, letter: "B" as const },
  birthDate: null,
  address: null,
  note: null,
  whatsapp: "+79287314073",
  createdHere: true,
  history: [],
  debt: {
    remainingKop: 3_000_000,
    overdueKop: 600_000,
    overdueDays: 10,
    activeContracts: 1,
    next: null,
  },
};

function contract(over: Partial<ContractListItem>): ContractListItem {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    number: "Т-000017",
    status: "active",
    client: {
      id: PERSON,
      lastName: "Цечоев",
      firstName: "Беслан",
      middleName: null,
      phone: null,
      mark: MARK_A,
    },
    totalKop: 4_800_000,
    downKop: 1_200_000,
    remainingKop: 3_000_000,
    waivedKop: 0,
    termMonths: 6,
    nextDueDate: "2026-11-05",
    overdueKop: 600_000,
    createdAt: "2026-09-05T10:00:00.000Z",
    overdueDays: 10,
    nextDueKop: 600_000,
    sellerId: null,
    sellerName: null,
    goods: { name: "Диван угловой «Верона», серый", count: 1, section: "furniture" },
    lastPaidOn: "2026-10-09",
    lastPaidKop: 600_000,
    imported: false,
    paymentsTotal: 6,
    paymentsLeft: 5,
    onTime: { kept: 0, due: 2 },
    monthlyKop: 600_000,
    dueNowKop: 600_000,
    todayKop: 0,
    after: { date: "2099-12-05", kop: 600_000 },
    ...over,
  } as ContractListItem;
}

const CLOSED = contract({
  id: "00000000-0000-4000-8000-000000000002",
  number: "Т-000003",
  status: "completed",
  totalKop: 3_000_000,
  remainingKop: 0,
  overdueKop: 0,
  overdueDays: 0,
  goods: { name: "Телевизор Samsung 50″", count: 1, section: "tv-audio" },
  onTime: { kept: 6, due: 6 },
  dueNowKop: 0,
  after: null,
  createdAt: "2024-03-04T10:00:00.000Z",
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
});

describe("карточка покупателя (этап 6 «Сейфа»)", () => {
  it("просрочка: ответ, плитки, «Получить сейчас» и «Принять 6 000 ₽» открывает приём", async () => {
    vi.mocked(api.listContracts).mockReturnValue(
      sdkOk({ items: [CLOSED, contract({})], total: 2, pageSize: 50 }),
    );
    const { user } = renderApp(`/clients/${PERSON}`);
    const verdict = (
      await screen.findByRole("heading", { name: /Сначала закрыть просрочку 6\s000\s₽/ }, SLOW)
    ).closest("section") as HTMLElement;
    expect(verdict).toHaveTextContent(B.verdictLabel);
    expect(verdict).toHaveTextContent(/Раньше закрыт 1 договор без опозданий/);
    expect(verdict).toHaveTextContent(/Всего 6 из 8 платежей вовремя/);
    expect(verdict).toHaveTextContent(B.tiles.monthly);
    // Договор один — плитки «Всего должен» нет (та же сумма — у договора ниже).
    expect(verdict).not.toHaveTextContent(B.tiles.owes);

    const now = screen
      .getByRole("heading", { name: B.now.title })
      .closest("section") as HTMLElement;
    expect(now).toHaveTextContent(/просрочено 10 дн\./);
    expect(within(now).getByRole("button", { name: /3\s000\s₽\s*часть/ })).toBeInTheDocument();
    expect(
      within(now).getByRole("button", { name: /12\s000\s₽\s*с декабрём/ }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/ничего нового, пока не закроет просрочку 6\s000\s₽/),
    ).toBeInTheDocument();

    const stack = screen.getByRole("list", { name: B.contracts.title });
    expect(stack).toHaveTextContent("Диван угловой «Верона»");
    expect(stack).not.toHaveTextContent("серый");
    expect(stack).toHaveTextContent(B.contracts.closed);

    await user.click(within(now).getByRole("button", { name: /Принять 6\s000\s₽/ }));
    expect(await screen.findByRole("dialog", undefined, SLOW)).toBeInTheDocument();
  });

  it("спокойно: «Сейчас ничего не должен», следующий платёж; подсказка без взноса — до цены закрытого", async () => {
    vi.mocked(api.getClient).mockReturnValue(sdkOk({ ...CARD, mark: MARK_A }));
    vi.mocked(api.listContracts).mockReturnValue(
      sdkOk({
        items: [
          CLOSED,
          contract({ overdueKop: 0, overdueDays: 0, dueNowKop: 0, onTime: { kept: 2, due: 2 } }),
        ],
        total: 2,
        pageSize: 50,
      }),
    );
    renderApp(`/clients/${PERSON}`);
    expect(await screen.findByRole("heading", { name: B.verdict.yes }, SLOW)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: B.now.calm })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Принять/ })).not.toBeInTheDocument();
    const limit = screen
      .getByRole("heading", { name: B.limit.title })
      .closest("section") as HTMLElement;
    expect(limit).toHaveTextContent(/до 30\s000\s₽/);
    expect(limit).toHaveTextContent(/до 60\s000\s₽/);
  });
});
