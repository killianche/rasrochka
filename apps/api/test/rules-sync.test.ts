// Правила в базе = модуль packages/rules (D-073): runMigrations записал
// sqlRules() в app_rules(), списки ролей и статусов в схеме совпадают с
// модулем, а смена строки правила меняет поведение функций базы.
import {
  ORG_ROLES,
  ORG_STATUSES,
  PLATFORM_ROLES,
  REGISTRATION,
  STATUS_LOOK,
  sqlRules,
} from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { bearer, type CapturedCodes, login, startApp } from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** Как будто в модуле поменяли одну строку и выкатили (runMigrations). */
type Mutable = {
  registration: {
    -readonly [K in keyof typeof REGISTRATION]: (typeof REGISTRATION)[K] extends boolean
      ? boolean
      : number;
  };
};
async function withRules(change: (r: Mutable) => void, run: () => Promise<void>) {
  const rules = structuredClone(sqlRules()) as unknown as Mutable;
  change(rules);
  const set = (json: unknown) =>
    t.adminPool.query(
      `create or replace function public.app_rules() returns jsonb language sql stable
       set search_path = pg_catalog, pg_temp as $r$ select '${JSON.stringify(json)}'::jsonb $r$`,
    );
  await set(rules);
  try {
    await run();
  } finally {
    await set(sqlRules());
  }
}

/** Значения check (… in ('a','b')) из схемы. */
async function checkValues(table: string, column: string): Promise<string[]> {
  const { rows } = await t.adminPool.query<{ def: string }>(
    `select pg_get_constraintdef(c.oid) as def from pg_constraint c
      where c.conrelid = $1::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like $2`,
    [table, `%${column}%`],
  );
  return [...(rows[0]?.def ?? "").matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1] as string).sort();
}

describe("правила в базе", () => {
  it("app_rules() — ровно sqlRules() из модуля", async () => {
    const { rows } = await t.adminPool.query<{ r: unknown }>("select public.app_rules() as r");
    expect(rows[0]?.r).toEqual(sqlRules());
  });

  it("роли и статусы в схеме — те же, что в модуле", async () => {
    expect(await checkValues("org_members", "role")).toEqual([...ORG_ROLES].sort());
    expect(await checkValues("users", "platform_role")).toEqual([...PLATFORM_ROLES].sort());
    expect(await checkValues("orgs", "status")).toEqual([...ORG_STATUSES].sort());
  });

  it("каждый статус из базы — с пилюлей: таблица STATUS_LOOK покрывает check-списки схемы", async () => {
    // Цикл 12: новый статус в миграции без строки в STATUS_LOOK (тон, иконка) и
    // подписи t.status — падение здесь, а не серая пустая пилюля на экране.
    const keys = (o: object) => Object.keys(o).sort();
    // Ровно ограничение «<таблица>_status_check»: у договора есть и delinquency_status.
    const statuses = async (table: string) => {
      const { rows } = await t.adminPool.query<{ def: string }>(
        `select pg_get_constraintdef(oid) as def from pg_constraint
          where conrelid = $1::regclass and contype = 'c' and conname = $2`,
        [table, `${table}_status_check`],
      );
      expect(rows).toHaveLength(1);
      return [...(rows[0]?.def ?? "").matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort();
    };
    expect(await statuses("contracts")).toEqual(keys(STATUS_LOOK.contract));
    expect(await statuses("installments")).toEqual(keys(STATUS_LOOK.installment));
    expect(await statuses("payments")).toEqual(keys(STATUS_LOOK.payment));
    expect(await statuses("orgs")).toEqual(keys(STATUS_LOOK.org));
  });
});

describe("одна строка в модуле меняет поведение базы", () => {
  const register = (token: string, inn?: string) =>
    app.inject({
      method: "POST",
      url: "/v1/orgs",
      headers: bearer(token),
      payload: { kind: "store", name: "Тест Магас", ...(inn ? { inn } : {}) },
    });

  it("лимит заявок на проверке", async () => {
    const owner = await login(app, codes);
    await withRules(
      (r) => {
        r.registration.maxPendingPerUser = 1;
      },
      async () => {
        expect((await register(owner.accessToken)).statusCode).toBe(201);
        const second = await register(owner.accessToken);
        expect(second.statusCode).toBe(409);
        expect(second.json().error.message).toContain("на проверке");
      },
    );
    expect(REGISTRATION.maxPendingPerUser).toBeGreaterThan(1);
    expect((await register(owner.accessToken)).statusCode).toBe(201);
  });

  it("владелец заблокированного магазина и ИНН заблокированного магазина", async () => {
    const owner = await login(app, codes);
    const first = await register(owner.accessToken, "0601000001");
    await t.adminPool.query(`update orgs set status = 'blocked' where id = $1`, [
      first.json().org.id,
    ]);
    // Сейчас (REGISTRATION) можно — оставлено как есть до ответа владельца.
    expect((await register(owner.accessToken)).statusCode).toBe(201);
    await withRules(
      (r) => {
        r.registration.blockedOwnerMayApply = false;
      },
      async () => {
        const res = await register(owner.accessToken);
        expect(res.json().error.code).toBe("org.apply_blocked_owner");
      },
    );
    const other = await login(app, codes);
    await withRules(
      (r) => {
        r.registration.blockedInnMayApply = false;
      },
      async () => {
        const res = await register(other.accessToken, "0601000001");
        expect(res.json().error.code).toBe("org.apply_blocked_inn");
      },
    );
  });

  it("отклонённые заявки в лимите", async () => {
    const owner = await login(app, codes);
    const a = await register(owner.accessToken);
    await t.adminPool.query(`update orgs set status = 'rejected' where id = $1`, [a.json().org.id]);
    await withRules(
      (r) => {
        r.registration.maxPendingPerUser = 1;
        r.registration.countRejectedInLimit = true;
      },
      async () => {
        expect((await register(owner.accessToken)).statusCode).toBe(409);
      },
    );
  });

  it("забытый ключ правила — ошибка базы, а не тихое «можно»", async () => {
    await expect(t.adminPool.query("select public.app_rule_int('нет.такого')")).rejects.toThrow(
      /нет правила/,
    );
  });
});
