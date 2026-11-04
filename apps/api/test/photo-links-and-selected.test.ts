// Этап 5 плана каталога: «снять телефоном» (ссылка для QR) и особые условия
// для выбранных товаров — на живом PostgreSQL 17.
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  type Session,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let photo: { image: string; thumb: string };

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
  const jpeg = (side: number) =>
    sharp({ create: { width: side, height: side, channels: 3, background: "#2d6a4f" } })
      .jpeg()
      .toBuffer();
  photo = {
    image: (await jpeg(800)).toString("base64"),
    thumb: (await jpeg(160)).toString("base64"),
  };
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

function call(
  token: string | null,
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  payload?: object,
) {
  return app.inject({
    method,
    url,
    ...(token ? { headers: bearer(token) } : {}),
    ...(payload === undefined ? {} : { payload }),
  });
}

/** Телефон: секрет — заголовком, без входа. */
function phone(token: string, method: "GET" | "POST", url: string, payload?: object, ip?: string) {
  return app.inject({
    method,
    url,
    headers: { "x-photo-link": token },
    ...(payload === undefined ? {} : { payload }),
    ...(ip ? { remoteAddress: ip } : {}),
  });
}
const info = (token: string) => phone(token, "GET", "/v1/photo-link");
const upload = (token: string, body: object) => phone(token, "POST", "/v1/photo-link/photos", body);

async function product(token: string, title = "Samsung A55", priceKop = 4_599_000) {
  const res = await call(token, "POST", "/v1/org/products", { title, priceKop });
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string }>().id;
}

async function staff(orgId: string, role: "manager" | "cashier"): Promise<string> {
  const person: Session = await login(app, codes);
  await t.adminPool.query(
    "insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')",
    [orgId, person.userId, role],
  );
  return switchOrg(app, person, orgId);
}

const standard = {
  name: "Стандарт",
  terms: [3, 6, 10],
  markup: { mode: "table", table: { "3": 1000, "6": 1800, "10": 2600 } },
  priceMinKop: 100_000,
  priceMaxKop: 100_000_000,
  downMinBp: 2000,
  downMaxBp: 8000,
};

