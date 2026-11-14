// Разделы витрины — дерево в базе (0055, D-110): автоподбор по словам
// названия, явный выбор магазина держится при смене названия, фильтр корня
// берёт товары листьев, счётчики по дереву, запрещённые категории HAL-06 в
// дерево покупателя не попадают, смена раздела не возвращает на проверку.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { sqlState } from "../src/db/sql-state";
import { bearer, type CapturedCodes, login, ownerWithStore, startApp } from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
let store: Awaited<ReturnType<typeof ownerWithStore>>;
let buyer: string;
const cat: Record<string, number> = {};

const BODY = { priceKop: 1_999_000 };

async function create(body: Record<string, unknown>) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", { ...BODY, ...body });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; categoryId: number | null; categoryAuto: boolean };
}

async function replace(id: string, body: Record<string, unknown>) {
  return flow.call(store.orgToken, "PUT", `/v1/org/products/${id}`, {
    ...BODY,
    sku: null,
    barcode: null,
    description: null,
    stockStatus: "in_stock",
    status: "active",
    installmentEnabled: true,
    ...body,
  });
}

const buyerGet = (url: string, token = buyer) =>
  app.inject({ method: "GET", url, headers: bearer(token) });

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Дом и техника");
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [store.orgId],
  );
  const tariff = await flow.call(store.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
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

describe("автоподбор раздела по названию", () => {
  it("диван — мебель, тумба под телевизор — мебель, iPhone — смартфоны", async () => {
    const sofa = await create({ title: "Угловой диван «Мальта», рогожка" });
    expect(sofa).toMatchObject({ categoryId: cat.sofas, categoryAuto: true });
    const stand = await create({ title: "Тумба под телевизор «Лофт»" });
    expect(stand).toMatchObject({ categoryId: cat.wardrobes, categoryAuto: true });
    const phone = await create({ title: "Apple iPhone 15 128 ГБ" });
    expect(phone).toMatchObject({ categoryId: cat.smartphones, categoryAuto: true });
    const tv = await create({ title: "Телевизор Samsung 50″ Smart TV" });
    expect(tv.categoryId).toBe(cat.tvs);
    const nothing = await create({ title: "Подарочная коробка" });
    expect(nothing).toMatchObject({ categoryId: null, categoryAuto: true });
  });

  it("явный выбор не перетирается сменой названия; «Подобрать сам» — снова по названию", async () => {
    const p = await create({ title: "Обеденная группа «Ривьера»", categoryId: cat.kitchens });
    expect(p).toMatchObject({ categoryId: cat.kitchens, categoryAuto: false });
    const renamed = await replace(p.id, { title: "Холодильник LG GA-B509" });
    expect(renamed.statusCode, renamed.body).toBe(200);
    expect(renamed.json()).toMatchObject({ categoryId: cat.kitchens, categoryAuto: false });
    const auto = await replace(p.id, { title: "Холодильник LG GA-B509", categoryId: null });
    expect(auto.json()).toMatchObject({ categoryId: cat.fridges, categoryAuto: true });
    // Подобранный раздел следует за названием.
    const again = await replace(p.id, { title: "Стиральная машина LG F2J3" });
    expect(again.json()).toMatchObject({ categoryId: cat.washers, categoryAuto: true });
  });

  it("выбрать можно только лист дерева покупателя — иначе 400 у поля", async () => {
    const p = await create({ title: "Кресло-качалка" });
    for (const categoryId of [cat.furniture, cat["jewelry-gold"], 2_000_000]) {
      const res = await replace(p.id, { title: "Кресло-качалка", categoryId });
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().error.code).toBe("product.category_invalid");
    }
    const bad = await flow.call(store.orgToken, "POST", "/v1/org/products", {
      ...BODY,
      title: "Ещё кресло",
      categoryId: cat["jewelry-gold"],
    });
    expect(bad.statusCode).toBe(400);
  });

  it("правка напрямую в базе (импорт, админка) — тоже выбор, а не подбор", async () => {
    const p = await create({ title: "Микроволновка Samsung" });
    expect(p.categoryId).toBe(cat["small-appliances"]);
    await t.adminPool.query("update products set category_id = $2 where id = $1", [
      p.id,
      cat.stoves,
    ]);
    await t.adminPool.query("update products set title = 'Пылесос Dyson' where id = $1", [p.id]);
    const { rows } = await t.adminPool.query(
      "select category_id, category_auto from products where id = $1",
      [p.id],
    );
    expect(rows[0]).toEqual({ category_id: cat.stoves, category_auto: false });
  });

  it("смена раздела не возвращает показанный товар на проверку, смена названия — возвращает", async () => {
    const p = await create({ title: "Кровать «Сонет» 160×200" });
    await t.adminPool.query("update products set listing = 'listed' where id = $1", [p.id]);
    const moved = await replace(p.id, { title: "Кровать «Сонет» 160×200", categoryId: cat.sofas });
    expect(moved.statusCode, moved.body).toBe(200);
    const listing = async () =>
      (await t.adminPool.query("select listing from products where id = $1", [p.id])).rows[0]
        ?.listing;
    expect(await listing()).toBe("listed");
    await replace(p.id, { title: "Кровать «Сонет» 180×200", categoryId: cat.sofas });
    expect(await listing()).toBe("pending");
  });
});

