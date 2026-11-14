// Статус заявки у магазина и заявка с витрины магазина (0068, D-122, D-124):
// новая → связались → оформили / отказ по REQUEST_STATUS_NEXT, причину отказа
// видит только магазин, покупатель — статус; новые в списке магазина сверху;
// заявка с витрины — без товара, одна живая на магазин; не больше
// PRODUCT_REQUESTS.perBuyerStoreDay в один магазин за сутки; каждое изменение —
// в audit_log. Права и изоляция: чужой магазин — 404, наблюдатель — 403,
// покупатель в кабинет не ходит, функция базы без кабинета — 42501.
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
let rival: Awaited<ReturnType<typeof ownerWithStore>>;
let buyer: Session;

type Row = Record<string, unknown>;

async function activeStore(name: string) {
  const s = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [s.orgId],
  );
  const tariff = await flow.call(s.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  return s;
}

async function product(s: typeof store, title: string) {
  const res = await flow.call(s.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 4_599_000,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

const send = (token: string, payload: object) =>
  app.inject({
    method: "POST",
    url: "/v1/buyer/requests",
    headers: { ...bearer(token), "idempotency-key": randomUUID() },
    payload: {
      termMonths: null,
      downKind: "none",
      downKop: null,
      phone: "+79281234567",
      comment: null,
      ...payload,
    },
  });

async function request(token: string, productId: string): Promise<string> {
  const res = await send(token, { productId, termMonths: 6 });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().id as string;
}

const setStatus = (token: string, id: string, status: string, reason: string | null = null) =>
  flow.call(token, "PUT", `/v1/org/requests/${id}/status`, { status, reason });

const incoming = async (token: string, filter: "new" | "all" = "all") => {
  const res = await flow.call(token, "GET", `/v1/org/requests?filter=${filter}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { items: Row[]; unhandled: number };
};

const mine = async (token: string) => {
  const res = await app.inject({
    method: "GET",
    url: "/v1/buyer/requests",
    headers: bearer(token),
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().items as Row[];
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
  flow = contractFlow(app, codes, t);
  store = await activeStore("Мебель Магас");
  rival = await activeStore("Электроника Назрань");
  buyer = await login(app, codes, "client");
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("переходы статуса", () => {
  it("новая → связались → оформили; из «оформили» дальше нельзя — 409", async () => {
    const id = await request(buyer.accessToken, await product(store, "Диван «Мадрид»"));
    const a = await setStatus(store.orgToken, id, "contacted");
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({ id, status: "contacted", declineReason: null });
    const b = await setStatus(store.orgToken, id, "converted");
    expect(b.json()).toMatchObject({ status: "converted" });
    for (const next of ["declined", "contacted", "new"]) {
      const res = await setStatus(store.orgToken, id, next);
      expect(res.statusCode, `${next} ${res.body}`).toBe(409);
      expect(res.json().error.code).toBe("request.status_invalid");
    }
    // Повтор того же — тот же ответ.
    expect((await setStatus(store.orgToken, id, "converted")).statusCode).toBe(200);
  });

  it("отказ с причиной: причина у магазина, покупателю — только статус; из отказа — снова «связались»", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product(store, "Шкаф-купе «Лайт»"));
    const no = await setStatus(store.orgToken, id, "declined", "Нет в наличии до весны");
    expect(no.statusCode, no.body).toBe(200);
    expect(no.json()).toMatchObject({
      status: "declined",
      declineReason: "Нет в наличии до весны",
    });
    const seen = (await mine(b.accessToken)).find((r) => r.id === id);
    expect(seen).toMatchObject({ status: "declined" });
    expect(seen).not.toHaveProperty("declineReason");
    expect(JSON.stringify(seen)).not.toContain("весны");
    const back = await setStatus(store.orgToken, id, "contacted");
    expect(back.json()).toMatchObject({ status: "contacted", declineReason: null });
    // В «новую» не вернуть.
    expect((await setStatus(store.orgToken, id, "new")).statusCode).toBe(409);
  });

  it("причина — только у отказа и не длиннее declineReasonMax; чужой статус — 400", async () => {
    const id = await request(
      (await login(app, codes, "client")).accessToken,
      await product(store, "Кровать «Сон»"),
    );
    const withReason = await setStatus(store.orgToken, id, "contacted", "звонили");
    expect(withReason.statusCode).toBe(400);
    const long = await setStatus(
      store.orgToken,
      id,
      "declined",
      "я".repeat(PRODUCT_REQUESTS.declineReasonMax + 1),
    );
    expect(long.statusCode).toBe(400);
    const odd = await setStatus(store.orgToken, id, "offered");
    expect(odd.statusCode).toBe(400);
    // Без причины отказ — можно.
    expect((await setStatus(store.orgToken, id, "declined")).statusCode).toBe(200);
  });

  it("новые — сверху списка «все», остальные — по дате", async () => {
    const shop = await activeStore("Порядок заявок");
    const b = await login(app, codes, "client");
    const first = await request(b.accessToken, await product(shop, "Стул 1"));
    const second = await request(b.accessToken, await product(shop, "Стул 2"));
    const third = await request(b.accessToken, await product(shop, "Стул 3"));
    await setStatus(shop.orgToken, third, "contacted");
    const list = await incoming(shop.orgToken);
    expect(list.items.map((r) => r.id)).toEqual([second, first, third]);
    expect(list.unhandled).toBe(2);
    // Страницами — тот же порядок.
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const q: string = cursor ? `&cursor=${cursor}` : "";
      const res = await flow.call(shop.orgToken, "GET", `/v1/org/requests?filter=all&limit=1${q}`);
      expect(res.statusCode, res.body).toBe(200);
      const page = res.json() as { items: Array<{ id: string }>; nextCursor: string | null };
      seen.push(...page.items.map((r) => r.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual([second, first, third]);
  });
});

describe("права и изоляция", () => {
  it("чужой магазин — 404 без данных; наблюдатель — 403; покупатель в кабинет не ходит", async () => {
    const id = await request(buyer.accessToken, await product(store, "Тумба «Нова»"));
    const foreign = await setStatus(rival.orgToken, id, "declined");
    expect(foreign.statusCode).toBe(404);
    expect(foreign.body).not.toContain("+79281234567");
    expect((await incoming(rival.orgToken)).items.some((r) => r.id === id)).toBe(false);
    const viewer = await flow.member(store.orgId, "viewer");
    expect((await setStatus(viewer.orgToken, id, "contacted")).statusCode).toBe(403);
    const asBuyer = await setStatus(buyer.accessToken, id, "contacted");
    expect([401, 403]).toContain(asBuyer.statusCode);
    // Статус не сменился.
    expect((await incoming(store.orgToken)).items.find((r) => r.id === id)).toMatchObject({
      status: "new",
    });
  });

  it("функция базы без кабинета магазина — 42501", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product(store, "Полка «Ок»"));
    await expect(
      withRlsContext(t.appDb, { surface: "client", userId: b.userId, orgId: null }, (tx) =>
        tx.execute(sql`select public.org_product_request_status(${id}::uuid, 'contacted', null)`),
      ),
    ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
  });
});

describe("заявка с витрины магазина", () => {
  it("без товара: магазин получает, покупатель видит; вторая живая — 409; срок — 400", async () => {
    const b = await login(app, codes, "client");
    const res = await send(b.accessToken, { storeId: rival.orgId, comment: "Нужен телевизор" });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      productId: null,
      title: null,
      priceKop: null,
      status: "new",
      store: { id: rival.orgId },
    });
    const row = (await incoming(rival.orgToken)).items.find((r) => r.id === res.json().id);
    expect(row).toMatchObject({ productId: null, comment: "Нужен телевизор", status: "new" });
    const again = await send(b.accessToken, { storeId: rival.orgId });
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("request.already");
    const term = await send(b.accessToken, { storeId: store.orgId, termMonths: 6 });
    expect(term.statusCode).toBe(400);
    expect(term.json().error.code).toBe("request.term_invalid");
  });

  it("товар и магазин сразу или ничего — 400; магазин не работает — 404", async () => {
    const b = await login(app, codes, "client");
    const p = await product(store, "Комод «Ника»");
    expect((await send(b.accessToken, { productId: p, storeId: store.orgId })).statusCode).toBe(
      400,
    );
    expect((await send(b.accessToken, {})).statusCode).toBe(400);
    const closed = await ownerWithStore(app, codes, "Ещё не проверен");
    const res = await send(b.accessToken, { storeId: closed.orgId });
    expect(res.statusCode).toBe(404);
    expect((await send(b.accessToken, { storeId: randomUUID() })).statusCode).toBe(404);
  });

  it("взнос с витрины — пожелание без цены; «без взноса» с суммой — 400", async () => {
    const b = await login(app, codes, "client");
    const ok = await send(b.accessToken, {
      storeId: store.orgId,
      downKind: "part",
      downKop: 1_000_000,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    const bad = await send(b.accessToken, { storeId: rival.orgId, downKop: 1_000_000 });
    expect(bad.statusCode).toBe(400);
  });
});

describe("анти-спам", () => {
  it("не больше perBuyerStoreDay в один магазин за сутки — дальше 429; в другой — можно", async () => {
    const b = await login(app, codes, "client");
    const shop = await activeStore("Предел магазина");
    for (let i = 0; i < PRODUCT_REQUESTS.perBuyerStoreDay; i++) {
      await request(b.accessToken, await product(shop, `Лампа ${i}`));
    }
    const over = await send(b.accessToken, {
      productId: await product(shop, "Лампа лишняя"),
      termMonths: 6,
    });
    expect(over.statusCode, over.body).toBe(429);
    expect(over.json().error.code).toBe("request.too_many_store");
    // С витрины того же магазина — тоже предел.
    expect((await send(b.accessToken, { storeId: shop.orgId })).statusCode).toBe(429);
    await request(b.accessToken, await product(rival, "Лампа в другом магазине"));
  });
});

describe("аудит", () => {
  it("подача, статус, отмена и архив — в audit_log с тем, кто сделал", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product(store, "Пуф «Мини»"));
    await setStatus(store.orgToken, id, "declined", "Нет цвета");
    await setStatus(store.orgToken, id, "contacted");
    const cancel = await app.inject({
      method: "POST",
      url: `/v1/buyer/requests/${id}/cancel`,
      headers: bearer(b.accessToken),
      payload: { reason: "changed_mind" },
    });
    expect(cancel.statusCode, cancel.body).toBe(200);
    const { rows } = await t.adminPool.query<{
      action: string;
      actor_user_id: string | null;
      actor_org_id: string | null;
      meta: Row;
    }>(
      `select action, actor_user_id, actor_org_id, meta from audit_log
        where entity = 'product_request' and entity_id = $1 order by id`,
      [id],
    );
    expect(rows.map((r) => r.action)).toEqual([
      "request.create",
      "request.status",
      "request.status",
      "request.cancel",
      "request.archive",
    ]);
    expect(rows[0]).toMatchObject({ actor_user_id: b.userId, actor_org_id: null });
    expect(rows[0]?.meta).toMatchObject({ orgId: store.orgId });
    expect(rows[1]).toMatchObject({ actor_user_id: store.userId, actor_org_id: store.orgId });
    // Текст причины в журнал не идёт (журнал не стирается) — только «была ли».
    expect(rows[1]?.meta).toMatchObject({ from: "new", to: "declined", hasReason: true });
    expect(JSON.stringify(rows)).not.toContain("Нет цвета");
    expect(rows[2]?.meta).toMatchObject({ from: "declined", to: "contacted" });
    expect(rows[3]?.meta).toMatchObject({ reason: "changed_mind" });
  });
});

describe("удаление аккаунта, архив и отмена", () => {
  it("аккаунт удалён — причина отказа стёрта вместе с номером; в журнале request.erase, без лишнего статуса", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product(store, "Табурет «Дуб»"));
    await setStatus(store.orgToken, id, "declined", "Покупатель грубил");
    const code = await flow.call(b.accessToken, "POST", "/v1/me/deletion/code");
    expect(code.statusCode, code.body).toBe(200);
    const del = await app.inject({
      method: "DELETE",
      url: "/v1/me",
      headers: { ...bearer(b.accessToken), "idempotency-key": randomUUID() },
      payload: { otpId: code.json().otpId, code: codes.codeFor(b.phone) },
    });
    expect(del.statusCode, del.body).toBe(200);
    const row = (await incoming(store.orgToken)).items.find((r) => r.id === id);
    expect(row).toMatchObject({
      phone: null,
      comment: null,
      declineReason: null,
      status: "declined",
    });
    const { rows } = await t.adminPool.query<{ action: string }>(
      `select action from audit_log where entity = 'product_request' and entity_id = $1 order by id`,
      [id],
    );
    expect(rows.map((r) => r.action)).toEqual([
      "request.create",
      "request.status",
      "request.erase",
    ]);
  });

  it("отменённая покупателем — магазину без номера; удаление из архива — request.delete", async () => {
    const b = await login(app, codes, "client");
    const id = await request(b.accessToken, await product(store, "Вешалка «Лофт»"));
    const cancel = await app.inject({
      method: "POST",
      url: `/v1/buyer/requests/${id}/cancel`,
      headers: bearer(b.accessToken),
      payload: { reason: null },
    });
    expect(cancel.statusCode, cancel.body).toBe(200);
    const row = (await incoming(store.orgToken)).items.find((r) => r.id === id);
    expect(row).toMatchObject({ phone: null });
    expect(row?.cancelledAt).not.toBeNull();
    const del = await app.inject({
      method: "DELETE",
      url: `/v1/buyer/requests/${id}`,
      headers: bearer(b.accessToken),
    });
    expect(del.statusCode, del.body).toBe(200);
    const { rows } = await t.adminPool.query<{ action: string }>(
      `select action from audit_log where entity = 'product_request' and entity_id = $1 order by id`,
      [id],
    );
    expect(rows.map((r) => r.action)).toEqual([
      "request.create",
      "request.cancel",
      "request.archive",
      "request.delete",
    ]);
  });
});
