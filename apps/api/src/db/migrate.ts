// Применение миграций db/migrations и включение входа для роли API.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { APP_DB_ROLE } from "../config";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../../../db/migrations", import.meta.url));

export interface MigrateOptions {
  /** Подключение владельцем схемы: он создаёт таблицы и роли. */
  migrationUrl: string;
  /** Пароль роли app_api — из DATABASE_URL окружения, в SQL его нет. */
  appRolePassword: string;
  migrationsFolder?: string;
}

/**
 * Применяет новые миграции (все в одной транзакции — drizzle-orm migrator) и
 * задаёт пароль роли API. Повторный запуск безопасен: применённые миграции
 * пропускаются, пароль просто перезаписывается.
 */
export async function runMigrations(options: MigrateOptions): Promise<void> {
  const client = new pg.Client({ connectionString: options.migrationUrl });
  await client.connect();
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: options.migrationsFolder ?? MIGRATIONS_DIR,
    });
    // В базу уходит готовый SCRAM-хэш: открытого пароля нет ни в SQL, ни в логе
    // PostgreSQL. ALTER ROLE не принимает параметры — хэш экранируется литералом.
    const verifier = scramSha256Verifier(options.appRolePassword);
    await client.query(
      `alter role ${APP_DB_ROLE} with login password ${client.escapeLiteral(verifier)}`,
    );
  } finally {
    await client.end();
  }
}

/**
 * SCRAM-SHA-256 в формате pg_authid (RFC 5802/7677, как считает PostgreSQL):
 * SCRAM-SHA-256$<итерации>:<соль>$<StoredKey>:<ServerKey>. Пароль — печатный ASCII
 * (проверяет loadMigrationConfig): для него SASLprep ничего не меняет, и хэш
 * совпадает с тем, что сервер проверит при входе.
 */
export function scramSha256Verifier(
  password: string,
  options: { salt?: Buffer; iterations?: number } = {},
): string {
  const salt = options.salt ?? randomBytes(16);
  const iterations = options.iterations ?? 4096;
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  const b64 = (b: Buffer) => b.toString("base64");
  return `SCRAM-SHA-256$${iterations}:${b64(salt)}$${b64(storedKey)}:${b64(serverKey)}`;
}
