// История клиента с его согласия (E2.1, D-116; D-119): магазин ввёл паспорт →
// человек в приложении подтверждает «Да, я дал» → сводка по всем магазинам без
// их названий. Без паспорта, без ответа, после «Нет, не давал» и по чужому
// подтверждению — нельзя; звонка и кода больше нет. Каждый просмотр — в журнал
// и в «Кто смотрел»; права, лимит, сроки; писать в lookup_grants и
// history_views напрямую нельзя.
import { HISTORY } from "@rasrochka/rules";
import { t as texts } from "@rasrochka/texts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;

// Ключи только для теста (синтетика): паспорт клиента шифруется (D-074).
const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 4).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

type Store = Awaited<ReturnType<typeof ownerWithStore>>;

/** Мимо заморозки графика — только в тесте (как delinquency.test.ts). */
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

const HISTORY_CONSENT = texts.legal.historyConsent.version;

const historyUrl = (personId: string, tail = "") => `/v1/org/clients/${personId}/history${tail}`;

/**
 * Второй работающий магазин, у которого этот человек — тоже клиент: как после
 * «Добавить человека» по паспорту (link_client) — паспорт введён, вопрос ушёл.
 */
async function secondStore(personId: string, phone: string, name = "Мебель Магас"): Promise<Store> {
  const store = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [store.orgId],
  );
  await t.adminPool.query(
    `insert into org_clients (org_id, person_id, phone, created_by) values ($1, $2, $3, $4)`,
    [store.orgId, personId, phone, store.userId],
  );
  return store;
}

/** Вопрос «это вы дали паспорт?» от магазина `store` — id из «Главной» покупателя. */
async function question(buyer: string, store: string): Promise<string> {
  const mine = await flow.call(buyer, "GET", "/v1/me/lookups");
  expect(mine.statusCode, mine.body).toBe(200);
  const q = (mine.json().pending as { id: string; store: string }[]).find((p) => p.store === store);
  expect(q, `нет вопроса от «${store}»`).toBeDefined();
  return q?.id as string;
}

const STORE = "Электроника Назрань";

async function audit(orgOrPerson: string) {
  const { rows } = await t.adminPool.query<{ action: string }>(
    `select action from audit_log
      where action like 'person.history%' and (actor_org_id = $1 or entity_id = $1)
      order by id`,
    [orgOrPerson],
  );
  return rows.map((r) => r.action);
}

