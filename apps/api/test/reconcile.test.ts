// «Деньги сходятся везде» (разбор цикла 9, угол 1): один договор глазами всех,
// кто на него смотрит — карточка и список кабинета, «Сегодня», приложение
// покупателя (список, договор, «Платежи»), админка «Люди», база и ядро
// packages/core. После любой последовательности операций: цена − списано =
// оплачено + остаток, остаток / просрочка / ближайший платёж одинаковы везде,
// касса за день = принято за день − сторно за день. Всё — через API.
import { randomBytes } from "node:crypto";
import { type InstallmentRow, openOf, remainingOf } from "@rasrochka/core";
import { businessToday } from "@rasrochka/rules";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import { type CapturedCodes, login, randomPhone, startApp } from "./support/business";
import { contractFlow, key, nextFifth } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEY = randomBytes(32).toString("base64");
const ENV = {
  LOG_LEVEL: process.env.TLOG ?? "silent",
  DATA_ENCRYPTION_KEY: KEY,
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;
let adminToken: string;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: ENV }));
  flow = contractFlow(app, codes, t);
  const phone = randomPhone();
  const { secret } = await enrollAdmin(
    t.adminPool,
    new SecretBox(Buffer.from(KEY, "base64")),
    phone,
    "superadmin",
  );
  const s = await login(app, codes, "business", phone);
  const step = await flow.call(s.accessToken, "POST", "/v1/auth/second-step", {
    code: totpCode(secret, totpStep(Date.now())),
  });
  expect(step.statusCode, step.body).toBe(200);
  adminToken = s.accessToken;
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

type Active = Awaited<ReturnType<ReturnType<typeof contractFlow>["activeContract"]>>;
interface Deal extends Active {
  buyer: string;
}

async function deal(): Promise<Deal> {
  const d = await flow.activeContract();
  return { ...d, buyer: await flow.buyerLogin(d.personId, d.phone) };
}

async function get(token: string, url: string) {
  const res = await flow.call(token, "GET", url);
  expect(res.statusCode, `${url}: ${res.body}`).toBe(200);
  return res.json();
}

/** «Прошло время»: сдвинуть график на `days` (как сид демо) и ночной пересчёт. */
async function shift(id: string, days: number) {
  const c = await t.adminPool.connect();
  try {
    await c.query("begin");
    await c.query("set local session_replication_role = replica");
    await c.query("update installments set due_date = due_date + $2::int where contract_id = $1", [
      id,
      days,
    ]);
    await c.query("update contracts set first_due_date = first_due_date + $2::int where id = $1", [
      id,
      days,
    ]);
    await c.query("commit");
  } finally {
    c.release();
  }
  await t.adminPool.query("select public.app_overdue_nightly()");
}

/** Все места, где видны деньги договора, и база. */
async function views(d: Deal) {
  const { owner, id, personId, buyer } = d;
  const card = await get(owner.orgToken, `/v1/org/contracts/${id}`);
  const list = (await get(owner.orgToken, `/v1/org/contracts?q=${card.number}`)).items.find(
    (x: { id: string }) => x.id === id,
  );
  const today = await get(owner.orgToken, "/v1/org/today");
  const todayRow = [...today.overdue, ...today.dueToday].find(
    (x: { contractId: string }) => x.contractId === id,
  );
  const mine = await get(buyer, "/v1/me/contracts");
  const buyerRow = mine.contracts.find((x: { id: string }) => x.id === id);
  const buyerCard = await get(buyer, `/v1/me/contracts/${id}`);
  const pays = await get(buyer, "/v1/me/payments");
  const due = pays.due.filter((x: { contractId: string }) => x.contractId === id);
  const person = await get(adminToken, `/v1/admin/people/${personId}`);
  const admin = person.contracts.find((x: { id: string }) => x.id === id);
  const { rows } = await t.adminPool.query(
    `select c.remaining_total::bigint as remaining, c.status, c.next_due_date::text as next,
            (select coalesce(sum(p.amount), 0) from payments p
              where p.contract_id = c.id and p.status = 'confirmed')::bigint as paid,
            (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0) from installments i
              where i.contract_id = c.id and i.is_active and i.status <> 'cancelled')::bigint as open
       from contracts c where c.id = $1`,
    [id],
  );
  return { card, list, todayRow, buyerRow, buyerCard, due, admin, db: rows[0] };
}

type Views = Awaited<ReturnType<typeof views>>;
const sum = (rows: { [k: string]: number }[], k: string) =>
  rows.reduce((s, r) => s + (r[k] ?? 0), 0);

