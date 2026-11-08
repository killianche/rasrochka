// Обзор админки (цикл 11, угол Б): плитки по неделям, споры «Это не я» по всем
// магазинам, «что сломалось»; отметка «Не оформлять» не видна админке ни в
// одном ответе (обзор, карточка человека, карточка магазина, журнал).
import { randomBytes } from "node:crypto";
import { ADMIN_OVERVIEW, businessToday, daysBetween } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import { bearer, type CapturedCodes, login, randomPhone, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEY = randomBytes(32).toString("base64");
const box = new SecretBox(Buffer.from(KEY, "base64"));

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, {
    env: { DATA_ENCRYPTION_KEY: KEY, PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64") },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const get = (token: string, url: string) =>
  app.inject({ method: "GET", url, headers: bearer(token) });

async function admin(): Promise<string> {
  const phone = randomPhone();
  const { secret } = await enrollAdmin(t.adminPool, box, phone, "superadmin");
  const s = await login(app, codes, "business", phone);
  const res = await app.inject({
    method: "POST",
    url: "/v1/auth/second-step",
    headers: bearer(s.accessToken),
    payload: { code: totpCode(secret, totpStep(Date.now())) },
  });
  expect(res.statusCode, res.body).toBe(200);
  return s.accessToken;
}

describe("обзор админки", () => {
  it("недели по правилу, последняя кончается сегодня; договор и деньги — в своей неделе", async () => {
    const token = await admin();
    const before = (await get(token, "/v1/admin/overview")).json();
    const c = await flow.activeContract();
    const res = await get(token, "/v1/admin/overview");
    expect(res.statusCode, res.body).toBe(200);
    const o = res.json();
    expect(o.weeks).toHaveLength(ADMIN_OVERVIEW.weeks);
    const last = o.weeks.at(-1);
    expect(last.to).toBe(businessToday());
    expect(daysBetween(last.from, last.to)).toBe(6);
    expect(daysBetween(o.weeks.at(-2).to, last.from)).toBe(1);
    const lastBefore = before.weeks.at(-1);
    expect(last.activeContracts).toBe(lastBefore.activeContracts + 1);
    expect(last.newOrgs).toBe(lastBefore.newOrgs + 1);
    // Взнос при подписи — принятый платёж: «пришло» выросло на него.
    const { rows } = await t.adminPool.query(
      "select coalesce(sum(amount), 0)::bigint as s from payments where contract_id = $1 and status = 'confirmed'",
      [c.id],
    );
    expect(last.receivedKop - lastBefore.receivedKop).toBe(Number(rows[0].s));
    expect(last.onTime).toBeLessThanOrEqual(last.due);
  });

  it("сторно уменьшает «пришло» в неделе сторно — как «Касса»", async () => {
    const token = await admin();
    const c = await flow.activeContract();
    const before = (await get(token, "/v1/admin/overview")).json().weeks.at(-1).receivedKop;
    const pay = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/payments`,
      { amountKop: 100_000, method: "cash" },
      key(),
    );
    expect(pay.statusCode, pay.body).toBeLessThan(300);
    const mid = (await get(token, "/v1/admin/overview")).json().weeks.at(-1).receivedKop;
    expect(mid - before).toBe(100_000);
    const rev = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/payments/${pay.json().payment.id}/reverse`,
      { reason: "wrong_contract" },
      key(),
    );
    expect(rev.statusCode, rev.body).toBe(200);
    const after = (await get(token, "/v1/admin/overview")).json().weeks.at(-1).receivedKop;
    expect(after).toBe(before);
  });

  it("«Это не я» — в очереди решений с магазином и номером; подтверждённый договор — нет", async () => {
    const token = await admin();
    const c = await flow.awaitingContract();
    await t.adminPool.query(
      `update contracts set client_disputed_at = now(), client_dispute_reason = 'not_me'
        where id = $1`,
      [c.id],
    );
    const o = (await get(token, "/v1/admin/overview")).json();
    const row = o.disputes.find((d: { orgId: string }) => d.orgId === c.owner.orgId);
    expect(row).toMatchObject({ reason: "not_me", number: expect.any(String) });
    expect(JSON.stringify(o.disputes)).not.toMatch(/passport|phone|lastName/i);
  });

  it("«что сломалось»: неверный второй шаг входа за последние дни", async () => {
    const token = await admin();
    const before = (await get(token, "/v1/admin/overview")).json().broken.adminStepFailed;
    const phone = randomPhone();
    await enrollAdmin(t.adminPool, box, phone, "support");
    const other = await login(app, codes, "business", phone);
    const wrong = await app.inject({
      method: "POST",
      url: "/v1/auth/second-step",
      headers: bearer(other.accessToken),
      payload: { code: "000000" },
    });
    expect(wrong.statusCode).toBeGreaterThanOrEqual(400);
    const o = (await get(token, "/v1/admin/overview")).json();
    expect(o.broken.adminStepFailed).toBe(before + 1);
    expect(o.broken).toHaveProperty("notificationsSent");
  });

  it("не админ — отказ; функция вне поверхности admin — отказ", async () => {
    const c = await flow.activeContract();
    expect((await get(c.owner.orgToken, "/v1/admin/overview")).statusCode).toBe(403);
    const client = await t.appPool.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('app.surface', 'business', true)");
      await expect(client.query("select public.admin_overview_stats(8, 7, 5)")).rejects.toThrow(
        /admin only/,
      );
    } finally {
      await client.query("rollback");
      client.release();
    }
  });
});

describe("«Не оформлять» не видна админке (цикл 10, D-091)", () => {
  it("ни в обзоре, ни в карточке человека, ни в карточке магазина, ни в журнале", async () => {
    const token = await admin();
    const c = await flow.activeContract();
    const stop = await flow.call(c.owner.orgToken, "PUT", `/v1/org/clients/${c.personId}/stop`, {
      reason: "other",
      comment: "секретная заметка магазина",
    });
    expect(stop.statusCode, stop.body).toBe(200);
    const bodies = [
      await get(token, "/v1/admin/overview"),
      await get(token, `/v1/admin/people/${c.personId}`),
      await get(token, `/v1/admin/orgs/${c.owner.orgId}`),
      await get(token, `/v1/admin/audit?orgId=${c.owner.orgId}`),
      await get(token, "/v1/admin/audit"),
    ];
    for (const res of bodies) {
      expect(res.statusCode, res.body).toBe(200);
      expect(res.body).not.toContain("секретная заметка");
      expect(res.body).not.toMatch(/client\.stop|"stop"|Не оформлять/);
    }
  });
});
