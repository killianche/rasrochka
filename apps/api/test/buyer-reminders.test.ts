// Напоминания покупателю (E1.7, D-133, 0075): план по датам (за 3 дня, день
// платежа, просрочка), идемпотентность, лимит в день, оплаченное и закрытое не
// напоминается, «трудности» и «выключил» соблюдаются; тихие часы и джума; push в
// приложение покупателя одним сообщением со списком; каскад в SMS (нет
// телефона, не открыл за 4 ч, нет приложения); в тексте нет имени, номера
// договора и товаров; магазин видит «напомнили» только по своим договорам;
// фоновые функции не вызываются от имени пользователя.
import { randomUUID } from "node:crypto";
import {
  BUYER_REMINDERS,
  clientHref,
  findForbiddenWords,
  findThreats,
  NOTIFICATION_PREFS_BY_APP,
  NOTIFICATIONS,
} from "@rasrochka/rules";
import { t as texts } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { sqlState } from "../src/db/sql-state";
import type { PushDelivery, PushProvider, PushSender, PushTarget } from "../src/notify/push/sender";
import type { PushMessage } from "../src/notify/push/types";
import { type ReminderRow, reminderInfo } from "../src/notify/reminders";
import type { SmsResult, SmsSender } from "../src/notify/sms";
import { bearer, type CapturedCodes, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { setPlanTime } from "./support/plan-clock";

class RecordingPush implements PushSender {
  readonly name = "test";
  sent: { target: PushTarget; message: PushMessage }[] = [];
  fail = false;
  supports(provider: PushProvider): boolean {
    return provider === "apns" || provider === "fcm";
  }
  async send(target: PushTarget, message: PushMessage): Promise<PushDelivery> {
    if (this.fail) return { ok: false, gone: false, error: "нет ответа" };
    this.sent.push({ target, message });
    return { ok: true, gone: false };
  }
}

class RecordingSms implements SmsSender {
  readonly name = "test";
  sent: { phone: string; text: string }[] = [];
  async send(phone: string, text: string): Promise<SmsResult> {
    this.sent.push({ phone, text });
    return { ok: true, providerId: `t:${this.sent.length}` };
  }
}

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
const push = new RecordingPush();
const sms = new RecordingSms();

beforeAll(async () => {
  t = await createTestDatabase();
  // План — как в ночном пересчёте (06:00), а не по часам на стене.
  await setPlanTime(t.adminPool, "06:00");
  ({ app, codes } = await startApp(t, {
    push,
    sms,
    env: {
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
      PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
    },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

beforeEach(async () => {
  push.sent = [];
  push.fail = false;
  sms.sent = [];
  // Каждый тест — с чистой очередью напоминаний.
  await t.adminPool.query("delete from notifications where plan_day is not null");
  // Договоры прошлых тестов — со сроками далеко впереди: план видит только свои.
  await raw("update installments set due_date = public.app_business_today() + 300 + seq");
});

/** Без триггеров: сдвинуть срок или отметить оплату строки графика. */
async function raw(text: string, values: unknown[] = []) {
  const c = await t.adminPool.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(text, values);
  } finally {
    await c.query("set session_replication_role = origin");
    c.release();
  }
}

/** Строка seq договора — со сроком «сегодня + offset» (остальные — далеко впереди). */
async function dueIn(contractId: string, offsets: Record<number, number>) {
  await raw(
    "update installments set due_date = public.app_business_today() + 200 + seq where contract_id = $1",
    [contractId],
  );
  for (const [seq, off] of Object.entries(offsets)) {
    await raw(
      "update installments set due_date = public.app_business_today() + $3::int where contract_id = $1 and seq = $2",
      [contractId, Number(seq), off],
    );
  }
  // Сводка договора («Сегодня» магазина) — по новым срокам.
  await t.adminPool.query("select public.app_contract_recalc($1)", [contractId]);
}

const plan = async () =>
  Number(
    (
      await t.adminPool.query<{ n: number }>(
        "select public.app_reminders_plan(public.app_business_today()) as n",
      )
    ).rows[0]?.n,
  );

type Row = {
  code: string;
  channel: string;
  status: string;
  error: string | null;
  contract_id: string;
  person_id: string;
};
const rowsOf = async (personId: string): Promise<Row[]> =>
  (
    await t.adminPool.query<Row>(
      `select code, channel, status, error, contract_id, person_id from notifications
        where plan_day is not null and person_id = $1 order by code, channel`,
      [personId],
    )
  ).rows;

/** Тихие часы в тестах не ждём: запланированное — «созрело». */
async function deliver() {
  await t.adminPool.query(
    "update notifications set scheduled_for = now() where plan_day is not null and status = 'queued'",
  );
  await app.pushDispatcher.drain();
}

/** Покупатель вошёл в приложение и дал телефону push. */
async function buyerWithPhone(personId: string, phone: string) {
  const token = await flow.buyerLogin(personId, phone);
  const res = await app.inject({
    method: "POST",
    url: "/v1/me/devices",
    headers: bearer(token),
    payload: { provider: "fcm", token: randomUUID(), app: "client", platform: "android" },
  });
  expect(res.statusCode, res.body).toBe(200);
  return token;
}

describe("когда можно слать", () => {
  const at = async (moment: string) =>
    (
      await t.adminPool.query<{ v: string }>(
        "select to_char(app_reminder_at($1::timestamptz) at time zone public.app_business_tz(), 'YYYY-MM-DD HH24:MI') as v",
        [moment],
      )
    ).rows[0]?.v;

  it("10:00 во вторник — сразу; 22:00 — в 09:00 утра; пятница 12:30 — в 14:00 (джума)", async () => {
    expect(await at("2026-11-17 10:00+03")).toBe("2026-11-17 10:00");
    expect(await at("2026-11-17 22:00+03")).toBe("2026-11-18 09:00");
    expect(await at("2026-11-20 12:30+03")).toBe(
      `2026-11-20 ${String(BUYER_REMINDERS.friday.toHour).padStart(2, "0")}:00`,
    );
    expect(await at("2026-11-20 11:59+03")).toBe("2026-11-20 11:59");
  });
});

describe("план", () => {
  it("план ночью — на sendHour; после начала тихих часов — не ставится, день отмечен", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await t.adminPool.query(
      `insert into app_clock (id, recalc_day, reminders_day) values (true, public.app_business_today(), null)
        on conflict (id) do update set recalc_day = excluded.recalc_day, reminders_day = null`,
    );
    try {
      await setPlanTime(t.adminPool, `${NOTIFICATIONS.quiet.fromHour}:30`);
      expect(await plan()).toBe(0);
      expect(await rowsOf(a.personId)).toEqual([]);
      const { rows: clock } = await t.adminPool.query<{ ok: boolean }>(
        "select reminders_day = public.app_business_today() as ok from app_clock",
      );
      expect(clock[0]?.ok).toBe(true);

      await setPlanTime(t.adminPool, "06:00");
      expect(await plan()).toBe(1);
      const { rows: at } = await t.adminPool.query<{ h: number }>(
        `select extract(hour from scheduled_for at time zone public.app_business_tz())::int as h
           from notifications where person_id = $1`,
        [a.personId],
      );
      expect(at.map((r) => r.h)).toEqual([BUYER_REMINDERS.sendHour]);
    } finally {
      await setPlanTime(t.adminPool, "06:00");
    }
  });

  it("день платежа, за 3 дня и просрочка — по датам; повтор плана ничего не добавляет", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: -3, 2: 0 });
    expect(await plan()).toBe(2);
    expect((await rowsOf(a.personId)).map((r) => [r.code, r.channel])).toEqual([
      ["overdue.d3", "push"],
      ["payment.due_today", "push"],
    ]);
    expect(await plan()).toBe(0);
    expect(await rowsOf(a.personId)).toHaveLength(2);

    const b = await flow.activeContract();
    await buyerWithPhone(b.personId, b.phone);
    await dueIn(b.id, { 1: 3 });
    await plan();
    expect((await rowsOf(b.personId)).map((r) => r.code)).toEqual(["payment.reminder_before"]);
  });

  it(`не больше ${BUYER_REMINDERS.perPersonDay} разных напоминаний человеку в день — важные первыми`, async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: -3, 2: 0, 3: 3 });
    await plan();
    expect((await rowsOf(a.personId)).map((r) => r.code)).toEqual([
      "overdue.d3",
      "payment.due_today",
    ]);
  });

  it("оплаченный платёж, закрытый договор, «форс-мажор» — без напоминаний", async () => {
    const paid = await flow.activeContract();
    await dueIn(paid.id, { 1: 0 });
    await raw("update installments set paid_amount = amount where contract_id = $1 and seq = 1", [
      paid.id,
    ]);
    const closed = await flow.activeContract();
    await dueIn(closed.id, { 1: 0 });
    await raw("update contracts set status = 'completed' where id = $1", [closed.id]);
    const paused = await flow.activeContract();
    await dueIn(paused.id, { 1: 0 });
    await raw(
      `update contracts set delinquency_status = 'force_majeure', delinquency_reason = 'Пожар',
            delinquency_set_at = now() where id = $1`,
      [paused.id],
    );
    await plan();
    for (const c of [paid, closed, paused]) expect(await rowsOf(c.personId)).toEqual([]);
  });

  it("«трудности» — без просрочки, но день платежа напоминается", async () => {
    const h = await flow.activeContract();
    await buyerWithPhone(h.personId, h.phone);
    await dueIn(h.id, { 1: -7, 2: 0 });
    await raw(
      `update contracts set delinquency_status = 'hardship', delinquency_reason = 'Болезнь',
            delinquency_set_at = now() where id = $1`,
      [h.id],
    );
    await plan();
    expect((await rowsOf(h.personId)).map((r) => r.code)).toEqual(["payment.due_today"]);
  });

  it("праздников нет (D-141): таблица удалена, просрочка напоминается в любой день", async () => {
    const reg = await t.adminPool.query("select to_regclass('public.holidays') as t");
    expect(reg.rows[0].t).toBeNull();
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: -7, 2: 0 });
    await plan();
    expect((await rowsOf(a.personId)).map((r) => r.code).sort()).toEqual(
      ["overdue.d7", "payment.due_today"].sort(),
    );
  });

  it("выключил «Напоминать заранее» — за 3 дня не планируется", async () => {
    const a = await flow.activeContract();
    const token = await buyerWithPhone(a.personId, a.phone);
    const off = await flow.call(token, "PUT", "/v1/me/notification-prefs/payment.reminder_before", {
      enabled: false,
    });
    expect(off.statusCode, off.body).toBe(200);
    await dueIn(a.id, { 1: 3 });
    await plan();
    expect(await rowsOf(a.personId)).toEqual([]);
  });

  it("без приложения — SMS только дня платежа и просрочки; магазин выключил SMS — ничего", async () => {
    const a = await flow.activeContract();
    await dueIn(a.id, { 1: 0, 2: 3 });
    await plan();
    expect((await rowsOf(a.personId)).map((r) => [r.code, r.channel])).toEqual([
      ["payment.due_today", "sms"],
    ]);

    const b = await flow.activeContract();
    await t.adminPool.query(
      `update orgs set settings = settings || '{"reminderSms": false}'::jsonb where id = $1`,
      [b.owner.orgId],
    );
    await dueIn(b.id, { 1: 0 });
    await plan();
    expect(await rowsOf(b.personId)).toEqual([]);
  });
});

