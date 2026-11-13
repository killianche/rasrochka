-- =============================================================================
-- Миграция 0061 «history_consent»: история клиента на платформе с его согласия
-- (E2.1, D-116; 05 §3 и §7, D-011, D-047, D-088).
--
--   * lookup_grants (с 0000) — запрос и согласие: + срок ответа (expires_at),
--     когда ответили (decided_at), версия текста согласия (consent_version),
--     адрес ответа (answer_ip). Роль API читает их под RLS, но не пишет —
--     только функции ниже.
--   * history_views — открытые сводки: запись на сотрудника на
--     history.viewHours (D-047 «сводка живёт 24 часа»), водяной знак берётся
--     отсюда. Роль API не читает вовсе; покупатель видит их функцией
--     client_lookups («Кто смотрел»).
--   * Способы: 'push' — запрос в приложении покупателя (сейчас — плашка на
--     «Главной»; push E1.7 только известит о той же записи); 'sms_code' — тот
--     же провайдер звонка или кода, что подтверждение договора (D-031), и
--     только на номер, который подтвердил сам покупатель (person_phones.
--     verified_at), и только человеку без приложения: номер в карточке вписал
--     магазин — код ушёл бы тому, кого он сам указал (ревью безопасности E2.1).
--   * Согласие действует history.grantDays и, пока с магазином идёт договор,
--     начатый в срок согласия — не раньше ответа (05 §3).
--   * Сводка — только договоры, подтверждённые клиентом, за
--     history.windowMonths; без названий магазинов, сумм долга и телефонов;
--     просрочка — фактом и только от history.minOverdueKop после льготных дней.
-- =============================================================================

alter table public.lookup_grants
  add column expires_at timestamptz,
  add column decided_at timestamptz,
  add column consent_version text check (pg_catalog.char_length(consent_version) <= 20),
  add column answer_ip inet;
--> statement-breakpoint
create index lookup_grants_person_created_idx on public.lookup_grants (person_id, created_at desc);
--> statement-breakpoint
revoke insert, update, delete on public.lookup_grants from app_api;
--> statement-breakpoint

create table public.history_views (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id),
  person_id   uuid not null references public.persons(id),
  grant_id    uuid not null references public.lookup_grants(id),
  viewed_by   uuid not null references public.users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
--> statement-breakpoint
create index history_views_open_idx on public.history_views (org_id, person_id, viewed_by, expires_at desc);
--> statement-breakpoint
create index history_views_person_idx on public.history_views (person_id, created_at desc);
--> statement-breakpoint
alter table public.history_views enable row level security;
--> statement-breakpoint
create policy history_views_admin_read on public.history_views for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0041, 0056).
do $$
declare
  t text := 'history_views';
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  execute format('create policy %I on public.%I as restrictive for select using %s', t || '_org_open', t, read_ok);
  execute format('create policy %I on public.%I as restrictive for insert with check %s', t || '_org_insert', t, write_ok);
  execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                 t || '_org_update', t, write_ok, write_ok);
  execute format('create policy %I on public.%I as restrictive for delete using %s', t || '_org_delete', t, write_ok);
end
$$;
--> statement-breakpoint
-- Прав у app_api нет: читают и пишут только функции ниже.
revoke all on public.history_views from app_api;
--> statement-breakpoint

-- Магазин сессии, который может запрашивать историю: кабинет, работающий
-- магазин (orgStatus.*.history), роль с clients.history. Второй рубеж после API.
create or replace function public.app_history_guard() returns uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_status text;
begin
  if public.app_surface() is distinct from 'business' or v_user is null or v_org is null then
    raise exception 'history: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = v_org;
  if v_status is null or not public.app_status_can(v_status, 'history') then
    raise exception 'history: магазин не может запрашивать историю' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members m
                  where m.org_id = v_org and m.user_id = v_user and m.status = 'active'
                    and public.app_role_can(m.role, 'clients.history')) then
    raise exception 'history: запрашивают владелец и продавец' using errcode = '42501';
  end if;
  return v_org;
end
$$;
--> statement-breakpoint
revoke all on function public.app_history_guard() from public;
--> statement-breakpoint

