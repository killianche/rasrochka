-- =============================================================================
-- Миграция 0074 «request_push» (14.11.2026; фаза 3 E3.12, D-131; план
-- docs/superpowers/plans/2026-11-14-phase-3-marketplace.md §9). Первый кусок
-- E1.7 на таблицах 0000 (notifications, notification_prefs, devices):
--
--  1. Новая заявка покупателя (product_requests) в той же транзакции кладёт в
--     notifications по push (code application.new) каждому, кто вправе её
--     разбирать: активный сотрудник магазина, роль с requests.handle, человек
--     не заблокирован; кроме выключивших «Новые заявки» (notification_prefs) и
--     тех, кого тот же покупатель уже будил за notifications.sameBuyerHours.
--     В payload — только id заявки. Тихие часы (notifications.quiet) —
--     scheduled_for на их конец.
--  2. Очередь отправки для API: app_push_claim забирает созревшие (skip
--     locked, attempts, locked_at), снимает то, что слать уже незачем (заявка
--     не новая, права нет, старше notifications.staleHours), и отдаёт текст
--     для push (товар, имя — только клиента магазина, D-111) и устройства
--     приложения магазина с живой сессией; app_push_done пишет итог и стирает
--     мёртвые токены.
--  3. org_product_request — одна заявка магазина (экран заявки в приложении
--     магазина, куда ведёт push).
-- =============================================================================

alter table public.notifications add column attempts smallint not null default 0;
--> statement-breakpoint
alter table public.notifications add column locked_at timestamptz;
--> statement-breakpoint
create index notifications_push_queue on public.notifications (scheduled_for, id)
  where status = 'queued' and channel = 'push';
--> statement-breakpoint
-- Повтор того же покупателя: push этого сотрудника о заявках магазина за часы.
create index notifications_user_code on public.notifications (user_id, code, created_at desc);
--> statement-breakpoint

-- ---------------------------------------------------------------- тихие часы
-- Ближайший момент не в тихих часах (notifications.quiet, бизнес-пояс):
-- внутри — конец тихих часов, иначе сам момент.
create or replace function public.app_notify_at(p_at timestamptz) returns timestamptz
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_from int := public.app_rule_int('notifications.quiet.fromHour');
  v_to int := public.app_rule_int('notifications.quiet.toHour');
  v_local timestamp := p_at at time zone v_tz;
  v_hour int := extract(hour from v_local)::int;
  v_day date := v_local::date;
begin
  if v_from = v_to then
    return p_at;
  end if;
  if v_from > v_to then
    -- Через полночь (21 → 9): вечером — до утра следующего дня, утром — до утра сегодня.
    if v_hour >= v_from then
      return ((v_day + 1) + pg_catalog.make_interval(hours => v_to)) at time zone v_tz;
    elsif v_hour < v_to then
      return (v_day + pg_catalog.make_interval(hours => v_to)) at time zone v_tz;
    end if;
    return p_at;
  end if;
  if v_hour >= v_from and v_hour < v_to then
    return (v_day + pg_catalog.make_interval(hours => v_to)) at time zone v_tz;
  end if;
  return p_at;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notify_at(timestamptz) from public;
--> statement-breakpoint
grant execute on function public.app_notify_at(timestamptz) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- кому
-- Сотрудник вправе получать заявки магазина сейчас: активный в магазине, роль
-- с requests.handle, человек не заблокирован и не удалён, магазин может писать.
create or replace function public.app_push_request_staff(p_user uuid, p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
      from public.org_members m
      join public.users u on u.id = m.user_id and u.status = 'active' and u.deleted_at is null
      join public.orgs o on o.id = m.org_id
     where m.org_id = p_org and m.user_id = p_user and m.status = 'active'
       and public.app_role_can(m.role, 'requests.handle')
       and public.app_status_can(o.status, public.app_rules() -> 'orgActionNeeds' ->> 'requests.handle'))
