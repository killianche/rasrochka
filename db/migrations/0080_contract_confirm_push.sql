-- =============================================================================
-- Миграция 0080 «contract_confirm_push» (15.11.2026; D-142). Подтверждение
-- договора покупателем — «тихий статус»:
--
--  1. contract_confirm_request — кабинет кладёт в очередь push покупателю
--     «Магазин ждёт подтверждения договора»: сам, когда условия зафиксированы
--     (sign/start), и по пункту «Отправить запрос ещё раз». Только если у
--     покупателя есть приложение с проверенным входом; иначе — 'no_app'
--     (магазин подтверждает при клиенте звонком или кодом, как раньше).
--     Не чаще раза в contracts.confirmRequestResendSec на договор; после
--     «Это не я» покупателя — не просит (RS412).
--  2. app_notice_why_not / app_notice_expire / app_notice_claim (тела 0079 и
--     0076) знают код contract.confirm: снимается, если договор уже подтверждён,
--     подписан на бумаге, отменён, покупатель сказал «Это не я» или больше не
--     владелец входа.
--     Тихие часы не ждёт — магазин просит подтверждения, пока клиент рядом
--     (06 §4: подтверждения идут всегда).
--  3. Частичный индекс очереди — с новым кодом.
-- =============================================================================

-- ---------------------------------------------------------------- очередь
create or replace function public.app_notice_why_not(n public.notifications) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when (n.payload ->> 'day')::date is distinct from public.app_business_today() then 'stale'
    when n.code = 'digest.daily' then
      case when public.app_push_muted(n.user_id, n.code) then 'muted'
           when not public.app_digest_staff(n.user_id, n.org_id) then 'no_right' end
    when n.code = 'guarantor.overdue' then coalesce((
      select case
               when c.status <> 'active' then 'closed'
               when c.overdue_amount <= 0
                    or c.overdue_days < public.app_rule_int('contracts.guarantorNotifyDays') then 'paid'
               when b.status <> 'active' or c.delinquency_status in ('hardship', 'force_majeure')
                 then 'paused'
               when not exists (select 1 from public.contract_guarantors g
                                  join public.persons gp on gp.id = g.person_id
                                  join public.users u on u.id = gp.user_id
                                 where g.contract_id = c.id and g.status = 'confirmed'
                                   and gp.user_id = n.user_id and gp.status = 'active'
                                   and u.status = 'active' and u.deleted_at is null)
                 then 'no_right'
             end
        from public.contracts c
        join public.persons b on b.id = c.person_id
       where c.id = n.contract_id), case when n.contract_id is null then 'closed' end)
    when n.code = 'contract.confirm' then coalesce((
      select case
               when c.status <> 'awaiting_signature' or c.confirmed_by_client
                    or c.confirmation_method is not null
                    or c.client_disputed_at is not null then 'closed'
               when not exists (select 1 from public.persons p
                                  join public.users u on u.id = p.user_id
                                 where p.id = c.person_id and p.user_id = n.user_id
                                   and p.status = 'active' and u.status = 'active'
                                   and u.deleted_at is null)
                 then 'no_right'
             end
        from public.contracts c
       where c.id = n.contract_id), case when n.contract_id is null then 'closed' end)
    else 'unknown_code'
  end
$$;

--> statement-breakpoint

create or replace function public.app_notice_expire() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_n int;
begin
  if public.app_user() is not null then
    raise exception 'app_notice_expire: только фоновая очередь API' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'cancelled', locked_at = null, error = public.app_notice_why_not(n)
   where n.code in ('digest.daily', 'guarantor.overdue', 'contract.confirm') and n.status = 'queued'
     and (n.locked_at is null or n.locked_at < v_lock)
     and public.app_notice_why_not(n) is not null;
  get diagnostics v_n = row_count;
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notice_expire() from public;
--> statement-breakpoint
grant execute on function public.app_notice_expire() to app_api;
--> statement-breakpoint

-- Забрать созревшие сводки и push поручителям (фоновая очередь API). data —
-- цифры сводки или магазин и дни просрочки (без имени покупателя и сумм);
-- devices — телефоны своего приложения: сводка — приложение магазина с живой
-- сессией, поручитель — приложение покупателя с подтверждённой (D-079).
-- Итог — app_push_done с меткой захвата.
create or replace function public.app_notice_claim(p_limit int)
returns table (id uuid, user_id uuid, org_id uuid, code text, contract_id uuid, data jsonb,
               devices jsonb, locked_at timestamptz)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_attempts int := public.app_rule_int('notifications.attempts');