-- Свой клиент магазина (05 §3: человека заводят с доказательством, D-074);
-- чужой — как несуществующий.
create or replace function public.app_history_client(p_org uuid, p_person uuid) returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_person is null or not exists (
       select 1 from public.org_clients oc join public.persons p on p.id = oc.person_id
        where oc.org_id = p_org and oc.person_id = p_person and p.status = 'active') then
    raise exception 'history: клиента нет' using errcode = 'RS404';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_history_client(uuid, uuid) from public;
--> statement-breakpoint

-- Действующее согласие: разрешено и не истекло — или с магазином идёт
-- договор, начатый, пока согласие действовало (05 §3 «+ всё время, пока есть
-- активный договор»).
create or replace function public.app_history_valid(g public.lookup_grants) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select g.status = 'approved' and (
    g.valid_until > pg_catalog.now()
    or exists (select 1 from public.contracts c
                where c.org_id = g.org_id and c.person_id = g.person_id and c.status = 'active'
                  and c.activated_at >= g.approved_at and c.activated_at <= g.valid_until))
$$;
--> statement-breakpoint
revoke all on function public.app_history_valid(public.lookup_grants) from public;
--> statement-breakpoint

-- Номер для кода или звонка: только человеку без приложения (у него — запрос в
-- приложении) и только если номер из карточки магазина подтвердил сам
-- покупатель (person_phones.verified_at). Номер, подтверждённый кодом договора
-- этого же магазина, не в счёт: его вписал магазин. Сейчас таких номеров нет —
-- по телефону спросить нельзя, пока не появится подтверждение номера самим
-- покупателем без приложения (D-116).
create or replace function public.app_history_phone(p_org uuid, p_person uuid) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select oc.phone
    from public.org_clients oc
    join public.persons p on p.id = oc.person_id and p.user_id is null
   where oc.org_id = p_org and oc.person_id = p_person and oc.phone is not null
     and exists (select 1 from public.person_phones ph
                  where ph.person_id = p_person and ph.phone = oc.phone and ph.verified_at is not null)
$$;
--> statement-breakpoint
revoke all on function public.app_history_phone(uuid, uuid) from public;
--> statement-breakpoint

