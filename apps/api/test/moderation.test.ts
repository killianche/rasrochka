// Проверка витрины площадкой (E3.3, D-061, D-129; 0071): новый магазин —
// товар виден только после одобрения; отклонённый скрыт из ленты, карточки и
// /p/, причину видит магазин; правка и новое фото — снова на проверку;
// после MODERATION.trustedAfter одобренных — новые видны сразу; логотип —
// только после одобрения. Решает только админка (роль, второй шаг, не свой
// магазин), каждое решение — в журнале.
import { randomBytes, randomUUID } from "node:crypto";
import { MODERATION } from "@rasrochka/rules";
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
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
).toString("base64");

/** Заголовок PNG 256×256: сервер читает только размер. */
function logoPng(): string {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(256, 16);
  b.writeUInt32BE(256, 20);
  return b.toString("base64");
}

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;
type Store = Session & { orgId: string; orgToken: string };
let store: Store;
let buyer: string;
let moderator: string;

type Method = "GET" | "POST" | "PUT";
const call = (token: string, method: Method, url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

async function admin(role: "superadmin" | "moderator" | "support", verify = true) {
  const phone = randomPhone();
  const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
  const session = await login(app, codes, "business", phone);
  if (verify) {
    const res = await call(session.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(secret, totpStep(Date.now())),
    });
    expect(res.statusCode, res.body).toBe(200);
  }
  return session;
}

async function newStore(name: string): Promise<Store> {
  const s = await ownerWithStore(app, codes, name);
  // Работает, но ещё не проверен площадкой (showcase_trusted = false).
  await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [s.orgId]);
  const tariff = await flow.call(s.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  return s;
}

