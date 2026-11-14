// Витрина площадки для покупателя (фаза 3, docs/07; 0050) и фото товара в
// договоре покупателя: товары всех работающих магазинов — только публичные
// поля; скрытые, архивные, без наличия и магазины не в работе — не видны;
// «от X ₽/мес» — ядро по условиям магазина; курсор, поиск, разделы; фото — по
// подписанной ссылке.
import { lowestMonthly, tariffFromKop } from "@rasrochka/core";
import { MARKETPLACE } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { fromMonthly } from "../src/tariffs/from-payment";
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

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const photo = { image: PNG.toString("base64"), thumb: PNG.toString("base64") };

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;

type Store = Session & { orgId: string; orgToken: string };
let electro: Store;
let furniture: Store;
let pending: Store;
/** Покупатель без рассрочек и без подтверждённой личности — витрину видит. */
let buyer: string;
const ids: Record<string, string> = {};
/** Разделы дерева (0055) по slug. */
const cat: Record<string, number> = {};

const get = (url: string, token = buyer) =>
  app.inject({ method: "GET", url, headers: bearer(token) });

async function product(store: Store, body: Record<string, unknown>, withPhoto = true) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", body);
  expect(res.statusCode, res.body).toBe(201);
  const id = res.json().id as string;
  if (withPhoto) {
    const up = await flow.call(store.orgToken, "POST", `/v1/org/products/${id}/photos`, photo);
    expect(up.statusCode, up.body).toBe(201);
  }
  return id;
}

