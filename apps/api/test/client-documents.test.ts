// Фото документов клиента (E1.3б, D-049): загрузка без метаданных и с
// шифрованием, размытое превью, полный просмотр — с водяным знаком, записью в
// аудит и дневным лимитом, предел снимков на клиента, права ролей, изоляция
// магазинов, удаление стирает байты.
import { CLIENTS } from "@rasrochka/rules";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { documentContext } from "../src/clients/documents";
import { SecretBox } from "../src/crypto/secret-box";
import { sniffImage } from "../src/files/signed-url";
import {
  bearer,
  type CapturedCodes,
  login,
  type MemoryStorage,
  ownerWithStore,
  randomPhone,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

const DATA_KEY = Buffer.alloc(32, 3);
const KEYS = {
  DATA_ENCRYPTION_KEY: DATA_KEY.toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};
const box = new SecretBox(DATA_KEY);

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let storage: MemoryStorage;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes, storage } = await startApp(t, { env: KEYS }));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** Синтетический «документ»: серая карточка 1200×800, в JPEG — EXIF с «моделью камеры». */
async function documentJpeg(): Promise<string> {
  const bytes = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 200, g: 200, b: 190 } },
  })
    .jpeg()
    .withExif({ IFD0: { Model: "SyntheticCam", Copyright: "секрет" } })
    .toBuffer();
  return bytes.toString("base64");
}

async function store(status: "active" | "pending" = "active") {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(`update orgs set status = $2 where id = $1`, [owner.orgId, status]);
  return owner;
}

