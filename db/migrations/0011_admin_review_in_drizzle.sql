-- =============================================================================
-- Миграция 0011 «admin_review_in_drizzle»: только снимок схемы Drizzle.
--
-- admin_totp_attempts, orgs.review_note/reviewed_at/reviewed_by,
-- sessions.totp_verified_at и users.totp_last_step/totp_issued_at созданы в
-- 0010; API работает с ними через Drizzle (apps/api/src/db/schema.ts),
-- drizzle-kit записал их в снимок meta/0011_snapshot.json. База не меняется:
-- совпадение столбцов проверяет apps/api/test/drizzle-schema.test.ts.
-- =============================================================================
select 1;
