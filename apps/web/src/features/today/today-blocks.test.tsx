// «Сегодня» кабинета: блоки по реестру окон (D-115, фаза 2). Код блоков —
// ровно блоки окна в реестре; порядок на экране — как в реестре (до переделки
// он был тем же: тест прогнан на старом коде).
import * as api from "@rasrochka/api-client";
import { blockIds, WEB_SCREENS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";
import { TODAY_BLOCKS } from "./today-page";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const T = t.today;
const client = (i: number) => ({
  personId: `0190a000-0000-7000-8000-0000000000e${i}`,
  lastName: "Аушев",
  firstName: `Имя${i}`,
  phone: "+79380000101",
  whatsapp: null,
  mark: MARK_A,
});
const row = (i: number, over: object = {}) => ({
  contractId: `c-${i}`,
  number: `А-00001${i}`,
  client: client(i),
  dueKop: 710_000,
  dueDate: "2026-11-04",
  overdueKop: 0,
  overdueDays: 0,
  remainingKop: 4_260_000,
  goods: null,
  ...over,
});
/** Видно всё: плитки, «Проверьте», «Клиент не подтвердил», очередь, «Ждём сегодня», прогноз, касса. */
const today = {
  date: "2026-11-04",
  overdue: [row(1, { overdueKop: 710_000, overdueDays: 5 })],
  dueToday: [row(2), row(3)],
  total: {
    amountKop: 710_000,
    acceptedKop: 710_000,
    count: 1,
    reversedKop: 0,
    reversedCount: 0,
    byStaff: [{ name: "Тимур Арчаков", amountKop: 710_000, count: 1 }],
  },
  days: [],
  previousDays: [],
  setup: { tariffs: true, products: true, clients: true, contracts: true, staff: true },
  disputes: [
    {
      contractId: "c-disputed",
      number: "А-000009",
      client: { lastName: "Ахильгова", firstName: "Мадина", phone: null },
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
      client: { lastName: "Аушев", firstName: "Имя1" },
      amountKop: 710_000,
      first: { by: "Тимур Арчаков", at: "2026-11-04T09:00:00.000Z", offline: false },
      second: { by: "Тимур Арчаков", at: "2026-11-04T09:05:00.000Z", offline: false },
      code: null,
    },
  ],
};
const collections = {
  date: "2026-11-04",
  weeks: [{ from: "2026-11-04", to: "2026-11-10", amountKop: 4_260_000, payments: 6 }],
  months: [
    { month: "2026-11", from: "2026-11-04", to: "2026-11-30", amountKop: 4_260_000, payments: 6 },
  ],
  aging: [{ fromDays: 1, toDays: 7, contracts: 1, amountKop: 710_000 }],
  overdueKop: 710_000,
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgMembers).mockReturnValue(sdkOk({ items: [] }));
  vi.mocked(api.getCollections).mockReturnValue(sdkOk(collections));
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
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

describe("«Сегодня» кабинета: блоки по реестру окон", () => {
  it("код блоков — ровно блоки окна в реестре", () => {
    expect(Object.keys(TODAY_BLOCKS).sort()).toEqual(blockIds(WEB_SCREENS.today.blocks).sort());
  });

  it("порядок на экране — как в реестре (плитки дня, «Проверьте», «Клиент не подтвердил», очередь, «Ждём сегодня», прогноз, касса)", async () => {
    vi.mocked(api.getToday).mockReturnValue(sdkOk(today));
    renderApp("/today");
    const forecast = await screen.findByLabelText(new RegExp(`^${T.forecast.title}: `));
    // Порядок — из реестра; до переделки (без реестра) он был тем же — тест
    // прогнан на старом коде. Переставили блок в реестре — тест следует за ним.
    const byBlock: Record<string, () => Element> = {
      glance: () => screen.getByRole("region", { name: t.visual.today.title }),
      received: () => screen.getByLabelText(T.web.received),
      debt: () => screen.getByLabelText(new RegExp(`^${t.visual.today.overdueTitle}: `)),
      wait: () => screen.getByLabelText(T.web.board.waitWho(T.web.board.clients(2))),
      checks: () => screen.getByRole("region", { name: new RegExp(T.checks.title) }),
      disputes: () => screen.getByRole("region", { name: new RegExp(T.disputes) }),
      queue: () => screen.getByRole("region", { name: new RegExp(T.queue.title) }),
      "due-today": () => screen.getByRole("region", { name: new RegExp(`^${T.dueToday}`) }),
      forecast: () => forecast,
      cash: () => screen.getByLabelText(new RegExp(`^${T.toCash}: `)),
    };
    const nodes = blockIds(WEB_SCREENS.today.blocks).flatMap((id) => {
      const find = byBlock[id];
      return find ? [find()] : [];
    });
    expect(nodes).toHaveLength(10);
    expect(inOrder(nodes)).toBe(true);
  });
});
