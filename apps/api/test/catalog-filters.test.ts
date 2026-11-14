// Фильтры раздела витрины (0060, D-114): характеристики из products.attributes
// по списку category_filters (лист наследует фильтры корня), «или» внутри
// характеристики и «и» между ними, без учёта регистра; счётчики значений без
// своего выбора, выбранное — даже с нулём; столбики цены; пределы — 400.
import { MARKETPLACE } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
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

interface Facets {
  total: number;
  price: { minKop: number; maxKop: number } | null;
  priceBins: number[];
  filters: {
    name: string;
    kind: string;
    valuesTotal: number;
    values: { value: string; count: number }[];
  }[];
}

async function create(title: string, rub: number, attrs: [string, string][]) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: rub * 100,
    attributes: attrs.map(([name, value]) => ({ name, value })),
  });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { id: string }).id;
}

const get = (path: string, query: Record<string, unknown>) => {
  const qs = new URLSearchParams(
    Object.entries(query).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]),
  );
  return app.inject({ method: "GET", url: `${path}?${qs}`, headers: bearer(buyer) });
};

async function facets(query: Record<string, unknown>): Promise<Facets> {
  const res = await get("/v1/buyer/catalog/facets", query);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Facets;
}

async function titles(query: Record<string, unknown>): Promise<string[]> {
  const res = await get("/v1/buyer/catalog", query);
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { items: { title: string }[] }).items.map((i) => i.title).sort();
}

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Холод и тепло");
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
  await create("Холодильник LG GA-B509", 64_990, [
    ["Бренд", "LG"],
    ["Система разморозки", "No Frost"],
  ]);
  await create("Холодильник Haier C2F", 52_990, [
    ["бренд ", "Haier"],
    ["Система разморозки", "no frost"],
  ]);
  await create("Холодильник Atlant ХМ-4024", 31_990, [
    ["Бренд", "Atlant"],
    ["Система разморозки", "Капельная"],
  ]);
  await create("Холодильник без характеристик", 20_000, []);
  await create("Стиральная машина LG F2J3", 32_990, [["Бренд", "LG"]]);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("фильтры раздела", () => {
  it("лист получает «Бренд» корня (список) и свои фильтры (чипы), корень — первым", async () => {
    const f = await facets({ category: String(cat.fridges) });
    expect(f.filters.map((x) => [x.name, x.kind])).toEqual([
      ["Бренд", "list"],
      ["Система разморозки", "chips"],
    ]);
    const brand = f.filters[0];
    expect(brand?.values).toEqual([
      { value: "Atlant", count: 1 },
      { value: "Haier", count: 1 },
      { value: "LG", count: 1 },
    ]);
    // Регистр и пробелы не делят значение на два.
    expect(f.filters[1]?.values).toEqual([
      { value: "No Frost", count: 2 },
      { value: "Капельная", count: 1 },
    ]);
    expect((await facets({ category: String(cat.appliances) })).filters.map((x) => x.name)).toEqual(
      ["Бренд"],
    );
    expect((await facets({})).filters).toEqual([]);
  });

  it("«или» внутри характеристики, «и» между ними; регистр не важен", async () => {
    const category = String(cat.fridges);
    expect(await titles({ category, attrs: { Бренд: ["lg", "Atlant"] } })).toEqual([
      "Холодильник Atlant ХМ-4024",
      "Холодильник LG GA-B509",
    ]);
    expect(
      await titles({
        category,
        attrs: { Бренд: ["LG", "Atlant"], "система разморозки": ["NO FROST"] },
      }),
    ).toEqual(["Холодильник LG GA-B509"]);
  });

  it("числа значений — без своего выбора, выбранное с нулём остаётся", async () => {
    const f = await facets({
      category: String(cat.fridges),
      attrs: { Бренд: ["LG", "Bosch"], "Система разморозки": ["Капельная"] },
    });
    expect(f.total).toBe(0);
    // Бренды — под «Капельная», но без выбора брендов: Atlant 1, выбранные LG и Bosch — 0.
    expect(f.filters[0]?.values).toEqual([
      { value: "Atlant", count: 1 },
      { value: "Bosch", count: 0 },
      { value: "LG", count: 0 },
    ]);
    // Разморозка — под брендами LG/Bosch: только No Frost у LG; «Капельная» выбрана — 0.
    expect(f.filters[1]?.values).toEqual([
      { value: "No Frost", count: 1 },
      { value: "Капельная", count: 0 },
    ]);
  });

  it("без раздела и с чужой характеристикой — не фильтрует", async () => {
    const all = await titles({});
    expect(await titles({ attrs: { Бренд: ["LG"] } })).toEqual(all);
    expect(
      await titles({ category: String(cat.washers), attrs: { "Система разморозки": ["нет"] } }),
    ).toEqual(["Стиральная машина LG F2J3"]);
  });

  it("с выбранным магазином фильтры раздела видны — выбор не прячется", async () => {
    const f = await facets({
      category: String(cat.fridges),
      store: store.orgId,
      attrs: { Бренд: ["LG"] },
    });
    expect(f.filters.map((x) => x.name)).toEqual(["Бренд", "Система разморозки"]);
    expect(f.total).toBe(1);
  });

  it("одна характеристика в разном регистре — 400", async () => {
    const res = await get("/v1/buyer/catalog", { attrs: { Бренд: ["LG"], " бренд": ["Haier"] } });
    expect(res.statusCode).toBe(400);
  });

  it("столбики цены — без фильтра цены, сумма = число товаров", async () => {
    const f = await facets({ category: String(cat.fridges), priceFrom: "5000000" });
    expect(f.priceBins).toHaveLength(MARKETPLACE.priceBins);
    expect(f.priceBins.reduce((a, b) => a + b, 0)).toBe(4);
    expect(f.priceBins[0]).toBe(1);
    expect(f.priceBins[MARKETPLACE.priceBins - 1]).toBe(1);
    expect(f.total).toBe(2);
    expect((await facets({ q: "нет такого товара" })).priceBins).toEqual([]);
  });

  it("курсор от ленты с другими характеристиками — 400", async () => {
    const category = String(cat.fridges);
    const first = await get("/v1/buyer/catalog", { category, limit: "1" });
    const cursor = (first.json() as { nextCursor: string }).nextCursor;
    expect(cursor).toBeTruthy();
    const other = await get("/v1/buyer/catalog", {
      category,
      limit: "1",
      cursor,
      attrs: { Бренд: ["LG"] },
    });
    expect(other.statusCode).toBe(400);
  });

  it("неверные attrs — 400, а не 500", async () => {
    const tooMany = Object.fromEntries(
      Array.from({ length: MARKETPLACE.attrFiltersMax + 1 }, (_, i) => [`x${i}`, ["a"]]),
    );
    const values = Array.from({ length: MARKETPLACE.attrValuesMax + 1 }, (_, i) => `v${i}`);
    for (const attrs of [
      "не json",
      "[1]",
      { Бренд: "LG" },
      { Бренд: [] },
      tooMany,
      { Бренд: values },
    ]) {
      const res = await get("/v1/buyer/catalog/facets", { attrs });
      expect(res.statusCode, String(attrs)).toBe(400);
    }
  });
});
