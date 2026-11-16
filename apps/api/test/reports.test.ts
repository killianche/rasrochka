// «Отчёты» (11.11.2026): портфель, месяцы поступлений против графика, платежи
// вовремя, сотрудники за месяц, возраст долга. Кассиру отчёт закрыт (как прогноз).
import { addDays, businessToday, COLLECTIONS } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { monthStart } from "../src/routes/reports";
import { type CapturedCodes, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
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

describe("начало месяца", () => {
  it("сдвиг через границу года", () => {
    expect(monthStart("2026-11-11")).toBe("2026-11-01");
    expect(monthStart("2026-11-11", 5)).toBe("2026-06-01");
    expect(monthStart("2026-02-28", 3)).toBe("2025-11-01");
    expect(monthStart("2026-01-31", 12)).toBe("2025-01-01");
  });
});

describe("отчёты магазина", () => {
  it("портфель, месяцы, вовремя, сотрудники и возраст долга; кассиру — 403", async () => {
    const today = businessToday();
    const { owner, id } = await flow.activeContract();
    // Первый платёж графика — 40 дней назад: просрочка и «не оплачен» в «вовремя».
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query(
        "update installments set due_date = $2::date + 30 * (seq - 1) where contract_id = $1 and is_active",
        [id, addDays(today, -40)],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    await t.adminPool.query("select public.app_overdue_nightly()");

    const res = await flow.call(owner.orgToken, "GET", "/v1/org/reports");
    expect(res.statusCode).toBe(200);
    const r = res.json();
    expect(r.date).toBe(today);
    expect(r.portfolio.activeContracts).toBe(1);
    expect(r.portfolio.clients).toBe(1);
    expect(r.portfolio.remainingKop).toBeGreaterThan(0);
    expect(r.portfolio.overdueKop).toBeGreaterThan(0);
    expect(r.portfolio.overdueContracts).toBe(1);
    expect(r.months).toHaveLength(COLLECTIONS.reportMonths);
    expect(r.months.at(-1).month).toBe(today.slice(0, 7));
    // Взнос принят сегодня — он в поступлениях текущего месяца; договор — новый.
    expect(r.months.at(-1).collectedKop).toBeGreaterThan(0);
    expect(r.months.at(-1).newContracts).toBe(1);
    expect(r.onTime.days).toBe(COLLECTIONS.reportOnTimeDays);
    expect(r.onTime.due).toBeGreaterThanOrEqual(1);
    expect(r.onTime.unpaid).toBeGreaterThanOrEqual(1);
    expect(r.aging.reduce((s: number, a: { contracts: number }) => s + a.contracts, 0)).toBe(1);
    expect(r.staff).toHaveLength(1);
    expect(r.staff[0].contracts).toBe(1);

    const cashier = await flow.member(owner.orgId, "cashier");
    expect((await flow.call(cashier.orgToken, "GET", "/v1/org/reports")).statusCode).toBe(403);
    const viewer = await flow.member(owner.orgId, "viewer");
    expect((await flow.call(viewer.orgToken, "GET", "/v1/org/reports")).statusCode).toBe(200);
  });
});

describe("отчёт: «Собрали по графику» с 1-го по вчера (разбор «Сейфа» 5а)", () => {
  it("сегодняшние платежи не входят; пришло = платежи + взносы", async () => {
    const today = businessToday();
    const yesterday = addDays(today, -1);
    const { owner, id, personId } = await flow.activeContract();
    // seq 1 — вчера, seq 2 — сегодня, остальные — через месяц и дальше.
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query(
        `update installments set due_date = case seq when 1 then $2::date when 2 then $3::date
           else $3::date + 31 * (seq - 1) end where contract_id = $1 and is_active`,
        [id, yesterday, today],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    await t.adminPool.query("select public.app_contract_recalc($1)", [id]);
    const { rows } = await t.adminPool.query<{ seq: number; amount: string }>(
      "select seq, amount - waived_amount as amount from installments where contract_id = $1 and seq <= 2 order by seq",
      [id],
    );
    const first = Number(rows[0]?.amount);
    const part = Math.floor(first / 2);
    // Часть вчерашнего платежа принесли сегодня — она «собрана по графику».
    const res = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: part, method: "cash", confirmUnusual: true },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    const { rows: down } = await t.adminPool.query<{ kop: string }>(
      "select coalesce(sum(amount), 0) as kop from payments where contract_id = $1 and kind = 'down_payment' and status = 'confirmed'",
      [id],
    );

    const r = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    const sameMonth = yesterday.slice(0, 7) === today.slice(0, 7);
    expect(r.monthToDate).toMatchObject({
      // Сегодняшний seq 2 не входит, пока день не кончился.
      scheduledKop: sameMonth ? first : 0,
      paidKop: sameMonth ? part : 0,
      paymentsKop: part,
      downPaymentsKop: Number(down[0]?.kop),
    });
    expect(r.months.at(-1).collectedKop).toBe(part + Number(down[0]?.kop));
    // Этап 8: «Собрали по графику» людьми — тот же вчерашний платёж и его оплаченная часть.
    const me = r.monthToDate.people.filter((x: { personId: string }) => x.personId === personId);
    expect(me).toEqual(
      sameMonth
        ? [expect.objectContaining({ firstDue: yesterday, dueKop: first, paidKop: part })]
        : [],
    );
    // «Ждём до конца месяца»: сегодняшний seq 2 целиком (следующие — после конца месяца).
    const second = Number(rows[1]?.amount);
    // Вчерашний остаток — ещё в льготных днях (не просрочка): он тоже в «ждём» (ревью ed7eecb).
    const { rows: g } = await t.adminPool.query<{ grace: number }>(
      "select coalesce((tariff_snapshot ->> 'graceDays')::int, 0) as grace from contracts where id = $1",
      [id],
    );
    const inGrace = Number(g[0]?.grace) >= 1 ? first - part : 0;
    expect(r.restOfMonth.waitKop).toBeGreaterThanOrEqual(second + inGrace);
    expect(r.restOfMonth.until.slice(0, 7)).toBe(today.slice(0, 7));
  });

  it("этап 8: просрочка людьми и «ждём до конца месяца» у тех, кто в просрочке", async () => {
    const today = businessToday();
    const { owner, id, personId } = await flow.activeContract();
    // Первый платёж — 20 дней назад, второй — сегодня: просрочка 20 дн. и сегодняшний в «ждём».
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query(
        `update installments set due_date = case seq when 1 then $2::date when 2 then $3::date
           else $3::date + 31 * (seq - 1) end where contract_id = $1 and is_active`,
        [id, addDays(today, -20), today],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    await t.adminPool.query("select public.app_contract_recalc($1)", [id]);
    const { rows } = await t.adminPool.query<{ seq: number; amount: string }>(
      "select seq, amount from installments where contract_id = $1 and seq <= 2 order by seq",
      [id],
    );
    const r = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    const late = r.overduePeople.find((x: { personId: string }) => x.personId === personId);
    expect(late).toMatchObject({ overdueKop: Number(rows[0]?.amount), overdueDays: 20 });
    // Имя — через функцию базы 0082 (persons роль API не читает).
    expect(late.firstName.length).toBeGreaterThan(0);
    expect(late.lastName.length).toBeGreaterThan(0);
    expect(r.restOfMonth.fromLateKop).toBeGreaterThanOrEqual(Number(rows[1]?.amount));
    expect(r.restOfMonth.fromLatePeople).toBeGreaterThanOrEqual(1);
  });
});

describe("отчёт: договоры не в работе в «Собрали по графику» не входят (ревью 5415f6e)", () => {
  it("ждёт подписи и отменённый: их платежи со сроком с 1-го по вчера не в плане", async () => {
    const today = businessToday();
    const yesterday = addDays(today, -1);
    if (yesterday.slice(0, 7) !== today.slice(0, 7)) return; // 1-е число: плана ещё нет.
    const { owner, id } = await flow.awaitingContract();
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query(
        "update installments set due_date = $2::date where contract_id = $1 and seq = 1",
        [id, yesterday],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    const waiting = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    expect(waiting.monthToDate.scheduledKop).toBe(0);
    // Как отмена в базе (0035): статус и нули, график не трогается.
    await t.adminPool.query(
      `update contracts set status = 'cancelled', closed_at = now(), remaining_total = 0,
              overdue_amount = 0, overdue_days = 0, next_due_date = null, next_due_amount = null
        where id = $1`,
      [id],
    );
    const cancelled = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    expect(cancelled.monthToDate.scheduledKop).toBe(0);
  });

  it("отменённый после выдачи — не «выдано» и не «в рассрочку по новым» (ревью ed7eecb)", async () => {
    const { owner, id } = await flow.activeContract();
    const before = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    expect(before.monthToDate.newFinancedKop).toBeGreaterThan(0);
    expect(before.months.at(-1).newContracts).toBe(1);
    await t.adminPool.query(
      `update contracts set status = 'cancelled', closed_at = now(), remaining_total = 0,
              overdue_amount = 0, overdue_days = 0, next_due_date = null, next_due_amount = null
        where id = $1`,
      [id],
    );
    const after = (await flow.call(owner.orgToken, "GET", "/v1/org/reports")).json();
    expect(after.monthToDate.newFinancedKop).toBe(0);
    expect(after.months.at(-1)).toMatchObject({ newContracts: 0, newKop: 0 });
  });
});
