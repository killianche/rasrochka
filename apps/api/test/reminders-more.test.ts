// Доделки E1.7 (D-134, 0076): переключатель SMS магазина (владелец, аудит,
// план и очередь его слушают, счётчик за месяц); утренняя сводка сотрудникам
// с правом (выключил — нет, цифры только своего магазина, без имён); push
// поручителю о просрочке (порог дней, «трудности», без имени покупателя и
// сумм, один на эпизод); журнал отправок админки без текстов и номеров.
import { randomUUID } from "node:crypto";
import { CONTRACTS, NOTIFICATIONS } from "@rasrochka/rules";
import { t as texts } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import { withRlsContext } from "../src/db/rls";
import { sqlState } from "../src/db/sql-state";
import { noticeMessage } from "../src/notify/push/dispatcher";
import type { PushDelivery, PushProvider, PushSender, PushTarget } from "../src/notify/push/sender";
import type { PushMessage } from "../src/notify/push/types";
import type { SmsResult, SmsSender } from "../src/notify/sms";
import { bearer, type CapturedCodes, login, randomPhone, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { setPlanTime } from "./support/plan-clock";

class RecordingPush implements PushSender {
  readonly name = "test";
  sent: { target: PushTarget; message: PushMessage }[] = [];
  supports(provider: PushProvider): boolean {
    return provider === "apns" || provider === "fcm";
  }
  async send(target: PushTarget, message: PushMessage): Promise<PushDelivery> {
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

const KEY = Buffer.alloc(32, 3).toString("base64");
const box = new SecretBox(Buffer.from(KEY, "base64"));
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
    env: { DATA_ENCRYPTION_KEY: KEY, PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64") },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

beforeEach(async () => {
  push.sent = [];
  sms.sent = [];
  await t.adminPool.query(
    "delete from notifications where plan_day is not null or payload ? 'day'",
  );
  await raw("update installments set due_date = public.app_business_today() + 300 + seq");
  await raw("update contracts set overdue_amount = 0, overdue_days = 0 where status = 'active'");
});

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
  await t.adminPool.query("select public.app_contract_recalc($1)", [contractId]);
}

const call = (
  token: string,
  method: "GET" | "PUT" | "POST" | "DELETE",
  url: string,
  payload?: object,
) => app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

const planReminders = () =>
  t.adminPool.query("select public.app_reminders_plan(public.app_business_today())");
const planNotices = () =>
  t.adminPool.query("select public.app_notices_plan(public.app_business_today())");

/** Во сколько (часы бизнес-пояса, дробные) запланированы сводки магазина на сегодня. */
async function digestAt(orgId: string): Promise<number[]> {
  const { rows: r } = await t.adminPool.query<{ h: string }>(
    `select extract(epoch from (scheduled_for at time zone public.app_business_tz())
                               - public.app_business_today()::timestamp) / 3600 as h
       from notifications where org_id = $1 and code = 'digest.daily'
        and payload ->> 'day' = public.app_business_today()::text`,
    [orgId],
  );
  return [...new Set(r.map((x) => Number(x.h)))];
}

async function deliver() {
  await t.adminPool.query(
    "update notifications set scheduled_for = now() where status = 'queued' and (plan_day is not null or payload ? 'day')",
  );
  await app.pushDispatcher.drain();
}

async function device(token: string, appName: "client" | "business") {
  const res = await call(token, "POST", "/v1/me/devices", {
    provider: "fcm",
    token: randomUUID(),
    app: appName,
    platform: "android",
  });
  expect(res.statusCode, res.body).toBe(200);
}

type Row = { code: string; channel: string; status: string; error: string | null; user_id: string };
const rows = async (where: string, values: unknown[]) =>
  (
    await t.adminPool.query<Row>(
      `select code, channel, status, error, user_id from notifications where ${where} order by code, channel`,
      values,
    )
  ).rows;

async function admin(role: "superadmin" | "support" = "superadmin"): Promise<string> {
  const phone = randomPhone();
  const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
  const s = await login(app, codes, "business", phone);
  const res = await call(s.accessToken, "POST", "/v1/auth/second-step", {
    code: totpCode(secret, totpStep(Date.now())),
  });
  expect(res.statusCode, res.body).toBe(200);
  return s.accessToken;
}

describe("переключатель SMS магазина", () => {
  it("владелец: умолчание — включено; выключил — план не ставит SMS, очередь снимает; аудит", async () => {
    const a = await flow.activeContract();
    const token = a.owner.orgToken;
    const first = await call(token, "GET", "/v1/org/reminder-sms");
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ enabled: true, byDefault: true, smsThisMonth: 0 });

    // Покупатель без приложения, платёж сегодня — SMS в плане.
    await dueIn(a.id, { 1: 0 });
    await planReminders();
    expect(await rows("contract_id = $1 and plan_day is not null", [a.id])).toMatchObject([
      { code: "payment.due_today", channel: "sms", status: "queued" },
    ]);

    const off = await call(token, "PUT", "/v1/org/reminder-sms", { enabled: false });
    expect(off.statusCode, off.body).toBe(200);
    expect(off.json()).toMatchObject({ enabled: false, byDefault: false });
    // Уже поставленное SMS снимается перед отправкой.
    await deliver();
    expect(sms.sent).toEqual([]);
    expect(await rows("contract_id = $1 and plan_day is not null", [a.id])).toMatchObject([
      { code: "payment.due_today", channel: "sms", status: "cancelled", error: "sms_off" },
    ]);
    const { rows: audit } = await t.adminPool.query(
      "select action from audit_log where actor_org_id = $1 and action like 'org.reminder_sms%'",
      [a.owner.orgId],
    );
    expect(audit.map((r) => r.action)).toEqual(["org.reminder_sms_off"]);

    // Включил — SMS снова уходит и попадает в счётчик месяца.
    expect(
      (await call(token, "PUT", "/v1/org/reminder-sms", { enabled: true })).json(),
    ).toMatchObject({ enabled: true, byDefault: false });
    await t.adminPool.query("delete from notifications where contract_id = $1", [a.id]);
    await planReminders();
    await deliver();
    expect(sms.sent).toHaveLength(1);
    expect((await call(token, "GET", "/v1/org/reminder-sms")).json().smsThisMonth).toBe(1);
  });

  it("продавец и кассир не меняют SMS магазина; чужой магазин не трогается", async () => {
    const a = await flow.activeContract();
    const b = await flow.activeContract();
    for (const role of ["manager", "cashier", "viewer"] as const) {
      const m = await flow.member(a.owner.orgId, role);
      const res = await call(m.orgToken, "PUT", "/v1/org/reminder-sms", { enabled: false });
      expect(res.statusCode, `${role}: ${res.body}`).toBe(403);
    }
    await call(a.owner.orgToken, "PUT", "/v1/org/reminder-sms", { enabled: false });
    const { rows: s } = await t.adminPool.query(
      "select id, settings ->> 'reminderSms' as v from orgs where id = any($1)",
      [[a.owner.orgId, b.owner.orgId]],
    );
    expect(Object.fromEntries(s.map((r) => [r.id, r.v]))).toEqual({
      [a.owner.orgId]: "false",
      [b.owner.orgId]: null,
    });
  });
});

describe("утренняя сводка магазину", () => {
  it("владельцу и продавцу с приложением, не кассиру; цифры своего магазина; без имён", async () => {
    const a = await flow.activeContract();
    const other = await flow.activeContract();
    // Льгота условий — 3 дня: просрочка — с 4-го.
    await dueIn(a.id, { 1: -5, 2: 0 });
    await dueIn(other.id, { 1: 0 });
    const manager = await flow.member(a.owner.orgId, "manager");
    const cashier = await flow.member(a.owner.orgId, "cashier");
    await device(a.owner.orgToken, "business");
    await device(manager.orgToken, "business");
    await device(cashier.orgToken, "business");
    await planNotices();
    const planned = await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId]);
    expect(planned.map((r) => r.user_id).sort()).toEqual([a.owner.userId, manager.userId].sort());
    // Повтор плана ничего не добавляет.
    await planNotices();
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toHaveLength(2);

    // План ночью — сводка на digestHour по бизнес-поясу.
    expect(await digestAt(a.owner.orgId)).toEqual([NOTIFICATIONS.digestHour]);

    await deliver();
    const mine = push.sent.filter(
      (p) => p.message.data?.type === "digest.daily" && p.message.data?.orgId === a.owner.orgId,
    );
    expect(mine).toHaveLength(2);
    for (const p of mine) {
      expect(p.target.app).toBe("business");
      expect(p.message.title).toBe(texts.notifications.digest.title);
      expect(p.message.body).toMatch(/Ждём 1 платёж на .+ Просрочено: 1 рассрочка на /);
      expect(p.message.body).not.toMatch(/Мурад|Аушев|\+7/);
    }
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toMatchObject([
      { status: "sent" },
      { status: "sent" },
    ]);
  });

  it("выключил «Утреннюю сводку» — не планируется и снимается; нечего сказать — не шлём", async () => {
    const a = await flow.activeContract();
    await device(a.owner.orgToken, "business");
    // Ни платежей сегодня, ни просрочки.
    await planNotices();
    await deliver();
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toMatchObject([
      { status: "cancelled", error: "empty" },
    ]);

    await t.adminPool.query("delete from notifications where org_id = $1", [a.owner.orgId]);
    await planNotices();
    const res = await call(a.owner.orgToken, "PUT", "/v1/me/notification-prefs/digest.daily", {
      enabled: false,
    });
    expect(res.statusCode, res.body).toBe(200);
    await deliver();
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toMatchObject([
      { status: "cancelled", error: "muted" },
    ]);
    await t.adminPool.query("delete from notifications where org_id = $1", [a.owner.orgId]);
    await planNotices();
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toEqual([]);
  });

  it("план днём — сводка сейчас; после начала тихих часов — не ставится (завтра — своя)", async () => {
    const a = await flow.activeContract();
    await dueIn(a.id, { 1: 0 });
    await device(a.owner.orgToken, "business");
    try {
      await setPlanTime(t.adminPool, "14:30");
      await planNotices();
      expect(await digestAt(a.owner.orgId)).toEqual([14.5]);

      await t.adminPool.query("delete from notifications where org_id = $1", [a.owner.orgId]);
      await setPlanTime(t.adminPool, `${NOTIFICATIONS.quiet.fromHour}:30`);
      await planNotices();
      expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toEqual([]);
    } finally {
      await setPlanTime(t.adminPool, "06:00");
    }
  });

  it("вчерашняя сводка не уходит", async () => {
    const a = await flow.activeContract();
    await dueIn(a.id, { 1: 0 });
    await device(a.owner.orgToken, "business");
    // Вчерашняя строка застряла в очереди (сбой отправки) — сегодня её снимают.
    await t.adminPool.query(
      `insert into notifications (user_id, org_id, code, channel, payload, scheduled_for)
       values ($1, $2, 'digest.daily', 'push', jsonb_build_object('day', public.app_business_today() - 1),
               now() - interval '1 day')`,
      [a.owner.userId, a.owner.orgId],
    );
    await deliver();
    expect(push.sent.filter((p) => p.message.data?.type === "digest.daily")).toEqual([]);
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toMatchObject([
      { status: "cancelled", error: "stale" },
    ]);
  });
});

