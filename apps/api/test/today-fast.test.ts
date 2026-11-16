// «Сегодня» быстрее (Н-6): ответ на одинаковых данных — тот же, что до
// ускорения (снимок снят на прежней реализации маршрута), касса кассира — только
// своя, «кто сколько принял» — только CASH.allStaffRoles, граница дня — по
// бизнес-поясу (платёж в 23:59 — вчера, в 00:01 — сегодня), приостановленный
// магазин получает «Сегодня» без «Проверьте», а не 500.
import { addDays, businessToday, CASH, COLLECTIONS } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, randomPhone, startApp } from "./support/business";
import { contractFlow, key, nextFifth } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

type Json = Record<string, unknown>;
type Board = Json & {
  date: string;
  checks: unknown[];
  days: { date: string; amountKop: number }[];
  previousDays: { date: string; amountKop: number }[];
  overdue: (Json & { contractId: string; remindedToday: number })[];
  dueToday: (Json & { contractId: string; remindedToday: number })[];
  scheduledTodayKop: number;
  total: Json & { byStaff: { name: string | null; amountKop: number; count: number }[] };
};

/** Мимо заморозки договора и платежа — только в тесте. */
async function raw(sqlText: string, values: unknown[]) {
  const c = await t.adminPool.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(sqlText, values);
  } finally {
    await c.query("set session_replication_role = origin");
    c.release();
  }
}

/** Начало бизнес-дня `d` (полночь по поясу магазина) ± минуты — момент в UTC. */
async function dayStart(d: string, minutes = 0): Promise<string> {
  const { rows } = await t.adminPool.query<{ at: Date }>(
    `select ($1::date::timestamp at time zone public.app_business_tz())
            + make_interval(mins => $2::int) as at`,
    [d, minutes],
  );
  const at = rows[0]?.at;
  if (!at) throw new Error("нет начала дня");
  return at.toISOString();
}

/** Даты графика от `first` через 30 дней — ответ не зависит от длины месяцев. */
async function setSchedule(contractId: string, first: string) {
  await raw(
    `update installments set due_date = $2::date + 30 * (seq - 1) where contract_id = $1 and is_active`,
    [contractId, first],
  );
  await t.adminPool.query("select public.app_overdue_nightly()");
}

let passport = 900_000;

/** Ещё один действующий договор в том же магазине (подпись звонком, взнос наличными). */
async function extraContract(token: string, tariffId: string, lastName: string, firstName: string) {
  const phone = randomPhone().replace("+7928", "+7938");
  const client = await flow.call(token, "POST", "/v1/org/clients", {
    lastName,
    firstName,
    birthDate: "1988-01-15",
    phone,
    passport: { series: "0000", number: String(passport++) },
  });
  expect(client.statusCode, client.body).toBe(201);
  const draft = await flow.call(token, "POST", "/v1/org/contracts", {
    personId: client.json().client.id,
    tariffId,
    items: [{ name: "Холодильник LG", qty: 1, unitPriceKop: 4_599_000 }],
    termMonths: 6,
    downKop: 1_000_000,
    firstDueDate: nextFifth(),
    clauses: [],
  });
  expect(draft.statusCode, draft.body).toBe(201);
  const id = draft.json().id as string;
  expect(
    (await flow.call(token, "POST", `/v1/org/contracts/${id}/goods-inspected`)).statusCode,
  ).toBe(200);
  expect((await flow.call(token, "POST", `/v1/org/contracts/${id}/sign/start`)).statusCode).toBe(
    200,
  );
  const start = await flow.call(token, "POST", `/v1/org/contracts/${id}/confirm/start`);
  const verify = await flow.call(token, "POST", `/v1/org/contracts/${id}/confirm/verify`, {
    otpId: start.json().otpId,
    code: codes.codeFor(phone),
  });
  expect(verify.statusCode, verify.body).toBe(200);
  const active = await flow.call(
    token,
    "POST",
    `/v1/org/contracts/${id}/activate`,
    { downPaymentMethod: "cash" },
    key(),
  );
  expect(active.statusCode, active.body).toBe(200);
  return id;
}

const accept = async (token: string, id: string, amountKop: number) => {
  const res = await flow.call(
    token,
    "POST",
    `/v1/org/contracts/${id}/payments`,
    { amountKop, method: "cash", confirmUnusual: true },
    key(),
  );
  expect(res.statusCode, res.body).toBe(200);
  return res.json().payment.id as string;
};

