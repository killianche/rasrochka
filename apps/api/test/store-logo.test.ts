// Логотип магазина (E3.1, D-128; 0070): ставит владелец своего магазина,
// сервер проверяет тип по байтам, вес, квадрат и сторону; логотип видно на
// витрине магазина, в товаре, в ленте, в избранном и в превью /s/, /p/;
// замена и «убрать» помечают старый файл удалённым. Чужой файл логотипом не
// поставить и в обход API.
import { STORE_LOGO } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { shareCode } from "../src/share/code";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  type Session,
  startApp,
  switchOrg,
} from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const SITE = "https://klient.example";
const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
  CLIENT_APP_URL: SITE,
};

/** Заголовок PNG нужного размера (сервер читает только его) + хвост до веса. */
function png(width: number, height: number, bytes = 64): string {
  const b = Buffer.alloc(Math.max(33, bytes));
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b.toString("base64");
}

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
type Store = Session & { orgId: string; orgToken: string };
let store: Store;
let other: Store;
let buyer: string;
let productId: string;

const call = (token: string, method: "GET" | "PUT" | "DELETE", url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });
const putLogo = (token: string, image: string) =>
  call(token, "PUT", "/v1/org/showcase/logo", { image });
/** Загрузить и сразу «одобрить» (решение площадки проверяет moderation.test.ts). */
async function putApproved(s: Store, image: string) {
  const res = await putLogo(s.orgToken, image);
  expect(res.statusCode, res.body).toBe(200);
  await t.adminPool.query(
    `update files set deleted_at = now()
      where id = (select logo_file_id from orgs where id = $1) and deleted_at is null`,
    [s.orgId],
  );
  await t.adminPool.query(
    "update orgs set logo_file_id = logo_pending_file_id, logo_pending_file_id = null where id = $1",
    [s.orgId],
  );
  return call(s.orgToken, "GET", "/v1/org/showcase");
}
const fileIdOf = (url: string | null) => url?.match(/\/v1\/files\/([0-9a-f-]{36})/)?.[1] ?? null;

