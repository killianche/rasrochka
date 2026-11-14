// Ссылки /p/:товар и /s/:магазин (E3.10, D-126): страница с OG-превью без
// входа; видно то же, что в ленте покупателя; скрытое, снятое, чужой и кривой
// код — одна и та же 404; всё экранировано; ни телефонов, ни служебного.
import { randomUUID } from "node:crypto";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { parseShareCode, shareCode } from "../src/share/code";
import { bearer, type CapturedCodes, login, ownerWithStore, startApp } from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const SITE = "https://klient.example";
const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
  CLIENT_APP_URL: SITE,
};

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
let store: Awaited<ReturnType<typeof ownerWithStore>>;
let buyer: string;
let tv: string;
let evil: string;

async function product(title: string, rub: number) {
  const res = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: rub * 100,
  });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { id: string }).id;
}

const page = (path: string) => app.inject({ method: "GET", url: path });

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Электроника <Назрань>");
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true, phone = '+79280009999', address = 'Назрань, ул. Тестовая, 1'
      where id = $1`,
    [store.orgId],
  );
  const tariff = await flow.call(store.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  tv = await product("Телевизор Samsung UE55", 45_990);
  evil = await product(`Чайник "</title><script>alert(1)</script>"`, 2_990);
  const file = randomUUID();
  await t.adminPool.query(
    `insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
     values ($1, 'catalog', $3, 'image/webp', 100, 'x', 'private', $2)`,
    [file, store.orgId, `photo-${file}`],
  );
  await t.adminPool.query(
    "insert into product_photos (product_id, file_id, sort) values ($1, $2, 0)",
    [tv, file],
  );
  buyer = (await login(app, codes, "client")).accessToken;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

const meta = (html: string, property: string) =>
  html.match(new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`))?.[1];

describe("код ссылки", () => {
  it("22 знака base64url туда и обратно; полный UUID тоже; остальное — null", () => {
    fc.assert(
      fc.property(fc.uuid(), (id) => {
        const code = shareCode(id);
        expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
        expect(parseShareCode(code)).toBe(id.toLowerCase());
        expect(parseShareCode(id)).toBe(id.toLowerCase());
      }),
    );
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (s) => {
        const id = parseShareCode(s);
        if (id !== null) expect(shareCode(id)).toHaveLength(22);
      }),
    );
    for (const bad of ["", "abc", "../../etc", "%00", "a".repeat(23), "*".repeat(22)]) {
      expect(parseShareCode(bad)).toBeNull();
    }
  });
});

