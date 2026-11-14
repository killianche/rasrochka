// Действия покупателя с заявкой (0057, 0058, D-108, D-109, D-112): архив и «Вернуть»,
// отмена с причиной (магазин видит «отменена покупателем» и не отмечает её),
// удаление только из архива (у магазина заявка остаётся), автоархив через
// PRODUCT_REQUESTS.autoArchiveDays; чужая заявка — 404, сотрудник — 403.
import { randomUUID } from "node:crypto";
import { PRODUCT_REQUESTS } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { sqlState } from "../src/db/sql-state";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  type Session,
  startApp,
} from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
let store: Awaited<ReturnType<typeof ownerWithStore>>;
let other: Session;

async function product(title: string) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 6_299_000,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

async function request(token: string, productId: string) {
  const res = await app.inject({
    method: "POST",
    url: "/v1/buyer/requests",
    headers: { ...bearer(token), "idempotency-key": randomUUID() },
    payload: {
      productId,
      termMonths: 6,
      downKind: "none",
      downKop: null,
      phone: "+79281112233",
      comment: null,
    },
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().id as string;
}

const act = (token: string, method: "PUT" | "POST" | "DELETE", url: string, payload?: object) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

const archive = (token: string, id: string, archived: boolean) =>
  act(token, "PUT", `/v1/buyer/requests/${id}/archived`, { archived });
const cancel = (token: string, id: string, reason: string | null) =>
  act(token, "POST", `/v1/buyer/requests/${id}/cancel`, { reason });
const remove = (token: string, id: string) => act(token, "DELETE", `/v1/buyer/requests/${id}`);

async function mine(token: string) {
  const res = await app.inject({
    method: "GET",
    url: "/v1/buyer/requests",
    headers: bearer(token),
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().items as Array<Record<string, unknown>>;
}

async function incoming() {
  const res = await flow.call(store.orgToken, "GET", "/v1/org/requests?filter=all");
  expect(res.statusCode, res.body).toBe(200);
  return res.json().items as Array<Record<string, unknown>>;
}

/** Состарить заявку мимо стража (только для теста автоархива). */
async function age(id: string, days: number) {
  await t.adminPool.query("alter table product_requests disable trigger product_requests_guard");
  try {
    await t.adminPool.query(
      "update product_requests set created_at = now() - make_interval(days => $2) where id = $1",
      [id, days],
    );
  } finally {
    await t.adminPool.query("alter table product_requests enable trigger product_requests_guard");
  }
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
  other = await login(app, codes, "client");
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("архив и «Вернуть»", () => {
  it("в архив и обратно; повтор — тот же ответ; магазин видит заявку как прежде", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product("Холодильник LG GA-B509"));
    const a = await archive(b.accessToken, id, true);
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({ id, archived: true, cancelledAt: null });
    expect((await archive(b.accessToken, id, true)).json()).toMatchObject({ archived: true });
    expect((await mine(b.accessToken)).find((r) => r.id === id)).toMatchObject({
      archived: true,
    });
    const row = (await incoming()).find((r) => r.id === id);
    expect(row).toMatchObject({ cancelledAt: null });
    const back = await archive(b.accessToken, id, false);
    expect(back.json()).toMatchObject({ archived: false });
  });

  it("автоархив через autoArchiveDays; «Вернуть» — ещё срок; занято живой — 409", async () => {
    const b = await login(app, codes, "client");
    const tv = await product("Телевизор Samsung 50″");
    const old = await request(b.accessToken, tv);
    await age(old, PRODUCT_REQUESTS.autoArchiveDays + 1);
    expect((await mine(b.accessToken)).find((r) => r.id === old)).toMatchObject({
      archived: true,
    });
    // В архиве — на тот же товар можно новую; вернуть старую тогда нельзя.
    const fresh = await request(b.accessToken, tv);
    const taken = await archive(b.accessToken, old, false);
    expect(taken.statusCode, taken.body).toBe(409);
    expect(taken.json().error.code).toBe("request.already");
    await cancel(b.accessToken, fresh, null);
    const back = await archive(b.accessToken, old, false);
    expect(back.statusCode, back.body).toBe(200);
    expect(back.json()).toMatchObject({ archived: false });
  });

  it("два «Вернуть» разом на две заявки одного товара — живая одна (0058)", async () => {
    const b = await login(app, codes, "client");
    const tv = await product("Пылесос Dyson V15");
    const first = await request(b.accessToken, tv);
    await archive(b.accessToken, first, true);
    const second = await request(b.accessToken, tv);
    await archive(b.accessToken, second, true);
    const both = await Promise.all([
      archive(b.accessToken, first, false),
      archive(b.accessToken, second, false),
    ]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const live = (await mine(b.accessToken)).filter((r) => r.archived === false);
    expect(live.filter((r) => r.id === first || r.id === second)).toHaveLength(1);
  });
});

describe("отмена покупателем", () => {
  it("причина по желанию; заявка — в архив с меткой; магазин видит отмену и статус не меняет", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product("Диван «Мальта»"));
    const res = await cancel(b.accessToken, id, "bought_elsewhere");
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ archived: true, cancelReason: "bought_elsewhere" });
    expect(res.json().cancelledAt).not.toBeNull();
    const row = (await incoming()).find((r) => r.id === id);
    expect(row?.cancelledAt).not.toBeNull();
    const handle = await flow.call(store.orgToken, "PUT", `/v1/org/requests/${id}/status`, {
      status: "contacted",
    });
    expect(handle.statusCode).toBe(409);
    // Повтор с той же причиной — тот же ответ; другая причина и «Вернуть» — 409.
    expect((await cancel(b.accessToken, id, "bought_elsewhere")).statusCode).toBe(200);
    expect((await cancel(b.accessToken, id, "expensive")).statusCode).toBe(409);
    const restore = await archive(b.accessToken, id, false);
    expect(restore.statusCode).toBe(409);
    expect(restore.json().error.code).toBe("request.cancelled");
  });

  it("причина не из списка — 400 (и в обход API — отказ базы)", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product("Пылесос Dyson V15"));
    expect((await cancel(b.accessToken, id, "просто так")).statusCode).toBe(400);
    await expect(
      withRlsContext(t.appDb, { surface: "client", userId: b.userId, orgId: null }, (tx) =>
        tx.execute(sql`select public.client_product_request_cancel(${id}::uuid, 'other')`),
      ),
    ).rejects.toSatisfy((e: unknown) => sqlState(e) === "22023");
  });
});

