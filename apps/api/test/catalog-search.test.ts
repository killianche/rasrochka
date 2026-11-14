// Витрина: «без поручителей», город магазина, поиск с опечатками и в чужой
// раскладке (E3.5, D-125, 0069). Свойства ключа поиска и совпадения —
// fast-check прямо на функциях базы; план запроса — через GIN-индекс.
import fc from "fast-check";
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
let buyer: string;
let nazran: Awaited<ReturnType<typeof ownerWithStore>>;
let magas: Awaited<ReturnType<typeof ownerWithStore>>;
const city: Record<string, number> = {};

interface Item {
  title: string;
  installment: { monthlyKop: number; termMonths: number; downKop: number } | null;
}
interface Facets {
  total: number;
  cities: { id: number; name: string; count: number }[];
}

async function product(token: string, title: string, rub: number) {
  const res = await flow.call(token, "POST", "/v1/org/products", { title, priceKop: rub * 100 });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { id: string }).id;
}

async function tariff(token: string, over: Record<string, unknown>) {
  const res = await flow.call(token, "POST", "/v1/org/tariffs", { ...TARIFF, ...over });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { id: string }).id;
}

const get = (path: string, query: Record<string, string>) =>
  app.inject({
    method: "GET",
    url: `${path}?${new URLSearchParams(query)}`,
    headers: bearer(buyer),
  });

async function items(query: Record<string, string>): Promise<Item[]> {
  const res = await get("/v1/buyer/catalog", { limit: "50", ...query });
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { items: Item[] }).items;
}
const titles = async (query: Record<string, string>) =>
  (await items(query)).map((i) => i.title).sort();

