// Заявка в магазин (0056, D-105, D-107, D-111): покупатель подаёт заявку из
// карточки товара (ключ повтора, одна живая на товар, предел за сутки, срок —
// из сроков магазина), видит только свои со статусом; магазин видит только
// свои входящие с телефоном, меняет статус по правам роли (D-124, подробно —
// requests-status.test.ts);
// удалённый аккаунт — номер стёрт, заявка отменена. Проверки товара и пределы —
// в самой функции базы: вызов в обход API получает тот же отказ.
import { randomUUID } from "node:crypto";
import { PRODUCT_REQUESTS } from "@rasrochka/rules";
import { t as texts } from "@rasrochka/texts";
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
let storeA: Awaited<ReturnType<typeof ownerWithStore>>;
let storeB: Awaited<ReturnType<typeof ownerWithStore>>;
let storeC: Awaited<ReturnType<typeof ownerWithStore>>;
let buyer1: Session;
let buyer2: Session;
let fridge: string;

async function product(store: typeof storeA, title: string, extra: object = {}) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 6_299_000,
    ...extra,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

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

const body = (productId: string, extra: object = {}) => ({
  productId,
  termMonths: 6,
  downKind: "none",
  downKop: null,
  phone: "8 928 111-22-33",
  comment: "Удобно звонить после 18:00",
  ...extra,
});

const send = (token: string, payload: object, key: string | null = randomUUID()) =>
  app.inject({
    method: "POST",
    url: "/v1/buyer/requests",
    headers: { ...bearer(token), ...(key ? { "idempotency-key": key } : {}) },
    payload,
  });

