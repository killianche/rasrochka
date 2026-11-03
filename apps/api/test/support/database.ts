// Свежая база для тестового файла — копия шаблона с применёнными миграциями.
import { randomBytes } from "node:crypto";
import pg from "pg";
import { inject } from "vitest";
import { createDb, type Db } from "../../src/db/client";
import { createPool } from "../../src/db/pool";
import { testDbUrl } from "./postgres";

export interface TestDatabase {
  name: string;
  /** Владелец схемы: RLS на него не действует. Только для подготовки данных. */
  adminPool: pg.Pool;
  adminDb: Db;
  /** Роль API (app_api), как в проде. */
  appUrl: string;
  appPool: pg.Pool;
  appDb: Db;
  drop(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const postgres = inject("postgres");
  const name = `t_${randomBytes(6).toString("hex")}`;
  const server = new pg.Client({ connectionString: testDbUrl(postgres, "super", "postgres") });
  await server.connect();
  try {
    await server.query(`create database ${name} template ${postgres.template}`);
    // Права уровня базы шаблон не копирует — повторяем то, что делает миграция 0000.
    await server.query(`revoke temporary on database ${name} from public`);
  } finally {
    await server.end();
  }
  const adminPool = new pg.Pool({ connectionString: testDbUrl(postgres, "super", name), max: 2 });
  const appUrl = testDbUrl(postgres, "app", name);
  const appPool = createPool(appUrl);
  return {
    name,
    adminPool,
    adminDb: createDb(adminPool),
    appUrl,
    appPool,
    appDb: createDb(appPool),
    async drop() {
      await Promise.all([adminPool.end(), appPool.end()]);
      const s = new pg.Client({ connectionString: testDbUrl(postgres, "super", "postgres") });
      await s.connect();
      try {
        await s.query(`drop database if exists ${name} with (force)`);
      } finally {
        await s.end();
      }
    },
  };
}

/**
 * Выполнить шаги на отдельном соединении владельца и откатить всё в конце:
 * тесты инвариантов не зависят друг от друга и от порядка.
 */
export async function inRolledBackTx(
  pool: pg.Pool,
  fn: (client: pg.PoolClient) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await fn(client);
  } finally {
    await client.query("rollback").catch(() => undefined);
    client.release();
  }
}