describe("запрещённый и отключённый раздел у товара", () => {
  it("HAL-06: правка без смены раздела проходит, уйти из запрещённой категории магазин не может", async () => {
    const p = await create({ title: "Серьги 585" });
    await t.adminPool.query("update products set category_id = $2 where id = $1", [
      p.id,
      cat["jewelry-gold"],
    ]);
    const got = await flow.call(store.orgToken, "GET", `/v1/org/products/${p.id}`);
    expect(got.json()).toMatchObject({
      categoryId: cat["jewelry-gold"],
      categoryAuto: false,
      categoryLocked: true,
      categoryName: "Ювелирные изделия из золота",
    });
    // Форма шлёт прежний раздел обратно — это не выбор.
    const same = await replace(p.id, {
      title: "Серьги 585, пара",
      categoryId: cat["jewelry-gold"],
    });
    expect(same.statusCode, same.body).toBe(200);
    for (const categoryId of [cat.watches, null]) {
      const res = await replace(p.id, { title: "Серьги 585, пара", categoryId });
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().error.code).toBe("product.category_locked");
    }
    // Мимо API (под ролью API) — отказ базы.
    await expect(
      withRlsContext(
        t.appDb,
        { surface: "business", userId: store.userId, orgId: store.orgId },
        (tx) =>
          tx.execute(sql`update products set category_id = ${cat.watches} where id = ${p.id}`),
      ),
    ).rejects.toSatisfy((e: unknown) => sqlState(e) === "42501");
    const { rows } = await t.adminPool.query("select category_id from products where id = $1", [
      p.id,
    ]);
    expect(rows[0]?.category_id).toBe(cat["jewelry-gold"]);
  });

  it("отключённый раздел: правка с ним проходит, автоподбор его не выбирает", async () => {
    const p = await create({ title: "Монитор Samsung 27″" });
    expect(p.categoryId).toBe(cat.monitors);
    await t.adminPool.query("update products set category_auto = false where id = $1", [p.id]);
    await t.adminPool.query("update categories set is_active = false where slug = 'monitors'");
    try {
      const got = await flow.call(store.orgToken, "GET", `/v1/org/products/${p.id}`);
      expect(got.json()).toMatchObject({ categoryId: cat.monitors, categoryName: "Мониторы" });
      const same = await replace(p.id, { title: "Монитор Samsung 32″", categoryId: cat.monitors });
      expect(same.statusCode, same.body).toBe(200);
      // Выбрать отключённый заново нельзя, подобрать — тоже.
      const fresh = await create({ title: "Монитор LG 24″" });
      expect(fresh.categoryId).toBeNull();
      const bad = await replace(fresh.id, { title: "Монитор LG 24″", categoryId: cat.monitors });
      expect(bad.statusCode).toBe(400);
      // Отключён корень — листья под ним тоже не подбираются.
      await t.adminPool.query("update categories set is_active = false where slug = 'computers'");
      expect((await create({ title: "Ноутбук ASUS VivoBook" })).categoryId).toBeNull();
    } finally {
      await t.adminPool.query(
        "update categories set is_active = true where slug in ('monitors', 'computers')",
      );
    }
  });
});

