// pnpm db:migrate — миграции владельцем схемы (MIGRATION_DATABASE_URL) и
// пароль роли API из DATABASE_URL. Локально переменные берутся из корневого .env.
import { pino } from "pino";
import { loadMigrationConfig } from "../config";
import { MIGRATIONS_DIR, runMigrations } from "./migrate";

const log = pino({ name: "db:migrate" });

try {
  const config = loadMigrationConfig();
  await runMigrations(config);
  log.info({ dir: MIGRATIONS_DIR }, "миграции применены, вход роли app_api включён");
} catch (error) {
  log.fatal({ err: error }, "миграции не применены");
  process.exitCode = 1;
}