describe("история: паспорт ввёл магазин, человек подтвердил в приложении (D-119)", () => {
  it("магазин ввёл паспорт → «Да, я дал» → сводка без названий магазинов; просмотр — в журнал один раз за 24 ч", async () => {
    const { owner, personId, phone, rows } = await flow.activeContract();
    const before = await flow.call(owner.orgToken, "GET", historyUrl(personId));
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json()).toMatchObject({
      status: "pending",
      passportEntered: true,
      canAsk: false,
      hasApp: false,
      // Вопрос, ушедший сам при вводе паспорта, лимит «Спросить снова» не тратит.
      leftToday: HISTORY.perOrgDay,
    });
    const closed = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(closed.statusCode).toBe(403);
    expect(closed.json().error.code).toBe("history.no_consent");

    // Вопрос ждал, пока человек войдёт в приложение.
    const buyer = await flow.buyerLogin(personId, phone);
    const id = await question(buyer, STORE);
    const ok = await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ id, status: "approved" });
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`)).json()).toEqual({
      id,
      status: "approved",
    });
    const { rows: g } = await t.adminPool.query(
      `select method, consent_version, valid_until from lookup_grants where id = $1`,
      [id],
    );
    // Доступ бессрочный — до «Закрыть доступ» покупателем (D-119).
    expect(g[0]).toEqual({
      method: "passport",
      consent_version: HISTORY_CONSENT,
      valid_until: null,
    });

    const sum = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(sum.statusCode, sum.body).toBe(200);
    const regular = Math.max(...rows.map((r) => Number(r.amount)));
    expect(sum.json()).toMatchObject({
      active: 1,
      monthlyLoadKop: regular,
      fresh: 1,
      overdueNow: false,
      watermark: { store: STORE },
    });
    expect(sum.body).not.toContain(phone.slice(2));
    const again = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(again.json().viewUntil).toBe(sum.json().viewUntil);
    expect(await audit(owner.orgId)).toEqual(["person.history_request", "person.history_view"]);
    expect(await audit(personId)).toContain("person.history_approved");

    const log = await flow.call(buyer, "GET", "/v1/me/lookups");
    expect(log.json().pending).toEqual([]);
    expect(log.json().log.map((e: { kind: string; store: string }) => [e.kind, e.store])).toEqual([
      ["view", STORE],
      ["approved", STORE],
    ]);
  });

  it("магазин не вводил паспорт — спросить нельзя, сводки нет", async () => {
    const { owner } = await flow.activeContract();
    const bare = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Мальсагов",
      firstName: "Ибрагим",
      birthDate: "1988-04-04",
      phone: "+79380001119",
    });
    expect(bare.statusCode, bare.body).toBe(201);
    const personId = bare.json().client.id as string;
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "none",
      passportEntered: false,
      canAsk: false,
    });
    const ask = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(ask.statusCode).toBe(409);
    expect(ask.json().error.code).toBe("history.no_passport");
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
  });

  it("«Нет, не давал» — отказ, алерт админки; спросить снова нельзя", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const id = await question(buyer, STORE);
    const no = await flow.call(buyer, "POST", `/v1/me/lookups/${id}/deny`);
    expect(no.json()).toEqual({ id, status: "denied" });
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "denied",
      canAsk: false,
    });
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    const again = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("history.passport_denied");
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`)).statusCode).toBe(409);
    const { rows: a } = await t.adminPool.query(
      `select 1 from audit_log where action = 'person.passport_denied' and entity_id = $1`,
      [personId],
    );
    expect(a).toHaveLength(1);

    const c = await t.appPool.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('app.surface', 'admin', true)");
      const { rows } = await c.query<{ j: { orgId: string; passportDenied: number }[] }>(
        "select public.admin_history_alerts() as j",
      );
      expect(rows[0]?.j.find((x) => x.orgId === owner.orgId)).toMatchObject({ passportDenied: 1 });
    } finally {
      await c.query("rollback");
      c.release();
    }
  });

  it("подтверждение для другого магазина не помогает; старые согласия без паспорта не действуют", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    await flow.call(buyer, "POST", `/v1/me/lookups/${await question(buyer, STORE)}/approve`);
    const other = await secondStore(personId, phone);
    expect((await flow.call(other.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "pending",
      passportEntered: true,
    });
    expect(
      (await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(200);

    // Согласие E2.1 (запрос в приложении, звонок) — больше не доступ.
    const legacy = await secondStore(personId, phone, "Ковры Карабулак");
    await t.adminPool.query(
      `insert into lookup_grants (org_id, person_id, requested_by, method, status, approved_at, valid_until, expires_at)
       values ($1, $2, $3, 'push', 'approved', now(), now() + interval '30 days', now())`,
      [legacy.orgId, personId, legacy.userId],
    );
    expect(
      (await flow.call(legacy.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    // Магазину, где человек не клиент, — 404, как нет.
    const stranger = await ownerWithStore(app, codes, "Чужой магазин");
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [stranger.orgId],
    );
    expect((await flow.call(stranger.orgToken, "POST", historyUrl(personId))).statusCode).toBe(404);
  });

  it("вопрос истёк — магазин спрашивает снова; ждущий вопрос не дублируется", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const first = await question(buyer, STORE);
    const dup = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(dup.statusCode, dup.body).toBe(201);
    expect(dup.json().state).toMatchObject({ status: "pending", requestId: first });
    await t.adminPool.query(
      `update lookup_grants set expires_at = now() - interval '1 minute' where id = $1`,
      [first],
    );
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "expired",
      canAsk: true,
    });
    const late = await flow.call(buyer, "POST", `/v1/me/lookups/${first}/approve`);
    expect(late.statusCode).toBe(409);
    expect(late.json().error.code).toBe("history.gone");
    const asked = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(asked.statusCode, asked.body).toBe(201);
    expect(asked.json().state.status).toBe("pending");
    expect(await question(buyer, STORE)).not.toBe(first);
  });

  it("доступ бессрочный; «Закрыть доступ» — магазин теряет сводку сразу, спросить снова нельзя", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const lid = await question(buyer, STORE);
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    // Через год после ответа и без договора, начатого после него, — доступ есть.
    await t.adminPool.query(
      `update lookup_grants set approved_at = now() - interval '400 days',
              decided_at = now() - interval '400 days' where id = $1`,
      [lid],
    );
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "approved",
      canAsk: false,
    });
    const open = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(open.statusCode, open.body).toBe(200);

    // «Кто имеет доступ» у покупателя — этот магазин; закрыть может только свой.
    const mine = (await flow.call(buyer, "GET", "/v1/me/lookups")).json();
    expect(mine.access.map((a: { id: string; store: string }) => [a.id, a.store])).toEqual([
      [lid, STORE],
    ]);
    const other = await flow.activeContract();
    const otherBuyer = await flow.buyerLogin(other.personId, other.phone);
    expect((await flow.call(otherBuyer, "POST", `/v1/me/lookups/${lid}/revoke`)).statusCode).toBe(
      404,
    );
    expect(
      (await flow.call(owner.orgToken, "POST", `/v1/me/lookups/${lid}/revoke`)).statusCode,
    ).toBe(403);

    const closed = await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/revoke`);
    expect(closed.statusCode, closed.body).toBe(200);
    expect(closed.json()).toEqual({ id: lid, status: "revoked" });
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/revoke`)).json()).toEqual({
      id: lid,
      status: "revoked",
    });
    // Открытая сводка (24 ч) тоже закрыта — сразу.
    const after = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(after.statusCode).toBe(403);
    expect(after.json().error.code).toBe("history.no_consent");
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "revoked",
      canAsk: false,
    });
    const ask = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(ask.statusCode).toBe(409);
    expect(ask.json().error.code).toBe("history.revoked");
    // Ответить на закрытый вопрос заново нельзя.
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`)).statusCode).toBe(409);

    const log = (await flow.call(buyer, "GET", "/v1/me/lookups")).json();
    expect(log.access).toEqual([]);
    expect(log.log.map((e: { kind: string }) => e.kind)).toEqual(["revoked", "view", "approved"]);
    const { rows: a } = await t.adminPool.query(
      `select meta->>'orgId' as org from audit_log where action = 'person.history_revoked' and entity_id = $1`,
      [personId],
    );
    expect(a).toEqual([{ org: owner.orgId }]);
  });

  it("закрытый доступ человек открывает снова сам (D-119, 13.11.2026); сотрудник — нет", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const lid = await question(buyer, STORE);
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/revoke`);

    // «Кто смотрел»: закрытый магазин — с кнопкой «Открыть доступ снова».
    const closed = (await flow.call(buyer, "GET", "/v1/me/lookups")).json();
    expect(closed.closed).toEqual([{ id: lid, store: STORE, closedAt: expect.any(String) }]);
    expect(closed.access).toEqual([]);

    // Чужой покупатель и магазин открыть не могут.
    const other = await flow.activeContract();
    const otherBuyer = await flow.buyerLogin(other.personId, other.phone);
    expect((await flow.call(otherBuyer, "POST", `/v1/me/lookups/${lid}/reopen`)).statusCode).toBe(
      404,
    );
    expect(
      (await flow.call(owner.orgToken, "POST", `/v1/me/lookups/${lid}/reopen`)).statusCode,
    ).toBe(403);

    // Сотрудник этого магазина (вошёл с номером клиента) — нельзя, запись в аудит.
    const { rows: u } = await t.adminPool.query<{ user_id: string }>(
      `select user_id from persons where id = $1`,
      [personId],
    );
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')`,
      [owner.orgId, u[0]?.user_id],
    );
    const self = await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/reopen`);
    expect(self.statusCode, self.body).toBe(403);
    expect(self.json().error.code).toBe("history.own_store");
    await t.adminPool.query(`delete from org_members where org_id = $1 and user_id = $2`, [
      owner.orgId,
      u[0]?.user_id,
    ]);

    const open = await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/reopen`);
    expect(open.statusCode, open.body).toBe(200);
    const gid = open.json().id as string;
    expect(open.json()).toEqual({ id: gid, status: "approved" });
    expect(gid).not.toBe(lid);
    // Повтор — тот же ответ, второй записи нет.
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/reopen`)).json()).toEqual({
      id: gid,
      status: "approved",
    });
    const { rows: g } = await t.adminPool.query(
      `select status, consent_version, reopened from lookup_grants where org_id = $1 and person_id = $2
        order by created_at`,
      [owner.orgId, personId],
    );
    expect(g).toEqual([
      { status: "revoked", consent_version: HISTORY_CONSENT, reopened: false },
      { status: "approved", consent_version: HISTORY_CONSENT, reopened: true },
    ]);

    // Магазин снова видит сводку; лимит «Спросить снова» магазина не тронут.
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      status: "approved",
      leftToday: HISTORY.perOrgDay,
    });
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(200);
    const after = (await flow.call(buyer, "GET", "/v1/me/lookups")).json();
    expect(after.closed).toEqual([]);
    expect(after.access.map((a: { id: string }) => a.id)).toEqual([gid]);
    expect(after.log.map((e: { kind: string }) => e.kind).slice(0, 3)).toEqual([
      "view",
      "reopened",
      "revoked",
    ]);
    const { rows: a } = await t.adminPool.query(
      `select meta->>'previousId' as prev, meta->>'orgId' as org from audit_log
        where action = 'person.history_reopened' and entity_id = $1`,
      [personId],
    );
    expect(a).toEqual([{ prev: lid, org: owner.orgId }]);

    // Закрыть снова — уже новую запись; открыть действующий доступ — тот же ответ, не ошибка.
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${gid}/revoke`)).statusCode).toBe(200);
    expect((await flow.call(buyer, "GET", "/v1/me/lookups")).json().closed).toEqual([
      { id: gid, store: STORE, closedAt: expect.any(String) },
    ]);
    // Старая закрытая запись (не последняя) не открывается.
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/reopen`)).statusCode).toBe(409);
    // Магазин сам по-прежнему спросить не может — решает только человек.
    expect((await flow.call(owner.orgToken, "POST", historyUrl(personId))).statusCode).toBe(409);
  });

  it("«Нет, не давал» и вопрос без ответа открыть как закрытый доступ нельзя", async () => {
    const { personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const id = await question(buyer, STORE);
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/reopen`)).statusCode).toBe(409);
    await flow.call(buyer, "POST", `/v1/me/lookups/${id}/deny`);
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/reopen`)).statusCode).toBe(409);
    expect((await flow.call(buyer, "GET", "/v1/me/lookups")).json().closed).toEqual([]);
  });

  it("сотрудник магазина не может ответить «Да» за покупателя своего магазина", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const id = await question(buyer, STORE);
    // Тот, кто вошёл как покупатель, — сотрудник этого же магазина.
    const { rows: u } = await t.adminPool.query<{ user_id: string }>(
      `select user_id from persons where id = $1`,
      [personId],
    );
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')`,
      [owner.orgId, u[0]?.user_id],
    );
    const self = await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`);
    expect(self.statusCode, self.body).toBe(403);
    expect(self.json().error.code).toBe("history.own_store");
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    const { rows: a } = await t.adminPool.query(
      `select 1 from audit_log where action = 'person.passport_self_answer' and entity_id = $1`,
      [personId],
    );
    expect(a).toHaveLength(1);
  });

  it("человек удалил аккаунт — доступ закрыт: «Закрыть доступ» нажать уже некому", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    await flow.call(buyer, "POST", `/v1/me/lookups/${await question(buyer, STORE)}/approve`);
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(200);
    // Как итог удаления аккаунта (0036/0039): вход отвязан от человека.
    await t.adminPool.query(`update persons set user_id = null where id = $1`, [personId]);
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json().status).toBe(
      "revoked",
    );
  });

  it("сводка: просрочка — фактом и от порога; закрытый договор; неподтверждённые не входят", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    await raw(
      `update installments set due_date = current_date - 45 where contract_id = $1 and seq = 1`,
      [id],
    );
    await flow.call(buyer, "POST", `/v1/me/lookups/${await question(buyer, STORE)}/approve`);
    const s1 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(s1).toMatchObject({ overdueNow: true, seriousLate: true, active: 1 });

    await raw(
      `update installments set paid_amount = amount - $2 where contract_id = $1 and seq = 1`,
      [id, HISTORY.minOverdueKop - 1],
    );
    await t.adminPool.query(`delete from history_views where person_id = $1`, [personId]);
    const s2 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(s2).toMatchObject({ overdueNow: false, seriousLate: false });

    await raw(`update installments set paid_amount = 0 where contract_id = $1 and seq = 1`, [id]);
    await raw(`update contracts set status = 'returned' where id = $1`, [id]);
    await t.adminPool.query(`delete from history_views where person_id = $1`, [personId]);
    const sr = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(sr).toMatchObject({ seriousLate: false, active: 0 });
    await raw(`update contracts set status = 'active' where id = $1`, [id]);
    await raw(
      `update installments set paid_amount = amount - $2 where contract_id = $1 and seq = 1`,
      [id, HISTORY.minOverdueKop - 1],
    );
    await raw(
      `update contracts set confirmed_by_client = false, client_confirmed_at = null, confirmation_method = 'paper' where id = $1`,
      [id],
    );
    const s3 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(s3).toMatchObject({ active: 0, monthlyLoadKop: 0, overdueNow: false });
  });

  it("права: кассир и магазин на проверке — 403; лимит в сутки — 429 и в журнал", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const cashier = await flow.member(owner.orgId, "cashier");
    expect((await flow.call(cashier.orgToken, "GET", historyUrl(personId))).statusCode).toBe(403);

    const pending = await ownerWithStore(app, codes, "Дом и уют");
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)`,
      [pending.orgId, personId, phone],
    );
    expect((await flow.call(pending.orgToken, "GET", historyUrl(personId))).statusCode).toBe(403);

    await t.adminPool.query(
      `update lookup_grants set expires_at = now() - interval '1 minute' where org_id = $1`,
      [owner.orgId],
    );
    await t.adminPool.query(
      `insert into lookup_grants (org_id, person_id, requested_by, method, status, expires_at)
       select $1, $2, $3, 'passport', 'expired', now() from generate_series(1, $4)`,
      [owner.orgId, personId, owner.userId, HISTORY.perOrgDay],
    );
    const limited = await flow.call(owner.orgToken, "POST", historyUrl(personId));
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe("history.limit");
    expect(await audit(owner.orgId)).toEqual(["person.history_request", "person.history_denied"]);
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      leftToday: 0,
      canAsk: false,
    });

    const c = await t.appPool.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('app.surface', 'admin', true)");
      const { rows } = await c.query<{ j: { store: string; limited: boolean }[] }>(
        "select public.admin_history_alerts() as j",
      );
      expect(rows[0]?.j.find((a) => a.limited)).toMatchObject({ store: STORE });
      await c.query("select set_config('app.surface', 'business', true)");
      await expect(c.query("select public.admin_history_alerts()")).rejects.toThrow(/admin only/);
    } finally {
      await c.query("rollback");
      c.release();
    }
  });

  it("роль API не пишет в lookup_grants, не читает history_views и записи о паспорте", async () => {
    await expect(t.appPool.query(`update lookup_grants set status = 'approved'`)).rejects.toThrow(
      /permission denied/,
    );
    for (const table of ["history_views", "org_passport_entries"]) {
      await expect(t.appPool.query(`select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
  });
});