describe("push поручителю", () => {
  /** Договор a с поручителем — покупателем другого договора, вошедшим в приложение. */
  async function withGuarantor() {
    const a = await flow.activeContract();
    const g = await flow.activeContract();
    const token = await flow.buyerLogin(g.personId, g.phone);
    await device(token, "client");
    await raw(
      `insert into contract_guarantors (contract_id, person_id, relation, status, confirmed_at,
                                        consent_version, document_sha256)
       values ($1, $2, 'брат', 'confirmed', now(), '0.1', repeat('a', 64))`,
      [a.id, g.personId],
    );
    const { rows: u } = await t.adminPool.query("select user_id from persons where id = $1", [
      g.personId,
    ]);
    return { a, g, userId: u[0]?.user_id as string };
  }

  it(`просрочка от ${CONTRACTS.guarantorNotifyDays} дней — один push: магазин и дни, без имени и сумм`, async () => {
    const { a, userId } = await withGuarantor();
    const overdueDays = async () =>
      Number(
        (await t.adminPool.query("select overdue_days from contracts where id = $1", [a.id]))
          .rows[0]?.overdue_days,
      );
    await dueIn(a.id, { 1: -5 });
    expect(await overdueDays()).toBeLessThan(CONTRACTS.guarantorNotifyDays);
    await planNotices();
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toEqual([]);

    await dueIn(a.id, { 1: -(CONTRACTS.guarantorNotifyDays + 6) });
    const days = await overdueDays();
    expect(days).toBeGreaterThanOrEqual(CONTRACTS.guarantorNotifyDays);
    await planNotices();
    await planNotices();
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toMatchObject([
      { status: "queued", user_id: userId },
    ]);
    await deliver();
    const sent = push.sent.filter((p) => p.message.data?.type === "guarantor.overdue");
    expect(sent).toHaveLength(1);
    const [p] = sent;
    expect(p?.target.app).toBe("client");
    expect(p?.message.data).toMatchObject({ contractId: a.id });
    expect(p?.message.body).toContain(`уже ${days} `);
    expect(p?.message.body).not.toMatch(/Мурад|Аушев|₽|\d{3} \d{3}|\+7/);
    // Назавтра (тот же эпизод) — снова не планируется.
    await planNotices();
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toHaveLength(1);
    // Нет SMS поручителю.
    expect(sms.sent).toEqual([]);
  });

  it("«трудности», не подтвердил — нет; оплатили до отправки — снимается", async () => {
    const { a } = await withGuarantor();
    await dueIn(a.id, { 1: -(CONTRACTS.guarantorNotifyDays + 6) });
    await raw(
      `update contracts set delinquency_status = 'hardship', delinquency_reason = 'Болезнь',
            delinquency_set_at = now() where id = $1`,
      [a.id],
    );
    await planNotices();
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toEqual([]);
    await raw(
      `update contracts set delinquency_status = 'none', delinquency_reason = null,
            delinquency_set_at = null where id = $1`,
      [a.id],
    );

    await raw(
      "update contract_guarantors set status = 'declined', confirmed_at = null where contract_id = $1",
      [a.id],
    );
    await planNotices();
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toEqual([]);
    await raw(
      "update contract_guarantors set status = 'confirmed', confirmed_at = now() where contract_id = $1",
      [a.id],
    );

    await planNotices();
    // Оплатили: пересчёт обнулил просрочку договора.
    await raw("update contracts set overdue_amount = 0, overdue_days = 0 where id = $1", [a.id]);
    await deliver();
    expect(push.sent.filter((p) => p.message.data?.type === "guarantor.overdue")).toEqual([]);
    expect(await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).toMatchObject([
      { status: "cancelled", error: "paid" },
    ]);
  });

  it("снятый push (не было телефона) не мешает плану на следующий день; в тот же день — не повтор", async () => {
    const { a } = await withGuarantor();
    await dueIn(a.id, { 1: -(CONTRACTS.guarantorNotifyDays + 6) });
    await planNotices();
    // Вчера: телефона с приложением не было — снят.
    await t.adminPool.query(
      `update notifications set status = 'cancelled', error = 'no_device',
              payload = jsonb_build_object('day', public.app_business_today() - 1)
        where contract_id = $1 and code = 'guarantor.overdue'`,
      [a.id],
    );
    await planNotices();
    await planNotices();
    expect(
      (await rows("contract_id = $1 and code = 'guarantor.overdue'", [a.id])).map((r) => r.status),
    ).toEqual(["cancelled", "queued"]);
  });

  it("текст: сводка без платежей и просрочки — ничего; поручителю без данных — ничего", () => {
    expect(
      noticeMessage({
        code: "digest.daily",
        contract_id: null,
        org_id: null,
        data: { dueCount: 0, overdueCount: 0 },
      }),
    ).toBeNull();
    expect(
      noticeMessage({ code: "guarantor.overdue", contract_id: null, org_id: null, data: {} }),
    ).toBeNull();
  });
});

