// «Покупатели» стопками (этап 5 «Сейфа», D-144): группы, чипы, подписи сумм,
// «Скоро закроют» и лента рассрочек в выбранном порядке (D-156).
import * as api from "@rasrochka/api-client";
import { businessToday } from "@rasrochka/rules";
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
const B = t.clients.board;
let n = 0;

function row(lastName: string, firstName: string, over: Partial<ContractListItem> = {}) {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    number: `А-${String(n).padStart(6, "0")}`,
    status: "active",
    client: {
      id: `10000000-0000-4000-8000-${lastName.length}${firstName.length}`.padEnd(36, "0"),
      lastName,
      firstName,
      middleName: null,
      phone: "+79280000001",
      mark: MARK_A,
    },
    totalKop: 14_400_000,
    downKop: 0,
    remainingKop: 8_400_000,
    waivedKop: 0,
    termMonths: 12,
    nextDueDate: "2099-12-15",
    overdueKop: 0,
    createdAt: "2026-01-10T10:00:00.000Z",
    overdueDays: 0,
    nextDueKop: 1_200_000,
    sellerId: null,
    sellerName: null,
    goods: { name: "Холодильник Samsung", count: 1, section: "appliances" },
    lastPaidOn: "2026-10-20",
    lastPaidKop: 300_000,
    imported: false,
    paymentsTotal: 12,
    paymentsLeft: 7,
    onTime: { kept: 5, due: 5 },
    ...over,
  } as ContractListItem;
}

const ROWS = [
  row("Евлоева", "Зарема", {
    overdueKop: 1_500_000,
    overdueDays: 40,
    goods: { name: "iPhone 15", count: 1, section: "phones" },
  }),
  row("Газиков", "Адам", { status: "awaiting_signature", downKop: 800_000 }),
  row("Котиев", "Ислам"),
  row("Галаев", "Руслан", { nextDueDate: businessToday(), paymentsLeft: 1 }),
  row("Мальсагов", "Аслан", { status: "completed", remainingKop: 0 }),
];

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse()));
  vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [], total: 5, pageSize: 50 }));
  vi.mocked(api.listContracts).mockImplementation(((o: { query?: { status?: string } }) => {
    const items = ROWS.filter((r) => r.status === o.query?.status);
    return sdkOk({ items, total: items.length, pageSize: 50 });
  }) as never);
});

