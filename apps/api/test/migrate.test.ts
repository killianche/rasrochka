// Пароль роли API уходит в базу SCRAM-хэшем, посчитанным в Node: открытого
// пароля нет ни в SQL, ни в логе PostgreSQL (log_statement=all).
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { scramSha256Verifier } from "../src/db/migrate";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});

afterAll(async () => {
  await t.adminPool.query("drop role if exists zz_scram_oracle");
  await t.adminPool.query("drop role if exists zz_scram_login");
  await t.drop();
});

describe("scramSha256Verifier", () => {
  it("совпадает с хэшем, который PostgreSQL считает сам (та же соль и итерации)", async () => {
    const client = await t.adminPool.connect();
    try {
      await client.query("set password_encryption = 'scram-sha-256'");
      await client.query("create role zz_scram_oracle password 'synthetic-Pass-123'");
      const { rows } = await client.query<{ rolpassword: string }>(
        "select rolpassword from pg_authid where rolname = 'zz_scram_oracle'",
      );
      const stored = rows[0]?.rolpassword ?? "";
      const match = /^SCRAM-SHA-256\$(\d+):([^$]+)\$/.exec(stored);
      expect(match).not.toBeNull();
      const verifier = scramSha256Verifier("synthetic-Pass-123", {
        iterations: Number(match?.[1]),
        salt: Buffer.from(match?.[2] ?? "", "base64"),
      });
      expect(verifier).toBe(stored);
    } finally {
      client.release();
    }
  });

  it("с таким хэшем роль входит по паролю, а самого пароля в хэше нет", async () => {
    const verifier = scramSha256Verifier("synthetic-Login-456");
    expect(verifier).not.toContain("synthetic-Login-456");
    await t.adminPool.query(`create role zz_scram_login login password '${verifier}'`);
    const { host, port } = inject("postgres");
    const client = new pg.Client({
      host,
      port,
      user: "zz_scram_login",
      password: "synthetic-Login-456",
      database: t.name,
    });
    await client.connect();
    try {
      expect((await client.query("select 1 as ok")).rows).toEqual([{ ok: 1 }]);
    } finally {
      await client.end();
    }
  });

  it("каждый раз новая соль", () => {
    expect(scramSha256Verifier("synthetic-pass")).not.toBe(scramSha256Verifier("synthetic-pass"));
  });
});