-- Состояние для карточки клиента: действующее согласие — оно; иначе последний
-- запрос (ожидание с истёкшим сроком — «expired»). Истории тут нет — в журнал не идёт.
create or replace function public.app_history_state(p_org uuid, p_person uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g public.lookup_grants;
  v_status text := 'none';
  v_day_start timestamptz := public.app_business_day_start();
begin
  select * into g from public.lookup_grants x
   where x.org_id = p_org and x.person_id = p_person and public.app_history_valid(x)
   order by x.approved_at desc limit 1;
  if g.id is null then
    select * into g from public.lookup_grants x
     where x.org_id = p_org and x.person_id = p_person
     order by x.created_at desc limit 1;
  end if;
  if g.id is not null then
    v_status := case when g.status = 'pending' and g.expires_at <= pg_catalog.now() then 'expired'
                     when g.status = 'approved' and not public.app_history_valid(g) then 'expired'
                     else g.status end;
  end if;
  return pg_catalog.jsonb_build_object(
    'status', v_status,
    'requestId', g.id,
    'method', case when g.method = 'push' then 'app' when g.method = 'sms_code' then 'phone' end,
    'expiresAt', case when v_status = 'pending' then g.expires_at end,
    'validUntil', case when v_status = 'approved' then g.valid_until end,
    'byContract', v_status = 'approved' and g.valid_until <= pg_catalog.now(),
    'hasApp', exists (select 1 from public.persons p where p.id = p_person and p.user_id is not null),
    'phoneAllowed', public.app_history_phone(p_org, p_person) is not null,
    'leftToday', greatest(0, public.app_rule_int('history.perOrgDay') - (
       select count(*) from public.lookup_grants x
        where x.org_id = p_org and x.created_at >= v_day_start)::int));
end
$$;
--> statement-breakpoint
revoke all on function public.app_history_state(uuid, uuid) from public;
--> statement-breakpoint

create or replace function public.org_history_state(p_person uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_org uuid := public.app_history_guard();
begin
  perform public.app_history_client(v_org, p_person);
  return public.app_history_state(v_org, p_person);
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_state(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_history_state(uuid) to app_api;
--> statement-breakpoint

-- Запрос истории. 'push' — человеку с входом в приложение; 'sms_code' —
-- попытка в otp_codes (purpose 'lookup') на телефон из карточки магазина:
-- код или звонок доставляет API тем же провайдером, что подтверждение
-- договора. Лимит history.perOrgDay за бизнес-сутки (app_business_day_start) (отказ — в журнал и
-- ответ limited, без исключения: запись в журнал не откатывается). Новый
-- запрос гасит ожидающий.
create or replace function public.org_history_request(
  p_person uuid, p_method text, p_otp uuid, p_code_hash text, p_ttl_sec int, p_ip inet
) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_history_guard();
  v_user uuid := public.app_user();
  v_used int;
  v_phone text;
  v_id uuid := gen_random_uuid();
  v_expires timestamptz;
  v_day_start timestamptz := public.app_business_day_start();
begin
  perform public.app_history_client(v_org, p_person);
  if p_method is null or p_method not in ('push', 'sms_code') then
    raise exception 'history: неверный способ' using errcode = '22023';
  end if;
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'history: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('history_request:' || v_org::text, 0));
  select count(*) into v_used from public.lookup_grants x
   where x.org_id = v_org and x.created_at >= v_day_start;
  if v_used >= public.app_rule_int('history.perOrgDay') then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'person.history_denied', 'person', p_person, p_ip,
            pg_catalog.jsonb_build_object('method', p_method));
    return pg_catalog.jsonb_build_object('limited', true);
  end if;

  if p_method = 'push' then
    if not exists (select 1 from public.persons p where p.id = p_person and p.user_id is not null) then
      raise exception 'history: у клиента нет приложения' using errcode = 'RSH02';
    end if;
    v_expires := pg_catalog.now() + pg_catalog.make_interval(hours => public.app_rule_int('history.requestHours'));
  else
    if exists (select 1 from public.persons p where p.id = p_person and p.user_id is not null) then
      raise exception 'history: у клиента есть приложение — только запрос в нём' using errcode = 'RSH04';
    end if;
    v_phone := public.app_history_phone(v_org, p_person);
    if v_phone is null then
      raise exception 'history: нет номера, подтверждённого клиентом' using errcode = 'RSH05';
    end if;
    if p_otp is null or p_code_hash is null or p_ttl_sec is null or p_ttl_sec not between 30 and 3600 then
      raise exception 'history: нет попытки подтверждения' using errcode = '22023';
    end if;
    v_expires := pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_sec);
  end if;

  -- Ожидающий запрос этого магазина к человеку гаснет вместе с его кодом.
  update public.otp_codes o set consumed_at = pg_catalog.now()
    from public.lookup_grants g
   where g.org_id = v_org and g.person_id = p_person and g.status = 'pending'
     and o.id = g.otp_id and o.consumed_at is null;
  update public.lookup_grants set status = 'expired', decided_at = pg_catalog.now()
   where org_id = v_org and person_id = p_person and status = 'pending';

  if p_method = 'sms_code' then
    insert into public.otp_codes (id, phone, purpose, code_hash, context, ip, expires_at)
    values (p_otp, v_phone, 'lookup', p_code_hash,
            pg_catalog.jsonb_build_object('grantId', v_id, 'orgId', v_org, 'personId', p_person),
            p_ip, v_expires);
  end if;
  insert into public.lookup_grants (id, org_id, person_id, requested_by, method, status, otp_id, expires_at)
  values (v_id, v_org, p_person, v_user, p_method, 'pending',
          case when p_method = 'sms_code' then p_otp end, v_expires);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'person.history_request', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('method', p_method, 'grantId', v_id));
  return pg_catalog.jsonb_build_object('limited', false, 'id', v_id, 'phone', v_phone,
                                       'state', public.app_history_state(v_org, p_person));
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_request(uuid, text, uuid, text, int, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_request(uuid, text, uuid, text, int, inet) to app_api;
--> statement-breakpoint

-- Клиент подтвердил по телефону (API проверил код или звонок у провайдера):
-- согласие на history.grantDays, версия текста — в записи.
create or replace function public.org_history_code_confirm(
  p_person uuid, p_otp uuid, p_version text, p_ip inet
) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_history_guard();
  g public.lookup_grants;
  o public.otp_codes;
begin
  perform public.app_history_client(v_org, p_person);
  select * into g from public.lookup_grants x
   where x.org_id = v_org and x.person_id = p_person and x.otp_id = p_otp
   for update;
  select * into o from public.otp_codes x where x.id = p_otp for update;
  if g.id is null or g.status <> 'pending' or g.method <> 'sms_code' or g.expires_at <= pg_catalog.now()
     or o.id is null or o.purpose <> 'lookup' or o.consumed_at is not null or o.expires_at <= pg_catalog.now()
     or o.phone is distinct from public.app_history_phone(v_org, p_person) then
    raise exception 'history: запрос не найден или истёк' using errcode = 'RS412';
  end if;
  if p_version is null or pg_catalog.char_length(p_version) > 20 then
    raise exception 'history: нет версии согласия' using errcode = '22023';
  end if;
  update public.otp_codes set consumed_at = pg_catalog.now() where id = p_otp;
  update public.lookup_grants
     set status = 'approved', approved_at = pg_catalog.now(), decided_at = pg_catalog.now(),
         valid_until = pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('history.grantDays')),
         consent_version = p_version, answer_ip = p_ip
   where id = g.id;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), v_org, 'person.history_approved', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('method', 'sms_code', 'grantId', g.id, 'consentVersion', p_version));
  return public.app_history_state(v_org, p_person);
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_code_confirm(uuid, uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_code_confirm(uuid, uuid, text, inet) to app_api;
--> statement-breakpoint

-- Сводка (05 §3): при действующем согласии. Просмотр — запись history_views
-- на сотрудника на history.viewHours (повтор в этот срок — та же запись, без
-- новой строки журнала); новая запись — в аудит (person.history_view).
create or replace function public.org_history_summary(p_person uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_history_guard();
  v_user uuid := public.app_user();
  g public.lookup_grants;
  v public.history_views;
  v_today date := public.app_business_today();
  v_window int := public.app_rule_int('history.windowMonths');
  v_serious int := public.app_rule_int('history.seriousLateDays');
  v_min bigint := public.app_rule_int('history.minOverdueKop');
  v_facts jsonb;
begin
  perform public.app_history_client(v_org, p_person);
  select * into g from public.lookup_grants x
   where x.org_id = v_org and x.person_id = p_person and public.app_history_valid(x)
   order by x.approved_at desc limit 1;
  if g.id is null then
    raise exception 'history: нет согласия клиента' using errcode = 'RSH03';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('history_view:' || v_org::text || ':' || p_person::text || ':' || v_user::text, 0));
  select * into v from public.history_views x
   where x.org_id = v_org and x.person_id = p_person and x.viewed_by = v_user
     and x.expires_at > pg_catalog.now()
   order by x.created_at desc limit 1;
  if v.id is null then
    insert into public.history_views (org_id, person_id, grant_id, viewed_by, expires_at)
    values (v_org, p_person, g.id, v_user,
            pg_catalog.now() + pg_catalog.make_interval(hours => public.app_rule_int('history.viewHours')))
    returning * into v;
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'person.history_view', 'person', p_person, p_ip,
            pg_catalog.jsonb_build_object('grantId', g.id, 'viewId', v.id));
  end if;

  with ct as (
    select c.id, c.status, c.total_price, c.activated_at,
           coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) as grace
      from public.contracts c
     where c.person_id = p_person and c.confirmed_by_client
       -- Как остальные счётчики: возврат и списание в сводку не идут.
       and c.status in ('active', 'completed')
       and (c.status = 'active' or coalesce(c.closed_at, c.activated_at)
              >= pg_catalog.now() - pg_catalog.make_interval(months => v_window))
  ),
  inst as materialized (
    select i.contract_id, ct.status,
           i.paid_amount + i.waived_amount >= i.amount as settled,
           i.amount - i.paid_amount - i.waived_amount as open_amount,
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               case when i.paid_at is null and i.paid_amount = 0 then 0
                    else greatest(0, coalesce(
                           (select max(p.paid_on) from public.payment_allocations a
                              join public.payments p on p.id = a.payment_id
                             where a.installment_id = i.id and p.status = 'confirmed'),
                           public.app_business_day(i.paid_at)) - i.due_date - ct.grace) end
             else v_today - i.due_date - ct.grace
           end as late,
           -- Сколько денег пришло позже history.seriousLateDays (или не пришло до сих пор):
           -- порог существенности — тот же, что у просрочки (D-047).
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               coalesce(
                 (select sum(a.amount) from public.payment_allocations a
                    join public.payments p on p.id = a.payment_id
                   where a.installment_id = i.id and p.status = 'confirmed'
                     and p.paid_on - i.due_date - ct.grace > v_serious),
                 case when not exists (select 1 from public.payment_allocations a2
                                        where a2.installment_id = i.id)
                           and public.app_business_day(i.paid_at) - i.due_date - ct.grace > v_serious
                      then i.paid_amount else 0 end)
             when v_today - i.due_date - ct.grace > v_serious
               then i.amount - i.paid_amount - i.waived_amount
             else 0
           end as serious_kop
      from ct join public.installments i on i.contract_id = ct.id and i.is_active
     where i.due_date <= v_today
       and i.due_date >= v_today - pg_catalog.make_interval(months => v_window)
  )
  select pg_catalog.jsonb_build_object(
    'closed', (select count(*) from ct where ct.status = 'completed'),
    'closedKop', (select coalesce(sum(ct.total_price), 0) from ct where ct.status = 'completed'),
    'active', (select count(*) from ct where ct.status = 'active'),
    -- Нагрузка: обычный платёж каждого активного договора (самая крупная строка графика).
    'monthlyLoadKop', (select coalesce(sum((select max(i.amount) from public.installments i
                                              where i.contract_id = ct.id and i.is_active)), 0)
                         from ct where ct.status = 'active'),
    'fresh', (select count(*) from ct
               where ct.activated_at >= pg_catalog.now()
                       - pg_catalog.make_interval(days => public.app_rule_int('history.newDays'))),
    'overdueNow', exists (select 1 from inst
                           where inst.status = 'active' and not inst.settled and inst.late > 0
                           group by inst.contract_id
                          having sum(inst.open_amount) >= v_min),
    'seriousLate', exists (select 1 from inst group by inst.contract_id
                           having sum(inst.serious_kop) >= v_min))
    into v_facts;

  return v_facts || pg_catalog.jsonb_build_object(
    'watermark', pg_catalog.jsonb_build_object(
      'store', (select o.name from public.orgs o where o.id = v_org),
      'staff', (select coalesce(u.display_name, '') from public.users u where u.id = v.viewed_by),
      'at', v.created_at),
    'viewUntil', v.expires_at,
    'consentUntil', g.valid_until,
    'byContract', g.valid_until <= pg_catalog.now());
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_summary(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_summary(uuid, inet) to app_api;
--> statement-breakpoint

-- Покупатель: свой человек на подтверждённом входе (D-079).
create or replace function public.app_history_buyer() returns uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if not public.app_client_verified() or public.app_person() is null then
    raise exception 'client: подтвердите, что это вы' using errcode = '42501';
  end if;
  return public.app_person();
end
$$;
--> statement-breakpoint
revoke all on function public.app_history_buyer() from public;
--> statement-breakpoint

-- Запросы, которые ждут ответа, и «Кто смотрел мою историю» (05 §3): запросы
-- с ответом и просмотры, с названием магазина; новые сверху, до 100.
create or replace function public.client_lookups() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_person uuid := public.app_history_buyer();
begin
  return pg_catalog.jsonb_build_object(
    'pending', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                  'id', g.id, 'store', o.name, 'createdAt', g.created_at, 'expiresAt', g.expires_at)
                  order by g.created_at desc), '[]'::jsonb)
                  from public.lookup_grants g join public.orgs o on o.id = g.org_id
                 where g.person_id = v_person and g.status = 'pending' and g.expires_at > pg_catalog.now()),
    'log', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'kind', e.kind, 'store', e.store, 'at', e.at) order by e.at desc), '[]'::jsonb)
              from (select * from (
                      select 'view' as kind, o.name as store, v.created_at as at
                        from public.history_views v join public.orgs o on o.id = v.org_id
                       where v.person_id = v_person
                      union all
                      select case when g.status = 'pending' then 'expired' else g.status end,
                             o.name, coalesce(g.decided_at, g.expires_at, g.created_at)
                        from public.lookup_grants g join public.orgs o on o.id = g.org_id
                       where g.person_id = v_person
                         and (g.status <> 'pending' or g.expires_at <= pg_catalog.now())) x
                     order by x.at desc limit 100) e));
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookups() from public;
--> statement-breakpoint
grant execute on function public.client_lookups() to app_api;
--> statement-breakpoint

