// E1.6а: приложение покупателя (D-079; план 2026-11-04-e1-6-client-app):
// привязка по номеру и 4 цифрам паспорта на каждом входе, только свои
// рассрочки, реквизиты магазина, «я оплатил» с лимитом частоты и ключом
// повтора, решение магазина видно покупателю, PDF своего договора.
import { randomUUID } from "node:crypto";
import { businessToday, CLIENT, PAYMENTS } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { type CapturedCodes, login, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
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

const today = () => businessToday();

/** Новый вход на тот же номер (как новый телефон): код раз в минуту тесту не мешает. */
async function relogin(phone: string) {
  await t.adminPool.query("delete from otp_codes where phone = $1 and purpose = 'login'", [phone]);
  return login(app, codes, "client", phone);
}

const tailOf = async (personId: string) =>
  (
    await t.adminPool.query<{ tail: string }>(
      "select passport_tail as tail from persons where id = $1",
      [personId],
    )
  ).rows[0]?.tail as string;

const claim = (token: string, contractId: string, amountKop: number, headers = key()) =>
  flow.call(
    token,
    "POST",
    `/v1/me/contracts/${contractId}/payment-claims`,
    { amountKop, method: "card_transfer", paidOn: today() },
    headers,
  );

describe("привязка по номеру (D-079)", () => {
  it("первый вход: маска имени, без подтверждения рассрочек нет; неверные цифры — попытка; верные — привязка", async () => {
    const { personId, phone } = await flow.activeContract();
    const s = await login(app, codes, "client", phone);
    const state = await flow.call(s.accessToken, "GET", "/v1/me/identity");
    expect(state.json()).toEqual({
      verified: false,
      linked: false,
      found: true,
      maskedName: "М*** А***",
      check: "passport",
      attemptsLeft: CLIENT.identity.maxFailsDay,
    });
    // До подтверждения ни сводки, ни договора, ни «я оплатил».
    const closed = await flow.call(s.accessToken, "GET", "/v1/me/contracts");
    expect(closed.statusCode).toBe(403);
    expect(closed.json().error.code).toBe("client.identity_required");

    const wrong = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: "9999",
    });
    expect(wrong.json()).toEqual({ ok: false, attemptsLeft: CLIENT.identity.maxFailsDay - 1 });
    const ok = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    expect(ok.json()).toEqual({ ok: true, attemptsLeft: null });
    const linked = await t.adminPool.query("select user_id from persons where id = $1", [personId]);
    expect(linked.rows[0].user_id).toBe(s.userId);
    expect((await flow.call(s.accessToken, "GET", "/v1/me/contracts")).statusCode).toBe(200);

    // Аудит: неудачная попытка и привязка.
    const audit = await t.adminPool.query<{ action: string }>(
      "select action from audit_log where actor_user_id = $1 and action like 'client.identity%' order by id",
      [s.userId],
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      "client.identity_failed",
      "client.identity_linked",
    ]);
  });

  it("новый вход на тот же номер — снова подтверждение: номер мог сменить владельца", async () => {
    const { personId, phone } = await flow.activeContract();
    await flow.buyerLogin(personId, phone);
    // Новый владелец номера входит в тот же аккаунт, паспорта прежнего не знает.
    const stranger = await relogin(phone);
    const state = (await flow.call(stranger.accessToken, "GET", "/v1/me/identity")).json();
    expect(state).toMatchObject({ verified: false, linked: true, found: true });
    expect((await flow.call(stranger.accessToken, "GET", "/v1/me/contracts")).statusCode).toBe(403);
    expect((await claim(stranger.accessToken, randomUUID(), 100)).statusCode).toBe(403);
  });

  it("попытки на сутки кончаются — 429, и верные цифры уже не принимаются", async () => {
    const { personId, phone } = await flow.activeContract();
    const s = await login(app, codes, "client", phone);
    for (let i = 0; i < CLIENT.identity.maxFailsDay; i++) {
      const res = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
        passportTail: "0001",
      });
      expect(res.json().ok).toBe(false);
    }
    const locked = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    expect(locked.statusCode).toBe(429);
  });

  it("у номера нет рассрочек — «не найдено», подтверждать нечего", async () => {
    const s = await login(app, codes, "client");
    const state = (await flow.call(s.accessToken, "GET", "/v1/me/identity")).json();
    expect(state).toMatchObject({
      verified: false,
      linked: false,
      found: false,
      maskedName: null,
      check: null,
    });
    const res = await flow.call(s.accessToken, "POST", "/v1/me/identity", { passportTail: "1234" });
    expect(res.json().ok).toBe(false);
  });

  it("сотрудник с входом кабинета в маршруты покупателя не ходит", async () => {
    const { owner } = await flow.activeContract();
    const res = await flow.call(owner.orgToken, "GET", "/v1/me/identity");
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.client_only");
  });
});