describe("снять телефоном", () => {
  it("ссылка на 15 минут: телефон без входа видит товар и добавляет снимки", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await product(owner.orgToken);
    const created = await call(owner.orgToken, "POST", `/v1/org/products/${id}/photo-link`);
    expect(created.statusCode).toBe(201);
    const { token, expiresAt } = created.json<{ token: string; expiresAt: string }>();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const minutes = (new Date(expiresAt).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
    // В базе — только отпечаток, не сам секрет.
    const { rows } = await t.adminPool.query(
      "select token_hash from photo_links where product_id = $1",
      [id],
    );
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].token_hash).not.toContain(token);

    const shown = await info(token);
    expect(shown.statusCode).toBe(200);
    expect(shown.json()).toMatchObject({
      productTitle: "Samsung A55",
      storeName: "Электроника Назрань",
      photosLeft: 10,
    });
    expect(Object.keys(shown.json()).sort()).toEqual([
      "expiresAt",
      "photosLeft",
      "productTitle",
      "storeName",
    ]);

    const up = await upload(token, photo);
    expect(up.statusCode, up.body).toBe(201);
    expect(up.json()).toEqual({ photosLeft: 9 });
    const card = await call(owner.orgToken, "GET", `/v1/org/products/${id}`);
    expect(card.json().photos).toHaveLength(1);
    const { rows: files } = await t.adminPool.query(
      "select f.owner_user_id, f.visibility from product_photos pp join files f on f.id = pp.file_id where pp.product_id = $1",
      [id],
    );
    expect(files).toEqual([{ owner_user_id: owner.userId, visibility: "private" }]);
  });

  it("новая ссылка и закрытое окно отзывают прежнюю; истёкшая — понятный ответ", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await product(owner.orgToken);
    const first = (await call(owner.orgToken, "POST", `/v1/org/products/${id}/photo-link`)).json()
      .token;
    const second = (await call(owner.orgToken, "POST", `/v1/org/products/${id}/photo-link`)).json()
      .token;
    const old = await info(first);
    expect(old.statusCode).toBe(404);
    expect(old.json().error).toMatchObject({
      code: "photo_link.expired",
      message: expect.stringMatching(/QR/),
    });
    expect((await info(second)).statusCode).toBe(200);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/v1/org/products/${id}/photo-link`,
          headers: { ...bearer(owner.orgToken), "x-photo-link": second },
        })
      ).statusCode,
    ).toBe(204);
    expect((await upload(second, photo)).statusCode).toBe(404);

    const third = (await call(owner.orgToken, "POST", `/v1/org/products/${id}/photo-link`)).json()
      .token;
    await t.adminPool.query(
      "update photo_links set created_at = now() - interval '20 minutes', expires_at = now() - interval '5 minutes' where product_id = $1 and revoked_at is null",
      [id],
    );
    expect((await info(third)).statusCode).toBe(404);
  });

  it("не больше 10 снимков; не фото и неверный секрет — отказ; кассир ссылку не создаёт", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await product(owner.orgToken);
    const token = (await call(owner.orgToken, "POST", `/v1/org/products/${id}/photo-link`)).json()
      .token;
    const html = Buffer.from("<html></html>").toString("base64");
    const bad = await upload(token, { image: html, thumb: html });
    expect(bad.statusCode).toBe(400);
    for (let i = 0; i < 10; i++) {
      expect((await upload(token, photo)).statusCode).toBe(201);
    }
    const eleventh = await upload(token, photo);
    expect(eleventh.statusCode).toBe(409);
    expect((await info("x".repeat(10))).statusCode).toBe(404);
    expect((await info("A".repeat(43))).statusCode).toBe(404);
    const cashier = await staff(owner.orgId, "cashier");
    expect((await call(cashier, "POST", `/v1/org/products/${id}/photo-link`)).statusCode).toBe(403);
    const manager = await staff(owner.orgId, "manager");
    expect((await call(manager, "POST", `/v1/org/products/${id}/photo-link`)).statusCode).toBe(201);
  });

  it("на чужой товар ссылку не создать", async () => {
    const mine = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const foreign = await product(other.orgToken);
    expect(
      (await call(mine.orgToken, "POST", `/v1/org/products/${foreign}/photo-link`)).statusCode,
    ).toBe(404);
  });
});

describe("ревью 03.11: права создателя, частота, тело после проверки", () => {
  it("создателя понизили до кассира или отключили — ссылка больше не работает", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await product(owner.orgToken);
    const manager = await staff(owner.orgId, "manager");
    const token = (await call(manager, "POST", `/v1/org/products/${id}/photo-link`)).json().token;
    expect((await info(token)).statusCode).toBe(200);
    await t.adminPool.query(
      "update org_members set role = 'cashier' where org_id = $1 and role = 'manager'",
      [owner.orgId],
    );
    expect((await info(token)).statusCode).toBe(404);
    expect((await upload(token, photo)).statusCode).toBe(404);
  });

  it("неверная ссылка отсекается до чтения тела; частые запросы с одного адреса — 429", async () => {
    const big = { image: "A".repeat(4_000_000), thumb: "A" };
    const res = await phone("B".repeat(43), "POST", "/v1/photo-link/photos", big);
    expect(res.statusCode).toBe(404);
    let last = 0;
    for (let i = 0; i < 61; i++)
      last = (await phone("C".repeat(43), "GET", "/v1/photo-link", undefined, "10.77.0.1"))
        .statusCode;
    expect(last).toBe(429);
  });
});

describe("особые условия для выбранных товаров", () => {
  it("товары выбираются списком; у товара видно его особые условия; «для всех» список очищает", async () => {
    const owner = await ownerWithStore(app, codes);
    const sofa = await product(owner.orgToken, "Диван", 12_000_000);
    const phone = await product(owner.orgToken, "Телефон", 4_599_000);
    const created = await call(owner.orgToken, "POST", "/v1/org/tariffs", {
      ...standard,
      name: "Мебель",
      appliesTo: "selected",
    });
    expect(created.statusCode).toBe(201);
    const tariff = created.json<{ id: string; appliesTo: string; productCount: number }>();
    expect(tariff).toMatchObject({ appliesTo: "selected", productCount: 0 });
    const set = await call(owner.orgToken, "PUT", `/v1/org/tariffs/${tariff.id}/products`, {
      productIds: [sofa],
    });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json().productCount).toBe(1);
    expect(
      (await call(owner.orgToken, "GET", `/v1/org/products/${sofa}`)).json().tariffIds,
    ).toEqual([tariff.id]);
    expect(
      (await call(owner.orgToken, "GET", `/v1/org/products/${phone}`)).json().tariffIds,
    ).toEqual([]);
    const list = await call(owner.orgToken, "GET", `/v1/org/tariffs/${tariff.id}/products`);
    expect(list.json().items).toEqual([
      { id: sofa, title: "Диван", sku: "Т-000001", priceKop: 12_000_000 },
    ]);
    const items = (await call(owner.orgToken, "GET", "/v1/org/tariffs")).json().items;
    expect(items.find((i: { id: string }) => i.id === tariff.id).productCount).toBe(1);

    const full = {
      ...standard,
      name: "Мебель",
      description: null,
      markupBase: "financed",
      minMarkupKop: 0,
      allowZeroDown: false,
      paymentRoundKop: 5000,
      equalPayments: false,
      graceDays: 3,
      allocationOrder: "fifo",
      guarantorsRequired: 0,
      isActive: true,
      appliesTo: "all",
    };
    const toAll = await call(owner.orgToken, "PUT", `/v1/org/tariffs/${tariff.id}`, full);
    expect(toAll.statusCode, toAll.body).toBe(200);
    expect(toAll.json()).toMatchObject({ appliesTo: "all", productCount: 0 });
    const again = await call(owner.orgToken, "PUT", `/v1/org/tariffs/${tariff.id}/products`, {
      productIds: [sofa],
    });
    expect(again.statusCode).toBe(400);
    expect(again.json().error.code).toBe("tariff.applies_to_all");
  });

  it("чужой товар в список не попадёт; кассир список не меняет", async () => {
    const owner = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const foreign = await product(other.orgToken);
    const tariff = (
      await call(owner.orgToken, "POST", "/v1/org/tariffs", { ...standard, appliesTo: "selected" })
    ).json().id;
    const res = await call(owner.orgToken, "PUT", `/v1/org/tariffs/${tariff}/products`, {
      productIds: [foreign],
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("tariff.products_unknown");
    const cashier = await staff(owner.orgId, "cashier");
    expect(
      (await call(cashier, "PUT", `/v1/org/tariffs/${tariff}/products`, { productIds: [] }))
        .statusCode,
    ).toBe(403);
    expect((await call(cashier, "GET", `/v1/org/tariffs/${tariff}/products`)).statusCode).toBe(200);
  });
});
