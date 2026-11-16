// Основа каталога в базе (миграция 0004, D-057, D-061, Б-6): кто видит товары,
// автоматический артикул, предел фото, счётчик номеров.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRlsContext } from "../src/db/rls";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";
import { expectPgError } from "./support/pg-error";

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
  await t.adminPool.query(
    "insert into categories (id, slug, name) values (101, 'test-phones', 'Телефоны'), (102, 'old', 'Старое')",
  );
  await t.adminPool.query("update categories set is_active = false where id = 102");
});

afterAll(async () => {
  await t.drop();
});

const asBusiness = (orgId: string, userId: string = ids.ownerA) =>
  ({ userId, orgId, surface: "business" }) as const;
const asClient = { userId: ids.clientUser, orgId: null, surface: "client" } as const;

/** Товар от владельца схемы (без RLS) — для подготовки. */
async function product(
  orgId: string,
  fields: Record<string, string | number | null> = {},
): Promise<string> {
  const id = randomUUID();
  const columns = ["id", "org_id", "title", "price", ...Object.keys(fields)];
  const values = [id, orgId, "Samsung A55", 4_599_000, ...Object.values(fields)];
  await t.adminPool.query(
    `insert into products (${columns.join(", ")}) values (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
    values,
  );
  return id;
}

const visibleIds = async (context: Parameters<typeof withRlsContext>[1]) =>
  (
    await withRlsContext(t.appDb, context, (tx) =>
      tx.execute<{ id: string }>(sql`select id from products`),
    )
  ).rows.map((r) => r.id);

describe("кто видит товары (Б-6)", () => {
  it("магазин видит свои товары, а чужие — нет, даже активные", async () => {
    const mine = await product(ids.orgA);
    const other = await product(ids.orgB, { status: "active" });
    const seen = await visibleIds(asBusiness(ids.orgA));
    expect(seen).toContain(mine);
    expect(seen).not.toContain(other);
  });

  it("покупателю — только витрина проверенного и показанного магазина с активной категорией", async () => {
    await t.adminPool.query("update orgs set is_listed = true where id = $1", [ids.orgA]);
    // С 0072 флаг витрины включён по умолчанию — второй магазин выключаем явно.
    await t.adminPool.query("update orgs set is_listed = false where id = $1", [ids.orgB]);
    const listed = await product(ids.orgA, { listing: "listed", category_id: 101 });
    const off = await product(ids.orgA, { listing: "off", category_id: 101 });
    const pendingListing = await product(ids.orgA, { listing: "pending", category_id: 101 });
    const hidden = await product(ids.orgA, {
      listing: "listed",
      category_id: 101,
      status: "hidden",
    });
    const archived = await product(ids.orgA, { listing: "listed", category_id: 101 });
    await t.adminPool.query("update products set archived_at = now() where id = $1", [archived]);
    const oldCategory = await product(ids.orgA, { listing: "listed", category_id: 102 });
    const noCategory = await product(ids.orgA, { listing: "listed" });
    const notShownOrg = await product(ids.orgB, { listing: "listed", category_id: 101 });

    const seen = await visibleIds(asClient);
    expect(seen).toContain(listed);
    for (const id of [
      off,
      pendingListing,
      hidden,
      archived,
      oldCategory,
      noCategory,
      notShownOrg,
    ]) {
      expect(seen).not.toContain(id);
    }

    // Магазин на проверке или заблокирован — его витрина исчезает сразу.
    for (const status of ["pending", "suspended", "blocked"]) {
      await t.adminPool.query("update orgs set status = $2 where id = $1", [ids.orgA, status]);
      expect(await visibleIds(asClient)).not.toContain(listed);
    }
    await t.adminPool.query(
      "update orgs set status = 'active', showcase_trusted = true where id = $1",
      [ids.orgA],
    );
    expect(await visibleIds(asClient)).toContain(listed);
  });

  it("без контекста — пусто, а не всё", async () => {
    await product(ids.orgA);
    const { rows } = await t.appPool.query("select id from products");
    expect(rows).toEqual([]);
  });
});

describe("артикул", () => {
  it("пустой — «Т-000001», «Т-000002»…; занятый вручную номер пропускается", async () => {
    const org = randomUUID();
    await t.adminPool.query(
      "insert into orgs (id, kind, name, status) values ($1, 'store', 'Счётчик', 'active')",
      [org],
    );
    const first = await product(org);
    const manual = await product(org, { sku: "т-000002" });
    const third = await product(org, { sku: "   " });
    const { rows } = await t.adminPool.query(
      "select id, sku from products where org_id = $1 order by created_at",
      [org],
    );
    const sku = Object.fromEntries(rows.map((r) => [r.id, r.sku]));
    expect(sku[first]).toBe("Т-000001");
    expect(sku[manual]).toBe("т-000002");
    expect(sku[third]).toBe("Т-000003");
  });

  it("уникален в магазине без учёта регистра и пробелов по краям; у разных магазинов — свой", async () => {
    await product(ids.orgA, { sku: "SM-A556" });
    await expectPgError(product(ids.orgA, { sku: " sm-a556 " }), "23505");
    await expect(product(ids.orgB, { sku: "SM-A556" })).resolves.toBeTypeOf("string");
  });

  it("кириллица без учёта регистра: «ТВ-1» и «тв-1» — один артикул", async () => {
    await product(ids.orgA, { sku: "ТВ-1" });
    await expectPgError(product(ids.orgA, { sku: "тв-1" }), "23505");
  });
});

describe("фото и счётчик", () => {
  it("не больше 10 фото у товара", async () => {
    const id = await product(ids.orgA);
    for (let i = 0; i < 10; i++) {
      const file = randomUUID();
      await t.adminPool.query(
        `insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
         values ($1, 'catalog', $3, 'image/webp', 100, 'x', 'private', $2)`,
        [file, ids.orgA, `photo-${file}`],
      );
      await t.adminPool.query(
        "insert into product_photos (product_id, file_id, sort) values ($1, $2, $3)",
        [id, file, i],
      );
    }
    const extra = randomUUID();
    await t.adminPool.query(
      `insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
       values ($1, 'catalog', $3, 'image/webp', 100, 'x', 'private', $2)`,
      [extra, ids.orgA, `photo-${extra}`],
    );
    await expectPgError(
      t.adminPool.query(
        "insert into product_photos (product_id, file_id, sort) values ($1, $2, 10)",
        [id, extra],
      ),
      "RS413",
    );
  });

  it("счётчик номеров: свой видно, менять в обход нельзя, функцию напрямую не вызвать", async () => {
    await product(ids.orgA);
    const own = await withRlsContext(t.appDb, asBusiness(ids.orgA), (tx) =>
      tx.execute<{ org_id: string }>(sql`select org_id from org_counters`),
    );
    expect(own.rows.map((r) => r.org_id)).toEqual([ids.orgA]);
    await expectPgError(
      withRlsContext(t.appDb, asBusiness(ids.orgA), (tx) =>
        tx.execute(sql`update org_counters set value = 0`),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, asBusiness(ids.orgA), (tx) =>
        tx.execute(sql`select public.next_org_number(${ids.orgA}::uuid, 'sku')`),
      ),
      "42501",
    );
  });
});

describe("ревью безопасности 03.11: роль API", () => {
  const asA = asBusiness(ids.orgA);
  const asAdmin = { userId: ids.stranger, orgId: null, surface: "admin" } as const;
  const run = (context: Parameters<typeof withRlsContext>[1], query: ReturnType<typeof sql>) =>
    withRlsContext(t.appDb, context, (tx) => tx.execute(query));

  async function file(orgId: string, visibility = "private"): Promise<string> {
    const id = randomUUID();
    await t.adminPool.query(
      `insert into files (id, bucket, key, mime, size_bytes, sha256, visibility, org_id)
       values ($1, 'catalog', $3, 'image/webp', 100, 'x', $4, $2)`,
      [id, orgId, `photo-${id}`, visibility],
    );
    return id;
  }

  it("магазин сам не выставляет товар на витрину — только просит; показывает админка", async () => {
    const id = await product(ids.orgA);
    await expectPgError(
      run(
        asA,
        sql`insert into products (org_id, title, price, listing) values (${ids.orgA}, 'X', 100, 'listed')`,
      ),
      "42501",
    );
    await expectPgError(
      run(asA, sql`update products set listing = 'listed' where id = ${id}`),
      "42501",
    );
    await expectPgError(
      run(asA, sql`update products set listing_note = 'одобрено' where id = ${id}`),
      "42501",
    );
    await run(asA, sql`update products set listing = 'pending' where id = ${id}`);
    await run(asAdmin, sql`update products set listing = 'listed' where id = ${id}`);
    const listing = async () =>
      (await t.adminPool.query("select listing from products where id = $1", [id])).rows[0].listing;
    expect(await listing()).toBe("listed");
    // Правка названия показанного товара — снова на проверку; цена — нет.
    await run(asA, sql`update products set price = 200 where id = ${id}`);
    expect(await listing()).toBe("listed");
    await run(asA, sql`update products set title = 'Подменённый товар' where id = ${id}`);
    expect(await listing()).toBe("pending");
  });

  it("кто завёл — всегда текущий пользователь; откуда — не меняется; удалить нельзя", async () => {
    const id = randomUUID();
    await run(
      asA,
      sql`insert into products (id, org_id, title, price, created_by, source)
          values (${id}, ${ids.orgA}, 'X', 100, ${ids.ownerB}, 'import')`,
    );
    await run(
      asA,
      sql`update products set created_by = ${ids.ownerB}, source = 'feed' where id = ${id}`,
    );
    const { rows } = await t.adminPool.query(
      "select created_by, source from products where id = $1",
      [id],
    );
    expect(rows).toEqual([{ created_by: ids.ownerA, source: "import" }]);
    await expectPgError(run(asA, sql`delete from products where id = ${id}`), "42501");
  });

  it("чужие файлы не видны, публичным файл магазин не делает, чужой файл не прикрепить", async () => {
    const foreignPublic = await file(ids.orgB, "public");
    const seen = await run(asA, sql`select id from files where id = ${foreignPublic}`);
    expect(seen.rows).toEqual([]);
    const mine = await file(ids.orgA);
    await expectPgError(
      run(asA, sql`update files set visibility = 'public' where id = ${mine}`),
      "42501",
    );
    const foreignPrivate = await file(ids.orgB);
    const id = await product(ids.orgA);
    await expectPgError(
      run(
        asA,
        sql`insert into product_photos (product_id, file_id, sort) values (${id}, ${foreignPrivate}, 0)`,
      ),
      "42501",
    );
    await expectPgError(
      run(
        asA,
        sql`insert into product_photos (product_id, file_id, thumb_file_id, sort) values (${id}, ${mine}, ${foreignPrivate}, 0)`,
      ),
      "42501",
    );
  });

  it("предел 10 фото держится и при переносе фото на другой товар", async () => {
    const full = await product(ids.orgA);
    const other = await product(ids.orgA);
    for (let i = 0; i < 10; i++) {
      await t.adminPool.query(
        "insert into product_photos (product_id, file_id, sort) values ($1, $2, $3)",
        [full, await file(ids.orgA), i],
      );
    }
    await t.adminPool.query(
      "insert into product_photos (product_id, file_id, sort) values ($1, $2, 50)",
      [other, await file(ids.orgA)],
    );
    await expectPgError(
      run(asA, sql`update product_photos set product_id = ${full} where product_id = ${other}`),
      "RS413",
    );
  });

  it("артикул после 999 999 не обрезается; неразрывные пробелы и табуляция не плодят дубли", async () => {
    const org = randomUUID();
    await t.adminPool.query(
      "insert into orgs (id, kind, name, status) values ($1, 'store', 'Миллион', 'active')",
      [org],
    );
    await t.adminPool.query(
      "insert into org_counters (org_id, name, value) values ($1, 'sku', 999999)",
      [org],
    );
    const id = await product(org);
    const { rows } = await t.adminPool.query("select sku from products where id = $1", [id]);
    expect(rows[0].sku).toBe("Т-1000000");

    const nbsp = await product(ids.orgA, { sku: "B77 " });
    expect(
      (await t.adminPool.query("select sku from products where id = $1", [nbsp])).rows[0].sku,
    ).toBe("B77");
    await expectPgError(product(ids.orgA, { sku: "b77\t" }), "23505");
  });

  it("файл по подписанной ссылке: функция отдаёт только неудалённое", async () => {
    const id = await file(ids.orgA);
    const ctx = { userId: null, orgId: null, surface: "system" } as const;
    const found = await run(ctx, sql`select * from public.file_for_download(${id})`);
    expect(found.rows).toEqual([{ bucket: "catalog", key: `photo-${id}`, mime: "image/webp" }]);
    await t.adminPool.query("update files set deleted_at = now() where id = $1", [id]);
    expect((await run(ctx, sql`select * from public.file_for_download(${id})`)).rows).toEqual([]);
  });
});
