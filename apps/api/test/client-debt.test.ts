// Долг клиента в строке «Клиентов» и в карточке (цикл 12, разбор А-3, А-5):
// остаток, просрочка и ближайший платёж — те же числа, что у договора (база
// держит их сама); другой магазин долга этого клиента не видит (D-088).
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { bearer, type CapturedCodes, ownerWithStore, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, {
    env: {
      DATA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      PASSPORT_HMAC_KEY: Buffer.alloc(32, 7).toString("base64"),
    },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const get = (token: string, url: string) =>
  app.inject({ method: "GET", url, headers: bearer(token) });

describe("долг покупателя в этом магазине", () => {
  it("список и карточка: остаток, просрочка, ближайший платёж — как у договора", async () => {
    const { owner, id, personId } = await flow.activeContract();
    const { rows } = await t.adminPool.query<{
      remaining_total: string;
      overdue_amount: string;
      next_due_date: string;
      next_due_amount: string;
    }>(
      `select remaining_total, overdue_amount, next_due_date::text, next_due_amount
         from contracts where id = $1`,
      [id],
    );
    const c = rows[0];
    expect(c).toBeDefined();
    const expected = {
      remainingKop: Number(c?.remaining_total),
      overdueKop: Number(c?.overdue_amount),
      overdueDays: 0,
      activeContracts: 1,
      next: { date: c?.next_due_date, amountKop: Number(c?.next_due_amount) },
    };
    expect(expected.remainingKop).toBeGreaterThan(0);

    const list = await get(owner.orgToken, "/v1/org/clients");
    expect(list.statusCode, list.body).toBe(200);
    const row = list.json().items.find((x: { id: string }) => x.id === personId);
    expect(row.debt).toEqual(expected);

    const card = await get(owner.orgToken, `/v1/org/clients/${personId}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json().debt).toEqual(expected);
  });

  it("покупатель без действующих договоров — долга нет", async () => {
    const { owner, personId } = await flow.awaitingContract();
    const card = await get(owner.orgToken, `/v1/org/clients/${personId}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json().debt).toEqual({
      remainingKop: 0,
      overdueKop: 0,
      overdueDays: 0,
      activeContracts: 0,
      next: null,
    });
  });

  it("другой магазин долга этого покупателя не видит, хотя человек и у него в покупателях", async () => {
    const { personId } = await flow.activeContract();
    const other = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [other.orgId],
    );
    // Тот же человек — клиент и второго магазина (как после «найти по номеру»).
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, tags) values ($1, $2, '{}')`,
      [other.orgId, personId],
    );
    const card = await get(other.orgToken, `/v1/org/clients/${personId}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json().debt).toMatchObject({ remainingKop: 0, overdueKop: 0, activeContracts: 0 });
    const list = await get(other.orgToken, "/v1/org/clients");
    const row = list.json().items.find((x: { id: string }) => x.id === personId);
    expect(row.debt.remainingKop).toBe(0);
  });
});