-- Ответ покупателя на запрос: «Разрешить» — согласие на history.grantDays с
-- версией текста; «Отказать» — отказ. Повтор того же ответа — тот же ответ;
-- запрос уже не ждёт — RS412; чужой — как несуществующий.
create or replace function public.client_lookup_answer(
  p_id uuid, p_allow boolean, p_version text, p_ip inet
) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  g public.lookup_grants;
  v_answer text := case when p_allow then 'approved' else 'denied' end;
begin
  if p_allow is null or (p_allow and (p_version is null or pg_catalog.char_length(p_version) > 20)) then
    raise exception 'history: неверный ответ' using errcode = '22023';
  end if;
  select * into g from public.lookup_grants x where x.id = p_id and x.person_id = v_person for update;
  if g.id is null then
    raise exception 'history: запроса нет' using errcode = 'RS404';
  end if;
  if g.status = v_answer and g.decided_at is not null then
    return pg_catalog.jsonb_build_object('id', g.id, 'status', g.status);
  end if;
  if g.status <> 'pending' or g.expires_at <= pg_catalog.now() then
    raise exception 'history: запрос уже не действует' using errcode = 'RS412';
  end if;
  if g.otp_id is not null then
    update public.otp_codes set consumed_at = pg_catalog.now() where id = g.otp_id and consumed_at is null;
  end if;
  if p_allow then
    update public.lookup_grants
       set status = 'approved', approved_at = pg_catalog.now(), decided_at = pg_catalog.now(),
           valid_until = pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('history.grantDays')),
           consent_version = p_version, answer_ip = p_ip
     where id = g.id;
  else
    update public.lookup_grants set status = 'denied', decided_at = pg_catalog.now(), answer_ip = p_ip
     where id = g.id;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null,
          case when p_allow then 'person.history_approved' else 'person.history_refused' end,
          'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('method', 'in_app', 'grantId', g.id, 'orgId', g.org_id,
                                        'consentVersion', case when p_allow then p_version end));
  return pg_catalog.jsonb_build_object('id', g.id, 'status', v_answer);
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookup_answer(uuid, boolean, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_lookup_answer(uuid, boolean, text, inet) to app_api;
--> statement-breakpoint

-- Алерт обзора админки (05 §3 «админка ловит аномалии»): магазины, у которых
-- за последние сутки отказ по лимиту запросов или не меньше
-- history.alertNoContract запросов людям без договора с этим магазином.
create or replace function public.admin_history_alerts() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_since timestamptz := pg_catalog.now() - interval '1 day';
begin
  -- Как admin_overview_stats (0042): обзор зовёт маршрут с правом admin.view.
  if public.app_surface() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return (
    with req as (
      select g.org_id, count(*)::int as requests,
             (count(*) filter (where not exists (
                select 1 from public.contracts c
                 where c.org_id = g.org_id and c.person_id = g.person_id
                   and c.status not in ('draft', 'cancelled'))))::int as no_contract
        from public.lookup_grants g
       where g.created_at >= v_since
       group by g.org_id
    ),
    lim as (
      select distinct l.actor_org_id as org_id from public.audit_log l
       where l.action = 'person.history_denied' and l.created_at >= v_since
    ),
    a as (
      select coalesce(r.org_id, l.org_id) as org_id, coalesce(r.requests, 0) as requests,
             coalesce(r.no_contract, 0) as no_contract, l.org_id is not null as limited
        from req r full join lim l on l.org_id = r.org_id
    )
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'orgId', a.org_id, 'store', o.name, 'requests', a.requests,
             'noContract', a.no_contract, 'limited', a.limited)
             order by a.limited desc, a.no_contract desc, a.requests desc), '[]'::jsonb)
      from a join public.orgs o on o.id = a.org_id
     where a.limited or a.no_contract >= public.app_rule_int('history.alertNoContract'));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_history_alerts() from public;
--> statement-breakpoint
grant execute on function public.admin_history_alerts() to app_api;
