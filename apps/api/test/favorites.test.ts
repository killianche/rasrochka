// Избранное покупателя (0059, D-113): сердечко на товаре витрины — поставить и
// снять по состоянию, список — товары, что сейчас на витрине, новые сверху, в
// формате ленты; товар ушёл с витрины — пропал из списка; чужое не видно;
// больше marketplace.favoritesMax не сохранить.
import { randomUUID } from "node:crypto";
import { MARKETPLACE } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { bearer, type CapturedCodes, login, ownerWithStore, startApp } from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
let store: Awaited<ReturnType<typeof ownerWithStore>>;

async function product(title: string) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 4_599_000,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

const heart = (token: string, id: string, favorite: boolean) =>
  app.inject({
    method: "PUT",
    url: `/v1/buyer/favorites/${id}`,
    headers: bearer(token),
    payload: { favorite },
  });

async function list(token: string) {
  const res = await app.inject({
    method: "GET",
    url: "/v1/buyer/favorites",
    headers: bearer(token),
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { items: Array<Record<string, unknown>>; nextCursor: null };
}

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Электроника Назрань");
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [store.orgId],
  );
  const tariff = await flow.call(store.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("избранное", () => {
  it("поставить и снять; повтор — тот же ответ; новые сверху, формат ленты", async () => {
    const b = await login(app, codes, "client");
    const phone = await product("Samsung Galaxy A55");
    const tv = await product("Телевизор LG 55″");
    const on = await heart(b.accessToken, phone, true);
    expect(on.statusCode, on.body).toBe(200);
    expect(on.json()).toEqual({ productId: phone, favorite: true });
    expect((await heart(b.accessToken, phone, true)).json()).toEqual({
      productId: phone,
      favorite: true,
    });
    await heart(b.accessToken, tv, true);
    const { items, nextCursor } = await list(b.accessToken);
    expect(nextCursor).toBeNull();
    expect(items.map((i) => i.id)).toEqual([tv, phone]);
    expect(items[0]).toMatchObject({ title: "Телевизор LG 55″", storeName: "Электроника Назрань" });
    expect(items[0]?.installment).not.toBeNull();
    const off = await heart(b.accessToken, tv, false);
    expect(off.json()).toEqual({ productId: tv, favorite: false });
    expect((await heart(b.accessToken, tv, false)).statusCode).toBe(200);
    expect((await list(b.accessToken)).items.map((i) => i.id)).toEqual([phone]);
  });

  it("чужое не видно; нет товара — 404; ушёл с витрины — пропал из списка", async () => {
    const a = await login(app, codes, "client");
    const b = await login(app, codes, "client");
    const fridge = await product("Холодильник LG GA-B509");
    await heart(a.accessToken, fridge, true);
    expect((await list(b.accessToken)).items).toEqual([]);
    expect((await heart(b.accessToken, randomUUID(), true)).statusCode).toBe(404);
    await t.adminPool.query(`update products set archived_at = now() where id = $1`, [fridge]);
    expect((await list(a.accessToken)).items).toEqual([]);
    // Снять можно и с ушедшего: сердечко не застревает.
    expect((await heart(a.accessToken, fridge, false)).statusCode).toBe(200);
    expect((await heart(a.accessToken, fridge, true)).statusCode).toBe(404);
  });

  it("больше favoritesMax не сохранить — 409", async () => {
    const b = await login(app, codes, "client");
    const id = await product("Пылесос Dyson V15");
    // Предел заполняем в обход API: столько товаров через кабинет — долго.
    await t.adminPool.query(
      `with p as (
         insert into products (org_id, title, price)
         select $2, 'Товар ' || n, 100000 from generate_series(1, $3) n
         returning id)
       insert into favorites (user_id, product_id) select $1, id from p`,
      [b.userId, store.orgId, MARKETPLACE.favoritesMax],
    );
    const full = await heart(b.accessToken, id, true);
    expect(full.statusCode, full.body).toBe(409);
    expect(full.json().error.code).toBe("favorites.full");
    // Снять — можно и при полном.
    const { rows } = await t.adminPool.query(
      `select product_id from favorites where user_id = $1 limit 1`,
      [b.userId],
    );
    expect((await heart(b.accessToken, rows[0].product_id, false)).statusCode).toBe(200);
    expect((await heart(b.accessToken, id, true)).statusCode).toBe(200);
  });
});