const reverse = async (token: string, paymentId: string) => {
  const res = await flow.call(token, "POST", `/v1/org/payments/${paymentId}/reverse`, {
    reason: "duplicate",
  });
  expect(res.statusCode, res.body).toBe(200);
};

const confirmedAt = (paymentId: string, at: string) =>
  raw("update payments set confirmed_at = $2::timestamptz where id = $1", [paymentId, at]);

const remindAt = (contractId: string, orgId: string, at: string) =>
  t.adminPool.query(
    `insert into contract_events (contract_id, org_id, type, created_at)
     values ($1, $2, 'contract.reminded', $3::timestamptz)`,
    [contractId, orgId, at],
  );

/**
 * Снимок без случайного: id — по порядку появления, даты — смещением от
 * сегодняшнего дня, телефоны — меткой. Порядок строк и суммы — как есть.
 */
function normalize(board: unknown, today: string): unknown {
  const ids = new Map<string, string>();
  const offset = (d: string) => {
    let n = 0;
    while (addDays(today, n) < d) n += 1;
    while (addDays(today, n) > d) n -= 1;
    return `today${n >= 0 ? "+" : ""}${n}`;
  };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v !== null && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    if (typeof v !== "string") return v;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v)) {
      if (!ids.has(v)) ids.set(v, `id#${ids.size + 1}`);
      return ids.get(v);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return offset(v);
    if (/^\+7\d{10}$/.test(v)) return "<phone>";
    return v;
  };
  return walk(board);
}

interface Store {
  owner: Awaited<ReturnType<typeof flow.activeContract>>["owner"];
  cashier: Awaited<ReturnType<typeof flow.member>>;
  viewer: Awaited<ReturnType<typeof flow.member>>;
  manager: Awaited<ReturnType<typeof flow.member>>;
  overdueId: string;
  dueTodayId: string;
  futureId: string;
}

let store: Store | null = null;

/**
 * Магазин на один снимок: просрочка 40 дней, «ждём сегодня», договор без
 * срока сегодня; платежи кассира и владельца вокруг полуночи, сторно сегодня
 * (принятого сегодня и позавчера), прошлые дни мини-графика, напоминания
 * вчера в 23:59 и сегодня в 00:01.
 */
async function bigBoard(): Promise<Store> {
  if (store) return store;
  const today = businessToday();
  const { owner, id: overdueId } = await flow.activeContract();
  const { rows } = await t.adminPool.query<{ id: string }>(
    "select id from tariffs where org_id = $1",
    [owner.orgId],
  );
  const tariffId = rows[0]?.id as string;
  const dueTodayId = await extraContract(owner.orgToken, tariffId, "Евлоев", "Ахмед");
  const futureId = await extraContract(owner.orgToken, tariffId, "Мальсагов", "Ислам");
  const cashier = await flow.member(owner.orgId, "cashier");
  const viewer = await flow.member(owner.orgId, "viewer");
  const manager = await flow.member(owner.orgId, "manager");
  await t.adminPool.query("update users set display_name = $2 where id = $1", [
    owner.userId,
    "Руслан",
  ]);
  await t.adminPool.query("update users set display_name = $2 where id = $1", [
    cashier.userId,
    "Седа",
  ]);
  await setSchedule(overdueId, addDays(today, -40));
  await setSchedule(dueTodayId, today);
  await setSchedule(futureId, addDays(today, 12));
  // Взносы — давно, вне мини-графика: касса дня — только платежи ниже.
  await raw(
    `update payments set confirmed_at = now() - interval '45 days'
      where org_id = $1 and kind = 'down_payment'`,
    [owner.orgId],
  );

  const start = await dayStart(today, 1);
  const lastNight = await dayStart(today, -1);
  const p1 = await accept(cashier.orgToken, overdueId, 100_000);
  await confirmedAt(p1, start);
  const p2 = await accept(owner.orgToken, overdueId, 150_000);
  await confirmedAt(p2, lastNight);
  const p3 = await accept(owner.orgToken, dueTodayId, 200_000);
  await reverse(owner.orgToken, p3);
  const p4 = await accept(cashier.orgToken, futureId, 50_000);
  await confirmedAt(p4, await dayStart(addDays(today, -3), 600));
  const p5 = await accept(owner.orgToken, futureId, 70_000);
  await confirmedAt(p5, await dayStart(addDays(today, -20), 600));
  const p6 = await accept(owner.orgToken, overdueId, 30_000);
  await reverse(owner.orgToken, p6);
  await confirmedAt(p6, await dayStart(addDays(today, -2), 600));
  const p7 = await accept(manager.orgToken, futureId, 40_000);
  await confirmedAt(p7, await dayStart(today, 600));

  await remindAt(overdueId, owner.orgId, start);
  await remindAt(overdueId, owner.orgId, await dayStart(today, 2));
  await remindAt(overdueId, owner.orgId, lastNight);
  await remindAt(dueTodayId, owner.orgId, await dayStart(today, 5));
  store = { owner, cashier, viewer, manager, overdueId, dueTodayId, futureId };
  return store;
}

