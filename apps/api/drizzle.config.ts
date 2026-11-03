// drizzle-kit: только генерация миграций (pnpm db:generate), в базу он не ходит.
// Применяет миграции наш скрипт pnpm db:migrate (src/db/migrate-cli.ts):
// после миграций он ещё задаёт пароль роли app_api из окружения.
// `drizzle-kit push` не используем: схема Drizzle описывает не все таблицы и
// не знает про RLS, триггеры и CHECK — push снёс бы их.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "../../db/migrations",
});
