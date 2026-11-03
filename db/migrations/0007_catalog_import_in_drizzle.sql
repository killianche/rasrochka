-- =============================================================================
-- Миграция 0007 «catalog_import_in_drizzle»: только снимок схемы Drizzle.
--
-- Таблицы imports (0000_init, дополнена в 0006), import_rows и import_photos
-- (0006) и столбец files.source_url (0006) API использует через Drizzle
-- (apps/api/src/db/schema.ts); drizzle-kit записал их в снимок
-- meta/0007_snapshot.json, сгенерировав CREATE TABLE. Сама база не меняется:
-- совпадение столбцов проверяет apps/api/test/drizzle-schema.test.ts.
-- =============================================================================
select 1;