const board = async (token: string): Promise<Board> => {
  const res = await flow.call(token, "GET", "/v1/org/today");
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
};

describe("«Сегодня» на одинаковых данных — тот же ответ (Н-6)", () => {
  it("владелец: снимок ответа", async () => {
    const s = await bigBoard();
    expect(normalize(await board(s.owner.orgToken), businessToday())).toMatchSnapshot();
  });

  it("кассир: снимок ответа", async () => {
    const s = await bigBoard();
    expect(normalize(await board(s.cashier.orgToken), businessToday())).toMatchSnapshot();
  });

  it("продавец: снимок ответа", async () => {
    const s = await bigBoard();
    expect(normalize(await board(s.manager.orgToken), businessToday())).toMatchSnapshot();
  });
});

describe("«Сегодня»: касса и граница дня", () => {
  it("кассир видит только свою кассу и свой мини-график, без «кто сколько принял»", async () => {
    const s = await bigBoard();
    const b = await board(s.cashier.orgToken);
    // Сегодня кассир принял только p1 (00:01), сторно его платежей сегодня нет.
    expect(b.total).toMatchObject({
      amountKop: 100_000,
      acceptedKop: 100_000,
      count: 1,
      reversedKop: 0,
      reversedCount: 0,
      byStaff: [],
    });
    const today = businessToday();
    const byDay = new Map([...b.previousDays, ...b.days].map((d) => [d.date, d.amountKop]));
    expect(byDay.get(today)).toBe(100_000);
    expect(byDay.get(addDays(today, -3))).toBe(50_000);
    // Вчерашний платёж владельца и позапрошлый период — не его.
    expect(byDay.get(addDays(today, -1))).toBe(0);
    expect(byDay.get(addDays(today, -20))).toBe(0);
  });

  it("«кто сколько принял» — только ролям CASH.allStaffRoles", async () => {
    const s = await bigBoard();
    const roles = { owner: s.owner, viewer: s.viewer, cashier: s.cashier, manager: s.manager };
    for (const [role, who] of Object.entries(roles)) {
      const b = await board(who.orgToken);
      if (CASH.allStaffRoles.includes(role as "owner")) {
        expect(b.total.byStaff, role).toEqual([
          { name: "Руслан", amountKop: 200_000, count: 1 },
          { name: "Седа", amountKop: 100_000, count: 1 },
          { name: null, amountKop: 40_000, count: 1 },
        ]);
      } else {
        expect(b.total.byStaff, role).toEqual([]);
      }
    }
  });

  it("платёж в 23:59 — вчера, в 00:01 — сегодня; сторно — в день сторно", async () => {
    const s = await bigBoard();
    const b = await board(s.owner.orgToken);
    const today = businessToday();
    // Сегодня приняты p1 (00:01), p3 (сейчас, потом сторно), p7; сторно сегодня — p3 и p6.
    expect(b.total).toMatchObject({
      acceptedKop: 100_000 + 200_000 + 40_000,
      count: 3,
      reversedKop: 200_000 + 30_000,
      reversedCount: 2,
      amountKop: 100_000 + 200_000 + 40_000 - 230_000,
    });
    expect(b.days).toHaveLength(COLLECTIONS.sparkDays);
    expect(b.previousDays).toHaveLength(COLLECTIONS.sparkDays);
    expect(b.days.at(-1)).toEqual({ date: today, amountKop: 100_000 + 40_000 });
    const byDay = new Map([...b.previousDays, ...b.days].map((d) => [d.date, d.amountKop]));
    expect(byDay.get(addDays(today, -1))).toBe(150_000);
    // Сторнированный позавчерашний — не «пришло».
    expect(byDay.get(addDays(today, -2))).toBe(0);
    expect(byDay.get(addDays(today, -20))).toBe(70_000);
    // Напоминания: вчера в 23:59 не считается.
    const overdue = b.overdue.find((r) => r.contractId === s.overdueId);
    expect(overdue?.remindedToday).toBe(2);
    const due = b.dueToday.find((r) => r.contractId === s.dueTodayId);
    expect(due?.remindedToday).toBe(1);
    expect([...b.overdue, ...b.dueToday].map((r) => r.contractId)).not.toContain(s.futureId);
  });

  it("касса дня (/org/cash) — те же границы дня, что «Сегодня»", async () => {
    const s = await bigBoard();
    const today = businessToday();
    const cash = (await flow.call(s.owner.orgToken, "GET", `/v1/org/cash?date=${today}`)).json();
    expect(cash).toMatchObject({ totalKop: 340_000, count: 3, reversedKop: 230_000 });
    const yesterday = (
      await flow.call(s.owner.orgToken, "GET", `/v1/org/cash?date=${addDays(today, -1)}`)
    ).json();
    expect(yesterday).toMatchObject({ totalKop: 150_000, count: 1, reversedKop: 0 });
  });
});

