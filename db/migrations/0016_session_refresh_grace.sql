-- =============================================================================
-- Миграция 0016 «session_refresh_grace»: окно повторного приёма refresh
-- (разбор 2026-11-04-payments-and-session, угол 1; D-078).
--
-- Ответ с новым refresh может не дойти (страницу обновили или закрыли, пока шёл
-- запрос): сервер уже заменил токен, а у кабинета остался старый — и следующий
-- вход считался кражей. Сессия помнит заменённый токен и время замены; API
-- принимает его не позже SESSION.refreshReuseSec после замены и только с того
-- же адреса, каждый такой приём — в audit_log (auth.refresh_grace).
-- payments.kind и persons.passport_tail уже есть (0014, 0015) — здесь только
-- сверка описания схемы drizzle.
-- =============================================================================

ALTER TABLE "sessions" ADD COLUMN "prev_refresh_token_hash" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "rotated_at" timestamp with time zone;
