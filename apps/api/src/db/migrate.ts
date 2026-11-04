// Применение миграций db/migrations и включение входа для роли API.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { BUSINESS_TIME, sqlRules } from "@rasrochka/rules";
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
    // Правила — и до миграций (если функция уже есть): пока идут миграции,
    // база работает по свежим правилам, а не по пустым (окна «всё закрыто» нет).
    const { rows } = await client.query<{ exists: boolean }>(
      "select to_regprocedure('public.app_rules()') is not null as exists",
    );
    if (rows[0]?.exists) await writeRules(client);
    await migrate(drizzle({ client }), {
      migrationsFolder: options.migrationsFolder ?? MIGRATIONS_DIR,
    });
    await writeRules(client);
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
 * Правила из packages/rules — в функцию public.app_rules() (миграция 0013):
 * роли, статусы магазина и лимиты, которые проверяет база. Каждый запуск
 * перезаписывает тело, поэтому смена правила в модуле доходит до базы с
 * ближайшим db:migrate (выкладка демо и прода делает его всегда).
 */
export async function writeRules(client: pg.Client): Promise<void> {
  const json = client.escapeLiteral(JSON.stringify(sqlRules()));
  await client.query(
    `create or replace function public.app_rules() returns jsonb
     language sql stable set search_path = pg_catalog, pg_temp
     as $rules$ select ${json}::jsonb $rules$`,
  );
  // Бизнес-пояс (BUSINESS_TIME, 0022) — константой: функции дня зовут её на
  // каждой строке, разбирать JSON правил на каждой строке незачем.
  const { rows } = await client.query<{ exists: boolean }>(
    "select to_regprocedure('public.app_business_tz()') is not null as exists",
  );
  if (rows[0]?.exists) {
    const zone = client.escapeLiteral(BUSINESS_TIME.timeZone);
    await client.query(
      `create or replace function public.app_business_tz() returns text
       language sql stable set search_path = pg_catalog, pg_temp
       as $tz$ select ${zone}::text $tz$`,
    );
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
