// WhatsApp рядом со «Позвонить» (D-101): номер клиента хранит магазин
// (org_clients.whatsapp) — другой магазин его не видит; номер магазина
// (orgs.whatsapp) правит владелец, покупатель видит его в карточке договора
// и товара. Номер — в той же форме, что телефон (+79XXXXXXXXX).
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { bearer, type CapturedCodes, login, ownerWithStore, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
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

let seq = 0;
const mobile = () => `+7938${String(7_000_000 + seq++).padStart(7, "0")}`;
let passportSeq = 700_000;

async function activeStore() {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  return owner;
}

describe("WhatsApp покупателя", () => {
  it("при создании — в той же форме, что телефон; правка, очистка, неверный номер — 400", async () => {
    const owner = await activeStore();
    const phone = mobile();
    const wa = mobile();
    const res = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Евлоев",
      firstName: "Адам",
      phone,
      whatsapp: `8 (${wa.slice(2, 5)}) ${wa.slice(5)}`,
    });
    expect(res.statusCode, res.body).toBe(201);
    const id = res.json().client.id as string;
    expect(res.json().client.whatsapp).toBe(wa);
    expect((await flow.call(owner.orgToken, "GET", `/v1/org/clients/${id}`)).json().whatsapp).toBe(
      wa,
    );

    const url = `/v1/org/clients/${id}/whatsapp`;
    const same = await flow.call(owner.orgToken, "PUT", url, { whatsapp: phone });
    expect(same.statusCode, same.body).toBe(200);
    expect(same.json().whatsapp).toBe(phone);

    const bad = await flow.call(owner.orgToken, "PUT", url, { whatsapp: "+1 202 555 0100" });
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.code).toBe("whatsapp.invalid");

    const cleared = await flow.call(owner.orgToken, "PUT", url, { whatsapp: "" });
    expect(cleared.statusCode, cleared.body).toBe(200);
    expect(cleared.json().whatsapp).toBeNull();

    // Без номера — поле есть и пустое.
    const plain = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Мальсагов",
      firstName: "Ислам",
      phone: mobile(),
    });
    expect(plain.json().client.whatsapp).toBeNull();
  });

  it("другой магазин номер не видит и не меняет; кассир не меняет", async () => {
    const a = await activeStore();
    const b = await activeStore();
    const phone = mobile();
    const passport = { series: "0000", number: String(passportSeq++) };
    const created = await flow.call(a.orgToken, "POST", "/v1/org/clients", {
      lastName: "Цечоев",
      firstName: "Беслан",
      phone,
      whatsapp: phone,
      passport,
    });
    expect(created.statusCode, created.body).toBe(201);
    const id = created.json().client.id as string;

    // Чужой клиент: карточки нет, номер не поставить.
    expect((await flow.call(b.orgToken, "GET", `/v1/org/clients/${id}`)).statusCode).toBe(404);
    const foreign = await flow.call(b.orgToken, "PUT", `/v1/org/clients/${id}/whatsapp`, {
      whatsapp: mobile(),
    });
    expect(foreign.statusCode).toBe(404);

    // Тот же человек у второго магазина (по паспорту) — WhatsApp первого не виден.
    const linked = await flow.call(b.orgToken, "POST", "/v1/org/clients/link", {
      phone,
      lastName: "Цечоев",
      passport: { series: passport.series, number: passport.number },
    });
    expect(linked.statusCode, linked.body).toBe(200);
    expect(linked.json().client.whatsapp).toBeNull();

    const cashier = await flow.member(a.orgId, "cashier");
    const denied = await flow.call(cashier.orgToken, "PUT", `/v1/org/clients/${id}/whatsapp`, {
      whatsapp: null,
    });
    expect(denied.statusCode).toBe(403);
    const { rows } = await t.adminPool.query<{ whatsapp: string | null }>(
      "select whatsapp from org_clients where org_id = $1 and person_id = $2",
      [a.orgId, id],
    );
    expect(rows[0]?.whatsapp).toBe(phone);
  });

  it("org_clients.whatsapp напрямую не меняется и неверная форма не пройдёт в базу", async () => {
    const owner = await activeStore();
    const created = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Гагиев",
      firstName: "Тимур",
      phone: mobile(),
    });
    const id = created.json().client.id as string;
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) =>
          tx.execute(sql`update org_clients set whatsapp = '+79380000000' where person_id = ${id}`),
      ),
      "42501",
    );
    await expect(
      t.adminPool.query("update org_clients set whatsapp = '89380000000' where person_id = $1", [
        id,
      ]),
    ).rejects.toThrow(/org_clients_whatsapp_check/);
  });

  it("карточка договора и «Сегодня»: client.whatsapp — номер своего магазина", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const before = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(before.json().client.whatsapp).toBeNull();
    const set = await flow.call(owner.orgToken, "PUT", `/v1/org/clients/${personId}/whatsapp`, {
      whatsapp: phone,
    });
    expect(set.statusCode, set.body).toBe(200);
    const card = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(card.json().client).toMatchObject({ phone, whatsapp: phone });

    // Просрочка — строка в очереди «С кого начинать» с тем же номером.
    await t.adminPool.query(
      `update contracts set overdue_amount = 500000, overdue_days = 10 where id = $1`,
      [id],
    );
    const today = await flow.call(owner.orgToken, "GET", "/v1/org/today");
    expect(today.statusCode, today.body).toBe(200);
    const rows = [...today.json().overdue, ...today.json().dueToday] as {
      contractId: string;
      client: { whatsapp: string | null };
    }[];
    expect(rows.find((r) => r.contractId === id)?.client.whatsapp).toBe(phone);
  });
});