async function facets(query: Record<string, string>): Promise<Facets> {
  const res = await get("/v1/buyer/catalog/facets", query);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Facets;
}

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  nazran = await ownerWithStore(app, codes, "Техника Назрань");
  magas = await ownerWithStore(app, codes, "Дом Магас");
  const { rows } = await t.adminPool.query<{ id: number; name: string }>(
    "select id, name from cities",
  );
  for (const r of rows) city[r.name] = r.id;
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true, city_id = case id when $1::uuid then $3::smallint else $4::smallint end
      where id in ($1, $2)`,
    [nazran.orgId, magas.orgId, city["Назрань"], city["Магас"]],
  );
  // Назрань: общие условия — с поручителем; до 30 000 ₽ — без поручителя, дороже
  // (наценка больше), но «от X» под фильтром — по ним.
  await tariff(nazran.orgToken, { name: "С поручителем", guarantorsRequired: 1 });
  await tariff(nazran.orgToken, {
    name: "Без поручителя до 30 000",
    priceMaxKop: 3_000_000,
    markup: { mode: "table", table: { "3": 2000, "6": 3000, "12": 5000 } },
  });
  // Магас: только с поручителем, но у одного товара — особые без поручителя.
  await tariff(magas.orgToken, { name: "С поручителем", guarantorsRequired: 2 });
  const special = await tariff(magas.orgToken, {
    name: "Особые без поручителя",
    appliesTo: "selected",
    terms: [6],
    markup: { mode: "table", table: { "6": 1500 } },
  });
  await product(nazran.orgToken, "Холодильник LG GA-B509", 64_990);
  await product(nazran.orgToken, "Телевизор Samsung UE55", 25_990);
  await product(nazran.orgToken, "Ёлка искусственная 180 см", 4_990);
  await product(magas.orgToken, "Диван угловой «Бостон»", 45_000);
  const chair = await product(magas.orgToken, "Кресло-качалка", 15_000);
  const res = await flow.call(magas.orgToken, "PUT", `/v1/org/tariffs/${special}/products`, {
    productIds: [chair],
  });
  expect(res.statusCode, res.body).toBe(200);
  buyer = (await login(app, codes, "client")).accessToken;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("без поручителей", () => {
  it("товар подходит, если среди его условий есть без поручителя и цена в границах", async () => {
    expect(await titles({ noGuarantor: "true" })).toEqual([
      "Ёлка искусственная 180 см",
      "Кресло-качалка",
      "Телевизор Samsung UE55",
    ]);
    expect((await facets({ noGuarantor: "true" })).total).toBe(3);
  });

  it("«от X ₽/мес» под фильтром — по условиям без поручителя", async () => {
    const all = await items({ q: "телевизор" });
    const free = await items({ q: "телевизор", noGuarantor: "true" });
    expect(all[0]?.installment).not.toBeNull();
    expect(free[0]?.installment).not.toBeNull();
    // Без фильтра — дешёвые условия с поручителем, под фильтром — дороже.
    expect(free[0]?.installment?.monthlyKop).toBeGreaterThan(all[0]?.installment?.monthlyKop ?? 0);
  });

  it("вместе с «без взноса» — одно условие под оба фильтра", async () => {
    expect(await titles({ noGuarantor: "true", zeroDown: "true" })).toEqual([]);
  });
});

describe("город магазина", () => {
  it("лента — только магазины города; счётчики — города с числами без своего фильтра", async () => {
    expect(await titles({ city: String(city["Магас"]) })).toEqual([
      "Диван угловой «Бостон»",
      "Кресло-качалка",
    ]);
    const f = await facets({ city: String(city["Магас"]) });
    expect(f.total).toBe(2);
    expect(f.cities).toEqual([
      { id: city["Назрань"], name: "Назрань", count: 3 },
      { id: city["Магас"], name: "Магас", count: 2 },
    ]);
  });

  it("выбранный город без товаров остаётся в списке с нулём", async () => {
    const f = await facets({ city: String(city["Сунжа"]) });
    expect(f.total).toBe(0);
    expect(f.cities.find((c) => c.name === "Сунжа")).toEqual({
      id: city["Сунжа"],
      name: "Сунжа",
      count: 0,
    });
  });

  it("выбранный город, который выключили, остаётся в списке — его можно снять", async () => {
    await t.adminPool.query("update cities set is_active = false where id = $1", [
      city["Малгобек"],
    ]);
    try {
      const f = await facets({ city: String(city["Малгобек"]) });
      expect(f.cities.find((c) => c.id === city["Малгобек"])).toMatchObject({ count: 0 });
      expect((await facets({})).cities.find((c) => c.id === city["Малгобек"])).toBeUndefined();
    } finally {
      await t.adminPool.query("update cities set is_active = true where id = $1", [
        city["Малгобек"],
      ]);
    }
  });

  it("кривой город — 400", async () => {
    expect((await get("/v1/buyer/catalog", { city: "abc" })).statusCode).toBe(400);
  });
});

describe("город магазина в кабинете", () => {
  it("владелец выбирает город из справочника; неизвестный — 400; покупателю — 403", async () => {
    const before = await flow.call(nazran.orgToken, "GET", "/v1/org/contacts");
    expect(before.statusCode, before.body).toBe(200);
    const c = before.json() as { cityId: number | null; cities: { id: number; name: string }[] };
    expect(c.cityId).toBe(city["Назрань"]);
    expect(c.cities.map((x) => x.name)).toContain("Сунжа");
    const set = await flow.call(nazran.orgToken, "PUT", "/v1/org/contacts/city", {
      cityId: city["Карабулак"],
    });
    expect(set.statusCode, set.body).toBe(200);
    expect((set.json() as { cityId: number }).cityId).toBe(city["Карабулак"]);
    const bad = await flow.call(nazran.orgToken, "PUT", "/v1/org/contacts/city", {
      cityId: 32_000,
    });
    expect(bad.statusCode).toBe(400);
    const asBuyer = await app.inject({
      method: "PUT",
      url: "/v1/org/contacts/city",
      headers: bearer(buyer),
      payload: { cityId: city["Магас"] },
    });
    expect(asBuyer.statusCode).toBe(403);
    // Назад — остальные тесты считают Назрань.
    const back = await flow.call(nazran.orgToken, "PUT", "/v1/org/contacts/city", {
      cityId: city["Назрань"],
    });
    expect(back.statusCode, back.body).toBe(200);
    const off = await flow.call(magas.orgToken, "PUT", "/v1/org/contacts/city", { cityId: null });
    expect((off.json() as { cityId: null }).cityId).toBeNull();
    await t.adminPool.query("update orgs set city_id = $2 where id = $1", [
      magas.orgId,
      city["Магас"],
    ]);
  });
});

describe("поиск", () => {
  it("опечатка, регистр, ё/е, чужая раскладка", async () => {
    expect(await titles({ q: "холодилник" })).toEqual(["Холодильник LG GA-B509"]);
    expect(await titles({ q: "ТЕЛЕВИЗР" })).toEqual(["Телевизор Samsung UE55"]);
    expect(await titles({ q: "елка" })).toEqual(["Ёлка искусственная 180 см"]);
    expect(await titles({ q: "[jkjlbkmybr" })).toEqual(["Холодильник LG GA-B509"]);
    expect(await titles({ q: "lbdfy" })).toEqual(["Диван угловой «Бостон»"]);
    // Латиница остаётся латиницей.
    expect(await titles({ q: "samsung" })).toEqual(["Телевизор Samsung UE55"]);
  });

  it("непохожее не находит; знаки препинания — не «всё подряд»", async () => {
    expect(await titles({ q: "ноутбук" })).toEqual([]);
    expect(await titles({ q: "%%" })).toEqual([]);
    expect(await titles({ q: "___" })).toEqual([]);
    // Одна клавиша «,» — не «б» на весь каталог; знаки без букв — как раньше, подстрокой.
    expect(await titles({ q: "," })).toEqual([]);
    expect(await titles({ q: "." })).toEqual([]);
    expect(await titles({ q: "«" })).toEqual(["Диван угловой «Бостон»"]);
  });

  it("курсор: другой город или «без поручителей» — другая лента", async () => {
    const first = await get("/v1/buyer/catalog", { limit: "1" });
    const cursor = (first.json() as { nextCursor: string }).nextCursor;
    expect(cursor).toBeTruthy();
    const other = await get("/v1/buyer/catalog", { limit: "1", cursor, noGuarantor: "true" });
    expect(other.statusCode).toBe(400);
  });
});

// Латинская раскладка: та же клавиша, что кириллическая буква.
const RU = "йцукенгшщзхъфывапролджэячсмитьбю";
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const toLatin = (s: string) => [...s].map((c) => EN[RU.indexOf(c)] ?? c).join("");
const ruWord = (min: number, max: number) =>
  fc
    .array(fc.constantFrom(...RU.replace(/[ъь]/g, "")), { minLength: min, maxLength: max })
    .map((a) => a.join(""));

describe("свойства ключа поиска (fast-check на базе)", () => {
  const norm = async (s: string) =>
    (await t.adminPool.query<{ n: string }>("select public.app_search_norm($1) as n", [s])).rows[0]
      ?.n;
  const match = async (title: string, q: string) => {
    const client = await t.adminPool.connect();
    try {
      await client.query("begin");
      await client.query("select public.app_catalog_search_setup()");
      const { rows } = await client.query<{ m: boolean }>(
        "select public.app_catalog_text_match($1, to_tsvector('russian', $1), $2) as m",
        [title, q],
      );
      await client.query("rollback");
      return rows[0]?.m;
    } finally {
      client.release();
    }
  };
  const text = fc
    .array(fc.constantFrom(..."абвгдеёжзийклмнопрстуфхцчшщъыьэюяABCxyz019 -.,!«»_%ЁЖ"), {
      maxLength: 30,
    })
    .map((a) => a.join(""));

  it("ключ: идемпотентен, без регистра и ё, без лишних пробелов", async () => {
    await fc.assert(
      fc.asyncProperty(text, async (s) => {
        const n = await norm(s);
        expect(await norm(n ?? "")).toBe(n);
        expect(await norm(s.toLocaleUpperCase("ru"))).toBe(n);
        expect(await norm(s.replace(/ё/g, "е").replace(/Ё/g, "Е"))).toBe(n);
        expect(n).toMatch(/^([0-9a-zа-я]+( [0-9a-zа-я]+)*)?$/);
      }),
      { numRuns: 60 },
    );
  });

  it("слово находится: само, заглавными, в латинской раскладке", async () => {
    await fc.assert(
      fc.asyncProperty(ruWord(3, 12), async (w) => {
        const title = `Товар ${w} 2026`;
        expect(await match(title, w)).toBe(true);
        expect(await match(title, w.toLocaleUpperCase("ru"))).toBe(true);
        expect(await match(title, toLatin(w))).toBe(true);
      }),
      { numRuns: 60 },
    );
  });

  it("одна пропущенная буква в длинном слове — всё равно находится", async () => {
    await fc.assert(
      fc.asyncProperty(ruWord(8, 14), fc.nat(), async (w, k) => {
        const i = 1 + (k % (w.length - 2));
        expect(await match(`Товар ${w}`, w.slice(0, i) + w.slice(i + 1))).toBe(true);
      }),
      { numRuns: 60 },
    );
  });
});

describe("план запроса", () => {
  it("опечатка и подстрока идут через GIN-индекс ключа названия", async () => {
    const client = await t.adminPool.connect();
    try {
      await client.query("begin");
      await client.query("set local enable_seqscan = off");
      await client.query("select public.app_catalog_search_setup()");
      const { rows } = await client.query<{ "QUERY PLAN": string }>(
        `explain select p.id from products p
          where public.app_catalog_text_match(p.title, p.search, 'холодилник')`,
      );
      await client.query("rollback");
      const plan = rows.map((r) => r["QUERY PLAN"]).join("\n");
      expect(plan).toContain("products_title_search_trgm");
    } finally {
      client.release();
    }
  });
});