async function staff(orgId: string, role: "manager" | "cashier"): Promise<string> {
  const person: Session = await login(app, codes);
  await t.adminPool.query(
    "insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')",
    [orgId, person.userId, role],
  );
  return switchOrg(app, person, orgId);
}

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Электроника Логотип");
  other = await ownerWithStore(app, codes, "Мебель Чужая");
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = any($1::uuid[])`,
    [[store.orgId, other.orgId]],
  );
  const tariff = await flow.call(store.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  const p = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title: "Телевизор Samsung UE55",
    priceKop: 4_599_000,
  });
  expect(p.statusCode, p.body).toBe(201);
  productId = p.json().id;
  buyer = (await login(app, codes, "client")).accessToken;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("логотип: права", () => {
  it("менеджер и кассир — 403; покупатель — 403; без входа — 401", async () => {
    for (const role of ["manager", "cashier"] as const) {
      const token = await staff(store.orgId, role);
      expect((await putLogo(token, png(256, 256))).statusCode).toBe(403);
      expect((await call(token, "DELETE", "/v1/org/showcase/logo")).statusCode).toBe(403);
    }
    expect((await putLogo(buyer, png(256, 256))).statusCode).toBe(403);
    const anon = await app.inject({
      method: "PUT",
      url: "/v1/org/showcase/logo",
      payload: { image: png(256, 256) },
    });
    expect(anon.statusCode).toBe(401);
  });

  it("логотипом — только свой файл каталога: чужой в обход API — 42501", async () => {
    const res = await putLogo(other.orgToken, png(256, 256));
    expect(res.statusCode, res.body).toBe(200);
    const foreign = fileIdOf(res.json().pendingLogoUrl);
    expect(foreign).not.toBeNull();
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: store.userId, orgId: store.orgId, surface: "business" },
        (tx) =>
          tx.execute(
            sql`update orgs set logo_file_id = ${foreign}::uuid where id = ${store.orgId}`,
          ),
      ),
      "42501",
    );
  });
});

describe("логотип: проверка файла", () => {
  it("не картинка, не квадрат, мало или много точек, тяжёлый — 400 с кодом", async () => {
    const cases: [string, string][] = [
      [
        Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64"),
        "photo.not_image",
      ],
      [png(300, 200), "logo.not_square"],
      [png(STORE_LOGO.minSide - 1, STORE_LOGO.minSide - 1), "logo.side"],
      [png(STORE_LOGO.maxSide + 1, STORE_LOGO.maxSide + 1), "logo.side"],
      [png(256, 256, STORE_LOGO.maxBytes + 1), "logo.too_large"],
    ];
    for (const [image, code] of cases) {
      const res = await putLogo(store.orgToken, image);
      expect(res.statusCode, code).toBe(400);
      expect(res.json().error.code).toBe(code);
    }
    const showcase = await call(store.orgToken, "GET", "/v1/org/showcase");
    expect(showcase.json()).toEqual({
      logoUrl: null,
      pendingLogoUrl: null,
      logoReason: null,
      listed: true,
    });
  });

  it("квадрат с допуском в 1 точку — принят", async () => {
    const res = await putLogo(store.orgToken, png(257, 256));
    expect(res.statusCode, res.body).toBe(200);
  });
});

describe("логотип у покупателя", () => {
  it("витрина, товар, лента, избранное и превью /s/, /p/; замена и «убрать»", async () => {
    const first = await putApproved(store, png(512, 512));
    expect(first.statusCode, first.body).toBe(200);
    const firstId = fileIdOf(first.json().logoUrl);
    const res = await putApproved(store, png(256, 256));
    const logo = fileIdOf(res.json().logoUrl);
    expect(logo).not.toBe(firstId);
    // Старый — удалён: ссылка на него больше не отдаёт байты.
    const { rows } = await t.adminPool.query("select deleted_at from files where id = $1", [
      firstId,
    ]);
    expect(rows[0].deleted_at).not.toBeNull();
    expect((await app.inject({ method: "GET", url: first.json().logoUrl })).statusCode).toBe(404);
    const bytes = await app.inject({ method: "GET", url: res.json().logoUrl });
    expect(bytes.statusCode).toBe(200);
    expect(bytes.headers["content-type"]).toBe("image/png");

    const seen = async () => {
      const s = await call(buyer, "GET", `/v1/buyer/catalog/stores/${store.orgId}`);
      const p = await call(buyer, "GET", `/v1/buyer/catalog/${productId}`);
      const feed = await call(buyer, "GET", `/v1/buyer/catalog?store=${store.orgId}`);
      expect(s.statusCode, s.body).toBe(200);
      expect(p.statusCode, p.body).toBe(200);
      expect(feed.statusCode, feed.body).toBe(200);
      return {
        store: fileIdOf(s.json().logoUrl),
        product: fileIdOf(p.json().store.logoUrl),
        feed: feed
          .json()
          .items.map((i: { storeLogoUrl: string | null }) => fileIdOf(i.storeLogoUrl)),
      };
    };
    expect(await seen()).toEqual({ store: logo, product: logo, feed: [logo] });
    const fav = await call(buyer, "PUT", `/v1/buyer/favorites/${productId}`, { favorite: true });
    expect(fav.statusCode, fav.body).toBeLessThan(300);
    const favs = await call(buyer, "GET", "/v1/buyer/favorites");
    expect(fileIdOf(favs.json().items[0].storeLogoUrl)).toBe(logo);

    const og = async (path: string) =>
      (await app.inject({ method: "GET", url: path })).body.match(
        /<meta property="og:image" content="([^"]*)"/,
      )?.[1] ?? null;
    // У магазина — логотип; у товара без фото — тоже логотип.
    expect(fileIdOf(await og(`/s/${shareCode(store.orgId)}`))).toBe(logo);
    expect(fileIdOf(await og(`/p/${shareCode(productId)}`))).toBe(logo);

    const removed = await call(store.orgToken, "DELETE", "/v1/org/showcase/logo");
    expect(removed.json()).toEqual({
      logoUrl: null,
      pendingLogoUrl: null,
      logoReason: null,
      listed: true,
    });
    expect(await seen()).toEqual({ store: null, product: null, feed: [null] });
    expect(await og(`/s/${shareCode(store.orgId)}`)).toBeNull();
  });
});