/** Одни и те же числа во всех местах; ядро — эталон для строк графика. */
function expectSame(v: Views) {
  const { card } = v;
  const closed = card.status !== "active";
  const coreRows: InstallmentRow[] = card.schedule.map(
    (r: {
      seq: number;
      dueDate: string;
      amountKop: number;
      paidKop: number;
      waivedKop: number;
    }) => ({
      seq: r.seq,
      due: r.dueDate,
      amount: BigInt(r.amountKop),
      paid: BigInt(r.paidKop),
      waived: BigInt(r.waivedKop),
    }),
  );
  const remaining = closed ? 0 : Number(remainingOf(coreRows));
  // Остаток
  expect(card.remainingKop, "карточка = ядро").toBe(remaining);
  expect(v.list.remainingKop, "список").toBe(remaining);
  expect(v.buyerRow.remainingKop, "покупатель: список").toBe(remaining);
  expect(v.buyerCard.remainingKop, "покупатель: договор").toBe(remaining);
  expect(v.admin.remainingKop, "админка").toBe(remaining);
  expect(Number(v.db.remaining), "база: договор").toBe(remaining);
  if (!closed) expect(Number(v.db.open), "база: строки").toBe(remaining);
  for (const [i, r] of card.schedule.entries()) {
    expect(r.openKop, `строка ${r.seq} = ядро`).toBe(
      closed ? 0 : Number(openOf(coreRows[i] as InstallmentRow)),
    );
  }
  // Просрочка
  expect(v.list.overdueKop, "список: просрочка").toBe(card.overdueKop);
  expect(v.buyerRow.overdueKop, "покупатель: просрочка").toBe(card.overdueKop);
  expect(v.buyerCard.overdueKop, "покупатель: договор, просрочка").toBe(card.overdueKop);
  expect(v.admin.overdueKop, "админка: просрочка").toBe(card.overdueKop);
  expect(v.list.overdueDays, "список: дни").toBe(v.buyerRow.overdueDays);
  if (card.overdueKop > 0) {
    expect(v.todayRow?.overdueKop, "«Сегодня»: просрочка").toBe(card.overdueKop);
    expect(v.todayRow?.overdueDays, "«Сегодня»: дни").toBe(v.buyerRow.overdueDays);
    expect(v.todayRow?.remainingKop, "«Сегодня»: остаток").toBe(remaining);
  }
  // Ближайший платёж: первая открытая строка
  const next = closed ? undefined : card.schedule.find((r: { openKop: number }) => r.openKop > 0);
  expect(v.list.nextDueDate, "список: дата").toBe(next?.dueDate ?? null);
  expect(v.list.nextDueKop, "список: сумма").toBe(next?.openKop ?? null);
  expect(v.buyerRow.nextDueDate, "покупатель: дата").toBe(next?.dueDate ?? null);
  expect(v.buyerRow.nextDueKop, "покупатель: сумма").toBe(next?.openKop ?? null);
  expect(v.db.next, "база: дата").toBe(next?.dueDate ?? null);
  if (next && !closed) {
    expect(v.due[0]?.dueDate, "«Платежи»: дата").toBe(next.dueDate);
    expect(v.due[0]?.amountKop, "«Платежи»: сумма").toBe(next.openKop);
  }
  // Оплачено и списано: покупатель видит ровно то, что заплатил, и списанное отдельно
  const paidRows = sum(card.schedule, "paidKop");
  const waived = sum(card.schedule, "waivedKop");
  expect(v.buyerCard.paidKop, "покупатель: оплачено = оплачено по графику").toBe(paidRows);
  expect(v.buyerRow.paidKop, "покупатель: список, оплачено").toBe(paidRows);
  expect(v.buyerCard.waivedKop, "покупатель: списано магазином").toBe(waived);
  // Цена − списано = оплачено (взнос и платежи) + остаток
  const paid = Number(v.db.paid);
  if (card.status !== "cancelled") {
    expect(card.totalKop - waived, "цена − списано = оплачено + остаток").toBe(paid + remaining);
  }
}