describe("«Сегодня» магазина «только чтение»", () => {
  it("приостановленный магазин: 200, «Проверьте» пусто (не 500)", async () => {
    const { owner } = await flow.activeContract();
    await t.adminPool.query("update orgs set status = 'suspended' where id = $1", [owner.orgId]);
    const b = await board(owner.orgToken);
    expect(b.checks).toEqual([]);
  });

  it("чужой магазин не видит договоров, кассы и мини-графика другого", async () => {
    const s = await bigBoard();
    const { owner } = await flow.activeContract();
    const b = await board(owner.orgToken);
    const ids = [...b.overdue, ...b.dueToday].map((r) => r.contractId);
    expect(ids).not.toContain(s.overdueId);
    expect(ids).not.toContain(s.dueTodayId);
    expect(b.total.byStaff.map((x) => x.name)).not.toContain("Седа");
    // В мини-графике — только свой взнос сегодня.
    const days = [...b.previousDays, ...b.days];
    expect(days.reduce((sum, d) => sum + d.amountKop, 0)).toBe(1_000_000);
    expect(days.at(-1)?.amountKop).toBe(1_000_000);
  });
});

describe("«Сегодня»: «по графику на сегодня» (разбор «Сейфа» 5а)", () => {
  it("Σ платежей со сроком сегодня — оплаченных и нет; просрочка и сторона кассы план не меняют", async () => {
    const { owner, id } = await flow.activeContract();
    const today = businessToday();
    // Первый платёж — сегодня, второй — 10 дней назад (просрочка), остальные — в будущем.
    await raw(
      `update installments set due_date = case seq when 1 then $2::date when 2 then $2::date - 10
         else due_date end where contract_id = $1`,
      [id, today],
    );
    await t.adminPool.query("select public.app_contract_recalc($1)", [id]);
    const { rows } = await t.adminPool.query<{ kop: string }>(
      "select amount - waived_amount as kop from installments where contract_id = $1 and seq = 1",
      [id],
    );
    const planKop = Number(rows[0]?.kop);
    expect(planKop).toBeGreaterThan(0);

    const before = await board(owner.orgToken);
    expect(before.scheduledTodayKop).toBe(planKop);
    // Принесли просрочку (гасит самый старый платёж) — пришло больше, план дня тот же.
    await accept(owner.orgToken, id, planKop);
    const after = await board(owner.orgToken);
    expect(after.scheduledTodayKop).toBe(planKop);
    expect(after.total.amountKop as number).toBeGreaterThanOrEqual(planKop);

    // Чужой магазин сегодняшних платежей этого договора не видит.
    const stranger = await flow.activeContract();
    const { rows: own } = await t.adminPool.query<{ kop: string }>(
      `select coalesce(sum(i.amount - i.waived_amount), 0) as kop from installments i
         join contracts c on c.id = i.contract_id
        where c.org_id = (select org_id from contracts where id = $1)
          and c.status in ('active', 'completed') and i.is_active and i.due_date = $2::date`,
      [stranger.id, today],
    );
    expect((await board(stranger.owner.orgToken)).scheduledTodayKop).toBe(Number(own[0]?.kop));
  });
});