async function activeStore(name: string): Promise<Store> {
  const s = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true, address = 'Назрань, ул. Придуманная, 1',
            phone = '+79000001001', hours = '"Пн–Сб 9:00–19:00"' where id = $1`,
    [s.orgId],
  );
  return s;
}

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);

  electro = await activeStore("Электроника Сунжа");
  furniture = await activeStore("Мебель Карабулак");
  pending = await activeStore("Дом на проверке");
  const tariff = await flow.call(electro.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  ids.tariff = tariff.json().id;

  ids.phone = await product(electro, {
    title: "Samsung Galaxy A55 8/256",
    priceKop: 4_599_000,
    sku: "SECRET-SKU-1",
    barcode: "4601234567890",
    description: "Экран 6,6″, память 256 ГБ",
  });
  ids.tv = await product(electro, { title: "Телевизор LG 55″", priceKop: 6_499_000 });
  ids.noInstallment = await product(electro, {
    title: "Кабель HDMI, 2 м",
    priceKop: 99_000,
    installmentEnabled: false,
  });
  ids.gold = await product(electro, { title: "Золотые серьги", priceKop: 2_500_000 }, false);
  ids.hidden = await product(electro, {
    title: "Скрытый пылесос",
    priceKop: 1_000_000,
    status: "hidden",
  });
  ids.out = await product(electro, {
    title: "Утюг без наличия",
    priceKop: 300_000,
    stockStatus: "out",
  });
  ids.onOrder = await product(furniture, {
    title: "Диван угловой «Мадрид»",
    priceKop: 8_999_000,
    stockStatus: "on_order",
  });
  ids.archived = await product(furniture, { title: "Шкаф в архиве", priceKop: 2_000_000 });
  const archived = await flow.call(
    furniture.orgToken,
    "POST",
    `/v1/org/products/${ids.archived}/archive`,
  );
  expect(archived.statusCode, archived.body).toBe(200);
  ids.pendingProduct = await product(pending, {
    title: "Холодильник на проверке",
    priceKop: 3_000_000,
  });
  await t.adminPool.query(`update orgs set status = 'pending' where id = $1`, [pending.orgId]);

  buyer = (await login(app, codes, "client")).accessToken;
  const { rows } = await t.adminPool.query<{ id: number; slug: string }>(
    "select id, slug from categories",
  );
  for (const r of rows) cat[r.slug] = r.id;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

/** Вся лента страницами по 2 — проверка курсора заодно. */
async function all(query = ""): Promise<{ id: string; title: string; priceKop: number }[]> {
  const out = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const qs = new URLSearchParams(query);
    qs.set("limit", "2");
    if (cursor) qs.set("cursor", cursor);
    const res = await get(`/v1/buyer/catalog?${qs}`);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    out.push(...body.items);
    cursor = body.nextCursor;
    if (cursor === null) return out;
  }
  throw new Error("курсор не кончается");
}

describe("витрина: что видно покупателю", () => {
  it("товары работающих магазинов; скрытых, архивных, без наличия, без рассрочки (D-055) и магазина на проверке — нет", async () => {
    const items = await all();
    const seen = items.map((i) => i.id).sort();
    expect(seen).toEqual([ids.phone, ids.tv, ids.onOrder].sort() as string[]);
    // Страницы не повторяются.
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("только публичные поля: ни артикула, ни штрихкода, ни условий магазина", async () => {
    const res = await get("/v1/buyer/catalog");
    expect(res.body).not.toContain("SECRET-SKU-1");
    expect(res.body).not.toContain("4601234567890");
    expect(res.body).not.toContain(ids.tariff);
    const phone = res.json().items.find((i: { id: string }) => i.id === ids.phone);
    expect(Object.keys(phone).sort()).toEqual(
      [
        "id",
        "installment",
        "installmentsAllowed",
        "photoUrl",
        "photoUrls",
        "priceKop",
        "stockStatus",
        "storeId",
        "storeLogoUrl",
        "storeName",
        "title",
      ].sort(),
    );
    // id магазина — публичный (витрина магазина, фильтр «Магазины», 0053).
    expect(phone.storeId).toBe(electro.orgId);
    expect(phone.storeName).toBe("Электроника Сунжа");
  });

  it("«от X ₽/мес» — ядро по условиям магазина; без условий — нет", async () => {
    const items = (await get("/v1/buyer/catalog")).json().items as {
      id: string;
      installment: unknown;
    }[];
    const by = (id: string) => items.find((i) => i.id === id);
    const low = lowestMonthly(tariffFromKop(TARIFF), 4_599_000n);
    expect(by(ids.phone as string)?.installment).toEqual({
      monthlyKop: Number(low?.regular),
      termMonths: low?.termMonths,
      downKop: Number(low?.down),
    });
    // Выключенная рассрочка и золото — не в общей ленте (D-055), только по ссылке.
    expect(by(ids.noInstallment as string)).toBeUndefined();
    expect(by(ids.gold as string)).toBeUndefined();
    // У мебельного магазина условий нет — «от» не показываем.
    expect(by(ids.onOrder as string)?.installment).toBeNull();
  });

  it("фото — малое, по подписанной ссылке; без фото — null", async () => {
    const items = (await get("/v1/buyer/catalog")).json().items as {
      id: string;
      photoUrl: string | null;
    }[];
    const url = items.find((i) => i.id === ids.phone)?.photoUrl as string;
    expect(url).toMatch(/^\/v1\/files\/[0-9a-f-]+\?exp=\d+&sig=/);
    const file = await app.inject({ method: "GET", url });
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("image/png");
  });
});

describe("витрина: поиск, разделы, порядок, курсор", () => {
  it("поиск — по части названия без регистра и по словам описания", async () => {
    expect((await all("q=galaxy")).map((i) => i.id)).toEqual([ids.phone]);
    expect((await all("q=ДИВАН")).map((i) => i.id)).toEqual([ids.onOrder]);
    expect((await all("q=экран")).map((i) => i.id)).toEqual([ids.phone]);
    expect(await all("q=нет такого")).toEqual([]);
  });

  it("раздел — дерево: лист и корень (корень — вместе с листьями)", async () => {
    expect((await all(`category=${cat.smartphones}`)).map((i) => i.id)).toEqual([ids.phone]);
    expect((await all(`category=${cat.phones}`)).map((i) => i.id)).toEqual([ids.phone]);
    // Кабель HDMI — тоже «ТВ и аудио», но без рассрочки: в общей ленте его нет (D-055).
    expect((await all(`category=${cat["tv-audio"]}`)).map((i) => i.id)).toEqual([ids.tv]);
    expect((await all(`category=${cat.furniture}`)).map((i) => i.id)).toEqual([ids.onOrder]);
    expect(await all(`category=${cat.tablets}`)).toEqual([]);
    expect((await get("/v1/buyer/catalog?category=nope")).statusCode).toBe(400);
    expect((await get("/v1/buyer/catalog?category=0")).statusCode).toBe(400);
  });

  it("дешевле и дороже — по цене; новые — сверху", async () => {
    const asc = (await all("sort=price_asc")).map((i) => i.priceKop);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = (await all("sort=price_desc")).map((i) => i.priceKop);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    const fresh = (await all()).map((i) => i.id);
    expect(fresh[0]).toBe(ids.onOrder);
  });

  it("курсор другого порядка и мусор — 400; размер страницы ограничен правилами", async () => {
    const first = (await get("/v1/buyer/catalog?limit=1")).json();
    expect(first.nextCursor).not.toBeNull();
    const other = await get(`/v1/buyer/catalog?sort=price_asc&cursor=${first.nextCursor}`);
    expect(other.statusCode).toBe(400);
    expect((await get("/v1/buyer/catalog?cursor=bXVzb3I")).statusCode).toBe(400);
    expect((await get(`/v1/buyer/catalog?limit=${MARKETPLACE.pageMax + 1}`)).statusCode).toBe(400);
  });
});

describe("товар витрины", () => {
  it("фото, описание, наличие, магазин с адресом, телефоном и часами, «от X ₽/мес»", async () => {
    const res = await get(`/v1/buyer/catalog/${ids.phone}`);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({
      id: ids.phone,
      title: "Samsung Galaxy A55 8/256",
      description: "Экран 6,6″, память 256 ГБ",
      priceKop: 4_599_000,
      stockStatus: "in_stock",
      installmentsAllowed: true,
      store: {
        name: "Электроника Сунжа",
        address: "Назрань, ул. Придуманная, 1",
        phone: "+79000001001",
        hours: "Пн–Сб 9:00–19:00",
      },
    });
    expect(body.installment).not.toBeNull();
    expect(body.photos).toHaveLength(1);
    expect((await app.inject({ method: "GET", url: body.photos[0].url })).statusCode).toBe(200);
    expect(res.body).not.toContain("SECRET-SKU-1");
    expect(body.store.id).toBe(electro.orgId);
  });

  it("золото — по ссылке показываем, но без рассрочки; под заказ — так и пишем", async () => {
    const gold = (await get(`/v1/buyer/catalog/${ids.gold}`)).json();
    expect(gold).toMatchObject({ installmentsAllowed: false, installment: null, photos: [] });
    const sofa = (await get(`/v1/buyer/catalog/${ids.onOrder}`)).json();
    expect(sofa.stockStatus).toBe("on_order");
  });

  it("скрытый, архивный, без наличия, магазин на проверке, нет такого — одинаково 404", async () => {
    for (const id of [ids.hidden, ids.archived, ids.out, ids.pendingProduct, crypto.randomUUID()]) {
      const res = await get(`/v1/buyer/catalog/${id}`);
      expect(res.statusCode, String(id)).toBe(404);
    }
  });

  it("магазин заблокировали — его товары пропали с витрины", async () => {
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [
      furniture.orgId,
    ]);
    try {
      expect((await get(`/v1/buyer/catalog/${ids.onOrder}`)).statusCode).toBe(404);
      expect((await all()).map((i) => i.id)).not.toContain(ids.onOrder);
    } finally {
      await t.adminPool.query(
        `update orgs set status = 'active', showcase_trusted = true where id = $1`,
        [furniture.orgId],
      );
    }
  });

  it("сотрудник магазина и без входа — нет: витрина только в приложении покупателя", async () => {
    expect((await get("/v1/buyer/catalog", electro.orgToken)).statusCode).toBe(403);
    expect((await get(`/v1/buyer/catalog/${ids.phone}`, electro.orgToken)).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/v1/buyer/catalog" })).statusCode).toBe(401);
  });
});

describe("фото товара в договоре покупателя", () => {
  it("договор с товаром каталога — малое фото в списке и в договоре; без товара — null", async () => {
    const { id, personId, phone, owner } = await flow.activeContract();
    const token = await flow.buyerLogin(personId, phone);
    const before = (await get("/v1/me/contracts", token)).json();
    expect(before.contracts[0].photoUrl).toBeNull();

    // Товар того же магазина с фото — в позицию договора (как при оформлении из каталога).
    const pid = await product(owner as Store, {
      title: "Samsung Galaxy A55 8/256",
      priceKop: 4_599_000,
    });
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query("update contract_items set product_id = $2 where contract_id = $1", [id, pid]);
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    const list = (await get("/v1/me/contracts", token)).json();
    const url = list.contracts[0].photoUrl as string;
    expect(url).toMatch(/^\/v1\/files\//);
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(200);
    const card = (await get(`/v1/me/contracts/${id}`, token)).json();
    expect(card.photoUrl).toBe(url);
    expect(card).not.toHaveProperty("photoFileId");
  });
});

describe("«от X ₽/мес»: особые условия (D-068)", () => {
  const general = { ...TARIFF, id: "general", orgId: "org", appliesTo: "all" as const };
  it("товар без особых условий — по общим; в особых, но только с фиксированной наценкой — null", () => {
    expect(fromMonthly([general], 4_599_000, [])).not.toBeNull();
    // Особые условия есть (включены), но витрина их не считает — общие не подставляем.
    expect(fromMonthly([general], 4_599_000, ["fixed-special"])).toBeNull();
  });
});

describe("итерация 2: фильтры, счётчики, калькулятор, витрина магазина (0053)", () => {
  const ids2 = (body: { items: { id: string }[] }) => body.items.map((i) => i.id);

  it("цена от/до, «в наличии», магазин; «от» больше «до» — 400", async () => {
    const cheap = (await get("/v1/buyer/catalog?priceTo=5000000")).json();
    expect(ids2(cheap)).toContain(ids.phone);
    expect(ids2(cheap)).not.toContain(ids.tv);
    const range = (await get("/v1/buyer/catalog?priceFrom=5000000&priceTo=7000000")).json();
    expect(ids2(range)).toEqual([ids.tv]);
    const inStock = ids2((await get("/v1/buyer/catalog?inStock=true")).json());
    expect(inStock).not.toContain(ids.onOrder);
    expect(inStock).toContain(ids.phone);
    const store = ids2((await get(`/v1/buyer/catalog?store=${furniture.orgId}`)).json());
    expect(store).toEqual([ids.onOrder]);
    expect((await get("/v1/buyer/catalog?priceFrom=10&priceTo=5")).statusCode).toBe(400);
  });

  it("витрина магазина: и товары без рассрочки — с пометкой, без «от X»; общая лента — без них", async () => {
    const feed = ids2((await get("/v1/buyer/catalog")).json());
    expect(feed).not.toContain(ids.noInstallment);
    const res = (
      await get(`/v1/buyer/catalog?store=${electro.orgId}&cashToo=true&limit=50`)
    ).json();
    // Без магазина «и без рассрочки» не действует: общая лента — только с рассрочкой.
    expect(ids2((await get("/v1/buyer/catalog?cashToo=true&limit=50")).json())).not.toContain(
      ids.noInstallment,
    );
    const cable = res.items.find((i: { id: string }) => i.id === ids.noInstallment);
    expect(cable).toMatchObject({ installmentsAllowed: false, installment: null });
    // Скрытые, без наличия и архивные — не видны и здесь.
    expect(ids2(res)).not.toContain(ids.hidden);
    expect(ids2(res)).not.toContain(ids.out);
  });

  it("«без взноса»: только товары, где условия магазина разрешают нулевой взнос, и «от X» — без взноса", async () => {
    expect(ids2((await get("/v1/buyer/catalog?zeroDown=true")).json())).toEqual([]);
    const zero = await flow.call(electro.orgToken, "POST", "/v1/org/tariffs", {
      ...TARIFF,
      name: "Без взноса",
      terms: [6],
      markup: { mode: "table" as const, table: { "6": 1800 } },
      allowZeroDown: true,
    });
    expect(zero.statusCode, zero.body).toBe(201);
    try {
      // В товаре — и обычные варианты, и отдельно без взноса.
      const prod = (await get(`/v1/buyer/catalog/${ids.phone}`)).json();
      expect(prod.zeroDownPlans).toHaveLength(1);
      expect(prod.zeroDownPlans[0]).toMatchObject({ termMonths: 6, downKop: 0 });
      expect(prod.plans.every((x: { downKop: number }) => x.downKop > 0)).toBe(true);
      const body = (await get("/v1/buyer/catalog?zeroDown=true")).json();
      expect(ids2(body).sort()).toEqual([ids.phone, ids.tv].sort());
      for (const item of body.items)
        expect(item.installment).toMatchObject({ downKop: 0, termMonths: 6 });
      // Без фильтра «от X» — самый маленький платёж (12 мес со взносом).
      const plain = (await get("/v1/buyer/catalog")).json();
      const phone = plain.items.find((i: { id: string }) => i.id === ids.phone);
      expect(phone.installment.termMonths).toBe(12);
    } finally {
      await t.adminPool.query(`update tariffs set is_active = false where id = $1`, [
        zero.json().id,
      ]);
    }
  });

  it("курсор от другой ленты (другие фильтры) — 400", async () => {
    const first = (await get("/v1/buyer/catalog?limit=1")).json();
    expect(first.nextCursor).not.toBeNull();
    const ok = await get(`/v1/buyer/catalog?limit=1&cursor=${first.nextCursor}`);
    expect(ok.statusCode).toBe(200);
    const other = await get(`/v1/buyer/catalog?limit=1&inStock=true&cursor=${first.nextCursor}`);
    expect(other.statusCode).toBe(400);
  });

  it("счётчики: найдено, цены без фильтра цены, магазины без фильтра магазина, разделы", async () => {
    const all = (await get("/v1/buyer/catalog/facets")).json();
    // Другие тесты файла заводят свои магазины: «найдено» = сумма по магазинам.
    expect(all.total).toBe(all.stores.reduce((n: number, s: { count: number }) => n + s.count, 0));
    expect(all.price).toEqual({ minKop: 4_599_000, maxKop: 8_999_000 });
    expect(all.stores).toEqual(
      expect.arrayContaining([
        { id: electro.orgId, name: "Электроника Сунжа", count: 2 },
        { id: furniture.orgId, name: "Мебель Карабулак", count: 1 },
      ]),
    );
    // Разделы — с потомками: корень = сумма листьев; пустых разделов нет.
    expect(all.categories).toEqual(
      expect.arrayContaining([
        { id: cat.phones, count: expect.any(Number) },
        { id: cat.smartphones, count: expect.any(Number) },
        { id: cat["tv-audio"], count: 1 },
        { id: cat.tvs, count: 1 },
        { id: cat.furniture, count: 1 },
        { id: cat.sofas, count: 1 },
      ]),
    );
    expect(all.categories.map((c: { id: number }) => c.id)).not.toContain(cat.tablets);
    expect(all.categories.every((c: { count: number }) => c.count > 0)).toBe(true);
    const one = (
      await get(`/v1/buyer/catalog/facets?store=${furniture.orgId}&priceTo=5000000`)
    ).json();
    expect(one.total).toBe(0);
    // Цена — без своего фильтра, магазины — без своего: есть из чего выбрать.
    expect(one.price).toEqual({ minKop: 8_999_000, maxKop: 8_999_000 });
    expect(one.stores.map((s: { id: string }) => s.id)).toContain(electro.orgId);
    // Магазин не в работе — нигде.
    expect(JSON.stringify(all)).not.toContain(pending.orgId);
    // Выбранный магазин — в списке и с нулём под другими фильтрами (иначе его не снять).
    const zero = (
      await get(`/v1/buyer/catalog/facets?store=${furniture.orgId}&inStock=true`)
    ).json();
    expect(zero.total).toBe(0);
    expect(zero.stores).toContainEqual({ id: furniture.orgId, name: "Мебель Карабулак", count: 0 });
  });

  it("товар: калькулятор по срокам ядром, раздел, число товаров магазина", async () => {
    const body = (await get(`/v1/buyer/catalog/${ids.phone}`)).json();
    expect(body.category).toEqual({
      id: cat.smartphones,
      name: "Смартфоны",
      parentId: cat.phones,
      parentName: "Смартфоны и гаджеты",
    });
    // Телефон, ТВ и — на витрине магазина — кабель и золото без рассрочки (D-055).
    expect(body.store.productsCount).toBe(4);
    expect(body.plans.map((p: { termMonths: number }) => p.termMonths)).toEqual([3, 6, 12]);
    const tariff = tariffFromKop({ ...TARIFF, id: "x", orgId: "o", appliesTo: "all" } as never);
    const low = lowestMonthly(tariff, 4_599_000n);
    const twelve = body.plans.find((p: { termMonths: number }) => p.termMonths === 12);
    expect(twelve.monthlyKop).toBe(Number(low?.regular));
    expect(twelve.downKop).toBe(Number(low?.down));
    expect(twelve.totalKop).toBeGreaterThan(4_599_000);
    // «от X» = самый маленький платёж калькулятора.
    expect(body.installment.monthlyKop).toBe(
      Math.min(...body.plans.map((p: { monthlyKop: number }) => p.monthlyKop)),
    );
    const gold = (await get(`/v1/buyer/catalog/${ids.gold}`)).json();
    expect(gold.plans).toEqual([]);
  });

  it("витрина магазина: профиль и число товаров; магазин не в работе — 404", async () => {
    const res = await get(`/v1/buyer/catalog/stores/${electro.orgId}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      id: electro.orgId,
      name: "Электроника Сунжа",
      address: "Назрань, ул. Придуманная, 1",
      hours: "Пн–Сб 9:00–19:00",
      productsCount: 4,
    });
    expect(res.json().since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await get(`/v1/buyer/catalog/stores/${pending.orgId}`)).statusCode).toBe(404);
    // Рассрочечная компания — не магазин: витрины магазина у неё нет.
    await t.adminPool.query(`update orgs set kind = 'installment_company' where id = $1`, [
      furniture.orgId,
    ]);
    try {
      expect((await get(`/v1/buyer/catalog/stores/${furniture.orgId}`)).statusCode).toBe(404);
    } finally {
      await t.adminPool.query(`update orgs set kind = 'store' where id = $1`, [furniture.orgId]);
    }
  });

  it("характеристики: магазин пишет, покупатель видит; без поля при замене — прежние", async () => {
    const attributes = [
      { name: "Память", value: "256 ГБ" },
      { name: "Цвет", value: "тёмно-синий" },
    ];
    const id = await product(
      electro,
      { title: "Смартфон с характеристиками", priceKop: 3_000_000, attributes },
      false,
    );
    expect((await get(`/v1/buyer/catalog/${id}`)).json().attributes).toEqual(attributes);
    const put = await flow.call(electro.orgToken, "PUT", `/v1/org/products/${id}`, {
      title: "Смартфон с характеристиками",
      priceKop: 3_100_000,
      sku: null,
      barcode: null,
      description: null,
      stockStatus: "in_stock",
      status: "active",
      installmentEnabled: true,
    });
    expect(put.statusCode, put.body).toBe(200);
    expect(put.json().attributes).toEqual(attributes);
    const tooMany = await flow.call(electro.orgToken, "POST", "/v1/org/products", {
      title: "Слишком много",
      priceKop: 100_000,
      attributes: Array.from({ length: 31 }, (_, i) => ({ name: `П${i}`, value: "x" })),
    });
    expect(tooMany.statusCode).toBe(400);
    const twice = await flow.call(electro.orgToken, "POST", "/v1/org/products", {
      title: "Повтор",
      priceKop: 100_000,
      attributes: [
        { name: "Цвет", value: "синий" },
        { name: " цвет ", value: "красный" },
      ],
    });
    expect(twice.statusCode).toBe(400);
    // Проверенный площадкой товар после правки характеристик — снова на проверку.
    await t.adminPool.query(`update products set listing = 'listed' where id = $1`, [id]);
    const edit = await flow.call(electro.orgToken, "PUT", `/v1/org/products/${id}`, {
      ...put.json(),
      sku: null,
      attributes: [{ name: "Память", value: "512 ГБ" }],
    });
    expect(edit.statusCode, edit.body).toBe(200);
    const { rows } = await t.adminPool.query(`select listing from products where id = $1`, [id]);
    expect(rows[0].listing).toBe("pending");
    await flow.call(electro.orgToken, "POST", `/v1/org/products/${id}/archive`);
  });
});