describe("разделы правит площадка: защита дерева", () => {
  it("неверное выражение слов и цикл в дереве — понятный отказ; товары пишутся дальше", async () => {
    await expect(
      t.adminPool.query("update categories set match = '(' where slug = 'tablets'"),
    ).rejects.toMatchObject({ code: "22023", message: expect.stringContaining("tablets") });
    await expect(
      t.adminPool.query("update categories set parent_id = $1 where slug = 'phones'", [
        cat.smartphones,
      ]),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      t.adminPool.query("update categories set parent_id = id where slug = 'other'"),
    ).rejects.toMatchObject({ code: "22023" });
    expect((await create({ title: "Планшет Apple iPad 10" })).categoryId).toBe(cat.tablets);
  });
});

describe("дерево для кабинета и покупателя", () => {
  it("кабинет: корни и листья по порядку, без запрещённых HAL-06", async () => {
    const res = await flow.call(store.orgToken, "GET", "/v1/categories");
    expect(res.statusCode, res.body).toBe(200);
    const items = res.json().items as { id: number; parentId: number | null; slug: string }[];
    const slugs = items.map((i) => i.slug);
    expect(slugs).toEqual(expect.arrayContaining(["phones", "smartphones", "furniture", "other"]));
    expect(slugs).not.toContain("jewelry-gold");
    expect(items.find((i) => i.slug === "sofas")?.parentId).toBe(cat.furniture);
  });

  it("покупатель: дерево без запрещённых; кабинету этот адрес закрыт", async () => {
    const res = await buyerGet("/v1/buyer/catalog/categories");
    expect(res.statusCode, res.body).toBe(200);
    const items = res.json().items as {
      id: number;
      parentId: number | null;
      name: string;
      icon: string | null;
    }[];
    const ids = items.map((i) => i.id);
    for (const slug of ["jewelry-gold", "jewelry-silver", "precious-metals", "money-equivalents"])
      expect(ids).not.toContain(cat[slug]);
    expect(items.find((i) => i.id === cat.phones)).toMatchObject({
      parentId: null,
      name: "Смартфоны и гаджеты",
      icon: "smartphone",
    });
    expect(items.find((i) => i.id === cat.smartphones)?.parentId).toBe(cat.phones);
    // Корни — раньше по порядку: «Смартфоны и гаджеты» первым.
    expect(items.filter((i) => i.parentId === null)[0]?.id).toBe(cat.phones);
    expect((await buyerGet("/v1/buyer/catalog/categories", store.orgToken)).statusCode).toBe(403);
  });

  it("фильтр корня берёт товары листьев, счётчики — по дереву", async () => {
    const all = (await buyerGet("/v1/buyer/catalog?limit=50")).json().items as {
      id: string;
      title: string;
    }[];
    const furniture = (
      await buyerGet(`/v1/buyer/catalog?limit=50&category=${cat.furniture}`)
    ).json().items as { title: string }[];
    const titles = furniture.map((i) => i.title);
    expect(titles).toEqual(
      expect.arrayContaining(["Угловой диван «Мальта», рогожка", "Тумба под телевизор «Лофт»"]),
    );
    expect(titles).not.toContain("Apple iPhone 15 128 ГБ");
    const facets = (await buyerGet("/v1/buyer/catalog/facets")).json();
    const count = (id: number | undefined) =>
      (facets.categories as { id: number; count: number }[]).find((c) => c.id === id)?.count ?? 0;
    expect(count(cat.furniture)).toBe(furniture.length);
    const leaves = ["sofas", "beds", "wardrobes", "tables", "kitchens"].map((s) => count(cat[s]));
    expect(count(cat.furniture)).toBe(leaves.reduce((a, b) => a + b, 0));
    expect(count(cat.smartphones)).toBe(1);
    expect(facets.total).toBe(all.length);
    // Фильтр раздела счётчикам разделов не мешает — есть из чего выбрать.
    const narrowed = (await buyerGet(`/v1/buyer/catalog/facets?category=${cat.sofas}`)).json();
    expect(narrowed.categories).toEqual(facets.categories);
    // Витрина магазина дерева не показывает — разделы не считаем.
    const own = (await buyerGet(`/v1/buyer/catalog/facets?store=${store.orgId}`)).json();
    expect(own.total).toBeGreaterThan(0);
    expect(own.categories).toEqual([]);
  });
});