describe("WhatsApp магазина", () => {
  it("владелец ставит и убирает; продавец — нет; покупатель видит в договоре", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    expect((await flow.call(owner.orgToken, "GET", "/v1/org/contacts")).json()).toMatchObject({
      phone: null,
      whatsapp: null,
      cityId: null,
    });
    const set = await flow.call(owner.orgToken, "PUT", "/v1/org/contacts/whatsapp", {
      whatsapp: "8 928 000 11 22",
    });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json().whatsapp).toBe("+79280001122");

    const bad = await flow.call(owner.orgToken, "PUT", "/v1/org/contacts/whatsapp", {
      whatsapp: "123",
    });
    expect(bad.statusCode).toBe(400);

    const manager = await flow.member(owner.orgId, "manager");
    const denied = await flow.call(manager.orgToken, "PUT", "/v1/org/contacts/whatsapp", {
      whatsapp: null,
    });
    expect(denied.statusCode).toBe(403);

    const buyer = await flow.buyerLogin(personId, phone);
    const mine = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().store.whatsapp).toBe("+79280001122");

    const cleared = await flow.call(owner.orgToken, "PUT", "/v1/org/contacts/whatsapp", {
      whatsapp: null,
    });
    expect(cleared.json().whatsapp).toBeNull();
    expect((await flow.call(buyer, "GET", `/v1/me/contracts/${id}`)).json().store.whatsapp).toBe(
      null,
    );
  });

  it("карточка товара покупателю — store.whatsapp", async () => {
    const owner = await activeStore();
    await flow.call(owner.orgToken, "PUT", "/v1/org/contacts/whatsapp", {
      whatsapp: "+79280001133",
    });
    const product = await flow.call(owner.orgToken, "POST", "/v1/org/products", {
      title: "Пылесос Dyson V15",
      priceKop: 5_499_000,
    });
    expect(product.statusCode, product.body).toBe(201);
    const buyer = await login(app, codes, "client", mobile());
    const res = await app.inject({
      method: "GET",
      url: `/v1/buyer/catalog/${product.json().id}`,
      headers: bearer(buyer.accessToken),
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().store.whatsapp).toBe("+79280001133");
  });
});