describe("план, очередь — только фоновая работа API", () => {
  it("app_notices_plan, app_notice_claim, app_notice_expire от имени пользователя — 42501", async () => {
    const a = await flow.activeContract();
    for (const q of [
      sql`select public.app_notices_plan(current_date)`,
      sql`select * from public.app_notice_claim(1)`,
      sql`select public.app_notice_expire()`,
    ]) {
      const err = await withRlsContext(
        t.appDb,
        { userId: a.owner.userId, orgId: a.owner.orgId, surface: "business" },
        (tx) => tx.execute(q),
      ).catch((e: unknown) => e);
      expect(sqlState(err)).toBe("42501");
    }
  });
});

describe("админка: журнал отправок", () => {
  it("только метаданные: без текста, телефона, получателя; фильтры канала, итога и магазина", async () => {
    const a = await flow.activeContract();
    await dueIn(a.id, { 1: 0 });
    await planReminders();
    await deliver();
    const token = await admin("support");
    const res = await call(
      token,
      "GET",
      `/v1/admin/notifications?channel=sms&orgId=${a.owner.orgId}`,
    );
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      code: "payment.due_today",
      channel: "sms",
      status: "sent",
      org: { id: a.owner.orgId },
    });
    expect(Object.keys(body.items[0]).sort()).toEqual(
      [
        "at",
        "attempts",
        "channel",
        "code",
        "error",
        "id",
        "org",
        "scheduledFor",
        "sentAt",
        "status",
      ].sort(),
    );
    expect(res.body).not.toContain(a.phone);
    expect(res.body).not.toContain(a.personId);
    expect(res.body).not.toMatch(/Сегодня платёж/);
    const failed = await call(
      token,
      "GET",
      `/v1/admin/notifications?status=failed&orgId=${a.owner.orgId}`,
    );
    expect(failed.json().items).toEqual([]);

    // Ответ провайдера с номером — словом «provider».
    await t.adminPool.query(
      "update notifications set status = 'failed', error = $2 where org_id = $1 and channel = 'sms'",
      [a.owner.orgId, `bad phone ${a.phone}`],
    );
    const masked = await call(token, "GET", `/v1/admin/notifications?orgId=${a.owner.orgId}`);
    expect(masked.json().items[0].error).toBe("provider");
    expect(masked.body).not.toContain(a.phone);

    const usage = await call(token, "GET", "/v1/admin/notifications/sms-usage");
    expect(usage.statusCode, usage.body).toBe(200);
    expect(
      usage.json().items.find((i: { org: { id: string } }) => i.org.id === a.owner.orgId),
    ).toMatchObject({ sent: 0, failed: 1 });
  });

  it("постраничный курсор: вторая страница — продолжение первой", async () => {
    const token = await admin();
    const org = await flow.activeContract();
    await t.adminPool.query(
      `insert into notifications (org_id, phone, code, channel, status)
       select $1, '+70000000000', 'payment.received', 'sms', 'sent' from generate_series(1, 55)`,
      [org.owner.orgId],
    );
    const first = (
      await call(token, "GET", `/v1/admin/notifications?orgId=${org.owner.orgId}`)
    ).json();
    expect(first.items).toHaveLength(50);
    const second = (
      await call(
        token,
        "GET",
        `/v1/admin/notifications?orgId=${org.owner.orgId}&before=${encodeURIComponent(first.nextBefore)}`,
      )
    ).json();
    expect(second.items).toHaveLength(5);
    // Испорченный курсор — 400, а не сбой.
    const bad = await call(
      token,
      "GET",
      `/v1/admin/notifications?before=${encodeURIComponent(`2026-11-14T99:99:99Z|${org.owner.orgId}`)}`,
    );
    expect(bad.statusCode).toBe(400);
    expect(second.nextBefore).toBeNull();
    const ids = new Set(first.items.map((i: { id: string }) => i.id));
    expect(second.items.every((i: { id: string }) => !ids.has(i.id))).toBe(true);
  });
});