async function product(s: Store, title: string) {
  const res = await flow.call(s.orgToken, "POST", "/v1/org/products", {
    title,
    priceKop: 4_599_000,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; moderation: { status: string; reason: string | null } };
}

/** Версия товара, которую видит модератор (updatedAt в очереди). */
const seenAt = async (id: string) =>
  (
    (await t.adminPool.query("select updated_at from products where id = $1", [id])).rows[0]
      ?.updated_at ?? new Date()
  ).toISOString();

const decide = async (
  id: string,
  decision: "approve" | "reject",
  reason?: string,
  token = moderator,
  seen?: string,
) =>
  call(token, "POST", `/v1/admin/moderation/products/${id}`, {
    decision,
    seenAt: seen ?? (await seenAt(id)),
    ...(reason ? { reason } : {}),
  });

/** Файл логотипа на проверке — его видит модератор в очереди. */
const pendingLogo = async (orgId: string) =>
  (await t.adminPool.query("select logo_pending_file_id from orgs where id = $1", [orgId])).rows[0]
    ?.logo_pending_file_id ?? "00000000-0000-4000-8000-000000000000";

/** Что видит покупатель: лента магазина, карточка, /p/. */
async function seen(id: string, orgId = store.orgId) {
  const feed = await call(buyer, "GET", `/v1/buyer/catalog?store=${orgId}`);
  const card = await call(buyer, "GET", `/v1/buyer/catalog/${id}`);
  const page = await app.inject({ method: "GET", url: `/p/${shareCode(id)}` });
  const inFeed = feed.json().items.some((i: { id: string }) => i.id === id);
  expect(card.statusCode === 200, "карточка = лента").toBe(inFeed);
  expect(page.statusCode === 200, "/p/ = лента").toBe(inFeed);
  return inFeed;
}

/** Новое название — полной заменой полей (PUT), остальное как было. */
async function rename(s: Store, id: string, title: string) {
  const p = (await call(s.orgToken, "GET", `/v1/org/products/${id}`)).json();
  return call(s.orgToken, "PUT", `/v1/org/products/${id}`, {
    title,
    priceKop: p.priceKop,
    sku: p.sku,
    barcode: p.barcode,
    description: p.description,
    stockStatus: p.stockStatus,
    status: p.status,
    installmentEnabled: p.installmentEnabled,
  });
}

const moderationOf = async (id: string) =>
  (await call(store.orgToken, "GET", `/v1/org/products/${id}`)).json().moderation;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
  store = await newStore("Электроника На Проверке");
  buyer = (await login(app, codes, "client")).accessToken;
  moderator = (await admin("moderator")).accessToken;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

describe("товар нового магазина", () => {
  it("на проверке — не виден; в очереди первым; одобрен — виден; повтор — 409; журнал", async () => {
    const p = await product(store, "Телевизор LG 43");
    expect(p.moderation).toEqual({ status: "pending", reason: null });
    expect(await seen(p.id)).toBe(false);
    const queue = (await call(moderator, "GET", "/v1/admin/moderation")).json();
    expect(queue.productsTotal).toBeGreaterThan(0);
    expect(queue.products[0]).toMatchObject({
      id: p.id,
      shown: false,
      store: { id: store.orgId, trusted: false },
    });
    const ok = await decide(p.id, "approve");
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ status: "listed" });
    expect(await seen(p.id)).toBe(true);
    expect((await decide(p.id, "approve")).statusCode).toBe(409);
    const { rows } = await t.adminPool.query(
      "select action, meta from audit_log where entity_id = $1 and action like 'product.%'",
      [p.id],
    );
    expect(rows).toEqual([
      {
        action: "product.approve",
        meta: expect.objectContaining({ from: "pending", to: "listed" }),
      },
    ]);
  });

  it("отказ — с причиной: скрыт из ленты, карточки и /p/; магазин видит причину; без причины — 400", async () => {
    const p = await product(store, "Чайник Bosch");
    await decide(p.id, "approve");
    expect((await decide(p.id, "reject")).statusCode).toBe(400);
    const no = await decide(p.id, "reject", "На фото — человек, снимите товар отдельно");
    expect(no.json()).toEqual({ status: "rejected" });
    expect(await seen(p.id)).toBe(false);
    expect(await moderationOf(p.id)).toEqual({
      status: "rejected",
      reason: "На фото — человек, снимите товар отдельно",
    });
    // Исправили название — снова на проверке; до решения не виден; в очереди с прошлой причиной.
    const edit = await rename(store, p.id, "Чайник Bosch TWK");
    expect(edit.statusCode, edit.body).toBe(200);
    expect(edit.json().moderation).toEqual({ status: "pending", reason: null });
    expect(await seen(p.id)).toBe(false);
    const queue = (await call(moderator, "GET", "/v1/admin/moderation")).json();
    expect(queue.products.find((x: { id: string }) => x.id === p.id)).toMatchObject({
      previousReason: "На фото — человек, снимите товар отдельно",
      shown: false,
    });
    await decide(p.id, "approve");
    expect(await seen(p.id)).toBe(true);
    expect(await moderationOf(p.id)).toEqual({ status: "listed", reason: null });
  });

  it("новое фото у одобренного — снова на проверку", async () => {
    const p = await product(store, "Утюг Philips");
    await decide(p.id, "approve");
    const up = await flow.call(store.orgToken, "POST", `/v1/org/products/${p.id}/photos`, {
      image: PNG,
      thumb: PNG,
    });
    expect(up.statusCode, up.body).toBe(201);
    expect(up.json().moderation.status).toBe("pending");
    expect(await seen(p.id)).toBe(false);
  });

  it("магазин сам показ не меняет — 42501 и в обход API", async () => {
    const p = await product(store, "Фен Rowenta");
    for (const q of [
      sql`update products set listing = 'listed' where id = ${p.id}`,
      sql`update products set listing = 'off' where id = ${p.id}`,
      sql`update products set listing_note = 'сам' where id = ${p.id}`,
      sql`update orgs set showcase_trusted = true where id = ${store.orgId}`,
      sql`update orgs set logo_note = 'сам' where id = ${store.orgId}`,
    ]) {
      await expectPgError(
        withRlsContext(
          t.appDb,
          { userId: store.userId, orgId: store.orgId, surface: "business" },
          (tx) => tx.execute(q),
        ),
        "42501",
      );
    }
  });
});

describe("кто решает", () => {
  it("магазин и покупатель — 403; support смотрит, не решает; без второго шага и по своему магазину — 403", async () => {
    const p = await product(store, "Пылесос Dyson");
    expect((await call(store.orgToken, "GET", "/v1/admin/moderation")).statusCode).toBe(403);
    expect((await call(buyer, "GET", "/v1/admin/moderation")).statusCode).toBe(403);
    expect((await decide(p.id, "approve", undefined, store.orgToken)).statusCode).toBe(403);
    const support = (await admin("support")).accessToken;
    expect((await call(support, "GET", "/v1/admin/moderation")).statusCode).toBe(200);
    expect((await decide(p.id, "approve", undefined, support)).statusCode).toBe(403);
    const unverified = (await admin("moderator", false)).accessToken;
    expect((await decide(p.id, "approve", undefined, unverified)).statusCode).toBe(403);
    const own = await admin("moderator");
    await t.adminPool.query(
      "insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')",
      [store.orgId, own.userId],
    );
    expect((await decide(p.id, "approve", undefined, own.accessToken)).statusCode).toBe(403);
    expect(await moderationOf(p.id)).toEqual({ status: "pending", reason: null });
    expect((await decide("00000000-0000-4000-8000-000000000000", "approve")).statusCode).toBe(404);
  });
});