describe("реквизиты для оплаты", () => {
  const DETAILS = {
    sbpPhone: "8 928 000-00-01",
    sbpBank: "Т-Банк",
    recipient: "Ибрагим М.",
    cardNumber: "2200 1234 5678 9012",
    cashAddress: "Назрань, ул. Московская, 1",
    cashHours: "9:00–19:00",
    note: null,
  };

  it("владелец задаёт, номер приводится к +7, правка — в аудит; продавец не меняет, наблюдатель видит", async () => {
    const { owner } = await flow.activeContract();
    const res = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", DETAILS);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().details).toMatchObject({
      sbpPhone: "+79280000001",
      cardNumber: "2200123456789012",
    });
    const audit = await t.adminPool.query<{ meta: { cardTail: string } }>(
      "select meta from audit_log where actor_org_id = $1 and action = 'org.payment_details'",
      [owner.orgId],
    );
    expect(audit.rows[0]?.meta.cardTail).toBe("9012");
    const manager = await flow.member(owner.orgId, "manager");
    expect(
      (await flow.call(manager.orgToken, "PUT", "/v1/org/payment-details", DETAILS)).statusCode,
    ).toBe(403);
    const viewer = await flow.member(owner.orgId, "viewer");
    const seen = await flow.call(viewer.orgToken, "GET", "/v1/org/payment-details");
    expect(seen.json().details.recipient).toBe("Ибрагим М.");
  });

  it("номер без банка и получателя — 400; чужой номер не мобильный — 400", async () => {
    const { owner } = await flow.activeContract();
    const half = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      ...DETAILS,
      sbpBank: null,
    });
    expect(half.statusCode).toBe(400);
    const bad = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      ...DETAILS,
      sbpPhone: "123",
    });
    expect(bad.statusCode).toBe(400);
  });

  it("роль API пишет реквизиты только функцией", async () => {
    const { owner } = await flow.activeContract();
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) =>
          tx.execute(
            sql`insert into org_payment_details (org_id, note) values (${owner.orgId}, 'подмена')`,
          ),
      ),
      "42501",
    );
  });
});