describe("удаление из архива", () => {
  it("не из архива — 409; из архива — пропадает у покупателя, у магазина остаётся; повтор — 404", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product("Смартфон Honor X8"));
    const early = await remove(b.accessToken, id);
    expect(early.statusCode, early.body).toBe(409);
    expect(early.json().error.code).toBe("request.not_archived");
    await archive(b.accessToken, id, true);
    const done = await remove(b.accessToken, id);
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json()).toEqual({ id, deleted: true });
    expect((await mine(b.accessToken)).some((r) => r.id === id)).toBe(false);
    expect((await incoming()).some((r) => r.id === id)).toBe(true);
    expect((await remove(b.accessToken, id)).statusCode).toBe(404);
    expect((await archive(b.accessToken, id, false)).statusCode).toBe(404);
  });
});

describe("чужая заявка", () => {
  it("другой покупатель — 404 на каждое действие; сотрудник магазина — 403", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product("Наушники Sony WH-1000"));
    for (const res of [
      await archive(other.accessToken, id, true),
      await cancel(other.accessToken, id, null),
      await remove(other.accessToken, id),
    ]) {
      expect(res.statusCode, res.body).toBe(404);
      expect(res.body).not.toContain("+79281112233");
    }
    expect((await archive(store.orgToken, id, true)).statusCode).toBe(403);
    expect((await mine(b.accessToken)).find((r) => r.id === id)).toMatchObject({
      archived: false,
      cancelledAt: null,
    });
  });
});