describe("«Покупатели» стопками", () => {
  it("каждый человек в одной стопке; суммы подписаны; в просрочке нет «осталось»", async () => {
    renderApp("/clients");
    const late = (await screen.findByRole("list", { name: B.lateTitle }, SLOW)) as HTMLElement;
    expect(within(late).getByText("Зарема Евлоева")).toBeInTheDocument();
    expect(late).toHaveTextContent(/Просрочено15\s?000 рублей/);
    expect(late).not.toHaveTextContent(/осталось|платёж|вовремя/);

    const pending = screen.getByRole("list", { name: B.pendingTitle });
    expect(pending).toHaveTextContent(/взнос\s*8\s000\s₽/);

    const schedule = screen.getByRole("list", { name: B.scheduleTitle });
    expect(within(schedule).getByText("Ислам Котиев")).toBeInTheDocument();
    expect(within(schedule).getByText("Руслан Галаев")).toBeInTheDocument();
    expect(schedule).not.toHaveTextContent("Зарема");
    // 5б: в «В графике» все свёрнуты (тело — в DOM под inert): осталось из, полоска, «вовремя».
    expect(
      within(schedule)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-expanded")),
    ).toEqual(["false", "false"]);
    expect(schedule).toHaveTextContent(B.onTime(5, 5));
    expect(within(schedule).getByRole("img", { name: B.barLabel(5, 12) })).toBeInTheDocument();

    // «Скоро закроют» и «Закрыли все договоры».
    expect(screen.getByRole("link", { name: B.offerLabel("Руслан Галаев") })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(B.closedTitle))).toBeInTheDocument();
    expect(screen.getByText("Аслан Мальсагов")).toBeInTheDocument();
    // «Должны магазину» — остаток трёх договоров в графике, без ждущего подписи.
    expect(document.body).toHaveTextContent(/Должны магазину\s*252\s000\s₽/);
  });

  it("5б: «Скоро закроют» выше «В графике»; в «Просрочке» сумма в шапке; имя — ссылка", async () => {
    const { user } = renderApp("/clients");
    const late = await screen.findByRole("list", { name: B.lateTitle }, SLOW);
    const soon = screen.getByRole("link", { name: B.offerLabel("Руслан Галаев") });
    const schedule = screen.getByRole("list", { name: B.scheduleTitle });
    expect(soon.compareDocumentPosition(schedule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Раскрытая просрочка — имя-ссылка в карточку, отдельной «Карточка покупателя» нет.
    expect(within(late).getByRole("link", { name: "Зарема Евлоева" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/clients\//),
    );
    expect(screen.queryByRole("link", { name: t.today.web.day.toClient })).toBeNull();
    await user.click(screen.getByRole("radio", { name: new RegExp(B.chipLate) }));
    expect(document.body).toHaveTextContent(/просрочено\s*15\s000\s₽/);
  });

  it("5б: шапка — одно меню «+» (QR, Excel, «Добавить»); ссылок «…списком» и вкладок нет (D-156)", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const { user } = renderApp("/clients");
    await screen.findByRole("list", { name: B.lateTitle }, SLOW);
    expect(screen.queryByRole("link", { name: t.clients.add })).toBeNull();
    expect(screen.queryByText(/списком/)).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    await user.click(screen.getByRole("button", { name: t.clients.addMenu }));
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual([
      t.clients.add,
      t.clientImport.entry,
      t.clientQr.scan.open,
    ]);
  });

  it("5б: из «Принять платёж» (?find=pay) — поле поиска в фокусе с подсказкой «кто платит»", async () => {
    renderApp("/clients?find=pay");
    const input = await screen.findByPlaceholderText(t.clients.list.payPlaceholder, {}, SLOW);
    expect(input).toHaveFocus();
  });

  it("чип «Просрочка» — только просроченные", async () => {
    const { user } = renderApp("/clients");
    await screen.findByRole("list", { name: B.lateTitle }, SLOW);
    await user.click(screen.getByRole("radio", { name: new RegExp(B.chipLate) }));
    expect(screen.getByRole("list", { name: B.lateTitle })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: B.scheduleTitle })).not.toBeInTheDocument();
    expect(screen.queryByText(B.soonTitle)).not.toBeInTheDocument();
  });

  // Владелец 16.11.2026 (D-156): вместо страниц «…списком» — порядок в том же окне.
  it("порядок «По имени» — лента рассрочек по алфавиту; чип сужает ленту; «По делам» — снова стопки", async () => {
    const { user } = renderApp("/clients");
    await screen.findByRole("list", { name: B.lateTitle }, SLOW);
    await user.click(screen.getByRole("button", { name: new RegExp(B.sort.board) }));
    await user.click(await screen.findByRole("menuitemradio", { name: B.sort.name }));
    expect(screen.queryByRole("list", { name: B.lateTitle })).not.toBeInTheDocument();
    expect(screen.getByText(B.listCount(5))).toBeInTheDocument();
    const names = screen
      .getAllByRole("link")
      .map((a) => a.textContent ?? "")
      .filter((s) => /Евлоева|Газиков|Котиев|Галаев|Мальсагов/.test(s))
      .map((s) => s.match(/Евлоева|Газиков|Котиев|Галаев|Мальсагов/)?.[0]);
    expect(names).toEqual(["Газиков", "Галаев", "Евлоева", "Котиев", "Мальсагов"]);
    // В строке просрочки — дни и сумма, а не шкала «был → срок».
    expect(document.body).toHaveTextContent(/Просрочка 40 дн\. · 15\s000\s₽/);
    expect(document.body).not.toHaveTextContent(/был \d/);

    await user.click(screen.getByRole("radio", { name: new RegExp(B.chipLate) }));
    expect(screen.getByText(B.listCount(1))).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: new RegExp(B.sort.name) }));
    await user.click(await screen.findByRole("menuitemradio", { name: B.sort.board }));
    expect(await screen.findByRole("list", { name: B.lateTitle }, SLOW)).toBeInTheDocument();
  });
});