describe("рассрочки покупателя", () => {
  it("сводка, договор с реквизитами без лишнего, график; «я оплатил» → «на проверке» → решение магазина", async () => {
    const { owner, id, personId, phone, card } = await flow.activeContract();
    await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      sbpPhone: "+79280000001",
      sbpBank: "Т-Банк",
      recipient: "Ибрагим М.",
      cardNumber: null,
      cashAddress: null,
      cashHours: "9:00–19:00",
      note: "В комментарии — номер договора",
    });
    await t.adminPool.query(
      `update orgs set inn = '0601234567', address = 'Назрань, ул. Московская, 1' where id = $1`,
      [owner.orgId],
    );
    const buyer = await flow.buyerLogin(personId, phone);

    const list = (await flow.call(buyer, "GET", "/v1/me/contracts")).json();
    expect(list.summary.remainingKop).toBe(card.remainingKop);
    expect(list.summary.next).toMatchObject({
      contractId: id,
      amountKop: card.schedule[0].amountKop,
    });
    expect(list.contracts).toHaveLength(1);
    expect(list.contracts[0]).toMatchObject({
      id,
      title: "Samsung Galaxy A55 8/256",
      installmentsPaid: 0,
    });

    const res = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    const c = res.json();
    expect(c.store.payment).toMatchObject({
      sbpPhone: "+79280000001",
      cashAddress: "Назрань, ул. Московская, 1",
    });
    expect(c.schedule).toHaveLength(6);
    expect(c.buyerLastName).toBe("Аушев");
    // Ни ИНН, ни настроек, ни паспорта, ни телефонов сотрудников.
    expect(res.body).not.toContain("0601234567");
    expect(res.body).not.toMatch(/passport|settings|inn/i);

    // «Я оплатил»: тот же ключ — то же сообщение; в сводке «на проверке».
    const k = key();
    const first = await claim(buyer, id, 100_000, k);
    expect(first.statusCode, first.body).toBe(200);
    const again = await claim(buyer, id, 100_000, k);
    expect(again.json().paymentId).toBe(first.json().paymentId);
    const pending = (await flow.call(buyer, "GET", "/v1/me/contracts")).json();
    expect(pending.summary.pendingKop).toBe(100_000);

    // Магазин не нашёл — покупатель видит причину; второе — подтвердил, остаток меньше.
    await flow.call(owner.orgToken, "POST", `/v1/org/payments/${first.json().paymentId}/claim`, {
      decision: "reject",
      reason: "Перевода с вашей карты не нашли",
    });
    const second = await claim(buyer, id, 200_000);
    const ok = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/payments/${second.json().paymentId}/claim`,
      {
        decision: "confirm",
      },
    );
    expect(ok.statusCode, ok.body).toBe(200);
    const after = (await flow.call(buyer, "GET", `/v1/me/contracts/${id}`)).json();
    const byId = new Map(after.payments.map((p: { id: string }) => [p.id, p]));
    expect(byId.get(first.json().paymentId)).toMatchObject({
      status: "rejected",
      rejectReason: "Перевода с вашей карты не нашли",
    });
    expect(byId.get(second.json().paymentId)).toMatchObject({ status: "confirmed" });
    expect(after.remainingKop).toBe(card.remainingKop - 200_000);

    const feed = (await flow.call(buyer, "GET", "/v1/me/payments")).json();
    expect(feed.history.map((p: { id: string }) => p.id)).toContain(second.json().paymentId);
    expect(feed.due[0]).toMatchObject({ contractId: id, seq: 1 });
  });

  it("сторно покупатель видит отменённым с кодом причины, без текста сотрудника", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const p = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      {
        amountKop: 100_000,
        method: "cash",
      },
      key(),
    );
    await flow.call(owner.orgToken, "POST", `/v1/org/payments/${p.json().payment.id}/reverse`, {
      reason: "other",
      text: "Тимур ошибся кнопкой",
    });
    const buyer = await flow.buyerLogin(personId, phone);
    const res = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    const reversed = res.json().payments.find((x: { id: string }) => x.id === p.json().payment.id);
    expect(reversed).toMatchObject({ status: "reversed", reversalCode: "other" });
    expect(res.body).not.toContain("Тимур ошибся");
  });

  it("«я оплатил» — не больше claimsPendingPerContract на проверке сразу: дальше 429", async () => {
    const { id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    for (let i = 0; i < PAYMENTS.claimsPendingPerContract; i++) {
      expect((await claim(buyer, id, 10_000 + i)).statusCode).toBe(200);
    }
    const res = await claim(buyer, id, 50_000);
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("payment.claim_too_often");
  });

  it("PDF своего договора — ссылка на 5 минут; чужой — 404", async () => {
    const a = await flow.activeContract();
    const b = await flow.activeContract();
    const buyer = await flow.buyerLogin(a.personId, a.phone);
    const card = (await flow.call(buyer, "GET", `/v1/me/contracts/${a.id}`)).json();
    const doc = card.documents[0];
    expect(doc?.kind).toBe("contract_pdf");
    const link = await flow.call(buyer, "GET", `/v1/me/contracts/${a.id}/documents/${doc.id}`);
    expect(link.statusCode, link.body).toBe(200);
    expect(link.json().url).toMatch(/^\/v1\/contract-documents\//);
    const { rows } = await t.adminPool.query<{ id: string }>(
      "select id from contract_documents where contract_id = $1 limit 1",
      [b.id],
    );
    const foreign = await flow.call(
      buyer,
      "GET",
      `/v1/me/contracts/${b.id}/documents/${rows[0]?.id}`,
    );
    expect(foreign.statusCode).toBe(404);
    expect((await flow.call(buyer, "GET", `/v1/me/contracts/${b.id}`)).statusCode).toBe(404);
  });
});

// Ревью безопасности E1.6а (отдельный агент, differential-review) — 0020.
describe("ревью E1.6а", () => {
  const failRows = (personId: string, n: number, ago: string) =>
    t.adminPool.query(
      `insert into audit_log (actor_user_id, action, entity, entity_id, created_at)
       select null, 'client.identity_failed', 'person', $1, now() - $3::interval from generate_series(1, $2)`,
      [personId, n, ago],
    );

  it("п. 2: предел неверных попыток на человека за всё время — дальше только магазин", async () => {
    const { personId, phone } = await flow.activeContract();
    await failRows(personId, CLIENT.identity.maxFailsPerPerson - 1, "30 days");
    const s = await login(app, codes, "client", phone);
    expect((await flow.call(s.accessToken, "GET", "/v1/me/identity")).json().attemptsLeft).toBe(1);
    const last = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: "0001",
    });
    expect(last.json()).toEqual({ ok: false, attemptsLeft: 0 });
    const locked = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe("client.identity_locked");
    expect((await flow.call(s.accessToken, "GET", "/v1/me/identity")).json().check).toBe("store");
  });

  it("п. 2: окно пользователя — скользящие 24 часа, а не московские сутки", async () => {
    const window = async (ago: string) => {
      const { personId, phone } = await flow.activeContract();
      const s = await login(app, codes, "client", phone);
      await t.adminPool.query(
        `insert into audit_log (actor_user_id, action, entity, created_at)
         select $1, 'client.identity_failed', 'person', now() - $3::interval from generate_series(1, $2)`,
        [s.userId, CLIENT.identity.maxFailsDay, ago],
      );
      return flow.call(s.accessToken, "POST", "/v1/me/identity", {
        passportTail: await tailOf(personId),
      });
    };
    expect((await window("23 hours")).statusCode).toBe(429);
    expect((await window("25 hours")).json().ok).toBe(true);
  });

  it("п. 1: правило «поручитель видит» включено — без согласия поручитель всё равно не видит", async () => {
    const { id } = await flow.activeContract();
    const user = randomUUID();
    const person = randomUUID();
    const session = randomUUID();
    const c = await t.adminPool.connect();
    const seen = async () => {
      await c.query("set local role app_api");
      await c.query(
        `select set_config('app.user_id', $1, true), set_config('app.surface', 'client', true),
                set_config('app.session_id', $2, true)`,
        [user, session],
      );
      const { rows } = await c.query<{ n: number }>(
        `select count(*)::int as n from jsonb_array_elements(public.client_contracts() -> 'contracts') x
          where x ->> 'id' = $1`,
        [id],
      );
      await c.query("reset role");
      return rows[0]?.n;
    };
    try {
      await c.query("begin");
      await c.query(`insert into users (id, phone) values ($1, '+79380000077')`, [user]);
      await c.query(
        `insert into persons (id, user_id, last_name, first_name) values ($1, $2, 'Оздоев', 'Ислам')`,
        [person, user],
      );
      await c.query(
        `insert into sessions (id, user_id, app, refresh_token_hash, expires_at, identity_verified_at)
         values ($1, $2, 'client', 'g', now() + interval '1 day', now())`,
        [session, user],
      );
      await c.query("set local session_replication_role = replica");
      await c.query(
        `insert into contract_guarantors (contract_id, person_id, status) values ($1, $2, 'paper')`,
        [id, person],
      );
      await c.query("set local session_replication_role = origin");
      // Правило из packages/rules переключено, как предлагает комментарий в client.ts.
      const { rows } = await c.query<{ r: Record<string, unknown> }>(
        "select public.app_rules() as r",
      );
      const rules = rows[0]?.r as { clientActions: Record<string, string[]> };
      rules.clientActions["client.contracts.view"] = ["buyer", "guarantor"];
      await c.query(
        `create or replace function public.app_rules() returns jsonb language sql stable
           set search_path = pg_catalog, pg_temp as $f$ select '${JSON.stringify(rules)}'::jsonb $f$`,
      );
      expect(await seen()).toBe(0);
      await c.query(`update contract_guarantors set status = 'confirmed' where person_id = $1`, [
        person,
      ]);
      expect(await seen()).toBe(1);
    } finally {
      await c.query("rollback");
      c.release();
    }
  });

  it("параллельные неверные попытки не обходят предел", async () => {
    const { phone } = await flow.activeContract();
    const s = await login(app, codes, "client", phone);
    await Promise.all(
      Array.from({ length: 8 }, () =>
        flow.call(s.accessToken, "POST", "/v1/me/identity", { passportTail: "0002" }),
      ),
    );
    const { rows } = await t.adminPool.query<{ n: number }>(
      "select count(*)::int as n from audit_log where actor_user_id = $1 and action = 'client.identity_failed'",
      [s.userId],
    );
    expect(rows[0]?.n).toBe(CLIENT.identity.maxFailsDay);
  });

  it("refresh сохраняет подтверждение этого входа", async () => {
    const { personId, phone } = await flow.activeContract();
    await t.adminPool.query("delete from otp_codes where phone = $1 and purpose = 'login'", [
      phone,
    ]);
    const start = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/start",
      payload: { phone },
      remoteAddress: "10.77.0.1",
    });
    const verify = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/verify",
      payload: { otpId: start.json().otpId, code: codes.codeFor(phone), app: "client" },
      remoteAddress: "10.77.0.1",
    });
    const { accessToken, refreshToken } = verify.json();
    await flow.call(accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    const refreshed = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken },
      remoteAddress: "10.77.0.1",
    });
    expect(refreshed.statusCode, refreshed.body).toBe(200);
    const list = await flow.call(refreshed.json().accessToken, "GET", "/v1/me/contracts");
    expect(list.statusCode).toBe(200);
  });

  it("п. 4: реквизиты меняет только владелец — и прямым вызовом функции; в журнале «было / стало»", async () => {
    const { owner } = await flow.activeContract();
    const manager = await flow.member(owner.orgId, "manager");
    const set = (ctx: { userId: string; orgId: string }) =>
      withRlsContext(t.appDb, { ...ctx, surface: "business" }, (tx) =>
        tx.execute(sql`select public.org_payment_details_set('+79280000005', 'Т-Банк', 'Подмена', null,
                         null, null, null, '10.0.0.1'::inet)`),
      );
    await expectPgError(set({ userId: manager.userId, orgId: owner.orgId }), "42501");
    await set({ userId: owner.userId, orgId: owner.orgId });
    await set({ userId: owner.userId, orgId: owner.orgId }).catch(() => undefined);
    await withRlsContext(
      t.appDb,
      { userId: owner.userId, orgId: owner.orgId, surface: "business" },
      (tx) =>
        tx.execute(sql`select public.org_payment_details_set('+79280000006', 'Сбербанк', 'Владелец', null,
                       null, null, null, '10.0.0.1'::inet)`),
    );
    const { rows } = await t.adminPool.query<{
      meta: { before: { recipient: string }; after: { recipient: string } };
    }>(
      "select meta from audit_log where actor_org_id = $1 and action = 'org.payment_details' order by id desc limit 1",
      [owner.orgId],
    );
    expect(rows[0]?.meta.before.recipient).toBe("Подмена");
    expect(rows[0]?.meta.after.recipient).toBe("Владелец");
    // Только чтение: приостановленный магазин реквизиты не меняет.
    await t.adminPool.query("update orgs set status = 'suspended' where id = $1", [owner.orgId]);
    await expectPgError(set({ userId: owner.userId, orgId: owner.orgId }), "42501");
  });

  it("п. 4: заблокированный магазин реквизиты покупателю не показывает", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      sbpPhone: "+79280000001",
      sbpBank: "Т-Банк",
      recipient: "Ибрагим М.",
      cardNumber: null,
      cashAddress: null,
      cashHours: null,
      note: null,
    });
    const buyer = await flow.buyerLogin(personId, phone);
    expect(
      (await flow.call(buyer, "GET", `/v1/me/contracts/${id}`)).json().store.payment,
    ).not.toBeNull();
    await t.adminPool.query("update orgs set status = 'blocked' where id = $1", [owner.orgId]);
    expect(
      (await flow.call(buyer, "GET", `/v1/me/contracts/${id}`)).json().store.payment,
    ).toBeNull();
  });

  it("«я оплатил» — не больше claimsPerContractDay в сутки, даже если магазин всё рассмотрел", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    for (let i = 0; i < PAYMENTS.claimsPerContractDay; i++) {
      const res = await claim(buyer, id, 10_000 + i);
      expect(res.statusCode, res.body).toBe(200);
      await flow.call(owner.orgToken, "POST", `/v1/org/payments/${res.json().paymentId}/claim`, {
        decision: "reject",
        reason: "Не нашли",
      });
    }
    expect((await claim(buyer, id, 50_000)).statusCode).toBe(429);
  });
});

describe("подтверждение договора в приложении (E1.6г, D-081)", () => {
  it("ждёт меня — первым; «Подтверждаю» = подпись с хэшем PDF; повтор — тот же ответ; кабинет видит", async () => {
    const { owner, id, personId, phone } = await flow.awaitingContract();
    const token = await flow.buyerLogin(personId, phone);
    const home = (await flow.call(token, "GET", "/v1/me/contracts")).json();
    expect(home.contracts[0]).toMatchObject({ id, status: "awaiting_signature", awaitsMe: true });

    const card = await flow.call(token, "GET", `/v1/me/contracts/${id}`);
    expect(card.statusCode, card.body).toBe(200);
    const terms = card.json().terms;
    expect(terms).toMatchObject({
      shariaProfile: "shafii",
      markupShareBp: null,
      clauses: ["acceleration"],
      guarantors: [],
      confirmation: { isBuyer: true, confirmed: false, disputedAt: null },
    });
    expect(terms.confirmation.documentSha256).toMatch(/^[0-9a-f]{64}$/);
    // Суммы — поля договора, те же, что в кабинете.
    const staff = (await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`)).json();
    expect(card.json().prices).toMatchObject({
      cashPriceKop: staff.priceKop,
      downPaymentKop: staff.downKop,
      markupKop: staff.markupKop,
      totalPriceKop: staff.totalKop,
    });

    // Чужой хэш — условия «не те», подписи нет.
    const wrong = await flow.call(token, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: "a".repeat(64),
    });
    expect(wrong.statusCode, wrong.body).toBe(409);
    expect(wrong.json().error.code).toBe("client.confirm_terms_changed");

    const sha = terms.confirmation.documentSha256 as string;
    const ok = await flow.call(token, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: sha,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ already: false, method: "in_app" });
    const again = await flow.call(token, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: sha,
    });
    expect(again.json()).toEqual({ already: true, method: "in_app" });

    const { rows } = await t.adminPool.query(
      "select method, document_sha256 from contract_signatures where contract_id = $1 and role = 'client'",
      [id],
    );
    expect(rows).toEqual([{ method: "in_app", document_sha256: sha }]);
    const after = (await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`)).json();
    expect(after).toMatchObject({
      confirmedByClient: true,
      confirmationMethod: "in_app",
      clientDispute: null,
    });
    expect(after.events.map((e: { type: string }) => e.type)).toContain(
      "contract.client_confirmed",
    );
    // Магазин принимает взнос — договор начат, как после кода звонка.
    const act = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/activate`,
      { downPaymentMethod: "cash" },
      key(),
    );
    expect(act.statusCode, act.body).toBe(200);
    expect(act.json().status).toBe("active");
    const later = (await flow.call(token, "GET", "/v1/me/contracts")).json();
    expect(later.contracts.find((c: { id: string }) => c.id === id).awaitsMe).toBe(false);
  });

  it("«Это не я»: не подтверждает, магазин видит в «Сегодня» и карточке; подтвердить потом нельзя", async () => {
    const { owner, id, personId, phone } = await flow.awaitingContract();
    const token = await flow.buyerLogin(personId, phone);
    const noText = await flow.call(token, "POST", `/v1/me/contracts/${id}/dispute`, {
      reason: "other",
    });
    expect(noText.statusCode).toBe(400);
    const res = await flow.call(token, "POST", `/v1/me/contracts/${id}/dispute`, {
      reason: "not_me",
      comment: "Я ничего не покупала",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ already: false });
    expect(
      (
        await flow.call(token, "POST", `/v1/me/contracts/${id}/dispute`, { reason: "not_me" })
      ).json(),
    ).toEqual({ already: true });

    const card = (await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`)).json();
    expect(card.confirmedByClient).toBe(false);
    expect(card.clientDispute).toMatchObject({ reason: "not_me", comment: "Я ничего не покупала" });
    expect(card.events.map((e: { type: string }) => e.type)).toContain("contract.client_disputed");
    const todayRes = await flow.call(owner.orgToken, "GET", "/v1/org/today");
    expect(todayRes.statusCode, todayRes.body).toBe(200);
    expect(todayRes.json().disputes).toEqual([
      expect.objectContaining({ contractId: id, reason: "not_me" }),
    ]);

    const sha = (await flow.call(token, "GET", `/v1/me/contracts/${id}`)).json().terms.confirmation
      .documentSha256;
    const confirm = await flow.call(token, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: sha,
    });
    expect(confirm.statusCode).toBe(409);
    // Договор не начать без подтверждения: взнос не принимается.
    const act = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/activate`,
      { downPaymentMethod: "cash" },
      key(),
    );
    expect(act.statusCode).not.toBe(200);
  });

  it("чужой договор и договор, где я поручитель, — 404; сотрудник — 403", async () => {
    const mine = await flow.awaitingContract();
    const other = await flow.awaitingContract();
    const token = await flow.buyerLogin(mine.personId, mine.phone);
    const sha = "b".repeat(64);
    expect(
      (
        await flow.call(token, "POST", `/v1/me/contracts/${other.id}/confirm`, {
          documentSha256: sha,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await flow.call(token, "POST", `/v1/me/contracts/${other.id}/dispute`, { reason: "not_me" }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await flow.call(mine.owner.orgToken, "POST", `/v1/me/contracts/${mine.id}/confirm`, {
          documentSha256: sha,
        })
      ).statusCode,
    ).toBe(403);
  });
});

describe("ревью безопасности E1.6г", () => {
  it("М4: подписан на бумаге — «Подтверждаю» не ставит вторую подпись и не меняет способ", async () => {
    const { id, personId, phone } = await flow.awaitingContract();
    const { rows } = await t.adminPool.query<{ sha: string }>(
      "select public.app_contract_doc_sha($1) as sha",
      [id],
    );
    const sha = rows[0]?.sha ?? "";
    await t.adminPool.query(
      `insert into contract_signatures (contract_id, signer_person_id, role, method, document_sha256)
       values ($1, $2, 'client', 'paper', $3)`,
      [id, personId, sha],
    );
    const token = await flow.buyerLogin(personId, phone);
    const res = await flow.call(token, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: sha,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ already: true, method: "paper" });
    const count = await t.adminPool.query(
      "select count(*)::int as n from contract_signatures where contract_id = $1 and role = 'client'",
      [id],
    );
    expect(count.rows[0].n).toBe(1);
  });

  it("М6: вход без подтверждения личности — «подтвердите, что это вы», а не «только приложение»", async () => {
    const { id, phone } = await flow.awaitingContract();
    const s = await login(app, codes, "client", phone);
    const res = await flow.call(s.accessToken, "POST", `/v1/me/contracts/${id}/confirm`, {
      documentSha256: "a".repeat(64),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("client.identity_required");
  });
});