describe("/p/:товар", () => {
  it("превью: название, цена и «от X ₽/мес», магазин, фото по абсолютной ссылке", async () => {
    const res = await page(`/p/${shareCode(tv)}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/html; charset=utf-8/);
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["x-robots-tag"]).toContain("noindex");
    const html = res.body;
    expect(meta(html, "og:title")).toBe("Телевизор Samsung UE55");
    expect(meta(html, "og:description")).toMatch(/^45 990 ₽ · от .+\/мес · /);
    expect(meta(html, "og:url")).toBe(`${SITE}/p/${shareCode(tv)}`);
    expect(meta(html, "og:image")).toMatch(new RegExp(`^${SITE}/v1/files/[0-9a-f-]{36}\\?exp=`));
    expect(meta(html, "robots")).toBe("noindex");
    expect(html).toContain(`href="rasrochka-client://product/${tv}"`);
    expect(html).toContain(`href="${SITE}/product/${tv}"`);
    // Полный UUID — тот же товар.
    expect((await page(`/p/${tv}`)).statusCode).toBe(200);
  });

  it("всё экранировано: название и имя магазина не ломают разметку", async () => {
    const res = await page(`/p/${shareCode(evil)}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("<script>alert(1)</script>");
    expect(res.body).not.toContain("<Назрань>");
    expect(res.body).toContain("&lt;script&gt;");
    expect(res.body).toContain("&quot;");
    // Без фото — без og:image.
    expect(meta(res.body, "og:image")).toBeUndefined();
  });

  it("нет телефона магазина, адреса и служебного", async () => {
    const res = await page(`/p/${shareCode(tv)}`);
    expect(res.body).not.toContain("9280009999");
    expect(res.body).not.toContain(store.orgId);
    expect(res.body).not.toMatch(/sku|barcode|org_id/i);
  });

  it("скрытый, в архиве, снятый площадкой, «нет в наличии» — одна и та же 404", async () => {
    const missing = await page(`/p/${shareCode(randomUUID())}`);
    expect(missing.statusCode).toBe(404);
    expect(missing.headers["content-type"]).toMatch(/^text\/html/);
    const cases = [
      "status = 'hidden'",
      "archived_at = now()",
      "listing = 'rejected'",
      "stock_status = 'out'",
    ];
    for (const change of cases) {
      const id = await product(`Скрываемый ${change}`, 9_990);
      expect((await page(`/p/${shareCode(id)}`)).statusCode).toBe(200);
      await t.adminPool.query(`update products set ${change} where id = $1`, [id]);
      const res = await page(`/p/${shareCode(id)}`);
      expect(res.statusCode, change).toBe(404);
      expect(res.body).toBe(missing.body);
    }
  });

  it("кривой код, id магазина вместо товара — 404", async () => {
    for (const path of ["/p/abc", "/p/..%2F..%2Fetc", `/p/${shareCode(store.orgId)}`, "/p/"]) {
      expect((await page(path)).statusCode, path).toBe(404);
    }
  });
});

describe("ошибка сервера", () => {
  it("остаётся JSON, а не HTML-страницей", async () => {
    await t.adminPool.query(
      "revoke execute on function public.public_share_product(uuid) from app_api",
    );
    try {
      const res = await page(`/p/${shareCode(tv)}`);
      expect(res.statusCode).toBe(500);
      expect(res.headers["content-type"]).toMatch(/^application\/json/);
    } finally {
      await t.adminPool.query(
        "grant execute on function public.public_share_product(uuid) to app_api",
      );
    }
  });
});

describe("/s/:магазин", () => {
  it("превью магазина: имя, число товаров, фото товара", async () => {
    const res = await page(`/s/${shareCode(store.orgId)}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(meta(res.body, "og:title")).toBe("Электроника &lt;Назрань&gt;");
    expect(meta(res.body, "og:description")).toMatch(/товар/);
    expect(meta(res.body, "og:image")).toMatch(new RegExp(`^${SITE}/v1/files/`));
    expect(res.body).toContain(`href="rasrochka-client://store/${store.orgId}"`);
    expect(res.body).not.toContain("9280009999");
  });

  it("товар вместо магазина, магазин не работает или заблокирован — 404", async () => {
    expect((await page(`/s/${shareCode(tv)}`)).statusCode).toBe(404);
    for (const status of ["suspended", "blocked"]) {
      await t.adminPool.query("update orgs set status = $2 where id = $1", [store.orgId, status]);
      expect((await page(`/s/${shareCode(store.orgId)}`)).statusCode, status).toBe(404);
      expect((await page(`/p/${shareCode(tv)}`)).statusCode, status).toBe(404);
    }
    await t.adminPool.query(
      "update orgs set status = 'active', showcase_trusted = true where id = $1",
      [store.orgId],
    );
  });
});

describe("shareUrl в приложении покупателя", () => {
  it("товар и витрина магазина отдают короткую ссылку", async () => {
    const p = await app.inject({
      method: "GET",
      url: `/v1/buyer/catalog/${tv}`,
      headers: bearer(buyer),
    });
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json().shareUrl).toBe(`${SITE}/p/${shareCode(tv)}`);
    const s = await app.inject({
      method: "GET",
      url: `/v1/buyer/catalog/stores/${store.orgId}`,
      headers: bearer(buyer),
    });
    expect(s.json().shareUrl).toBe(`${SITE}/s/${shareCode(store.orgId)}`);
  });
});
