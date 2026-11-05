-- =============================================================================
-- Миграция 0032 «reminders»: «Напомнить со своего телефона» (E1.11, D-048;
-- 03 1.29). Текст отправляет продавец сам; база пишет только факт в журнал
-- договора (contract.reminded, цепочка хэшей) и считает «напоминали сегодня».
-- Без давления: не больше REMINDERS.perContractDay за бизнес-день (RSR01).
-- Повтор с тем же ключом — тот же ответ.
-- =============================================================================

create or replace function public.contract_reminder_log(p_contract uuid, p_key uuid, p_channel text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_today date := public.app_business_today();
  v_n int;
begin
  perform public.app_action_guard('contracts.remind');
  if p_key is null or p_channel is null or not (public.app_rule('reminders.channels') ? p_channel) then
    raise exception 'reminders: способ' using errcode = '22023';
  end if;
  c := public.app_contract_lock(p_contract);
  select count(*) into v_n from public.contract_events e
   where e.contract_id = c.id and e.type = 'contract.reminded'
     and public.app_business_day(e.created_at) = v_today;
  if exists (select 1 from public.contract_events e
              where e.contract_id = c.id and e.type = 'contract.reminded' and e.payload ->> 'key' = p_key::text) then
    return pg_catalog.jsonb_build_object('remindedToday', v_n, 'replay', true);
  end if;
  if c.status <> 'active' then
    raise exception 'reminders: договор не действует' using errcode = 'RS412';
  end if;
  if v_n >= public.app_rule_int('reminders.perContractDay') then
    raise exception 'reminders: сегодня уже напоминали' using errcode = 'RSR01';
  end if;
  perform public.app_contract_event(c, 'contract.reminded',
    pg_catalog.jsonb_build_object('key', p_key, 'channel', p_channel));
  return pg_catalog.jsonb_build_object('remindedToday', v_n + 1, 'replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.contract_reminder_log(uuid, uuid, text) from public;
--> statement-breakpoint
grant execute on function public.contract_reminder_log(uuid, uuid, text) to app_api;
--> statement-breakpoint
-- Сколько раз сегодня напоминали: по договорам своего магазина (очередь «Сегодня»).
create or replace function public.org_reminded_today() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('today.view');
  return (select coalesce(pg_catalog.jsonb_object_agg(x.contract_id, x.n), '{}'::jsonb)
            from (select e.contract_id, count(*) as n from public.contract_events e
                   where e.org_id = public.app_org() and e.type = 'contract.reminded'
                     and public.app_business_day(e.created_at) = public.app_business_today()
                   group by e.contract_id) x);
end
$$;
--> statement-breakpoint
revoke all on function public.org_reminded_today() from public;
--> statement-breakpoint
grant execute on function public.org_reminded_today() to app_api;
--> statement-breakpoint
create index contract_events_reminded on public.contract_events (org_id, created_at)
  where type = 'contract.reminded';