describe("отправка", () => {
  it("push покупателю: магазин, сумма, касание — договор; без имени, номера, товара; журнал и «Сегодня» магазина", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await plan();
    await deliver();
    expect(push.sent).toHaveLength(1);
    const [{ target, message }] = push.sent as [(typeof push.sent)[number]];
    expect(target.app).toBe("client");
    expect(message.title).toBe(texts.notifications.reminders.title("payment.due_today"));
    expect(message.body).toMatch(/^Сегодня платёж \d[\d\s]*\s₽ в «/);
    expect(message.data).toMatchObject({
      type: "payment.reminder",
      contractId: a.id,
      path: clientHref("contract", { id: a.id }),
    });
    const all = JSON.stringify(message);
    expect(all).not.toContain("Мурад");
    expect(all).not.toContain("Аушев");
    expect(all).not.toContain("Samsung");
    expect(all).not.toContain(a.phone);
    expect(all).not.toContain(String(a.card.number));
    expect((await rowsOf(a.personId))[0]).toMatchObject({ status: "sent" });

    const { rows } = await t.adminPool.query<{ payload: unknown }>(
      "select payload from contract_events where contract_id = $1 and type = 'contract.auto_reminded'",
      [a.id],
    );
    expect(rows.map((r) => r.payload)).toEqual([{ code: "payment.due_today", channel: "push" }]);
    const today = await flow.call(a.owner.orgToken, "GET", "/v1/org/today");
    expect(today.statusCode, today.body).toBe(200);
    const body = today.json();
    const row = [...body.dueToday, ...body.overdue].find(
      (r: { contractId: string }) => r.contractId === a.id,
    );
    expect(row).toMatchObject({ autoReminded: "push" });

    // Чужой магазин о напоминании не знает.
    const other = await flow.activeContract();
    const theirs = await flow.call(other.owner.orgToken, "GET", "/v1/org/today");
    expect(JSON.stringify(theirs.json())).not.toContain(a.id);
  });

  it("два магазина в один день — одно сообщение со списком; «Показывать суммы» выкл — без сумм", async () => {
    const a = await flow.activeContract();
    const token = await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    const b = await flow.activeContract();
    // Тот же человек во втором магазине: договор на него же.
    await raw("update contracts set person_id = $1 where id = $2", [a.personId, b.id]);
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3) on conflict do nothing`,
      [b.owner.orgId, a.personId, a.phone],
    );
    await dueIn(b.id, { 1: 0 });
    const off = await flow.call(token, "PUT", "/v1/me/notification-prefs/notifications.amounts", {
      enabled: false,
    });
    expect(off.statusCode, off.body).toBe(200);
    await plan();
    await deliver();
    expect(push.sent).toHaveLength(1);
    const body = push.sent[0]?.message.body ?? "";
    expect(body).toMatch(/^Сегодня платежи: «.+» и «.+»$/);
    expect(body).not.toContain("₽");
    expect(push.sent[0]?.message.data.path).toBe(clientHref("installments"));
  });

  it("оплатил до отправки — напоминание снимается", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await plan();
    await raw("update installments set paid_amount = amount where contract_id = $1 and seq = 1", [
      a.id,
    ]);
    await deliver();
    expect(push.sent).toEqual([]);
    expect(await rowsOf(a.personId)).toMatchObject([{ status: "cancelled", error: "paid" }]);
  });

  it("нет приложения — SMS в один сегмент, без имени", async () => {
    const a = await flow.activeContract();
    await t.adminPool.query("update orgs set name = $2 where id = $1", [
      a.owner.orgId,
      "Строительные материалы и всё для дома у Магомеда",
    ]);
    await dueIn(a.id, { 1: 0 });
    await plan();
    await deliver();
    expect(sms.sent).toHaveLength(1);
    const text = sms.sent[0]?.text ?? "";
    expect(text.length).toBeLessThanOrEqual(BUYER_REMINDERS.smsMaxChars);
    expect(text).toMatch(/^Сегодня платёж \d/);
    expect(text).not.toContain("Мурад");
    expect(sms.sent[0]?.phone).toBe(a.phone);
  });

  it("каскад: push некуда — SMS сразу; не открыл за 4 ч — SMS; открыл — SMS не нужна", async () => {
    // Вошёл, но телефона с push нет.
    const a = await flow.activeContract();
    await flow.buyerLogin(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await plan();
    await deliver();
    await deliver();
    expect((await rowsOf(a.personId)).map((r) => [r.channel, r.status, r.error])).toEqual([
      ["push", "cancelled", "no_device"],
      ["sms", "sent", null],
    ]);

    // Push ушёл, приложение не открыто 5 ч.
    const b = await flow.activeContract();
    await buyerWithPhone(b.personId, b.phone);
    await dueIn(b.id, { 1: -3 });
    await plan();
    await deliver();
    await t.adminPool.query(
      "update notifications set sent_at = now() - interval '5 hours' where person_id = $1",
      [b.personId],
    );
    await deliver();
    await deliver();
    expect((await rowsOf(b.personId)).map((r) => [r.channel, r.status])).toEqual([
      ["push", "sent"],
      ["sms", "sent"],
    ]);

    // Push ушёл, покупатель открыл приложение — SMS нет.
    const c = await flow.activeContract();
    const token = await buyerWithPhone(c.personId, c.phone);
    await dueIn(c.id, { 1: 0 });
    await plan();
    await deliver();
    const opened = await flow.call(token, "POST", "/v1/me/notifications/opened");
    expect(opened.json(), opened.body).toEqual({ read: 1 });
    await t.adminPool.query(
      "update notifications set sent_at = now() - interval '5 hours' where person_id = $1",
      [c.personId],
    );
    await deliver();
    expect((await rowsOf(c.personId)).map((r) => [r.channel, r.status])).toEqual([
      ["push", "read"],
    ]);
  });

  it("push, исчерпавший попытки (обработчик падал), — каскад в SMS", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await plan();
    await t.adminPool.query(
      "update notifications set attempts = 3, locked_at = null where person_id = $1",
      [a.personId],
    );
    await deliver();
    await deliver();
    expect((await rowsOf(a.personId)).map((r) => [r.channel, r.status, r.error])).toEqual([
      ["push", "failed", "attempts"],
      ["sms", "sent", null],
    ]);
    expect(push.sent).toEqual([]);
  });

  it("план дня не прошёл в ночном пересчёте — очередь API догоняет", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await t.adminPool.query(
      `insert into app_clock (id, recalc_day, reminders_day) values (true, public.app_business_today(), null)
        on conflict (id) do update set recalc_day = excluded.recalc_day, reminders_day = null`,
    );
    await app.pushDispatcher.drain();
    expect((await rowsOf(a.personId)).map((r) => r.code)).toEqual(["payment.due_today"]);
    const { rows } = await t.adminPool.query<{ ok: boolean }>(
      "select reminders_day = public.app_business_today() as ok from app_clock",
    );
    expect(rows[0]?.ok).toBe(true);
  });

  it("push «за 3 дня» не уходит в SMS, даже если push не дошёл", async () => {
    const a = await flow.activeContract();
    await flow.buyerLogin(a.personId, a.phone);
    await dueIn(a.id, { 1: 3 });
    await plan();
    await deliver();
    expect((await rowsOf(a.personId)).map((r) => [r.channel, r.status])).toEqual([
      ["push", "cancelled"],
    ]);
    expect(sms.sent).toEqual([]);
  });
});

describe("права", () => {
  it("настройки — своего приложения; «открыто» — только покупатель", async () => {
    const a = await flow.activeContract();
    const token = await buyerWithPhone(a.personId, a.phone);
    const mine = await flow.call(token, "GET", "/v1/me/notification-prefs");
    expect(mine.json().items.map((i: { code: string }) => i.code)).toEqual([
      ...NOTIFICATION_PREFS_BY_APP.client,
    ]);
    const wrong = await flow.call(token, "PUT", "/v1/me/notification-prefs/application.new", {
      enabled: false,
    });
    expect(wrong.statusCode).toBe(400);
    const staff = await flow.call(
      a.owner.orgToken,
      "PUT",
      "/v1/me/notification-prefs/payment.reminder_before",
      { enabled: false },
    );
    expect(staff.statusCode).toBe(400);
    const opened = await flow.call(a.owner.orgToken, "POST", "/v1/me/notifications/opened");
    expect(opened.statusCode).toBe(403);
  });

  it("магазин напрямую видит только свои SMS, а не push покупателю («прочитал», «выключил»)", async () => {
    const a = await flow.activeContract();
    await buyerWithPhone(a.personId, a.phone);
    await dueIn(a.id, { 1: 0 });
    await plan();
    const seen = await withRlsContext(
      t.appDb,
      { userId: a.owner.userId, orgId: a.owner.orgId, surface: "business" },
      (tx) =>
        tx.execute<{ n: number }>(
          sql`select count(*)::int as n from public.notifications where plan_day is not null`,
        ),
    );
    expect(seen.rows[0]?.n).toBe(0);
  });

  it("план, очередь и итог — только фоновая работа API, не от имени пользователя", async () => {
    const a = await flow.activeContract();
    for (const call of [
      sql`select public.app_reminders_plan(current_date)`,
      sql`select * from public.app_reminder_claim(5, '{push,sms}')`,
      sql`select public.app_reminder_done('{}'::uuid[], now(), 'sent', null, null, '{}'::uuid[], false)`,
      sql`select public.app_reminder_expire()`,
      sql`select public.app_reminder_fallback()`,
      sql`select public.app_reminders_catch_up()`,
    ]) {
      const err = await withRlsContext(
        t.appDb,
        { userId: a.owner.userId, orgId: a.owner.orgId, surface: "business" },
        (tx) => tx.execute(call),
      ).catch((e: unknown) => e);
      expect(sqlState(err)).toBe("42501");
    }
  });
});

describe("тексты", () => {
  const row = (over: Partial<ReminderRow>): ReminderRow => ({
    id: randomUUID(),
    grp: "g",
    channel: "push",
    code: "payment.due_today",
    contract_id: randomUUID(),
    org_id: "o1",
    store: "Электроника",
    left_kop: "710000",
    due_date: "2026-11-20",
    seller: "Ибрагим",
    show_amounts: true,
    phone: null,
    devices: [],
    silent: false,
    locked_at: "",
    ...over,
  });

  it("каждый код: без запрещённых слов и угроз; SMS — один сегмент", () => {
    for (const { code } of BUYER_REMINDERS.schedule) {
      for (const rows of [
        [row({ code })],
        [row({ code }), row({ code, org_id: "o2", store: "Мебель Магас" })],
        [
          row({
            code,
            show_amounts: false,
            store: "Очень длинное название магазина строительных материалов",
          }),
        ],
      ]) {
        const info = reminderInfo(rows);
        const body = texts.notifications.reminders.body(info);
        const text = texts.notifications.reminders.sms(info, BUYER_REMINDERS.smsMaxChars);
        for (const s of [body, text, texts.notifications.reminders.title(code)]) {
          expect(findForbiddenWords(s), s).toEqual([]);
          expect(findThreats(s), s).toEqual([]);
        }
        expect(text.length, text).toBeLessThanOrEqual(BUYER_REMINDERS.smsMaxChars);
      }
    }
  });

  it("«за 3 дня» — от продавца, оформившего договор (D-048)", () => {
    const info = reminderInfo([row({ code: "payment.reminder_before" })]);
    expect(texts.notifications.reminders.body(info)).toBe(
      "Ибрагим из «Электроника» напоминает: 20 ноября платёж 7 100 ₽",
    );
  });
});
