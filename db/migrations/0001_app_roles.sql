-- =============================================================================
-- Миграция 0001 «app_roles»: роли приложения (docs/11-data-model.md §4,
-- как в docs/spec/verify-schema.test.sql).
--   app_api    — API: без BYPASSRLS и не владелец таблиц, поэтому RLS действует
--                на каждый запрос; забытый контекст даёт пусто, а не всё.
--   app_system — фоновые задачи (pg-boss): с BYPASSRLS; вход включат вместе с воркерами.
-- Роли создаются без права входа. Пароль app_api ставит `pnpm db:migrate` из
-- DATABASE_URL окружения — в SQL-файлах паролей нет.
-- Миграции выполняет владелец схемы (суперпользователь в разработке и тестах).
-- =============================================================================
do $$
begin
  if not exists (select from pg_roles where rolname = 'app_api') then
    create role app_api nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'app_system') then
    create role app_system nologin;
  end if;
end $$;
--> statement-breakpoint
-- Роль могла существовать раньше (общий кластер) — обход RLS снимаем явно.
alter role app_api nosuperuser nobypassrls nocreatedb nocreaterole;
--> statement-breakpoint
alter role app_system nosuperuser bypassrls;
--> statement-breakpoint
grant usage on schema public to app_api, app_system;
--> statement-breakpoint
grant select, insert, update, delete on all tables in schema public to app_api, app_system;
--> statement-breakpoint
grant usage, select on all sequences in schema public to app_api, app_system;
--> statement-breakpoint
-- Будущие таблицы app_api сам собой НЕ получает: миграция, создающая таблицу, выдаёт
-- права явно и вместе с политиками RLS (страж — apps/api/test/rls-coverage.test.ts).
-- app_system (фоновые задачи, BYPASSRLS) получает права на новые таблицы сразу.
alter default privileges in schema public
  grant select, insert, update, delete on tables to app_system;
--> statement-breakpoint
alter default privileges in schema public
  grant usage, select on sequences to app_system;
--> statement-breakpoint
-- Платёж не удаляется — только сторно с причиной (docs/11 §2). Защита и в базе.
revoke delete on payments from app_api, app_system;