describe("проверенный магазин", () => {
  it(`после ${MODERATION.trustedAfter} одобренных — новые видны сразу, но в очереди; отклонённый после правки — нет`, async () => {
    const s = await newStore("Мебель Проверенная");
    for (let i = 0; i < MODERATION.trustedAfter; i++) {
      const p = await product(s, `Стул ${i + 1}`);
      expect((await decide(p.id, "approve")).statusCode).toBe(200);
    }
    const { rows } = await t.adminPool.query("select showcase_trusted from orgs where id = $1", [
      s.orgId,
    ]);
    expect(rows[0].showcase_trusted).toBe(true);
    const fresh = await product(s, "Диван угловой");
    expect(fresh.moderation.status).toBe("pending");
    expect(await seen(fresh.id, s.orgId)).toBe(true);
    const queue = (await call(moderator, "GET", "/v1/admin/moderation")).json();
    expect(queue.products.find((x: { id: string }) => x.id === fresh.id)).toMatchObject({
      shown: true,
    });
    await decide(fresh.id, "reject", "Не тот раздел");
    expect(await seen(fresh.id, s.orgId)).toBe(false);
    await rename(s, fresh.id, "Диван угловой Б");
    expect(await seen(fresh.id, s.orgId)).toBe(false);
  });
});

