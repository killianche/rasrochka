// «Напомнить со своего телефона» (E1.11, D-048): один шаблон с именем
// покупателя, магазином, суммой, датой, именем продавца и ссылкой на вход;
// без запрещённых слов и угроз; «напомнили» — в журнал договора функцией базы,
// «напоминали сегодня» в очереди, предел в день, права и чужой договор.
import { findForbiddenWords, findThreats, REMINDERS } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const LINK = "https://klient.example.test";
const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
  CLIENT_APP_URL: LINK,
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

const log = (token: string, id: string, channel: string, headers: Record<string, string> = key()) =>
  flow.call(token, "POST", `/v1/org/contracts/${id}/reminder`, { channel }, headers);

describe("текст напоминания", () => {
  it("имя покупателя, магазин, сумма, дата, продавец и ссылка на вход; без запрещённых слов и угроз", async () => {
    const { owner, id } = await flow.activeContract();
    await t.adminPool.query("update users set display_name = 'Ибрагим' where id = $1", [
      owner.userId,
    ]);
    const res = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}/reminder`);
    expect(res.statusCode, res.body).toBe(200);
    const r = res.json();
    expect(r.text).toContain("Мурад");
    expect(r.text).toContain("Ибрагим");
    expect(r.text).toMatch(/\d[\d\s]*\s₽/);
    expect(r.text).toContain(LINK);
    expect(r.phone).toMatch(/^\+7\d{10}$/);
    expect(r).toMatchObject({ remindedToday: 0, limit: REMINDERS.perContractDay });
    expect(findForbiddenWords(r.text)).toEqual([]);
    expect(findThreats(r.text)).toEqual([]);
    // Ссылка — на вход в приложение, без номера договора и личных данных в адресе.
    expect(r.text).not.toContain(id);
  });
});

describe("«напомнили»", () => {
  it("в журнал договора; повтор тем же ключом — тот же ответ; «напоминали сегодня» в «Сегодня»; предел в день", async () => {
    const { owner, id } = await flow.activeContract();
    const headers = key();
    const first = await log(owner.orgToken, id, "whatsapp", headers);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ remindedToday: 1, replay: false });
    expect((await log(owner.orgToken, id, "whatsapp", headers)).json()).toEqual({
      remindedToday: 1,
      replay: true,
    });
    const card = (await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`)).json();
    expect(card.events.map((e: { type: string }) => e.type)).toContain("contract.reminded");
    const today = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    const row = [...today.overdue, ...today.dueToday].find(
      (r: { contractId: string }) => r.contractId === id,
    );
    if (row) expect(row.remindedToday).toBe(1);
    for (let i = 1; i < REMINDERS.perContractDay; i += 1) {
      expect((await log(owner.orgToken, id, "sms")).statusCode).toBe(200);
    }
    const over = await log(owner.orgToken, id, "copy");
    expect(over.statusCode).toBe(429);
    expect(over.json().error.code).toBe("reminder.too_many");
  });

  it("наблюдатель — 403; чужой магазин — 404; неизвестный способ — 400; роль API в журнал напрямую не пишет", async () => {
    const { owner, id } = await flow.activeContract();
    const viewer = await flow.member(owner.orgId, "viewer");
    expect(
      (await flow.call(viewer.orgToken, "GET", `/v1/org/contracts/${id}/reminder`)).statusCode,
    ).toBe(403);
    expect((await log(viewer.orgToken, id, "sms")).statusCode).toBe(403);
    const other = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [other.orgId],
    );
    expect(
      (await flow.call(other.orgToken, "GET", `/v1/org/contracts/${id}/reminder`)).statusCode,
    ).toBe(404);
    expect((await log(other.orgToken, id, "sms")).statusCode).toBe(404);
    expect((await log(owner.orgToken, id, "telegram")).statusCode).toBe(400);
    await expectPgError(
      (async () => {
        const c = await t.adminPool.connect();
        try {
          await c.query("begin");
          await c.query("set local role app_api");
          await c.query(
            "insert into contract_events (contract_id, org_id, type, payload) values ($1, $2, 'contract.reminded', '{}')",
            [id, owner.orgId],
          );
        } finally {
          await c.query("rollback").catch(() => undefined);
          c.release();
        }
      })(),
      "42501",
    );
  });
});