$$;
--> statement-breakpoint
revoke all on function public.app_push_request_staff(uuid, uuid) from public;
--> statement-breakpoint

-- Выключил ли человек этот push сам («Ещё» → «Новые заявки»).
create or replace function public.app_push_muted(p_user uuid, p_code text) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.notification_prefs p
                  where p.user_id = p_user and p.code = p_code and not p.enabled)
$$;
--> statement-breakpoint
revoke all on function public.app_push_muted(uuid, text) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- очередь
create or replace function public.app_product_request_push() returns trigger
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_at timestamptz := public.app_notify_at(now());
  v_since timestamptz := now() - pg_catalog.make_interval(
                           hours => public.app_rule_int('notifications.sameBuyerHours'));
begin
  insert into public.notifications (user_id, org_id, code, channel, payload, scheduled_for)
  select m.user_id, new.org_id, 'application.new', 'push',
         pg_catalog.jsonb_build_object('requestId', new.id), v_at
    from public.org_members m
   where m.org_id = new.org_id and m.status = 'active'
     -- Сотрудник, который сам подал заявку в свой магазин, себя не будит.
     and m.user_id is distinct from new.user_id
     and public.app_push_request_staff(m.user_id, new.org_id)
     and not public.app_push_muted(m.user_id, 'application.new')
     -- Тот же покупатель уже будил этого сотрудника — с любым исходом push.
     and not exists (
       select 1
         from public.notifications n
         join public.product_requests r on r.id = (n.payload ->> 'requestId')::uuid
        where n.user_id = m.user_id and n.code = 'application.new' and n.org_id = new.org_id
          and n.created_at > v_since
          and r.user_id = new.user_id and r.id <> new.id);
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_push() from public;
--> statement-breakpoint
create trigger product_requests_push after insert on public.product_requests
  for each row execute function public.app_product_request_push();
--> statement-breakpoint

-- Забрать созревшие push (фоновая очередь API, без входа — app_user() пуст).
-- Сначала снимает то, что слать незачем; что исчерпало попытки — failed.
-- Имя покупателя — только если он уже клиент магазина (D-111), «Мурад А.».
create or replace function public.app_push_claim(p_limit int)
returns table (id uuid, user_id uuid, org_id uuid, code text, request_id uuid,
               product_title text, buyer_name text, devices jsonb)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_stale timestamptz := now() - pg_catalog.make_interval(
                           hours => public.app_rule_int('notifications.staleHours'));
  v_attempts int := public.app_rule_int('notifications.attempts');