describe("деньги сходятся везде", () => {
  it("льготные дни: дата прошла вчера — просрочки ещё нет нигде (кабинет = приложение)", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    const first = card.schedule[0].dueDate as string;
    const days = Math.round((Date.parse(first) - Date.parse(businessToday())) / 86_400_000) + 1;
    await shift(d.id, -days);
    const v = await views(d);
    expect(v.buyerCard.overdueKop).toBe(0);
    expect(v.card.overdueKop, "в кабинете — тоже не просрочка").toBe(0);
    expectSame(v);
    // Д-7: и предупреждение 1.26 при новом договоре — тоже не «просрочка».
    const draft = await flow.call(d.owner.orgToken, "POST", "/v1/org/contracts", {
      personId: d.personId,
      tariffId: v.card.tariffId,
      items: [{ name: "Чехол", qty: 1, unitPriceKop: 1_000_000 }],
      termMonths: 6,
      downKop: 300_000,
      firstDueDate: nextFifth(),
      clauses: [],
    });
    expect(draft.statusCode, draft.body).toBe(201);
  });

  it("просрочка после льготных дней: одна сумма и одни дни везде, «Напомнить» — та же сумма", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    const days =
      Math.round(
        (Date.parse(card.schedule[0].dueDate) - Date.parse(businessToday())) / 86_400_000,
      ) + 10;
    await shift(d.id, -days);
    const v = await views(d);
    expect(v.card.overdueKop).toBe(card.schedule[0].amountKop);
    expectSame(v);
    const reminder = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}/reminder`);
    expect(reminder.text.replace(/\s/g, " ")).toContain(
      (card.schedule[0].amountKop / 100).toLocaleString("ru-RU").replace(/\s/g, " "),
    );
  });

  it("простить часть: «оплачено» у покупателя не растёт, списанное — отдельной суммой", async () => {
    const d = await deal();
    const before = await views(d);
    const res = await flow.call(
      d.owner.orgToken,
      "POST",
      `/v1/org/contracts/${d.id}/forgive`,
      {
        kind: "forgive",
        amountKop: 111_111,
        reason: "goodwill",
        expectedRemainingKop: before.card.remainingKop,
      },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    const v = await views(d);
    expect(v.buyerCard.paidKop).toBe(before.buyerCard.paidKop);
    expectSame(v);
  });

  it("отмена в срок: остатка, ближайшего платежа и «Напомнить» нет нигде", async () => {
    const d = await deal();
    const res = await flow.call(d.owner.orgToken, "POST", `/v1/org/contracts/${d.id}/cancel`, {
      reason: "Передумал",
    });
    expect(res.statusCode, res.body).toBe(200);
    const v = await views(d);
    expect(v.card.status).toBe("cancelled");
    expectSame(v);
    const reminder = await flow.call(d.owner.orgToken, "GET", `/v1/org/contracts/${d.id}/reminder`);
    expect(reminder.statusCode).toBe(412);
  });

  it("закрытый договор: «Напомнить» не составляет текст «0 ₽ до …»", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    const res = await flow.call(
      d.owner.orgToken,
      "POST",
      `/v1/org/contracts/${d.id}/payments`,
      { amountKop: card.remainingKop, method: "cash", confirmUnusual: true },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    expectSame(await views(d));
    const reminder = await flow.call(d.owner.orgToken, "GET", `/v1/org/contracts/${d.id}/reminder`);
    expect(reminder.statusCode).toBe(412);
  });

  it("касса: сторно вчерашнего платежа не меняет вчерашний день; сегодня = принято − сторно, и «Сегодня» — то же, даже меньше нуля", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    const pay = await flow.call(
      d.owner.orgToken,
      "POST",
      `/v1/org/contracts/${d.id}/payments`,
      { amountKop: card.schedule[0].amountKop, method: "cash", confirmUnusual: true },
      key(),
    );
    expect(pay.statusCode, pay.body).toBe(200);
    const paymentId = pay.json().payment.id as string;
    // Платёж и взнос приняли вчера (по Москве): как будто вчера, мимо триггеров —
    // только тест. Сегодня в этом магазине не принято ничего.
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      await c.query("set local session_replication_role = replica");
      await c.query(
        "update payments set confirmed_at = confirmed_at - interval '1 day', created_at = created_at - interval '1 day', paid_on = paid_on - 1 where contract_id = $1",
        [d.id],
      );
      await c.query("commit");
    } finally {
      c.release();
    }
    const today = businessToday();
    const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    const dayBefore = await get(d.owner.orgToken, `/v1/org/cash?date=${yesterday}`);
    const todayBefore = await get(d.owner.orgToken, `/v1/org/cash?date=${today}`);
    const rev = await flow.call(
      d.owner.orgToken,
      "POST",
      `/v1/org/payments/${paymentId}/reverse`,
      { reason: "wrong_amount" },
      key(),
    );
    expect(rev.statusCode, rev.body).toBe(200);
    const dayAfter = await get(d.owner.orgToken, `/v1/org/cash?date=${yesterday}`);
    const todayAfter = await get(d.owner.orgToken, `/v1/org/cash?date=${today}`);
    expect(dayAfter.totalKop, "вчерашняя касса не меняется задним числом").toBe(dayBefore.totalKop);
    expect(todayAfter.reversedKop - todayBefore.reversedKop).toBe(card.schedule[0].amountKop);
    expect(todayAfter.netKop, "итог дня = принято − сторно").toBe(
      todayAfter.totalKop - todayAfter.reversedKop,
    );
    expect(todayAfter.netKop).toBe(todayBefore.netKop - card.schedule[0].amountKop);
    // Ревью цикла 9: утром сторно вчерашнего, сегодня ничего не приняли — итог
    // меньше нуля, «Сегодня» отвечает (раньше 500: схема требовала ≥ 0).
    expect(todayAfter.netKop).toBeLessThan(0);
    const day = await get(d.owner.orgToken, "/v1/org/today");
    expect(day.total).toMatchObject({
      amountKop: todayAfter.netKop,
      acceptedKop: todayAfter.totalKop,
      count: todayAfter.count,
      reversedKop: todayAfter.reversedKop,
      reversedCount: todayAfter.reversedCount,
    });
  });

  it("платёж в 00:30 по Москве — в кассе нового дня, не вчерашнего", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    const pay = await flow.call(
      d.owner.orgToken,
      "POST",
      `/v1/org/contracts/${d.id}/payments`,
      { amountKop: card.schedule[0].amountKop, method: "card_transfer" },
      key(),
    );
    const paymentId = pay.json().payment.id as string;
    const today = businessToday();
    const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    // 00:30 по Москве сегодня = 21:30 UTC вчера.
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      await c.query("set local session_replication_role = replica");
      await c.query(
        `update payments set confirmed_at = ($2::date + time '21:30') at time zone 'UTC' where id = $1`,
        [paymentId, yesterday],
      );
      await c.query("commit");
    } finally {
      c.release();
    }
    const cashToday = await get(d.owner.orgToken, `/v1/org/cash?date=${today}`);
    const cashYesterday = await get(d.owner.orgToken, `/v1/org/cash?date=${yesterday}`);
    const method = (x: { byMethod: { method: string; amountKop: number }[] }) =>
      x.byMethod.find((m) => m.method === "card_transfer")?.amountKop ?? 0;
    expect(method(cashToday)).toBeGreaterThanOrEqual(card.schedule[0].amountKop);
    expect(method(cashYesterday)).toBe(0);
    const history = (await get(d.buyer, "/v1/me/payments")).history.find(
      (h: { id: string }) => h.id === paymentId,
    );
    expect(history.paidOn).toBe(today);
  });

  it("Р-15: сверка графика на коммите — раз на договор, а не на каждую строку", async () => {
    const d = await deal();
    const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
    await t.adminPool.query("create table if not exists public.test_balance_calls (id uuid)");
    const { rows } = await t.adminPool.query<{ def: string }>(
      "select pg_get_functiondef('public.app_contract_balance_check(uuid)'::regprocedure) as def",
    );
    const original = rows[0]?.def as string;
    const counted = original.replace(
      /begin\s+select \* into c/,
      "begin\n  insert into public.test_balance_calls values (p_contract);\n  select * into c",
    );
    expect(counted).not.toBe(original);
    await t.adminPool.query(counted);
    try {
      // Весь остаток одним платежом — меняются все строки графика и договор.
      const res = await flow.call(
        d.owner.orgToken,
        "POST",
        `/v1/org/contracts/${d.id}/payments`,
        { amountKop: card.remainingKop, method: "cash", confirmUnusual: true },
        key(),
      );
      expect(res.statusCode, res.body).toBe(200);
    } finally {
      await t.adminPool.query(original);
    }
    const n = await t.adminPool.query<{ n: number }>(
      "select count(*)::int as n from public.test_balance_calls where id = $1",
      [d.id],
    );
    expect(card.schedule.length).toBeGreaterThan(3);
    expect(n.rows[0]?.n).toBe(1);
  });

  it("сверка на коммите (ревью цикла 9): каждый договор транзакции — раз, следующая транзакция сеанса — снова", async () => {
    const a = await deal();
    const b = await deal();
    await t.adminPool.query("create table if not exists public.test_balance_calls (id uuid)");
    const { rows } = await t.adminPool.query<{ def: string }>(
      "select pg_get_functiondef('public.app_contract_balance_check(uuid)'::regprocedure) as def",
    );
    const original = rows[0]?.def as string;
    await t.adminPool.query(
      original.replace(
        /begin\s+select \* into c/,
        "begin\n  insert into public.test_balance_calls values (p_contract);\n  select * into c",
      ),
    );
    const c = await t.adminPool.connect();
    const touch = async () => {
      await c.query("begin");
      // Каждая строка графика обоих договоров — событие сверки.
      await c.query(
        "update installments set amount = amount where contract_id = any ($1::uuid[])",
        [[a.id, b.id]],
      );
      await c.query("update contracts set updated_at = updated_at where id = any ($1::uuid[])", [
        [a.id, b.id],
      ]);
      await c.query("commit");
    };
    try {
      await touch();
      await touch();
    } finally {
      c.release();
      await t.adminPool.query(original);
    }
    const n = await t.adminPool.query<{ id: string; n: number }>(
      "select id, count(*)::int as n from public.test_balance_calls where id = any ($1::uuid[]) group by id",
      [[a.id, b.id]],
    );
    // Два оператора в транзакции, сверка на коммите — по разу на договор; две транзакции — два.
    expect(Object.fromEntries(n.rows.map((r) => [r.id, r.n]))).toEqual({ [a.id]: 2, [b.id]: 2 });
  });

  it("любая последовательность операций: числа сходятся во всех местах (property)", async () => {
    const op = fc.oneof(
      fc.record({ k: fc.constant("pay" as const), part: fc.integer({ min: 1, max: 100 }) }),
      fc.record({ k: fc.constant("reverse" as const) }),
      fc.record({ k: fc.constant("forgive" as const), part: fc.integer({ min: 1, max: 30 }) }),
      fc.record({ k: fc.constant("restructure" as const) }),
      fc.record({ k: fc.constant("returnPart" as const), part: fc.integer({ min: 1, max: 20 }) }),
      fc.record({ k: fc.constant("payoff" as const), discount: fc.integer({ min: 0, max: 5 }) }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 2, maxLength: 6 }), async (ops) => {
        const d = await deal();
        expectSame(await views(d));
        for (const o of ops) {
          const card = await get(d.owner.orgToken, `/v1/org/contracts/${d.id}`);
          if (card.status !== "active" || card.remainingKop === 0) break;
          const rem = card.remainingKop as number;
          const base = `/v1/org/contracts/${d.id}`;
          const expected = { expectedRemainingKop: rem };
          let res: Awaited<ReturnType<typeof flow.call>> | null = null;
          if (o.k === "pay") {
            const amount = Math.max(1, Math.floor((rem * o.part) / 100));
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `${base}/payments`,
              { amountKop: amount, method: "cash", confirmUnusual: true },
              key(),
            );
          } else if (o.k === "reverse") {
            const p = card.payments.find(
              (x: { status: string; kind: string }) =>
                x.status === "confirmed" && x.kind === "regular",
            );
            if (!p) continue;
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `/v1/org/payments/${p.id}/reverse`,
              { reason: "wrong_amount" },
              key(),
            );
            // Сторно после списания запрещено правилами — это не расхождение.
            if (res.statusCode === 409) continue;
          } else if (o.k === "forgive") {
            const amount = Math.max(1, Math.floor((rem * o.part) / 100));
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `${base}/forgive`,
              { kind: "forgive", amountKop: amount, reason: "goodwill", ...expected },
              key(),
            );
          } else if (o.k === "returnPart") {
            const amount = Math.max(1, Math.floor((rem * o.part) / 100));
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `${base}/return`,
              { kind: "return_partial", amountKop: amount, reason: "partial_goods", ...expected },
              key(),
            );
          } else if (o.k === "restructure") {
            const from = card.schedule.find((r: { openKop: number }) => r.openKop > 0)?.seq ?? 1;
            const now = new Date(Date.parse(businessToday()));
            const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 10))
              .toISOString()
              .slice(0, 10);
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `${base}/restructure`,
              {
                kind: "restructure",
                fromSeq: from,
                payments: 3,
                firstDueDate: first,
                reason: "client_request",
                ...expected,
              },
              key(),
            );
            if (res.statusCode === 409 || res.statusCode === 422) continue;
          } else {
            const discount = Math.floor((rem * o.discount) / 100);
            res = await flow.call(
              d.owner.orgToken,
              "POST",
              `${base}/early-payoff`,
              {
                kind: "early_payoff",
                discountKop: discount,
                method: "cash",
                ...(discount > 0 ? { reason: "goodwill" } : {}),
                ...expected,
              },
              key(),
            );
          }
          expect(res.statusCode, `${JSON.stringify(o)}: ${res.body}`).toBe(200);
          expectSame(await views(d));
        }
      }),
      { numRuns: 6, endOnFailure: true },
    );
  }, 240_000);
});