describe("логотип на проверке", () => {
  it("загрузка — покупатель видит прежний; отказ — причина у владельца; одобрение — новый", async () => {
    const view = async () =>
      (await call(buyer, "GET", `/v1/buyer/catalog/stores/${store.orgId}`)).json().logoUrl;
    const up = await call(store.orgToken, "PUT", "/v1/org/showcase/logo", { image: logoPng() });
    expect(up.statusCode, up.body).toBe(200);
    expect(up.json()).toMatchObject({ logoUrl: null, logoReason: null });
    expect(up.json().pendingLogoUrl).toMatch(/\/v1\/files\//);
    expect(await view()).toBeNull();
    const queue = (await call(moderator, "GET", "/v1/admin/moderation")).json();
    expect(queue.logos.map((l: { orgId: string }) => l.orgId)).toContain(store.orgId);

    const queuedFile = queue.logos.find((l: { orgId: string }) => l.orgId === store.orgId).fileId;
    const no = await call(moderator, "POST", `/v1/admin/moderation/logos/${store.orgId}`, {
      fileId: queuedFile,
      decision: "reject",
      reason: "На логотипе фото человека",
    });
    expect(no.json()).toEqual({ status: "rejected" });
    const after = (await call(store.orgToken, "GET", "/v1/org/showcase")).json();
    expect(after).toEqual({
      logoUrl: null,
      pendingLogoUrl: null,
      logoReason: "На логотипе фото человека",
      listed: true,
    });
    expect(
      (
        await call(moderator, "POST", `/v1/admin/moderation/logos/${store.orgId}`, {
          decision: "approve",
          fileId: queuedFile,
        })
      ).statusCode,
    ).toBe(409);

    // Новый логотип снимает прошлую причину; одобрили — покупатель видит.
    const again = await call(store.orgToken, "PUT", "/v1/org/showcase/logo", { image: logoPng() });
    expect(again.json().logoReason).toBeNull();
    // Решение по файлу, которого модератор не видел, — 409.
    const stale = await call(moderator, "POST", `/v1/admin/moderation/logos/${store.orgId}`, {
      decision: "approve",
      fileId: queuedFile,
    });
    expect(stale.statusCode).toBe(409);
    const ok = await call(moderator, "POST", `/v1/admin/moderation/logos/${store.orgId}`, {
      decision: "approve",
      fileId: await pendingLogo(store.orgId),
    });
    expect(ok.json()).toEqual({ status: "approved" });
    expect(await view()).toMatch(/\/v1\/files\//);
    const { rows } = await t.adminPool.query(
      "select action from audit_log where entity_id = $1 and action like 'org.logo_%' order by id",
      [store.orgId],
    );
    expect(rows.map((r) => r.action)).toEqual([
      "org.logo_upload",
      "org.logo_reject",
      "org.logo_upload",
      "org.logo_approve",
    ]);
  });
});

describe("ревью: решение о том, что видели; подмена в обход API", () => {
  it("товар поменяли после очереди — 409; в архиве — 409", async () => {
    const p = await product(store, "Микроволновка Samsung");
    const seen = await seenAt(p.id);
    await new Promise((r) => setTimeout(r, 5));
    const edit = await rename(store, p.id, "Микроволновка Samsung ME88");
    expect(edit.statusCode, edit.body).toBe(200);
    expect((await decide(p.id, "approve", undefined, moderator, seen)).statusCode).toBe(409);
    expect((await decide(p.id, "approve")).statusCode).toBe(200);
    const q = await product(store, "Тостер Tefal");
    await t.adminPool.query("update products set archived_at = now() where id = $1", [q.id]);
    expect((await decide(q.id, "approve")).statusCode).toBe(409);
  });

  it("замена файла фото прямым SQL — снова на проверку; у файла каталога ключ не подменить", async () => {
    const p = await product(store, "Мультиварка Redmond");
    const up = await flow.call(store.orgToken, "POST", `/v1/org/products/${p.id}/photos`, {
      image: PNG,
      thumb: PNG,
    });
    expect(up.statusCode, up.body).toBe(201);
    await decide(p.id, "approve");
    expect(await seen(p.id)).toBe(true);
    const asStore = { userId: store.userId, orgId: store.orgId, surface: "business" } as const;
    const other = await product(store, "Блендер Braun");
    const o = await flow.call(store.orgToken, "POST", `/v1/org/products/${other.id}/photos`, {
      image: PNG,
      thumb: PNG,
    });
    const otherFile = o.json().photos[0].fileId as string;
    await withRlsContext(t.appDb, asStore, (tx) =>
      tx.execute(
        sql`update product_photos set product_id = ${p.id}, sort = 5 where file_id = ${otherFile}`,
      ),
    );
    expect(await moderationOf(p.id)).toEqual({ status: "pending", reason: null });
    expect(await seen(p.id)).toBe(false);
    const mainFile = up.json().photos[0].fileId as string;
    await expectPgError(
      withRlsContext(t.appDb, asStore, (tx) =>
        tx.execute(sql`update files set key = 'catalog/x/y' where id = ${mainFile}`),
      ),
      "42501",
    );
  });

  it("фото в «Моих заявках» — только пока товар показан", async () => {
    const p = await product(store, "Утюг Philips");
    const up = await flow.call(store.orgToken, "POST", `/v1/org/products/${p.id}/photos`, {
      image: PNG,
      thumb: PNG,
    });
    expect(up.statusCode, up.body).toBe(201);
    expect((await decide(p.id, "approve")).statusCode).toBe(200);
    const asked = await app.inject({
      method: "POST",
      url: "/v1/buyer/requests",
      headers: { ...bearer(buyer), "idempotency-key": randomUUID() },
      payload: {
        productId: p.id,
        phone: "+79280001122",
        termMonths: 6,
        downKind: "none",
        downKop: null,
        comment: null,
      },
    });
    expect(asked.statusCode, asked.body).toBe(200);
    const photoOf = async () =>
      (await call(buyer, "GET", "/v1/buyer/requests"))
        .json()
        .items.find((r: { productId: string | null }) => r.productId === p.id)?.photoUrl;
    expect(await photoOf()).toMatch(/\/v1\/files\//);
    expect((await decide(p.id, "reject", "На фото человек")).statusCode).toBe(200);
    expect(await photoOf()).toBeNull();
  });

  it("очередь — только магазины с включённой витриной", async () => {
    const off = await newStore("Магазин Без Витрины");
    const p = await product(off, "Чайник Bosch");
    const ids = async () =>
      (await call(moderator, "GET", "/v1/admin/moderation"))
        .json()
        .products.map((x: { id: string }) => x.id);
    expect(await ids()).toContain(p.id);
    await t.adminPool.query("update orgs set is_listed = false where id = $1", [off.orgId]);
    expect(await ids()).not.toContain(p.id);
  });
});