async function member(orgId: string, role: "manager" | "cashier" | "viewer") {
  const s = await login(app, codes);
  await t.adminPool.query(
    `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
    [orgId, s.userId, role],
  );
  return switchOrg(app, s, orgId);
}

async function client(token: string): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/v1/org/clients",
    headers: bearer(token),
    payload: {
      lastName: "Образцова",
      firstName: "Мадина",
      phone: randomPhone().replace("+7928", "+7938"),
    },
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().client.id;
}

const docs = (token: string, person: string) =>
  app.inject({ method: "GET", url: `/v1/org/clients/${person}/documents`, headers: bearer(token) });
const upload = async (token: string, person: string, image?: string) =>
  app.inject({
    method: "POST",
    url: `/v1/org/clients/${person}/documents`,
    headers: bearer(token),
    payload: { image: image ?? (await documentJpeg()) },
  });
const view = (token: string, person: string, doc: string) =>
  app.inject({
    method: "POST",
    url: `/v1/org/clients/${person}/documents/${doc}/view`,
    headers: bearer(token),
  });
const remove = (token: string, person: string, doc: string) =>
  app.inject({
    method: "DELETE",
    url: `/v1/org/clients/${person}/documents/${doc}`,
    headers: bearer(token),
  });

async function storedFiles(doc: string) {
  const { rows } = await t.adminPool.query<{
    person_id: string;
    file_id: string;
    file_key: string;
    preview_id: string;
    preview_key: string;
  }>(
    `select d.person_id, f.id as file_id, f.key as file_key, p.id as preview_id, p.key as preview_key
       from client_documents d join files f on f.id = d.file_id join files p on p.id = d.preview_file_id
      where d.id = $1`,
    [doc],
  );
  const row = rows[0];
  if (row === undefined) throw new Error("нет снимка");
  return row;
}

describe("фото документов покупателя", () => {
  it("загрузка: зашифровано, без EXIF, превью размыто и мало; список — только превью", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    expect((await docs(owner.orgToken, person)).json()).toEqual({ items: [] });

    const res = await upload(owner.orgToken, person);
    expect(res.statusCode, res.body).toBe(201);
    const items = res.json().items;
    expect(items).toHaveLength(1);
    expect(items[0].preview).toMatch(/^data:image\/webp;base64,/);

    const f = await storedFiles(items[0].id);
    expect(f.file_key).toBe(`client-docs/${owner.orgId}/${f.file_id}`);
    const sealedFull = storage.files.get(f.file_key);
    const sealedPreview = storage.files.get(f.preview_key);
    if (sealedFull === undefined || sealedPreview === undefined) throw new Error("нет байтов");
    // В хранилище — шифртекст, не картинка; чужой контекст не расшифрует.
    expect(sniffImage(sealedFull)).toBeNull();
    expect(() => box.open(sealedFull, documentContext(person, f.preview_id))).toThrow();
    const full = box.open(sealedFull, documentContext(person, f.file_id));
    const meta = await sharp(full).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(full.includes(Buffer.from("SyntheticCam"))).toBe(false);
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(
      CLIENTS.documentMaxSide,
    );
    const preview = await sharp(
      box.open(sealedPreview, documentContext(person, f.preview_id)),
    ).metadata();
    expect(Math.max(preview.width ?? 0, preview.height ?? 0)).toBeLessThanOrEqual(160);

    const list = await docs(owner.orgToken, person);
    expect(list.statusCode).toBe(200);
    expect(list.json().items.map((i: { id: string }) => i.id)).toEqual([items[0].id]);
    const { rows } = await t.adminPool.query(
      `select action from audit_log where actor_org_id = $1 and action like 'client.document%'`,
      [owner.orgId],
    );
    expect(rows).toEqual([{ action: "client.document_add" }]);
  });

  it("не картинка — 400; предел снимков у покупателя — 409", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    const bad = await upload(owner.orgToken, person, Buffer.from("<html>").toString("base64"));
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe("client.document_not_image");
    const image = await documentJpeg();
    for (let i = 0; i < CLIENTS.documentPhotosPerClient; i++) {
      expect((await upload(owner.orgToken, person, image)).statusCode).toBe(201);
    }
    const over = await upload(owner.orgToken, person, image);
    expect(over.statusCode).toBe(409);
    expect(over.json().error.code).toBe("client.document_limit");
  });

  it("просмотр: водяной знак, без кэша и скачивания, запись в аудит; лимит — 429", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    const doc = (await upload(owner.orgToken, person)).json().items[0].id;
    const f = await storedFiles(doc);
    const sealed = storage.files.get(f.file_key);
    if (sealed === undefined) throw new Error("нет байтов");
    const plain = box.open(sealed, documentContext(person, f.file_id));

    const res = await view(owner.orgToken, person, doc);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(res.headers["content-disposition"]).toBe("inline");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain("sandbox");
    const shown = res.rawPayload;
    const [a, b] = await Promise.all([sharp(shown).metadata(), sharp(plain).metadata()]);
    expect([a.format, a.width, a.height]).toEqual(["webp", b.width, b.height]);
    // Знак лёг на снимок: пиксели отличаются от сохранённого полного.
    const [pa, pb] = await Promise.all([
      sharp(shown).raw().toBuffer(),
      sharp(plain).raw().toBuffer(),
    ]);
    let changed = 0;
    for (let i = 0; i < pa.length; i++) if (Math.abs((pa[i] ?? 0) - (pb[i] ?? 0)) > 20) changed++;
    expect(changed / pa.length).toBeGreaterThan(0.01);

    const { rows } = await t.adminPool.query(
      `select action, entity_id, meta from audit_log where actor_org_id = $1 and action = 'client.document_view'`,
      [owner.orgId],
    );
    expect(rows).toEqual([
      { action: "client.document_view", entity_id: person, meta: { document: doc } },
    ]);

    // Лимит сотрудника на сутки: добиваем журнал до предела.
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity, entity_id)
       select $1, $2, 'client.document_view', 'person', $3 from generate_series(2, $4)`,
      [owner.userId, owner.orgId, person, CLIENTS.documentViewsPerUserDay],
    );
    const limited = await view(owner.orgToken, person, doc);
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe("client.document_view_limit");
  });

  it("роли: продавец — всё; кассир и наблюдатель — ничего", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    const doc = (await upload(owner.orgToken, person)).json().items[0].id;
    const manager = await member(owner.orgId, "manager");
    expect((await docs(manager, person)).statusCode).toBe(200);
    expect((await view(manager, person, doc)).statusCode).toBe(200);
    for (const role of ["cashier", "viewer"] as const) {
      const token = await member(owner.orgId, role);
      expect((await docs(token, person)).statusCode, role).toBe(403);
      expect((await upload(token, person)).statusCode, role).toBe(403);
      expect((await view(token, person, doc)).statusCode, role).toBe(403);
      expect((await remove(token, person, doc)).statusCode, role).toBe(403);
    }
  });

  it("магазин на проверке видит превью, но не открывает снимок", async () => {
    const owner = await store("pending");
    const person = await client(owner.orgToken);
    const doc = (await upload(owner.orgToken, person)).json().items[0].id;
    expect((await docs(owner.orgToken, person)).json().items).toHaveLength(1);
    expect((await view(owner.orgToken, person, doc)).statusCode).toBe(403);
  });

  it("другой магазин не видит, не открывает и не убирает чужие снимки; роль API таблицу не читает", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    const doc = (await upload(owner.orgToken, person)).json().items[0].id;
    const other = await store();
    expect((await docs(other.orgToken, person)).statusCode).toBe(404);
    expect((await view(other.orgToken, person, doc)).statusCode).toBe(404);
    expect((await remove(other.orgToken, person, doc)).statusCode).toBe(404);
    expect((await upload(other.orgToken, person)).statusCode).toBe(404);
    await expect(t.appPool.query(`select count(*) from client_documents`)).rejects.toMatchObject({
      code: "42501",
    });
    const { rows } = await t.adminPool.query(
      `select count(*)::int as n from audit_log where actor_org_id = $1 and action like 'client.document%'`,
      [other.orgId],
    );
    expect(rows[0].n).toBe(0);
  });

  it("убрать: снимка нет в списке, байты стёрты, просмотр — 404, запись в аудит", async () => {
    const owner = await store();
    const person = await client(owner.orgToken);
    const doc = (await upload(owner.orgToken, person)).json().items[0].id;
    const f = await storedFiles(doc);
    const res = await remove(owner.orgToken, person, doc);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ items: [] });
    expect(storage.files.has(f.file_key)).toBe(false);
    expect(storage.files.has(f.preview_key)).toBe(false);
    expect((await view(owner.orgToken, person, doc)).statusCode).toBe(404);
    expect((await remove(owner.orgToken, person, doc)).statusCode).toBe(404);
    const { rows } = await t.adminPool.query(
      `select count(*)::int as n from files where id in ($1, $2) and deleted_at is not null`,
      [f.file_id, f.preview_id],
    );
    expect(rows[0].n).toBe(2);
    const audit = await t.adminPool.query(
      `select action from audit_log where actor_org_id = $1 and action = 'client.document_delete'`,
      [owner.orgId],
    );
    expect(audit.rows).toHaveLength(1);
  });
});