describe("догон плана", () => {
  it("напоминания спланированы, а сводка — нет (сбой) — очередь API догоняет только сводку", async () => {
    const a = await flow.activeContract();
    await dueIn(a.id, { 1: 0 });
    await device(a.owner.orgToken, "business");
    await t.adminPool.query(
      `insert into app_clock (id, recalc_day, recalc_at, reminders_day, notices_day)
       values (true, public.app_business_today(), now(), public.app_business_today(), null)
       on conflict (id) do update set recalc_day = excluded.recalc_day,
         reminders_day = excluded.reminders_day, notices_day = null`,
    );
    await app.pushDispatcher.drain();
    expect(await rows("org_id = $1 and code = 'digest.daily'", [a.owner.orgId])).toHaveLength(1);
    // Напоминания не планировались заново (день уже отмечен).
    expect(await rows("contract_id = $1 and plan_day is not null", [a.id])).toEqual([]);
    const { rows: clock } = await t.adminPool.query<{ ok: boolean }>(
      "select notices_day = public.app_business_today() as ok from app_clock",
    );
    expect(clock[0]?.ok).toBe(true);
  });
});

describe("запрос подтверждения договора покупателю (D-142)", () => {
  const confirmRows = (contractId: string) =>
    rows("contract_id = $1 and code = 'contract.confirm'", [contractId]);

  it("нет приложения — no_app; есть — push сам при фиксации условий и по «ещё раз», не чаще; без сумм", async () => {
    const a = await flow.awaitingContract();
    // На фиксации условий приложения у покупателя не было — в очереди пусто.
    expect(await confirmRows(a.id)).toEqual([]);
    const none = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(none.statusCode, none.body).toBe(200);
    expect(none.json()).toEqual({ result: "no_app" });

    const buyer = await flow.buyerLogin(a.personId, a.phone);
    await device(buyer, "client");
    const sent = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(sent.json()).toEqual({ result: "sent" });
    const again = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(again.json()).toEqual({ result: "recent" });
    await deliver();
    const msg = push.sent.find((p) => p.message.data?.type === "contract.confirm")?.message;
    expect(msg).toMatchObject({
      title: texts.notifications.contractConfirm.title,
      data: { type: "contract.confirm", contractId: a.id },
    });
    expect(msg?.body).toContain(a.card.number);
    expect(msg?.body).not.toMatch(/₽|\d{2,} \d{3}/);
    expect((await confirmRows(a.id)).map((r) => r.status)).toEqual(["sent"]);

    // Второй договор тому же покупателю: запрос уходит сам, без кнопки.
    const body = {
      personId: a.personId,
      tariffId: a.card.tariffId,
      items: [{ name: "Чайник", qty: 1, unitPriceKop: 1_500_000 }],
      termMonths: a.card.termMonths,
      downKop: 300_000,
      firstDueDate: a.card.firstDueDate,
      clauses: [],
    };
    const draft = await call(a.owner.orgToken, "POST", "/v1/org/contracts", body);
    expect(draft.statusCode, draft.body).toBe(201);
    const id2 = draft.json().id as string;
    await call(a.owner.orgToken, "POST", `/v1/org/contracts/${id2}/goods-inspected`);
    const signed = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${id2}/sign/start`);
    expect(signed.statusCode, signed.body).toBe(200);
    push.sent = [];
    await app.pushDispatcher.drain();
    expect((await confirmRows(id2)).map((r) => r.status)).toEqual(["sent"]);
    expect(push.sent.map((p) => p.message.data?.contractId)).toEqual([id2]);

    // Покупатель подтвердил, а запрос ещё в очереди — снимается, push не уходит.
    const sha = (await call(buyer, "GET", `/v1/me/contracts/${id2}`)).json().terms.confirmation
      .documentSha256 as string;
    const ok = await call(buyer, "POST", `/v1/me/contracts/${id2}/confirm`, {
      documentSha256: sha,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    await t.adminPool.query(
      `insert into notifications (user_id, person_id, org_id, contract_id, code, channel, payload)
       select user_id, person_id, org_id, contract_id, code, channel, payload
         from notifications where contract_id = $1 and code = 'contract.confirm'`,
      [id2],
    );
    push.sent = [];
    await deliver();
    expect(push.sent).toEqual([]);
    expect((await confirmRows(id2)).map((r) => `${r.status} ${r.error ?? ""}`).sort()).toEqual([
      "cancelled closed",
      "sent ",
    ]);
    // Подтверждён — просить нечего.
    const done = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${id2}/confirm/request`);
    expect(done.json()).toEqual({ result: "confirmed" });
  });

  it("покупатель сказал «Это не я» — больше не просим (412), запрос в очереди снимается", async () => {
    const a = await flow.awaitingContract();
    const buyer = await flow.buyerLogin(a.personId, a.phone);
    await device(buyer, "client");
    const sent = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(sent.json()).toEqual({ result: "sent" });
    await deliver();
    const no = await call(buyer, "POST", `/v1/me/contracts/${a.id}/dispute`, { reason: "not_me" });
    expect(no.statusCode, no.body).toBe(200);
    // Запрос, вставший в очередь до «Это не я», не уходит.
    await t.adminPool.query(
      `insert into notifications (user_id, person_id, org_id, contract_id, code, channel, payload)
       select user_id, person_id, org_id, contract_id, code, channel, payload
         from notifications where contract_id = $1 and code = 'contract.confirm'`,
      [a.id],
    );
    push.sent = [];
    await deliver();
    expect(push.sent).toEqual([]);
    expect((await confirmRows(a.id)).map((r) => `${r.status} ${r.error ?? ""}`).sort()).toEqual([
      "cancelled closed",
      "sent ",
    ]);
    const again = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(again.statusCode, again.body).toBe(412);
  });

  it("действующий договор — 412; чужой магазин — 404", async () => {
    const a = await flow.activeContract();
    const res = await call(a.owner.orgToken, "POST", `/v1/org/contracts/${a.id}/confirm/request`);
    expect(res.statusCode, res.body).toBe(412);
    const other = await flow.awaitingContract();
    const foreign = await call(
      other.owner.orgToken,
      "POST",
      `/v1/org/contracts/${a.id}/confirm/request`,
    );
    expect(foreign.statusCode, foreign.body).toBe(404);
  });
});