const mine = async (token: string) => {
  const res = await app.inject({
    method: "GET",
    url: "/v1/buyer/requests",
    headers: bearer(token),
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json().items as Array<Record<string, unknown>>;
};

const incoming = async (token: string, filter: "new" | "all" = "all") => {
  const res = await flow.call(token, "GET", `/v1/org/requests?filter=${filter}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { items: Array<Record<string, unknown>>; unhandled: number };
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
  flow = contractFlow(app, codes, t);
  storeA = await activeStore("Электроника Назрань");
  storeB = await activeStore("Дом и техника");
  storeC = await activeStore("Техника Сунжа");
  fridge = await product(storeA, "Холодильник LG GA-B509");
  buyer1 = await login(app, codes, "client");
  buyer2 = await login(app, codes, "client");
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("покупатель подаёт заявку", () => {
  let first: Record<string, unknown>;
  const key = randomUUID();

  it("заявка уходит магазину; номер — в каноническом виде; повтор с тем же ключом — та же заявка", async () => {
    const res = await send(buyer1.accessToken, body(fridge), key);
    expect(res.statusCode, res.body).toBe(200);
    first = res.json();
    expect(first).toMatchObject({
      productId: fridge,
      title: "Холодильник LG GA-B509",
      priceKop: 6_299_000,
      phone: "+79281112233",
      termMonths: 6,
      downKind: "none",
      downKop: null,
      comment: "Удобно звонить после 18:00",
      archived: false,
      cancelledAt: null,
      replay: false,
      store: { id: storeA.orgId, name: "Электроника Назрань" },
    });
    // Статус покупатель видит (D-124), отметки и причины магазина — нет.
    expect(first).toMatchObject({ status: "new" });
    expect(first).not.toHaveProperty("handledAt");
    expect(first).not.toHaveProperty("declineReason");
    const again = await send(buyer1.accessToken, body(fridge), key);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ id: first.id, replay: true });
  });

  it("тот же ключ на другой товар — 409; без ключа — 400", async () => {
    const other = await product(storeA, "Стиральная машина LG F2J3");
    const res = await send(buyer1.accessToken, body(other), key);
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().error.code).toBe("request.key_other");
    const noKey = await send(buyer1.accessToken, body(other), null);
    expect(noKey.statusCode).toBe(400);
    expect(noKey.json().error.code).toBe("request.idempotency_required");
  });

  it("тот же ключ и другое тело (номер, срок, взнос, комментарий) — 409, заявка та же", async () => {
    for (const extra of [
      { phone: "+79287778899" },
      { termMonths: 12 },
      { downKind: "part", downKop: null },
      { comment: "Другое" },
    ]) {
      const res = await send(buyer1.accessToken, body(fridge, extra), key);
      expect(res.statusCode, `${JSON.stringify(extra)} ${res.body}`).toBe(409);
      expect(res.json().error.code).toBe("request.key_other");
    }
    // Тот же номер в другой записи — то же тело.
    const same = await send(buyer1.accessToken, body(fridge, { phone: "+7 928 111 22 33" }), key);
    expect(same.json()).toMatchObject({ id: first.id, replay: true });
  });

  it("повтор после того, как товар скрыли, — та же заявка, а не 404", async () => {
    const shop = await activeStore("Чайники Магас");
    const kettle = await product(shop, "Чайник Bosch TWK");
    const buyer = await login(app, codes, "client");
    const k = randomUUID();
    const res = await send(buyer.accessToken, body(kettle), k);
    expect(res.statusCode, res.body).toBe(200);
    // Магазин сменил сроки и убрал товар — повтор отвечает той же заявкой.
    await t.adminPool.query("update tariffs set terms = '{3}' where org_id = $1", [shop.orgId]);
    await t.adminPool.query("update products set archived_at = now() where id = $1", [kettle]);
    const again = await send(buyer.accessToken, body(kettle), k);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ id: res.json().id, replay: true });
    // Новый ключ по скрытому товару — 404.
    const fresh = await send(buyer.accessToken, body(kettle));
    expect(fresh.statusCode).toBe(404);
  });

  it("вторая живая заявка на тот же товар — 409", async () => {
    const res = await send(buyer1.accessToken, body(fridge));
    expect(res.statusCode, res.body).toBe(409);
    expect(res.json().error.code).toBe("request.already");
  });

  it("данные не по правилам: срок не магазина, номер, взнос — 400", async () => {
    const tv = await product(storeA, "Телевизор Samsung 50″");
    const cases: Array<[object, string]> = [
      [{ termMonths: 5 }, "request.term_invalid"],
      [{ termMonths: null }, "request.term_invalid"],
      [{ phone: "+7 495 123-45-67" }, "request.phone_invalid"],
      [{ downKind: "none", downKop: 100_000 }, "request.down_invalid"],
      [{ downKind: "part", downKop: 6_299_000 }, "request.down_invalid"],
      [{ comment: "я".repeat(PRODUCT_REQUESTS.commentMax + 1) }, "request.invalid"],
    ];
    for (const [extra, code] of cases) {
      const res = await send(buyer1.accessToken, body(tv, extra));
      expect(res.statusCode, `${JSON.stringify(extra)} ${res.body}`).toBe(400);
      expect(res.json().error.code).toBe(code);
    }
    // Ошибка взноса и срока — у поля.
    const down = await send(buyer1.accessToken, body(tv, { downKind: "part", downKop: 6_299_000 }));
    expect(down.json().error.details).toEqual([expect.objectContaining({ field: "body.downKop" })]);
    // «Внесу часть» без суммы и с суммой — можно.
    const part = await send(buyer1.accessToken, body(tv, { downKind: "part", downKop: 1_000_000 }));
    expect(part.statusCode, part.body).toBe(200);
    expect(part.json()).toMatchObject({ downKind: "part", downKop: 1_000_000 });
  });

  it("товар без рассрочки, чужой несуществующий и снятый с витрины — 404", async () => {
    const cash = await product(storeA, "Кофемашина DeLonghi", { installmentEnabled: false });
    const archived = await product(storeA, "Пылесос Dyson V15");
    await t.adminPool.query("update products set archived_at = now() where id = $1", [archived]);
    for (const id of [cash, archived, randomUUID()]) {
      const res = await send(buyer1.accessToken, body(id));
      expect(res.statusCode, res.body).toBe(404);
    }
  });

  it("не больше PRODUCT_REQUESTS.perBuyerDay заявок за сутки — дальше 429", async () => {
    // В один магазин — не больше perBuyerStoreDay, остальные — в другой.
    for (let i = 0; i < PRODUCT_REQUESTS.perBuyerDay; i++) {
      const shop = i < PRODUCT_REQUESTS.perBuyerStoreDay ? storeB : storeC;
      const id = await product(shop, `Смартфон Redmi Note ${i + 10}`);
      const res = await send(buyer2.accessToken, body(id));
      expect(res.statusCode, res.body).toBe(200);
    }
    const extra = await product(storeC, "Смартфон Redmi Note 99");
    const res = await send(buyer2.accessToken, body(extra));
    expect(res.statusCode, res.body).toBe(429);
    expect(res.json().error.code).toBe("request.too_many");
  });

  it("покупатель видит только свои заявки, новые сверху", async () => {
    const one = await mine(buyer1.accessToken);
    expect(one.map((r) => r.title)).toEqual(["Телевизор Samsung 50″", "Холодильник LG GA-B509"]);
    const two = await mine(buyer2.accessToken);
    expect(two).toHaveLength(PRODUCT_REQUESTS.perBuyerDay);
    expect(
      two.every((r) => [storeB.orgId, storeC.orgId].includes((r.store as { id: string }).id)),
    ).toBe(true);
  });

  it("сотрудник магазина в маршрут покупателя не ходит", async () => {
    const res = await flow.call(storeA.orgToken, "POST", "/v1/buyer/requests", body(fridge), {
      "idempotency-key": randomUUID(),
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("магазин: входящие и статус заявки", () => {
  it("магазин видит только свои заявки, с телефоном; имени покупателя с витрины нет", async () => {
    const a = await incoming(storeA.orgToken);
    expect(a.items.map((r) => r.title)).toEqual([
      "Телевизор Samsung 50″",
      "Холодильник LG GA-B509",
    ]);
    expect(a.unhandled).toBe(2);
    expect(a.items[1]).toMatchObject({
      phone: "+79281112233",
      buyerName: null,
      clientPersonId: null,
      status: "new",
    });
    const b = await incoming(storeB.orgToken);
    expect(b.items).toHaveLength(PRODUCT_REQUESTS.perBuyerStoreDay);
    expect(b.items.some((r) => r.title === "Холодильник LG GA-B509")).toBe(false);
  });

  it("«связались»: повтор — то же время; фильтр «новые» и счётчик; покупатель видит статус", async () => {
    const [tv] = (await incoming(storeA.orgToken)).items;
    const url = `/v1/org/requests/${tv?.id}/status`;
    const done = await flow.call(storeA.orgToken, "PUT", url, { status: "contacted" });
    expect(done.statusCode, done.body).toBe(200);
    const at = done.json().statusAt;
    expect(done.json()).toMatchObject({ status: "contacted" });
    expect(at).not.toBeNull();
    const twice = await flow.call(storeA.orgToken, "PUT", url, { status: "contacted" });
    expect(twice.json().statusAt).toBe(at);
    const fresh = await incoming(storeA.orgToken, "new");
    expect(fresh.items.map((r) => r.title)).toEqual(["Холодильник LG GA-B509"]);
    expect(fresh.unhandled).toBe(1);
    const summary = await flow.call(storeA.orgToken, "GET", "/v1/org/requests/summary");
    expect(summary.json()).toEqual({ unhandled: 1 });
    const seen = (await mine(buyer1.accessToken)).find((r) => r.id === tv?.id);
    expect(seen).toMatchObject({ status: "contacted" });
  });

  it("чужой магазин статус не сменит и заявку не увидит — 404", async () => {
    const [tv] = (await incoming(storeA.orgToken)).items;
    const res = await flow.call(storeB.orgToken, "PUT", `/v1/org/requests/${tv?.id}/status`, {
      status: "declined",
    });
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain("+79281112233");
  });

  it("права: наблюдатель видит, но статус не меняет — 403; кассир меняет", async () => {
    const [tv] = (await incoming(storeA.orgToken)).items;
    const viewer = await flow.member(storeA.orgId, "viewer");
    expect((await incoming(viewer.orgToken)).items.length).toBeGreaterThan(0);
    const url = `/v1/org/requests/${tv?.id}/status`;
    const denied = await flow.call(viewer.orgToken, "PUT", url, { status: "contacted" });
    expect(denied.statusCode).toBe(403);
    const cashier = await flow.member(storeA.orgId, "cashier");
    const ok = await flow.call(cashier.orgToken, "PUT", url, { status: "contacted" });
    expect(ok.statusCode, ok.body).toBe(200);
  });

  it("покупатель магазина — с именем (D-111)", async () => {
    const buyer3 = await login(app, codes, "client");
    const { rows } = await t.adminPool.query<{ id: string }>(
      `insert into persons (user_id, last_name, first_name) values ($1, 'Ахильгова', 'Мадина') returning id`,
      [buyer3.userId],
    );
    await t.adminPool.query("insert into org_clients (org_id, person_id) values ($1, $2)", [
      storeA.orgId,
      rows[0]?.id,
    ]);
    const res = await send(buyer3.accessToken, body(fridge, { phone: "+79285556677" }));
    expect(res.statusCode, res.body).toBe(200);
    const row = (await incoming(storeA.orgToken)).items.find((r) => r.id === res.json().id);
    expect(row).toMatchObject({
      buyerName: "Мадина Ахильгова",
      phone: "+79285556677",
      clientPersonId: rows[0]?.id,
    });
    // Тот же человек в чужом магазине — без имени.
    const phone = await product(storeB, "Смартфон Honor X8");
    const other = await send(buyer3.accessToken, body(phone, { phone: "+79285556677" }));
    const rowB = (await incoming(storeB.orgToken)).items.find((r) => r.id === other.json().id);
    expect(rowB).toMatchObject({ buyerName: null, clientPersonId: null });
  });

  it("аккаунт удалён (client_account_delete) — номер и комментарий стёрты, заявка отменена; отметить нельзя — 409", async () => {
    const code = await flow.call(buyer1.accessToken, "POST", "/v1/me/deletion/code");
    expect(code.statusCode, code.body).toBe(200);
    const del = await app.inject({
      method: "DELETE",
      url: "/v1/me",
      headers: { ...bearer(buyer1.accessToken), "idempotency-key": randomUUID() },
      payload: { otpId: code.json().otpId, code: codes.codeFor(buyer1.phone) },
    });
    expect(del.statusCode, del.body).toBe(200);
    const rows = (await incoming(storeA.orgToken)).items.filter(
      (r) => r.title === "Холодильник LG GA-B509" && r.phone === null,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ comment: null });
    expect(rows[0]?.cancelledAt).not.toBeNull();
    expect((await incoming(storeA.orgToken, "new")).items.some((r) => r.phone === null)).toBe(
      false,
    );
    // Отменённую покупателем статусом не трогают.
    const handle = await flow.call(
      storeA.orgToken,
      "PUT",
      `/v1/org/requests/${rows[0]?.id}/status`,
      { status: "contacted" },
    );
    expect(handle.statusCode, handle.body).toBe(409);
    expect(handle.json().error.code).toBe("request.cancelled");
  });

  it("входящие страницами: курсор, без повторов и пропусков; плохой курсор — 400", async () => {
    const all = await incoming(storeB.orgToken);
    expect(all.items.length).toBeGreaterThan(3);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const q: string = cursor ? `&cursor=${cursor}` : "";
      const res = await flow.call(
        storeB.orgToken,
        "GET",
        `/v1/org/requests?filter=all&limit=2${q}`,
      );
      expect(res.statusCode, res.body).toBe(200);
      const page = res.json() as { items: Array<{ id: string }>; nextCursor: string | null };
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((r) => r.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(all.items.map((r) => r.id));
    const bad = await flow.call(storeB.orgToken, "GET", "/v1/org/requests?cursor=xyz");
    expect(bad.statusCode).toBe(400);
  });

  it("отказы кабинета — своя причина: роль по действию маршрута, статус магазина — из базы", async () => {
    const viewer = await flow.member(storeA.orgId, "viewer");
    const [any] = (await incoming(storeA.orgToken)).items;
    const denied = await flow.call(viewer.orgToken, "PUT", `/v1/org/requests/${any?.id}/status`, {
      status: "contacted",
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().error.message).toBe(texts.domain.deniedBy("requests.handle"));
    // Статус сменился после входа: база отвечает своим кодом.
    const handle = (tx: Parameters<Parameters<typeof withRlsContext>[2]>[0]) =>
      tx.execute(
        sql`select public.org_product_request_status(${any?.id}::uuid, 'contacted', null)`,
      );
    const ctx = { surface: "business" as const, userId: storeA.userId, orgId: storeA.orgId };
    for (const [status, code] of [
      ["suspended", "RSQ09"],
      ["rejected", "RSQ07"],
      ["blocked", "RSQ08"],
    ] as const) {
      await t.adminPool.query("update orgs set status = $2 where id = $1", [storeA.orgId, status]);
      await expect(withRlsContext(t.appDb, ctx, handle)).rejects.toSatisfy(
        (e: unknown) => sqlState(e) === code,
      );
    }
    await t.adminPool.query(
      "update orgs set status = 'active', showcase_trusted = true where id = $1",
      [storeA.orgId],
    );
  });
});

describe("функция базы в обход API", () => {
  const call = (userId: string, productId: string, extra: Partial<Record<string, unknown>> = {}) =>
    withRlsContext(t.appDb, { surface: "client", userId, orgId: null }, (tx) =>
      tx.execute(sql`select public.client_product_request_create(${productId}::uuid,
        ${randomUUID()}::uuid, '+79281112233', ${(extra.term as number | null) ?? 6}::int, 'none',
        null::bigint, null, '{3,6,12}'::int[])`),
    );

  it("товар и магазин проверяет база: не работающий магазин, не магазин, отклонён, нет в наличии, запрещённый товар", async () => {
    const buyer = await login(app, codes, "client");
    const shop = await activeStore("Проверка базы");
    const cases: Array<[string, string, unknown[]]> = [
      ["Телефон 1", "update orgs set status = 'suspended' where id = $1", [shop.orgId]],
      ["Телефон 2", "update orgs set kind = 'installment_company' where id = $1", [shop.orgId]],
      ["Телефон 3", "update products set listing = 'rejected' where id = $1", []],
      ["Телефон 4", "update products set stock_status = 'out' where id = $1", []],
      ["Телефон 5", "update products set title = 'Слиток золото 999' where id = $1", []],
    ];
    for (const [title, change, params] of cases) {
      const id = await product(shop, title);
      await t.adminPool.query(change, params.length ? params : [id]);
      await expect(call(buyer.userId, id), title).rejects.toSatisfy(
        (e: unknown) => sqlState(e) === "RS404",
      );
      await t.adminPool.query(
        "update orgs set status = 'active', showcase_trusted = true, kind = 'store' where id = $1",
        [shop.orgId],
      );
    }
    // Срок не из сроков магазина — отказ базы, не только API.
    const ok = await product(shop, "Телефон 6");
    await expect(call(buyer.userId, ok, { term: 5 })).rejects.toSatisfy(
      (e: unknown) => sqlState(e) === "RSQ04",
    );
  });

  it("параллельные заявки не проходят предел за сутки", async () => {
    const buyer = await login(app, codes, "client");
    // Магазинов столько, чтобы предел в один магазин не мешал пределу за сутки.
    const shops = [
      await activeStore("Параллельный магазин 1"),
      await activeStore("Параллельный магазин 2"),
      await activeStore("Параллельный магазин 3"),
    ];
    const ids: string[] = [];
    for (let i = 0; i < PRODUCT_REQUESTS.perBuyerDay + 2; i++) {
      const shop = shops[Math.floor(i / PRODUCT_REQUESTS.perBuyerStoreDay)] ?? shops[0];
      if (!shop) throw new Error("нет магазина");
      ids.push(await product(shop, `Наушники Sony WH-${i}`));
    }
    const res = await Promise.all(ids.map((id) => send(buyer.accessToken, body(id))));
    const codesOf = res.map((r) => r.statusCode).sort();
    expect(codesOf.filter((c) => c === 200)).toHaveLength(PRODUCT_REQUESTS.perBuyerDay);
    expect(codesOf.filter((c) => c === 429)).toHaveLength(2);
  });
});

describe("база: только функциями", () => {
  it("роль API не пишет в таблицу напрямую, заявка не удаляется", async () => {
    await expect(t.appPool.query("select count(*) from product_requests")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(t.adminPool.query("delete from product_requests")).rejects.toMatchObject({
      code: "RSQ05",
    });
    await expect(
      t.adminPool.query("update product_requests set product_title = 'Другое'"),
    ).rejects.toMatchObject({ code: "RSQ05" });
  });
});
