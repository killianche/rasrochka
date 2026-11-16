// «Сегодня» кабинета (этап 4 «Сейфа», D-144): блоки по реестру окон (D-115) и
// правила цифр FINANCE.md — у каждой суммы слово-подпись; в «Просрочено» нет
// «осталось», «из», «платёж», «вовремя»; каждый человек ровно в одной группе
// (ждём, просрочено, уже заплатили).
import * as api from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import { blockIds, WEB_SCREENS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Today } from "@/api/adapter";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";
import { TODAY_BLOCKS } from "./today-page";
import { todayPeople } from "./today-people";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const T = t.today;
const D = T.web.day;
const rub = (kop: number) => formatRub(BigInt(kop));
const flat = (x: string | null | undefined) => (x ?? "").replace(/\s+/g, " ");
const person = (i: number) => `0190a000-0000-7000-8000-0000000000e${i}`;
const client = (i: number) => ({
  personId: person(i),
  lastName: `Фамилия${i}`,
  firstName: `Имя${i}`,
  phone: "+79380000101",
  whatsapp: null,
  mark: MARK_A,
});
const row = (i: number, who: number, over: object = {}) => ({
  contractId: `c-${i}`,
  number: `А-00001${i}`,
  client: client(who),
  dueKop: 710_000,
  dueDate: "2026-11-04",
  overdueKop: 0,
  overdueDays: 0,
  remainingKop: 4_260_000,
  remindedToday: 0,
  autoReminded: null,
  goods: { name: `Товар ${i}`, count: 1, section: null },
  lastPaidOn: null,
  lastPaidKop: null,
  imported: false,
  ...over,
});
/**
 * Человек 1 — просрочка по договору c-1 и платёж сегодня по c-4 (в «Просрочено»);
 * 2 и 3 — ждём сегодня (2-й уже принёс часть); 5 — заплатил и больше ничего не ждём.
 */
const today = {
  date: "2026-11-04",
  overdue: [
    row(1, 1, {
      dueKop: 710_000,
      overdueKop: 710_000,
      overdueDays: 5,
      lastPaidOn: "2026-10-20",
      lastPaidKop: 300_000,
    }),
  ],
  dueToday: [row(2, 2), row(3, 3, { dueKop: 300_000 }), row(4, 1, { dueKop: 250_000 })],
  // По графику сегодня (оплаченные и нет) — c-2, c-3, c-4 и уже закрытый c-5.
  scheduledTodayKop: 1_560_000,
  paidToday: [
    {
      personId: person(5),
      lastName: "Фамилия5",
      firstName: "Имя5",
      amountKop: 300_000,
      contractId: "c-5",
    },
    {
      personId: person(2),
      lastName: "Фамилия2",
      firstName: "Имя2",
      amountKop: 100_000,
      contractId: "c-2",
    },
  ],
  total: {
    amountKop: 400_000,
    acceptedKop: 400_000,
    count: 2,
    reversedKop: 0,
    reversedCount: 0,
    byStaff: [{ name: "Тимур Арчаков", amountKop: 400_000, count: 2 }],
  },
  days: [],
  previousDays: [],
  setup: { tariffs: true, products: true, clients: true, contracts: true, staff: true },
  disputes: [
    {
      contractId: "c-disputed",
      number: "А-000009",
      client: { lastName: "Ахильгова", firstName: "Мадина", phone: null, whatsapp: null },
      reason: "not_me",
      comment: null,
      at: "2026-11-04T09:00:00.000Z",
    },
  ],
  checks: [
    {
      kind: "similar",
      id: "k1",
      contractId: "c-1",
      number: "А-000011",
      client: { lastName: "Фамилия1", firstName: "Имя1" },
      amountKop: 710_000,
      first: { by: "Тимур Арчаков", at: "2026-11-04T09:00:00.000Z", offline: false },
      second: { by: "Тимур Арчаков", at: "2026-11-04T09:05:00.000Z", offline: false },
      code: null,
    },
  ],
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgMembers).mockReturnValue(sdkOk({ items: [] }));
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  vi.mocked(api.getToday).mockReturnValue(sdkOk(today));
});

