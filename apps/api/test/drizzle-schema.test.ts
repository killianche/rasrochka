// Схема Drizzle (src/db/schema.ts) описывает те же столбцы, что создала
// миграция из docs/spec/schema.sql; деньги проходят через неё без потерь.
import { eq } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";
import { expectPgError } from "./support/pg-error";

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
});

afterAll(async () => {
  await t.drop();
});

const tables: PgTable[] = [
  schema.users,
  schema.sessions,
  schema.adminTotpAttempts,
  schema.devices,
  schema.otpCodes,
  schema.persons,
  schema.personPhones,
  schema.orgs,
  schema.orgMembers,
  schema.tariffs,
  schema.files,
  schema.products,
  schema.productPhotos,
  schema.imports,
  schema.importRows,
  schema.importPhotos,
  schema.photoLinks,
  schema.tariffProducts,
  schema.contracts,
  schema.installments,
  schema.payments,
];

interface DbColumn {
  name: string;
  type: string;
  notNull: boolean;
  hasDefault: boolean;
}

async function dbColumns(table: string): Promise<DbColumn[]> {
  const { rows } = await t.adminPool.query<DbColumn>(
    `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type,
            a.attnotnull as "notNull", a.atthasdef as "hasDefault"
       from pg_attribute a
      where a.attrelid = ('public.' || $1)::regclass and a.attnum > 0 and not a.attisdropped
      order by a.attnum`,
    [table],
  );
  return rows;
}

/** Значения из CHECK (col = ANY (ARRAY['a'::text, …])) — так база хранит `col in (…)`. */
async function checkValues(table: string, column: string): Promise<string[] | undefined> {
  const { rows } = await t.adminPool.query<{ def: string }>(
    `select pg_get_constraintdef(oid) as def from pg_constraint
      where conrelid = ('public.' || $1)::regclass and contype = 'c'`,
    [table],
  );
  const pattern = new RegExp(`\\(${column} = ANY \\(ARRAY\\[([^\\]]+)\\]\\)\\)`);
  for (const { def } of rows) {
    const match = pattern.exec(def);
    if (match?.[1]) return [...match[1].matchAll(/'([^']+)'::text/g)].map((m) => m[1] as string);
  }
  return undefined;
}

describe("схема Drizzle совпадает с базой", () => {
  it("описаны все 21 таблица, с которыми работает API", () => {
    expect(tables.map((table) => getTableConfig(table).name).sort()).toEqual([
      "admin_totp_attempts",
      "contracts",
      "devices",
      "files",
      "import_photos",
      "import_rows",
      "imports",
      "installments",
      "org_members",
      "orgs",
      "otp_codes",
      "payments",
      "person_phones",
      "persons",
      "photo_links",
      "product_photos",
      "products",
      "sessions",
      "tariff_products",
      "tariffs",
      "users",
    ]);
  });

  it.each(tables.map((table) => [getTableConfig(table).name, table] as const))(
    "%s: те же столбцы, типы, NOT NULL и умолчания",
    async (name, table) => {
      const fromDrizzle = getTableConfig(table)
        .columns.map((c) => ({
          name: c.name,
          type: c.getSQLType(),
          notNull: c.notNull,
          // Вычисляемый столбец (generated always as) база считает «со значением
          // по умолчанию» (atthasdef), Drizzle — отдельным признаком generated.
          hasDefault: c.hasDefault || c.generated !== undefined,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const fromDb = (await dbColumns(name)).sort((a, b) => a.name.localeCompare(b.name));
      expect(fromDrizzle).toEqual(fromDb);
    },
  );

  it.each(tables.map((table) => [getTableConfig(table).name, table] as const))(
    "%s: списки значений текстовых полей совпадают с CHECK в базе",
    async (name, table) => {
      for (const column of getTableConfig(table).columns) {
        if (!column.enumValues?.length) continue;
        const values = await checkValues(name, column.name);
        expect(values, `${name}.${column.name}`).toBeDefined();
        expect([...column.enumValues].sort(), `${name}.${column.name}`).toEqual(values?.sort());
      }
    },
  );

  it("все bigint-столбцы (деньги) читаются как bigint, а не как number", () => {
    const lossy = tables.flatMap((table) =>
      getTableConfig(table)
        .columns.filter((c) => c.getSQLType() === "bigint" && c.columnType !== "PgBigInt64")
        .map((c) => `${getTableConfig(table).name}.${c.name}`),
    );
    expect(lossy).toEqual([]);
  });
});

describe("деньги на границе с базой", () => {
  it("копейки читаются как bigint без потери точности (больше 2^53)", async () => {
    // 2^53 + 1 не представимо в number: при чтении через parseInt/Number станет …992.
    const huge = 9007199254740993n;
    // Подписанный график не меняется (0015) — проверяем на черновике.
    const draft = "40000000-0000-0000-0000-0000000000dd";
    await t.adminPool.query(
      `insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, cash_price,
         down_payment, financed_amount, markup_amount, total_price, installments_total, term_months,
         payment_day, first_due_date, remaining_total)
       select $1, org_id, 'А-999999', person_id, created_by, '{}', cash_price, down_payment,
         financed_amount, markup_amount, total_price, installments_total, term_months, payment_day,
         first_due_date, remaining_total from contracts where id = $2;
       insert into installments (contract_id, seq, due_date, amount) values ($1, 1, '2026-12-05', $3)`
        .replace("$1", `'${draft}'`)
        .replace("$1", `'${draft}'`)
        .replace("$2", `'${ids.contractA}'`)
        .replace("$3", huge.toString()),
    );
    try {
      const [row] = await t.adminDb
        .select({ amount: schema.installments.amount })
        .from(schema.installments)
        .where(eq(schema.installments.contractId, draft))
        .limit(1);
      expect(row?.amount).toBe(huge);
    } finally {
      await t.adminPool.query(
        `delete from installments where contract_id = '${draft}'; delete from contracts where id = '${draft}'`,
      );
    }
  });

  it("сумма договора из примера 2 читается точными копейками", async () => {
    const [row] = await t.adminDb
      .select({ total: schema.contracts.totalPrice, remaining: schema.contracts.remainingTotal })
      .from(schema.contracts)
      .where(eq(schema.contracts.id, ids.contractA));
    expect(row).toEqual({ total: 5246800n, remaining: 4246800n });
  });

  it.each([
    ["нулевой", 0n],
    ["отрицательный", -100n],
  ])("%s платёж отклоняется базой", async (_name, amount) => {
    await expectPgError(
      t.adminDb.insert(schema.payments).values({
        orgId: ids.orgA,
        contractId: ids.contractA,
        amount,
        paidOn: "2026-12-05",
        method: "cash",
        source: "merchant",
        status: "confirmed",
        idempotencyKey: crypto.randomUUID(),
      }),
      "23514",
    );
  });
});
