-- =============================================================================
-- Миграция 0009 «photo_links_in_drizzle»: только снимок схемы Drizzle.
--
-- photo_links, tariff_products и tariffs.applies_to созданы в 0008; API
-- использует их через Drizzle (apps/api/src/db/schema.ts). drizzle-kit записал
-- их в снимок meta/0009_snapshot.json (и описание import_photos.id как bigint с
-- последовательностью — в базе так и есть с 0006). Сама база не меняется:
-- совпадение столбцов проверяет apps/api/test/drizzle-schema.test.ts.
-- =============================================================================
select 1;