describe("«Сегодня»: «Уже заплатили» по людям (этап 4 «Сейфа»)", () => {
  type Paid = {
    personId: string;
    lastName: string;
    firstName: string;
    amountKop: number;
    contractId: string;
  };
  const paidOf = (b: Board) => b.paidToday as Paid[];
  const sum = (rows: Paid[]) => rows.reduce((s, r) => s + r.amountKop, 0);

  it("владелец: свежие сверху, сторно не считаются, взносы прошлых дней — нет", async () => {
    const s = await bigBoard();
    const b = await board(s.owner.orgToken);
    // Сегодня: p7 продавца (10:00, Мальсагов) и p1 кассира (00:01, договор с просрочкой).
    // p3 принят и сторнирован сегодня — не заплатил; p2 — вчера в 23:59.
    expect(paidOf(b).map((p) => [p.lastName, p.amountKop, p.contractId])).toEqual([
      ["Мальсагов", 40_000, s.futureId],
      [expect.any(String), 100_000, s.overdueId],
    ]);
    // Σ = принято сегодня − сторнированное из принятого сегодня (p3).
    expect(sum(paidOf(b))).toBe((b.total.acceptedKop as number) - 200_000);
    // Итог дня меньше на сторно платежа позавчера (p6): эти деньги вернули, но
    // сегодня их никто не платил — в «Уже заплатили» их нет.
    expect(sum(paidOf(b))).toBe((b.total.amountKop as number) + 30_000);
  });

  it("кассир — только свои приёмы (как касса), продавец — по CASH.allStaffRoles", async () => {
    const s = await bigBoard();
    const mine = paidOf(await board(s.cashier.orgToken));
    expect(mine.map((p) => [p.amountKop, p.contractId])).toEqual([[100_000, s.overdueId]]);
    const manager = paidOf(await board(s.manager.orgToken));
    if (CASH.allStaffRoles.includes("manager")) {
      expect(manager).toHaveLength(2);
    } else {
      expect(manager.map((p) => [p.amountKop, p.contractId])).toEqual([[40_000, s.futureId]]);
    }
  });

  it("два платежа одного человека — одна строка; без сторно сумма = итог дня; чужой магазин не видит", async () => {
    const { owner, id, personId } = await flow.activeContract();
    // Взнос этого договора принят сейчас — тоже «пришло сегодня».
    await accept(owner.orgToken, id, 120_000);
    await accept(owner.orgToken, id, 80_000);
    const p = await accept(owner.orgToken, id, 50_000);
    await reverse(owner.orgToken, p);
    const b = await board(owner.orgToken);
    const rows = paidOf(b);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ personId, contractId: id });
    // Сторно — того же дня: «Уже заплатили» сходится с итогом дня до копейки.
    expect(sum(rows)).toBe(b.total.amountKop);
    expect(rows[0]?.amountKop).toBe((b.total.acceptedKop as number) - 50_000);
    // «Последняя оплата» с суммой (5б): два платежа дня складываются, сторно — нет.
    const list = await flow.call(owner.orgToken, "GET", "/v1/org/contracts?status=active");
    const mine = (list.json().items as Json[]).find((r) => r.id === id);
    expect(mine).toMatchObject({ lastPaidOn: businessToday(), lastPaidKop: 120_000 + 80_000 });

    const stranger = await flow.activeContract();
    const foreign = paidOf(await board(stranger.owner.orgToken));
    expect(foreign.map((r) => r.personId)).not.toContain(personId);
    expect(foreign.map((r) => r.contractId)).toEqual([stranger.id]);
  });
});

describe("«Сегодня»: раздел товара для цвета карточки (этап 3 «Сейфа»)", () => {
  it("goods.section — корень дерева каталога; без раздела — null", async () => {
    const s = await bigBoard();
    const before = await board(s.owner.orgToken);
    const row = [...before.overdue, ...before.dueToday].find((r) => r.contractId === s.overdueId);
    expect((row?.goods as { section: string | null } | undefined)?.section).toBeNull();
    await raw(
      `update contract_items set category_id = (select id from categories where slug = 'smartphones')
        where contract_id = $1`,
      [s.overdueId],
    );
    const after = await board(s.owner.orgToken);
    const again = [...after.overdue, ...after.dueToday].find((r) => r.contractId === s.overdueId);
    expect((again?.goods as { section: string | null } | undefined)?.section).toBe("phones");
  });

  it("раздел третьего уровня — всё равно корень дерева (ревью 374fe65, п. 1)", async () => {
    const s = await bigBoard();
    await raw(
      `insert into categories (slug, name, parent_id)
       select 'iphone-' || substr(md5(random()::text), 1, 8), 'iPhone', id from categories where slug = 'smartphones'
       returning id`,
      [],
    );
    await raw(
      `update contract_items set category_id = (
          select id from categories where name = 'iPhone' order by id desc limit 1)
        where contract_id = $1`,
      [s.overdueId],
    );
    const b = await board(s.owner.orgToken);
    const row = [...b.overdue, ...b.dueToday].find((r) => r.contractId === s.overdueId);
    expect((row?.goods as { section: string | null } | undefined)?.section).toBe("phones");
  });
});

