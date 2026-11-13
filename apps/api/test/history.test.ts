// История клиента с его согласия (E2.1, D-116; 05 §3): запрос → ответ в
// приложении или по телефону → сводка по всем магазинам без их названий;
// каждый просмотр — в журнал и в «Кто смотрел»; права, лимит, сроки; писать в
// lookup_grants и history_views напрямую нельзя.
import { HISTORY } from "@rasrochka/rules";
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

const historyUrl = (personId: string, tail = "") => `/v1/org/clients/${personId}/history${tail}`;

/** Второй работающий магазин, у которого этот человек — тоже клиент (как после «Добавить человека»). */
async function secondStore(personId: string, phone: string): Promise<Store> {
  const store = await ownerWithStore(app, codes, "Мебель Магас");
  await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [store.orgId]);
  await t.adminPool.query(
    `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)`,
    [store.orgId, personId, phone],
  );
  return store;
}

async function audit(orgOrPerson: string) {
  const { rows } = await t.adminPool.query<{ action: string }>(
    `select action from audit_log
      where action like 'person.history%' and (actor_org_id = $1 or entity_id = $1)
      order by id`,
    [orgOrPerson],
  );
  return rows.map((r) => r.action);
}

describe("история клиента с согласия", () => {
  it("запрос в приложении → «Разрешить» → сводка без названий магазинов; просмотр — в журнал один раз за 24 ч", async () => {
    const { owner, personId, phone, rows } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const other = await secondStore(personId, phone);

    const before = await flow.call(other.orgToken, "GET", historyUrl(personId));
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json()).toMatchObject({
      status: "none",
      hasApp: true,
      leftToday: HISTORY.perOrgDay,
    });
    const closed = await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(closed.statusCode).toBe(403);
    expect(closed.json().error.code).toBe("history.no_consent");

    const asked = await flow.call(other.orgToken, "POST", historyUrl(personId), { method: "app" });
    expect(asked.statusCode, asked.body).toBe(201);
    expect(asked.json()).toMatchObject({
      state: { status: "pending", method: "app" },
      check: null,
    });

    const mine = await flow.call(buyer, "GET", "/v1/me/lookups");
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().pending).toHaveLength(1);
    expect(mine.json().pending[0]).toMatchObject({ store: "Мебель Магас" });
    const id = mine.json().pending[0].id as string;

    const ok = await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ id, status: "approved" });
    // Повтор — тот же ответ.
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`)).json()).toEqual({
      id,
      status: "approved",
    });
    const { rows: g } = await t.adminPool.query(
      `select consent_version, valid_until > now() + interval '29 days' as long from lookup_grants where id = $1`,
      [id],
    );
    expect(g[0]).toEqual({ consent_version: "0.1", long: true });

    const state = await flow.call(other.orgToken, "GET", historyUrl(personId));
    expect(state.json()).toMatchObject({ status: "approved", byContract: false });

    const sum = await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(sum.statusCode, sum.body).toBe(200);
    const regular = Math.max(...rows.map((r) => Number(r.amount)));
    expect(sum.json()).toMatchObject({
      closed: 0,
      closedKop: 0,
      active: 1,
      monthlyLoadKop: regular,
      fresh: 1,
      overdueNow: false,
      seriousLate: false,
      watermark: { store: "Мебель Магас" },
    });
    // Названий других магазинов и телефонов в сводке нет.
    expect(sum.body).not.toContain("Электроника");
    expect(sum.body).not.toContain(phone.slice(2));

    const again = await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(again.json().viewUntil).toBe(sum.json().viewUntil);
    const views = await t.adminPool.query(`select 1 from history_views where org_id = $1`, [
      other.orgId,
    ]);
    expect(views.rowCount).toBe(1);
    expect(await audit(other.orgId)).toEqual(["person.history_request", "person.history_view"]);
    expect(await audit(personId)).toContain("person.history_approved");

    const log = await flow.call(buyer, "GET", "/v1/me/lookups");
    expect(log.json().pending).toEqual([]);
    expect(log.json().log.map((e: { kind: string; store: string }) => [e.kind, e.store])).toEqual([
      ["view", "Мебель Магас"],
      ["approved", "Мебель Магас"],
    ]);
    // Первый магазин согласия не получал.
    const first = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(first.statusCode).toBe(403);
  });

  it("«Отказать»: сводки нет; истёкший запрос не принять; новый запрос гасит старый", async () => {
    const { personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const other = await secondStore(personId, phone);

    await flow.call(other.orgToken, "POST", historyUrl(personId), { method: "app" });
    const id = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    const no = await flow.call(buyer, "POST", `/v1/me/lookups/${id}/deny`);
    expect(no.json()).toEqual({ id, status: "denied" });
    expect((await flow.call(other.orgToken, "GET", historyUrl(personId))).json().status).toBe(
      "denied",
    );
    expect(
      (await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    expect((await flow.call(buyer, "POST", `/v1/me/lookups/${id}/approve`)).statusCode).toBe(409);

    await flow.call(other.orgToken, "POST", historyUrl(personId), { method: "app" });
    const second = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    await flow.call(other.orgToken, "POST", historyUrl(personId), { method: "app" });
    const pending = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending;
    expect(pending).toHaveLength(1);
    expect(pending[0].id).not.toBe(second);

    await t.adminPool.query(
      `update lookup_grants set expires_at = now() - interval '1 minute' where id = $1`,
      [pending[0].id],
    );
    expect((await flow.call(other.orgToken, "GET", historyUrl(personId))).json().status).toBe(
      "expired",
    );
    const late = await flow.call(buyer, "POST", `/v1/me/lookups/${pending[0].id}/approve`);
    expect(late.statusCode).toBe(409);
    expect(late.json().error.code).toBe("history.gone");
  });

  it("по телефону: номер, который вписал магазин, — отказ; номер подтвердил сам покупатель — код → согласие", async () => {
    const { personId, phone } = await flow.activeContract();
    const other = await secondStore(personId, phone);

    const noApp = await flow.call(other.orgToken, "POST", historyUrl(personId), { method: "app" });
    expect(noApp.statusCode).toBe(409);
    expect(noApp.json().error.code).toBe("history.no_app");

    // Номер в карточке вписал магазин (и подтвердил его кодом своего же договора) —
    // этого мало: код ушёл бы тому, кого магазин сам указал.
    const state = await flow.call(other.orgToken, "GET", historyUrl(personId));
    expect(state.json()).toMatchObject({ hasApp: false, phoneAllowed: false });
    const refused = await flow.call(other.orgToken, "POST", historyUrl(personId), {
      method: "phone",
    });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("history.no_verified_phone");

    // Номер подтвердил сам покупатель (person_phones.verified_at).
    await t.adminPool.query(
      `update person_phones set verified_at = now() where person_id = $1 and phone = $2`,
      [personId, phone],
    );
    expect((await flow.call(other.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      phoneAllowed: true,
    });
    const asked = await flow.call(other.orgToken, "POST", historyUrl(personId), {
      method: "phone",
    });
    expect(asked.statusCode, asked.body).toBe(201);
    const check = asked.json().check;
    expect(check).toMatchObject({
      method: "code",
      clientPhoneMasked: `+7 ••• ••• ••-${phone.slice(-2)}`,
    });
    const wrong = await flow.call(other.orgToken, "POST", historyUrl(personId, "/verify"), {
      otpId: check.otpId,
      code: codes.codeFor(phone) === "000000" ? "111111" : "000000",
    });
    expect(wrong.statusCode).toBe(400);
    const ok = await flow.call(other.orgToken, "POST", historyUrl(personId, "/verify"), {
      otpId: check.otpId,
      code: codes.codeFor(phone),
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ status: "approved", method: "phone" });
    expect(
      (await flow.call(other.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(200);
    // Тот же код второй раз не подходит.
    const reuse = await flow.call(other.orgToken, "POST", historyUrl(personId, "/verify"), {
      otpId: check.otpId,
      code: codes.codeFor(phone),
    });
    expect(reuse.statusCode).toBe(409);
  });

  it("есть приложение — только запрос в приложении, по телефону нельзя", async () => {
    const { personId, phone } = await flow.activeContract();
    await flow.buyerLogin(personId, phone);
    const other = await secondStore(personId, phone);
    await t.adminPool.query(`update person_phones set verified_at = now() where person_id = $1`, [
      personId,
    ]);
    expect((await flow.call(other.orgToken, "GET", historyUrl(personId))).json()).toMatchObject({
      hasApp: true,
      phoneAllowed: false,
    });
    const refused = await flow.call(other.orgToken, "POST", historyUrl(personId), {
      method: "phone",
    });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("history.app_only");
  });

  it("срок согласия: 30 дней; дальше держит только договор, начатый после согласия", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    await flow.call(owner.orgToken, "POST", historyUrl(personId), { method: "app" });
    const lid = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    // Согласию 40 дней; договор начат до него — не продлевает.
    await t.adminPool.query(
      `update lookup_grants set approved_at = now() - interval '40 days',
              valid_until = now() - interval '10 days' where id = $1`,
      [lid],
    );
    await raw(`update contracts set activated_at = now() - interval '50 days' where id = $1`, [id]);
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json().status).toBe(
      "expired",
    );
    expect(
      (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).statusCode,
    ).toBe(403);
    // Договор начат в срок согласия — согласие держится, пока он активен.
    await raw(`update contracts set activated_at = now() - interval '35 days' where id = $1`, [id]);
    const kept = (await flow.call(owner.orgToken, "GET", historyUrl(personId))).json();
    expect(kept).toMatchObject({ status: "approved", byContract: true });
    const sum = await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"));
    expect(sum.statusCode, sum.body).toBe(200);
    expect(sum.json().byContract).toBe(true);
  });

  it("сводка: просрочка — фактом и от порога; закрытый договор; неподтверждённые не входят", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    // Первый платёж просрочен на 45 дней (больше льготных и «серьёзного» порога).
    await raw(
      `update installments set due_date = current_date - 45 where contract_id = $1 and seq = 1`,
      [id],
    );
    await flow.call(owner.orgToken, "POST", historyUrl(personId), { method: "app" });
    const lid = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    const s1 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(s1).toMatchObject({ overdueNow: true, seriousLate: true, active: 1 });

    // Мелкая просрочка (меньше порога) — не негатив.
    await raw(
      `update installments set paid_amount = amount - $2 where contract_id = $1 and seq = 1`,
      [id, HISTORY.minOverdueKop - 1],
    );
    await t.adminPool.query(`delete from history_views where person_id = $1`, [personId]);
    const s2 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    // Недоплата меньше порога — ни «просрочка», ни «серьёзное опоздание».
    expect(s2).toMatchObject({ overdueNow: false, seriousLate: false });

    // Договор вернули (возврат товара) — его опоздания в сводку не идут.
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

    // Договор не подтверждён клиентом — в общей истории его нет.
    await raw(
      `update contracts set confirmed_by_client = false, client_confirmed_at = null, confirmation_method = 'paper' where id = $1`,
      [id],
    );
    const s3 = (await flow.call(owner.orgToken, "GET", historyUrl(personId, "/summary"))).json();
    expect(s3).toMatchObject({ active: 0, monthlyLoadKop: 0, overdueNow: false });
  });

  it("права: кассир и магазин на проверке — 403; чужой человек — 404; лимит в сутки — 429 и в журнал", async () => {
    const { owner, personId, phone } = await flow.activeContract();
    const cashier = await flow.member(owner.orgId, "cashier");
    expect((await flow.call(cashier.orgToken, "GET", historyUrl(personId))).statusCode).toBe(403);

    const pending = await ownerWithStore(app, codes, "Дом и уют");
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)`,
      [pending.orgId, personId, phone],
    );
    expect((await flow.call(pending.orgToken, "GET", historyUrl(personId))).statusCode).toBe(403);

    const stranger = await ownerWithStore(app, codes, "Чужой магазин");
    await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [stranger.orgId]);
    const foreign = await flow.call(stranger.orgToken, "POST", historyUrl(personId), {
      method: "phone",
    });
    expect(foreign.statusCode).toBe(404);

    await t.adminPool.query(
      `insert into lookup_grants (org_id, person_id, requested_by, method, status, expires_at)
       select $1, $2, $3, 'push', 'expired', now() from generate_series(1, $4)`,
      [owner.orgId, personId, owner.userId, HISTORY.perOrgDay],
    );
    const limited = await flow.call(owner.orgToken, "POST", historyUrl(personId), {
      method: "phone",
    });
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe("history.limit");
    expect(await audit(owner.orgId)).toEqual(["person.history_denied"]);
    expect((await flow.call(owner.orgToken, "GET", historyUrl(personId))).json().leftToday).toBe(0);

    // Алерт обзора админки: магазин упёрся в лимит.
    const c = await t.appPool.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('app.surface', 'admin', true)");
      const { rows } = await c.query<{ j: { store: string; limited: boolean }[] }>(
        "select public.admin_history_alerts() as j",
      );
      expect(rows[0]?.j.find((a) => a.limited)).toMatchObject({ store: "Электроника Назрань" });
      await c.query("select set_config('app.surface', 'business', true)");
      await expect(c.query("select public.admin_history_alerts()")).rejects.toThrow(/admin only/);
    } finally {
      await c.query("rollback");
      c.release();
    }
  });

  it("роль API не пишет в lookup_grants и не читает history_views", async () => {
    await expect(t.appPool.query(`update lookup_grants set status = 'approved'`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.appPool.query(`select * from history_views`)).rejects.toThrow(
      /permission denied/,
    );
  });
});