begin
  if public.app_user() is not null then
    raise exception 'app_push_claim: только фоновая очередь API' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'cancelled', locked_at = null,
         error = case when n.created_at < v_stale then 'устарело'
                      when public.app_push_muted(n.user_id, n.code) then 'выключено'
                      when not public.app_push_request_staff(n.user_id, n.org_id) then 'нет права'
                      else 'заявка разобрана' end
   where n.channel = 'push' and n.status = 'queued' and n.code = 'application.new'
     and n.scheduled_for <= now()
     and (n.created_at < v_stale
          or public.app_push_muted(n.user_id, n.code)
          or not public.app_push_request_staff(n.user_id, n.org_id)
          or not exists (select 1 from public.product_requests r
                          where r.id = (n.payload ->> 'requestId')::uuid and r.org_id = n.org_id
                            and r.status = 'new' and r.cancelled_at is null));
  update public.notifications n
     set status = 'failed', locked_at = null, error = coalesce(n.error, 'попытки кончились')
   where n.channel = 'push' and n.status = 'queued' and n.attempts >= v_attempts
     and (n.locked_at is null or n.locked_at < now() - interval '2 minutes');
  return query
  with picked as (
    select x.id from public.notifications x
     where x.channel = 'push' and x.status = 'queued' and x.code = 'application.new'
       and x.scheduled_for <= now() and x.attempts < v_attempts
       and (x.locked_at is null or x.locked_at < now() - interval '2 minutes')
     order by x.scheduled_for, x.id
     limit least(greatest(coalesce(p_limit, 1), 1), 50)
     for update skip locked
  )
  update public.notifications n
     set locked_at = now(), attempts = n.attempts + 1
    from picked
   where n.id = picked.id
  returning n.id, n.user_id, n.org_id, n.code, (n.payload ->> 'requestId')::uuid,
    (select r.product_title from public.product_requests r
      where r.id = (n.payload ->> 'requestId')::uuid),
    (select pg_catalog.btrim(p.first_name || ' ' || pg_catalog.left(p.last_name, 1) || '.')
       from public.product_requests r
       join public.persons p on p.id = r.person_id
       join public.org_clients c on c.person_id = p.id and c.org_id = r.org_id
      where r.id = (n.payload ->> 'requestId')::uuid),
    (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'id', d.id, 'provider', d.push_provider, 'token', d.push_token) order by d.id), '[]'::jsonb)
       from public.devices d
      where d.user_id = n.user_id and d.app = 'business' and d.push_token is not null
        and d.push_provider is not null
        -- Вышел из приложения на этом телефоне — заявки туда не идут.
        and exists (select 1 from public.sessions s
                     where s.device_id = d.id and s.user_id = d.user_id and s.app = 'business'
                       and s.revoked_at is null and s.expires_at > now()));
end
$$;
--> statement-breakpoint
revoke all on function public.app_push_claim(int) from public;
--> statement-breakpoint
grant execute on function public.app_push_claim(int) to app_api;
--> statement-breakpoint

-- Итог отправки: sent — ушло хотя бы на одно устройство; retry — повторить
-- через минуту (после notifications.attempts — failed); failed / cancelled —
-- окончательно. Мёртвые токены (ответ провайдера) стираются.
create or replace function public.app_push_done(
  p_id uuid, p_result text, p_provider_id text, p_error text, p_dead uuid[])
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_user() is not null then
    raise exception 'app_push_done: только фоновая очередь API' using errcode = '42501';
  end if;
  if p_result is null or p_result not in ('sent', 'retry', 'failed', 'cancelled') then
    raise exception 'app_push_done: итог %', p_result using errcode = '22023';
  end if;
  update public.notifications n
     set status = case when p_result = 'sent' then 'sent'
                       when p_result = 'retry' and n.attempts < public.app_rule_int('notifications.attempts')
                         then 'queued'
                       when p_result = 'retry' then 'failed'
                       else p_result end,
         sent_at = case when p_result = 'sent' then now() end,
         provider_message_id = pg_catalog.left(p_provider_id, 200),
         error = pg_catalog.left(p_error, 300),
         locked_at = null,
         scheduled_for = case when p_result = 'retry' then now() + interval '1 minute'
                              else n.scheduled_for end
   where n.id = p_id and n.channel = 'push' and n.status = 'queued';
  if p_dead is not null and pg_catalog.cardinality(p_dead) > 0 then
    update public.devices d set push_token = null, push_provider = null
     where d.id = any (p_dead)
       and d.user_id = (select n.user_id from public.notifications n where n.id = p_id);
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_push_done(uuid, text, text, text, uuid[]) from public;
--> statement-breakpoint
grant execute on function public.app_push_done(uuid, text, text, text, uuid[]) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- одна заявка
-- Экран заявки в приложении магазина (сюда ведёт push): тот же вид, что в
-- списке кабинета; чужая или несуществующая — RS404.
create or replace function public.org_product_request(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests;
begin
  perform public.app_product_request_guard('requests.view');
  select * into r from public.product_requests x where x.id = p_id and x.org_id = public.app_org();
  if r.id is null then
    raise exception 'product_requests: заявки нет' using errcode = 'RS404';
  end if;
  return public.app_product_request_org_json(r);
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_request(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_product_request(uuid) to app_api;