describe("Краткое описание договора: платежи графика (этап 5 «Сейфа»)", () => {
  type Row = {
    nextDueKop: number | null;
    termMonths: number;
    paymentsTotal: number;
    paymentsLeft: number;
    onTime: { kept: number; due: number };
    overdueKop: number;
    monthlyKop: number;
    dueNowKop: number;
    todayKop: number;
    after: { date: string; kop: number } | null;
  };
  const rowOf = async (token: string, personId: string) => {
    const res = await flow.call(token, "GET", `/v1/org/contracts?personId=${personId}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json().items[0] as Row;
  };

  it("осталось платежей и «вовремя N из M» — по наступившим платежам", async () => {
    const { owner, id, personId } = await flow.activeContract();
    const fresh = await rowOf(owner.orgToken, personId);
    expect(fresh.paymentsTotal).toBe(fresh.termMonths);
    expect(fresh.paymentsLeft).toBe(fresh.paymentsTotal);
    expect(fresh.onTime).toEqual({ kept: 0, due: 0 });

    // Первый платёж — сегодня, заплачен сегодня: вовремя 1 из 1.
    await setSchedule(id, businessToday());
    const due = await rowOf(owner.orgToken, personId);
    await accept(owner.orgToken, id, due.nextDueKop as number);
    const paid = await rowOf(owner.orgToken, personId);
    expect(paid.paymentsLeft).toBe(paid.paymentsTotal - 1);
    expect(paid.onTime).toEqual({ kept: 1, due: 1 });

    // Тот же график на 45 дней раньше: первый заплачен с опозданием, второй просрочен.
    await setSchedule(id, addDays(businessToday(), -45));
    const late = await rowOf(owner.orgToken, personId);
    expect(late.paymentsLeft).toBe(late.paymentsTotal - 1);
    expect(late.onTime).toEqual({ kept: 0, due: 2 });
  });

  it("этап 6: получить сейчас, сегодня, платёж в месяц и следующий после сегодня", async () => {
    const { owner, id, personId } = await flow.activeContract();
    const fresh = await rowOf(owner.orgToken, personId);
    expect(fresh.monthlyKop).toBeGreaterThan(0);
    expect(fresh.dueNowKop).toBe(0);
    expect(fresh.todayKop).toBe(0);
    expect(fresh.after?.kop).toBe(fresh.nextDueKop);

    // Первый платёж — сегодня: получить сейчас = сегодняшний платёж; следующий — через 30 дней.
    await setSchedule(id, businessToday());
    const today = await rowOf(owner.orgToken, personId);
    expect(today.dueNowKop).toBe(today.nextDueKop);
    expect(today.todayKop).toBe(today.nextDueKop);
    expect(today.after?.date).toBe(addDays(businessToday(), 30));

    // Сегодняшний заплатили частью: остаток сегодняшнего — и в «сейчас», и в «сегодня».
    await accept(owner.orgToken, id, 100_00);
    const part = await rowOf(owner.orgToken, personId);
    expect(part.todayKop).toBe((today.nextDueKop as number) - 100_00);
    expect(part.dueNowKop).toBe(part.todayKop);

    // График на 45 дней раньше: первый (-45) закрыт не до конца, второй (-15) просрочен —
    // «сейчас» = вся просрочка, сегодняшнего нет, следующий — третий (+15).
    await setSchedule(id, addDays(businessToday(), -45));
    const late = await rowOf(owner.orgToken, personId);
    expect(late.todayKop).toBe(0);
    expect(late.dueNowKop).toBe(late.overdueKop);
    expect(late.after?.date).toBe(addDays(businessToday(), 15));
  });
});
