// Бизнес-время (цикл 6, разбор 2026-11-05-store-first-day, угол 2а): пояс в
// базе — из packages/rules, «сегодня» около полуночи, касса по бизнес-дню,
// догон ночного пересчёта, ближайший платёж в льготные дни, первый платёж не
// дальше 60 дней. Время не замораживаем в PostgreSQL — функции дня проверяем
// на заданных моментах, а данные (даты графика и платежей) сдвигаем.
import { addDays, BUSINESS_TIME, businessToday } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { startOverdueClock } from "../src/db/overdue-clock";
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

const q = async <T = Record<string, unknown>>(text: string, values: unknown[] = []) =>
  (await t.adminPool.query(text, values)).rows as T[];

/** Мимо заморозки договора — только в тесте: сдвиг дат графика и полей договора. */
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

describe("пояс — один источник", () => {
  it("app_business_tz() = BUSINESS_TIME.timeZone (тело пишет runMigrations)", async () => {
    const [row] = await q<{ tz: string; src: string }>(
      "select public.app_business_tz() as tz, p.prosrc as src from pg_proc p where p.proname = 'app_business_tz'",
    );
    expect(row?.tz).toBe(BUSINESS_TIME.timeZone);
    // Константа, а не разбор JSON правил на каждой строке.
    expect(row?.src).not.toContain("app_rules");
  });

  it("ни одна функция базы не держит свой пояс и не зовёт app_msk_*", async () => {
    const rows = await q<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname <> 'app_business_tz'
          and (p.prosrc ~* 'at time zone ''[a-z_]+/[a-z_]+''' or p.prosrc ~ 'app_msk_'
               or p.prosrc ~* '\\mcurrent_date\\M' or p.prosrc ~* 'now\\(\\)\\s*::\\s*date')`,
    );
    expect(rows.map((r) => r.proname)).toEqual([]);
    const old = await q("select 1 from pg_proc where proname like 'app_msk_%'");
    expect(old).toEqual([]);
  });

  it("23:30 и 00:30 по бизнес-поясу — разные дни; конец месяца; 29 февраля", async () => {
    const day = async (at: string) =>
      (
        await q<{ d: string }>("select public.app_business_day($1::timestamptz)::text as d", [at])
      )[0]?.d;
    expect(await day("2026-11-04T20:30:00Z")).toBe("2026-11-04");
    expect(await day("2026-11-04T21:30:00Z")).toBe("2026-11-05");
    expect(await day("2026-11-30T20:59:59Z")).toBe("2026-11-30");
    expect(await day("2026-11-30T21:00:00Z")).toBe("2026-12-01");
    expect(await day("2028-02-28T21:30:00Z")).toBe("2028-02-29");
    expect(await day("2028-02-29T21:30:00Z")).toBe("2028-03-01");
    const [today] = await q<{ d: string }>("select public.app_business_today()::text as d");
    expect(today?.d).toBe(businessToday());
  });
});

describe("касса и «Сегодня» около полуночи", () => {
  it("платёж в 23:59 — в кассе этого дня, в 00:01 — следующего", async () => {
    const { owner, id, card } = await flow.activeContract();
    const amount = card.schedule[0].amountKop as number;
    const a = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: 10_000, method: "cash" },
      key(),
    );
    const b = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: amount - 10_000, method: "cash" },
      key(),
    );
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    // 23:59 и 00:01 по бизнес-поясу 10 марта 2027 (UTC+3 → 20:59 и 21:01 UTC).
    await raw(`update payments set confirmed_at = $2::timestamptz where id = $1`, [
      a.json().payment.id,
      "2027-03-10T20:59:00Z",
    ]);
    await raw(`update payments set confirmed_at = $2::timestamptz where id = $1`, [
      b.json().payment.id,
      "2027-03-10T21:01:00Z",
    ]);
    const cash = async (date: string) =>
      (await flow.call(owner.orgToken, "GET", `/v1/org/cash?date=${date}`)).json();
    const evening = await cash("2027-03-10");
    const night = await cash("2027-03-11");
    expect(evening).toMatchObject({ date: "2027-03-10", totalKop: 10_000, count: 1 });
    expect(night).toMatchObject({ date: "2027-03-11", totalKop: amount - 10_000, count: 1 });
  });

  it("день графика прошёл, ночной пересчёт не запускался — догон ставит просрочку", async () => {
    const { owner, id } = await flow.activeContract();
    // Как будто 10 дней назад: первая строка просрочена (льготные 3 дня прошли),
    // а выводимые поля договора — вчерашние (ночной таймер не сработал).
    const [first] = await q<{ due: string }>(
      "select due_date::text as due from installments where contract_id = $1 and seq = 1",
      [id],
    );
    const shift =
      Math.round((Date.parse(first?.due ?? "") - Date.parse(businessToday())) / 86_400_000) + 10;
    await raw(`update installments set due_date = due_date - $2::int where contract_id = $1`, [
      id,
      shift,
    ]);
    await q("delete from app_clock");
    const before = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(before.overdue.map((r: { contractId: string }) => r.contractId)).not.toContain(id);

    const log = { info: () => undefined, error: () => undefined };
    const clock = startOverdueClock(t.appPool, log, 3600);
    clock.stop();
    expect(await clock.first).toBeGreaterThan(0);
    // Второй раз за день — ничего не делает.
    expect(await clock.tick()).toBe(-1);
    const after = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    const row = after.overdue.find((r: { contractId: string }) => r.contractId === id);
    expect(row?.overdueDays).toBe(10);
  });
});

describe("ближайший платёж покупателя в льготные дни (К-1)", () => {
  it("срок вчера, льготные 3 дня — платёж остаётся ближайшим с пометкой late", async () => {
    const { id, personId, phone } = await flow.activeContract();
    const [first] = await q<{ due: string }>(
      "select due_date::text as due from installments where contract_id = $1 and seq = 1",
      [id],
    );
    const shift =
      Math.round((Date.parse(first?.due ?? "") - Date.parse(businessToday())) / 86_400_000) + 1;
    await raw(`update installments set due_date = due_date - $2::int where contract_id = $1`, [
      id,
      shift,
    ]);
    await t.adminPool.query("select public.app_overdue_nightly()");
    const token = await flow.buyerLogin(personId, phone);
    const home = (await flow.call(token, "GET", "/v1/me/contracts")).json();
    expect(home.summary.overdueKop).toBe(0);
    expect(home.summary.next).toMatchObject({
      contractId: id,
      date: addDays(businessToday(), -1),
      late: true,
    });

    // Льготные дни прошли — просрочка на плашке, ближайший — следующая строка.
    await raw(`update installments set due_date = due_date - 3 where contract_id = $1`, [id]);
    await t.adminPool.query("select public.app_overdue_nightly()");
    const later = (await flow.call(token, "GET", "/v1/me/contracts")).json();
    expect(later.summary.overdueKop).toBeGreaterThan(0);
    expect(later.summary.next.late).toBe(false);
    expect(later.summary.next.date >= businessToday()).toBe(true);
  });
});

describe("первый платёж — не дальше 60 дней (04 §5, В-6)", () => {
  it("61 день — отказ, 60 — можно, сегодня — нельзя", async () => {
    const { owner } = await flow.activeContract();
    const [{ tariff, person } = { tariff: "", person: "" }] = await q<{
      tariff: string;
      person: string;
    }>(
      `select t.id as tariff, oc.person_id as person from tariffs t join org_clients oc on oc.org_id = t.org_id
        where t.org_id = $1 limit 1`,
      [owner.orgId],
    );
    const draft = (firstDueDate: string) =>
      flow.call(owner.orgToken, "POST", "/v1/org/contracts", {
        personId: person,
        tariffId: tariff,
        items: [{ name: "Чайник", qty: 1, unitPriceKop: 500_000 }],
        termMonths: 6,
        downKop: 100_000,
        firstDueDate,
        clauses: [],
      });
    // Ближайшие даты с числом ≤ 28 на границах окна.
    const within = (from: number, step: number) => {
      let d = addDays(businessToday(), from);
      while (Number(d.slice(8)) > 28) d = addDays(d, step);
      return d;
    };
    expect((await draft(within(60, -1))).statusCode).toBe(201);
    expect((await draft(within(61, 1))).statusCode).toBe(400);
    expect((await draft(businessToday())).statusCode).toBe(400);
  });
});
