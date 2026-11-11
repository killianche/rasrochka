-- =============================================================================
-- Миграция 0048 «org_events»: живое «Сегодня» (спринт 1.2, docs/10 «Реальное
-- время», docs/12 `GET /v1/org/events`, D-100).
--
--   * После записи платежей (принят, сторно, «похожий» разобран) и правки
--     договоров (оформлен, подтверждён, операция, погашен) база шлёт сигнал
--     pg_notify('org_events', '<id магазина>').
--   * Триггеры — на оператор, не на строку: один сигнал на магазин за оператор
--     (ночной пересчёт всех договоров — по сигналу на магазин, а не на договор);
--     одинаковые сигналы одной транзакции PostgreSQL ещё и склеивает.
--   * В сигнале только id магазина — ни договоров, ни сумм, ни имён: API лишь
--     пересылает «у вас изменилось» в открытые кабинеты этого магазина, а
--     данные они берут обычными запросами со своими правами.
--   Данные не меняются; функция — security definer, свой search_path.
-- =============================================================================

create or replace function public.app_org_event_notify() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_org uuid;
begin
  for v_org in select distinct changed.org_id from changed loop
    perform pg_catalog.pg_notify('org_events', v_org::text);
  end loop;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_org_event_notify() from public;
--> statement-breakpoint

-- Таблица переходов — одна на триггер, поэтому вставка и правка — отдельно.
create trigger payments_org_event_ins after insert on public.payments
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
--> statement-breakpoint
create trigger payments_org_event_upd after update on public.payments
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
--> statement-breakpoint
create trigger contracts_org_event_ins after insert on public.contracts
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
--> statement-breakpoint
create trigger contracts_org_event_upd after update on public.contracts
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