begin
  if public.app_user() is not null then
    raise exception 'app_notice_claim: только фоновая очередь API' using errcode = '42501';
  end if;
  perform public.app_notice_expire();
  return query
  with picked as (
    select x.id from public.notifications x
     where x.code in ('digest.daily', 'guarantor.overdue', 'contract.confirm') and x.channel = 'push'
       and x.status = 'queued' and x.scheduled_for <= now() and x.attempts < v_attempts
       and (x.locked_at is null or x.locked_at < v_lock)
     order by x.scheduled_for, x.id
     limit least(greatest(coalesce(p_limit, 1), 1), 50)
     for update skip locked
  )
  update public.notifications n
     set locked_at = pg_catalog.clock_timestamp(), attempts = n.attempts + 1
    from picked
   where n.id = picked.id
  returning n.id, n.user_id, n.org_id, n.code, n.contract_id,
    case when n.code = 'digest.daily' then public.app_digest_data(n.org_id)
         when n.code = 'contract.confirm' then
           (select pg_catalog.jsonb_build_object('store', o.name, 'number', c.number)
              from public.contracts c join public.orgs o on o.id = c.org_id
             where c.id = n.contract_id)
         else (select pg_catalog.jsonb_build_object('store', o.name, 'days', c.overdue_days)
                 from public.contracts c join public.orgs o on o.id = c.org_id
                where c.id = n.contract_id) end,
    (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'id', d.id, 'provider', d.push_provider, 'token', d.push_token) order by d.id), '[]'::jsonb)
       from public.devices d
      where d.user_id = n.user_id
        and d.app = case when n.code = 'digest.daily' then 'business' else 'client' end
        and d.push_token is not null and d.push_provider is not null
        and exists (select 1 from public.sessions s
                     where s.device_id = d.id and s.user_id = d.user_id and s.app = d.app
                       and s.revoked_at is null and s.expires_at > now()
                       and (d.app = 'business' or s.identity_verified_at is not null))),
    n.locked_at;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notice_claim(int) from public;
--> statement-breakpoint
grant execute on function public.app_notice_claim(int) to app_api;

--> statement-breakpoint

-- ---------------------------------------------------------------- индекс
drop index if exists public.notifications_notice_queue;
--> statement-breakpoint
create index notifications_notice_queue on public.notifications (scheduled_for)
  where status = 'queued' and code in ('digest.daily', 'guarantor.overdue', 'contract.confirm');
--> statement-breakpoint

-- ---------------------------------------------------------------- запрос
-- Запросить подтверждение в приложении покупателя. Итог: 'sent' — в очереди;
-- 'recent' — запрос уже ушёл только что; 'no_app' — приложения с проверенным
-- входом нет; 'confirmed' — договор уже подтверждён или подписан на бумаге.
create or replace function public.contract_confirm_request(p_id uuid) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_user uuid;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  c := public.app_contract_lock(p_id);
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  if c.confirmed_by_client or c.confirmation_method is not null then
    return 'confirmed';
  end if;
  -- «Это не я» (D-075): номер чужой — не просим снова, магазин исправляет клиента.
  if c.client_disputed_at is not null then
    raise exception 'contracts: клиент сказал «это не я»' using errcode = 'RS412';
  end if;
  select u.id into v_user
    from public.persons p
    join public.users u on u.id = p.user_id and u.status = 'active' and u.deleted_at is null
   where p.id = c.person_id and p.status = 'active'
     and exists (select 1 from public.devices d
                   join public.sessions s on s.device_id = d.id and s.user_id = d.user_id and s.app = d.app
                  where d.user_id = u.id and d.app = 'client'
                    and d.push_token is not null and d.push_provider is not null
                    and s.revoked_at is null and s.expires_at > now()
                    and s.identity_verified_at is not null);
  if v_user is null then
    return 'no_app';
  end if;
  if exists (select 1 from public.notifications n
              where n.contract_id = c.id and n.code = 'contract.confirm'
                and n.status not in ('cancelled', 'failed')
                and n.created_at > now() - pg_catalog.make_interval(
                      secs => public.app_rule_int('contracts.confirmRequestResendSec'))) then
    return 'recent';
  end if;
  insert into public.notifications
    (user_id, person_id, org_id, contract_id, code, channel, payload, scheduled_for)
  values (v_user, c.person_id, c.org_id, c.id, 'contract.confirm', 'push',
          pg_catalog.jsonb_build_object('day', public.app_business_today()), now());
  return 'sent';
end
$$;
--> statement-breakpoint
revoke all on function public.contract_confirm_request(uuid) from public;
--> statement-breakpoint
grant execute on function public.contract_confirm_request(uuid) to app_api;