/** Узлы стоят в документе в этом порядке. */
function inOrder(nodes: Element[]): boolean {
  return nodes.every(
    (node, i) =>
      i === 0 ||
      Boolean(
        (nodes[i - 1] as Element).compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
  );
}

/** Регионы новой главной, где живут суммы. */
async function regions() {
  const late = await screen.findByRole("region", { name: new RegExp(`^${D.lateTitle}`) });
  return {
    glance: screen.getByRole("region", { name: t.visual.today.title }),
    wait: screen.getByRole("region", { name: new RegExp(`^${D.waitTitle}`) }),
    late,
    paid: screen.getByRole("region", { name: D.paidTitle }),
  };
}

/** Текстовые узлы внутри el. */
function textNodes(el: Element): Text[] {
  const out: Text[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n as Text);
  return out;
}

describe("«Сегодня» кабинета: блоки по реестру окон", () => {
  it("код блоков — ровно блоки окна в реестре", () => {
    expect(Object.keys(TODAY_BLOCKS).sort()).toEqual(blockIds(WEB_SCREENS.today.blocks).sort());
  });

  it("порядок на экране — как в реестре (сводка, плитки, «Проверьте», «Покупатель не подтвердил», стопки, «Уже заплатили»)", async () => {
    renderApp("/today");
    const r = await regions();
    const byBlock: Record<string, () => Element> = {
      glance: () => r.glance,
      received: () => screen.getByRole("region", { name: T.web.received }),
      "wait-tile": () =>
        screen.getByRole("link", { name: new RegExp(`^${D.toStack(D.waitTitle)}`) }),
      "late-tile": () =>
        screen.getByRole("link", { name: new RegExp(`^${D.toStack(D.lateTitle)}`) }),
      checks: () => screen.getByRole("region", { name: new RegExp(T.checks.title) }),
      disputes: () => screen.getByRole("region", { name: new RegExp(T.disputes) }),
      wait: () => r.wait,
      late: () => r.late,
      paid: () => r.paid,
    };
    const nodes = blockIds(WEB_SCREENS.today.blocks).flatMap((id) => {
      const find = byBlock[id];
      return find ? [find()] : [];
    });
    expect(nodes).toHaveLength(9);
    expect(inOrder(nodes)).toBe(true);
    // С главной убраны прогноз, касса и «С кого начинать»; «Отчёты» — ссылкой в шапке.
    expect(screen.queryByRole("region", { name: /С кого начинать/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Придёт по графику/ })).toBeNull();
    expect(screen.queryByRole("link", { name: new RegExp(`^${T.toCash}`) })).toBeNull();
    const header = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
    expect(within(header).getByRole("link", { name: t.reports.open })).toHaveAttribute(
      "href",
      "/reports",
    );
  });

  it("герой: «из Y по графику на сегодня» — Y из API, а не «пришло + ждём» (разбор 5а)", async () => {
    renderApp("/today");
    await regions();
    const hero = screen.getByRole("region", { name: T.web.received });
    // Пришло 4 000 (в том числе просрочка) из 15 600 по графику; «пришло + ждём» было бы 16 600.
    expect(within(hero).getByRole("img")).toHaveAccessibleName(
      D.scheduleBar(rub(400_000), rub(1_560_000)),
    );
    expect(flat(hero.textContent)).toContain(
      flat(`${D.ofSchedule} ${rub(1_560_000)} ${D.scheduleWord}`),
    );
    expect(flat(hero.textContent)).not.toContain(flat(rub(1_660_000)));
  });

  it("5б: в просрочке «посл. оплата 20 окт. · 3 000 ₽», без «Без товаров» и «К покупателю»", async () => {
    renderApp("/today");
    const r = await regions();
    expect(flat(r.late.textContent)).toContain(flat(D.lastPaidLine("20 окт.", rub(300_000))));
    expect(document.body).not.toHaveTextContent(D.noGoods);
    expect(screen.queryByRole("link", { name: D.toClient })).toBeNull();
  });

  it("плитки: сумма и число людей, а не договоров; ведут к стопкам ниже", async () => {
    renderApp("/today");
    await regions();
    // Ждём сегодня: Имя2 (7 100) и Имя3 (3 000) — 2 человека; сегодняшний c-4 Имени1 — в его карточке.
    const wait = screen.getByRole("link", { name: new RegExp(`^${D.toStack(D.waitTitle)}`) });
    expect(wait).toHaveAttribute("href", "#today-wait");
    expect(wait).toHaveAccessibleName(
      `${D.toStack(D.waitTitle)}: ${rub(1_010_000)}, ${D.people(2)}`,
    );
    const late = screen.getByRole("link", { name: new RegExp(`^${D.toStack(D.lateTitle)}`) });
    expect(late).toHaveAttribute("href", "#today-late");
    expect(late).toHaveAccessibleName(`${D.toStack(D.lateTitle)}: ${rub(710_000)}, ${D.people(1)}`);
  });

  it("у каждой суммы рядом слово-подпись (сводка, плитки, стопки, «Уже заплатили»)", async () => {
    renderApp("/today");
    const r = await regions();
    const words =
      /пришло сегодня|по графику|ждём сегодня|просрочено|сегодня|принято|срок был|последняя оплата/i;
    let checked = 0;
    for (const region of Object.values(r)) {
      for (const node of textNodes(region)) {
        if (!node.data.includes("₽")) continue;
        checked += 1;
        // «Принять 7 100 ₽» (5б) — подпись в той же строке, глагол кнопки.
        if (/^Принять /.test(node.data)) continue;
        const pair = node.parentElement?.closest("[data-money]");
        expect(pair, `сумма без подписи: «${node.data}»`).not.toBeNull();
        expect(pair?.textContent ?? "").toMatch(words);
      }
    }
    // Сводка, плитки, стопки (шапки и тела), строка и список «Уже заплатили».
    expect(checked).toBeGreaterThan(10);
  });

  it("в «Просрочено» нет слов «осталось», «из», «платёж», «вовремя» — ни на экране, ни диктору", async () => {
    renderApp("/today");
    const { late } = await regions();
    const banned = /осталось|(^|[^а-яё])из([^а-яё]|$)|платёж|платеж|вовремя/i;
    expect(late.textContent).not.toMatch(banned);
    for (const el of late.querySelectorAll("[aria-label]")) {
      expect(el.getAttribute("aria-label")).not.toMatch(banned);
    }
    // Шапка: имя, «просрочено X ₽», крупно «N дн.», товар.
    const head = late.querySelector('[data-open="true"]') as HTMLElement;
    expect(head).toHaveTextContent("Имя1 Фамилия1");
    expect(head).toHaveTextContent("5 дн.");
    expect(head).toHaveTextContent("Товар 1");
  });

  it("человек ровно в одной группе: два договора (просрочка + сегодня) — в «Просрочено» с суммой «сегодня»", async () => {
    renderApp("/today");
    const r = await regions();
    const groups = { wait: r.wait, late: r.late, paid: r.paid };
    for (const i of [1, 2, 3, 5]) {
      const where = Object.entries(groups)
        .filter(([, el]) => el.textContent?.includes(`Имя${i}`))
        .map(([k]) => k);
      expect(where, `Имя${i}`).toHaveLength(1);
    }
    expect(r.late.textContent).toContain("Имя1");
    expect(r.wait.textContent).toContain("Имя2");
    // «Уже заплатили» — только Имя5; Имя2 принёс часть, но его ещё ждём.
    // 5б: «Хасан, Ислам и ещё 6» — число людей уже в строке, без «· 8 человек».
    expect(within(r.paid).getByRole("button")).toHaveTextContent("Имя5");
    expect(within(r.paid).getByRole("button")).not.toHaveTextContent(D.people(1));
    expect(r.paid.textContent).toContain(rub(300_000));
    // В раскрытой карточке Имени1: просрочка и сегодняшний платёж второго договора — по «Принять».
    const accepts = within(r.late)
      .getAllByRole("button", { name: /^Принять/ })
      .map((b) => b.getAttribute("aria-label"));
    expect(accepts).toEqual([
      T.acceptLabel("Имя1 Ф.", rub(710_000)),
      T.acceptLabel("Имя1 Ф.", rub(250_000)),
    ]);
    expect(r.late.textContent).toContain(`${D.alsoToday}${rub(250_000)}`);
  });

  it("«Уже заплатили» свёрнута одной строкой; нажатие раскрывает список со ссылками на покупателей", async () => {
    const { user } = renderApp("/today");
    const { paid } = await regions();
    const toggle = within(paid).getByRole("button");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(paid.querySelector("[inert]")).not.toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(paid.querySelector("[inert]")).toBeNull();
    expect(within(paid).getByRole("link", { name: /^Имя5 Фамилия5$/ })).toHaveAttribute(
      "href",
      `/clients/${person(5)}`,
    );
    // 5б: «Исправить» — в договор, где оплату отменяют с причиной.
    expect(
      within(paid).getByRole("link", { name: "Исправить оплату: Имя5 Фамилия5" }),
    ).toHaveAttribute("href", "/contracts/c-5");
  });
});

describe("todayPeople — группы по людям", () => {
  it("просрочка: свежие сверху, давняя внизу; суммы групп; оплатившие — только вне стопок", () => {
    const data = {
      ...today,
      overdue: [
        row(1, 1, { overdueKop: 500_000, overdueDays: 40 }),
        row(6, 6, { overdueKop: 200_000, overdueDays: 10 }),
      ],
    } as unknown as Today;
    const p = todayPeople(data);
    expect(p.late.map((x) => x.client.firstName)).toEqual(["Имя6", "Имя1"]);
    expect(p.late[1]).toMatchObject({ overdueKop: 500_000, overdueDays: 40, todayKop: 250_000 });
    expect(p.wait.map((x) => x.client.firstName)).toEqual(["Имя2", "Имя3"]);
    expect(p.wait[0]?.paidKop).toBe(100_000);
    expect(p).toMatchObject({ lateKop: 700_000, waitKop: 1_010_000, paidKop: 300_000 });
    expect(p.paid.map((x) => x.firstName)).toEqual(["Имя5"]);
    expect(p.late.every((x) => x.promise === null)).toBe(true);
  });
});
