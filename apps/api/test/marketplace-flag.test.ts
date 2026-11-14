// Флаг витрины «Товары» (E3.11, D-130; 0072): в окружении (MARKETPLACE_ENABLED)
// и на магазин (orgs.is_listed, меняет админка). Выключена в окружении —
// приложение узнаёт из /v1/me, лента, товар, витрина, избранное, новая заявка и
// /p/, /s/ — 404; свои заявки и кабинет работают. Выключен магазин — его как
// будто нет на витрине; включает и выключает только площадка, с журналом.
import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { SecretBox } from "../src/crypto/secret-box";
import { withRlsContext } from "../src/db/rls";
import { shareCode } from "../src/share/code";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  randomPhone,
  type Session,
  startApp,
} from "./support/business";
import { contractFlow, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEY = randomBytes(32).toString("base64");
const box = new SecretBox(Buffer.from(KEY, "base64"));
const KEYS = {
  DATA_ENCRYPTION_KEY: KEY,
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
  CLIENT_APP_URL: "https://klient.example",
};

let t: TestDatabase;
let app: App;
let off: App;
let codes: CapturedCodes;
let offCodes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
let store: Session & { orgId: string; orgToken: string };
let productId: string;

type Method = "GET" | "POST" | "PUT";
const call = (a: App, token: string, method: Method, url: string, payload?: unknown) =>
  a.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });
const page = (a: App, url: string) => a.inject({ method: "GET", url });
const requestBody = () => ({
  storeId: store.orgId,
  phone: "+79280001122",
  termMonths: null,
  downKind: "none",
  downKop: null,
  comment: null,
});

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  ({ app: off, codes: offCodes } = await startApp(t, {
    env: { ...KEYS, MARKETPLACE_ENABLED: "0" },
  }));
  flow = contractFlow(app, codes, t);
  store = await ownerWithStore(app, codes, "Электроника Флаг");
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [store.orgId],
  );
  const tariff = await flow.call(store.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  const p = await flow.call(store.orgToken, "POST", "/v1/org/products", {
    title: "Телевизор Samsung UE50",
    priceKop: 4_599_000,
  });
  expect(p.statusCode, p.body).toBe(201);
  productId = p.json().id;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await off?.close();
  await t?.drop();
});

describe("флаг окружения", () => {
  it("выключена: /v1/me говорит, витрина и новая заявка — 404 marketplace.off; свои заявки и кабинет — работают", async () => {
    const buyer = (await login(off, offCodes, "client")).accessToken;
    const me = await call(off, buyer, "GET", "/v1/me");
    expect(me.json().features).toEqual({ marketplace: false });
    for (const url of [
      "/v1/buyer/catalog",
      "/v1/buyer/catalog/facets",
      "/v1/buyer/catalog/categories",
      `/v1/buyer/catalog/${productId}`,
      `/v1/buyer/catalog/stores/${store.orgId}`,
      "/v1/buyer/favorites",
    ]) {
      const res = await call(off, buyer, "GET", url);
      expect(res.statusCode, url).toBe(404);
      expect(res.json().error.code, url).toBe("marketplace.off");
    }
    const fav = await call(off, buyer, "PUT", `/v1/buyer/favorites/${productId}`, {
      favorite: true,
    });
    expect(fav.statusCode).toBe(404);
    const req = await off.inject({
      method: "POST",
      url: "/v1/buyer/requests",
      headers: { ...bearer(buyer), "idempotency-key": randomUUID() },
      payload: requestBody(),
    });
    expect(req.json().error.code).toBe("marketplace.off");
    expect((await call(off, buyer, "GET", "/v1/buyer/requests")).statusCode).toBe(200);
    expect((await page(off, `/p/${shareCode(productId)}`)).statusCode).toBe(404);
    expect((await page(off, `/s/${shareCode(store.orgId)}`)).statusCode).toBe(404);
    expect((await call(app, store.orgToken, "GET", "/v1/org/products")).statusCode).toBe(200);
  });

  it("включена (по умолчанию): /v1/me — marketplace true", async () => {
    const buyer = (await login(app, codes, "client")).accessToken;
    expect((await call(app, buyer, "GET", "/v1/me")).json().features).toEqual({
      marketplace: true,
    });
    expect((await call(app, store.orgToken, "GET", "/v1/me")).json().features).toEqual({
      marketplace: true,
    });
  });
});

describe("флаг магазина", () => {
  async function admin(role: "moderator" | "support") {
    const phone = randomPhone();
    const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
    const session = await login(app, codes, "business", phone);
    const res = await call(app, session.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(secret, totpStep(Date.now())),
    });
    expect(res.statusCode, res.body).toBe(200);
    return session.accessToken;
  }

  it("площадка выключает — магазина нет на витрине, в /p/, /s/ и для заявки; включает — снова есть", async () => {
    const buyer = (await login(app, codes, "client")).accessToken;
    const moderator = await admin("moderator");
    const visible = async () => {
      const feed = await call(app, buyer, "GET", "/v1/buyer/catalog");
      const inFeed = feed.json().items.some((i: { id: string }) => i.id === productId);
      const codes = [
        (await call(app, buyer, "GET", `/v1/buyer/catalog/${productId}`)).statusCode,
        (await call(app, buyer, "GET", `/v1/buyer/catalog/stores/${store.orgId}`)).statusCode,
        (await page(app, `/p/${shareCode(productId)}`)).statusCode,
        (await page(app, `/s/${shareCode(store.orgId)}`)).statusCode,
      ];
      return { inFeed, codes };
    };
    expect(await visible()).toEqual({ inFeed: true, codes: [200, 200, 200, 200] });
    const support = await admin("support");
    const denied = await call(app, support, "POST", `/v1/admin/orgs/${store.orgId}/showcase`, {
      listed: false,
    });
    expect(denied.statusCode).toBe(403);
    const res = await call(app, moderator, "POST", `/v1/admin/orgs/${store.orgId}/showcase`, {
      listed: false,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ listed: false });
    expect(await visible()).toEqual({ inFeed: false, codes: [404, 404, 404, 404] });
    const req = await app.inject({
      method: "POST",
      url: "/v1/buyer/requests",
      headers: { ...bearer(buyer), "idempotency-key": randomUUID() },
      payload: requestBody(),
    });
    expect(req.statusCode, req.body).toBe(404);
    const showcase = await call(app, store.orgToken, "GET", "/v1/org/showcase");
    expect(showcase.json().listed).toBe(false);
    const card = await call(app, moderator, "GET", `/v1/admin/orgs/${store.orgId}`);
    expect(card.json().showcase).toEqual({ listed: false, trusted: true });

    await call(app, moderator, "POST", `/v1/admin/orgs/${store.orgId}/showcase`, { listed: true });
    expect(await visible()).toEqual({ inFeed: true, codes: [200, 200, 200, 200] });
    const { rows } = await t.adminPool.query(
      "select action from audit_log where entity_id = $1 and action like 'org.showcase_%' order by id",
      [store.orgId],
    );
    expect(rows.map((r) => r.action)).toEqual(["org.showcase_off", "org.showcase_on"]);
  });

  it("магазин сам флаг не меняет — 42501", async () => {
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: store.userId, orgId: store.orgId, surface: "business" },
        (tx) => tx.execute(sql`update orgs set is_listed = false where id = ${store.orgId}`),
      ),
      "42501",
    );
  });
});
