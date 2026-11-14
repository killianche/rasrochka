-- =============================================================================
-- Миграция 0067 «client_qr» (E2.8, D-123): QR клиента — покупатель показывает
-- в приложении код на CLIENT_QR.lifetimeSec (90 с), касса магазина сканирует и
-- находит своего клиента.
--   * client_qr_tokens — коды покупателя: только sha256 (в QR — 256 бит
--     случайных, без личных данных), срок не больше 5 минут, одноразовый
--     (used_at), новый гасит прежний (revoked_at).
--   * client_qr_scans — каждая попытка скана: магазин, сотрудник, результат;
--     человек — только когда код найден. Из неё — лимит попыток сотрудника и
--     событие qr в «Кто смотрел».
--   * client_qr_issue — новый код (приложение покупателя, вход подтверждён);
--     лимит clientQr.issuePerHour.
--   * client_qr_status — свой код: действует, отсканирован (каким магазином),
--     устарел.
--   * org_client_qr_scan — скан в кабинете: роль clients.qrScan, магазин
--     может читать; лимит clientQr.scansPerMinute (неудачные считаются).
--     Свой клиент → personId; не клиент → только not_client (ни имени, ни id).
--     Истории, рейтинга и согласия скан не даёт (D-119, D-088).
--   * client_lookups — + событие qr («Отсканировал ваш QR»).
-- Таблицы роль API не читает: только эти функции.
-- Коды: 42501 — не та поверхность или нет права; RS404 — нет такого кода;
-- RS429 — лимит.
-- =============================================================================

create table public.client_qr_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users(id),
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  used_at      timestamptz,
  used_org_id  uuid references public.orgs(id),
  used_by      uuid references public.users(id),
  check (expires_at > created_at and expires_at <= created_at + interval '5 minutes'),
  check ((used_at is null) = (used_org_id is null) and (used_at is null) = (used_by is null))
);
--> statement-breakpoint
create index client_qr_tokens_user_idx on public.client_qr_tokens (user_id, created_at);
--> statement-breakpoint
create index client_qr_tokens_expires_idx on public.client_qr_tokens (expires_at);
--> statement-breakpoint
alter table public.client_qr_tokens enable row level security;
--> statement-breakpoint
create policy client_qr_tokens_admin_read on public.client_qr_tokens for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint

create table public.client_qr_scans (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id),
  user_id     uuid not null references public.users(id),
  person_id   uuid references public.persons(id),
  result      text not null check (result in ('client', 'not_client', 'expired')),
  created_at  timestamptz not null default now(),
  check ((person_id is null) = (result = 'expired'))
);
--> statement-breakpoint
create index client_qr_scans_user_idx on public.client_qr_scans (user_id, created_at);
--> statement-breakpoint
create index client_qr_scans_person_idx on public.client_qr_scans (person_id) where person_id is not null;
--> statement-breakpoint
alter table public.client_qr_scans enable row level security;
--> statement-breakpoint
create policy client_qr_scans_admin_read on public.client_qr_scans for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint

-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0061).
do $$
declare
  t text;
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  foreach t in array array['client_qr_tokens', 'client_qr_scans'] loop
    execute format('create policy %I on public.%I as restrictive for select using %s', t || '_org_open', t, read_ok);
    execute format('create policy %I on public.%I as restrictive for insert with check %s', t || '_org_insert', t, write_ok);
    execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                   t || '_org_update', t, write_ok, write_ok);
    execute format('create policy %I on public.%I as restrictive for delete using %s', t || '_org_delete', t, write_ok);
  end loop;
end
$$;
--> statement-breakpoint
revoke all on public.client_qr_tokens from app_api;
--> statement-breakpoint
revoke all on public.client_qr_scans from app_api;
--> statement-breakpoint

-- Новый код покупателя: прежние действующие гаснут, старые записи (сутки)
-- убираются. Лимит — clientQr.issuePerHour за скользящий час.
create or replace function public.client_qr_issue(p_hash text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  v_user uuid := public.app_user();
  v_id uuid := gen_random_uuid();
  v_expires timestamptz := pg_catalog.now()
    + pg_catalog.make_interval(secs => public.app_rule_int('clientQr.lifetimeSec'));
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'client_qr: хэш кода' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_qr_issue:' || v_user::text, 0));
  if (select count(*) from public.client_qr_tokens x
       where x.user_id = v_user and x.created_at > pg_catalog.now() - interval '1 hour')
     >= public.app_rule_int('clientQr.issuePerHour') then
    raise exception 'client_qr: слишком часто' using errcode = 'RS429';
  end if;
  update public.client_qr_tokens x set revoked_at = pg_catalog.now()
   where x.user_id = v_user and x.used_at is null and x.revoked_at is null
     and x.expires_at > pg_catalog.now();
  -- Уборка: коды старше суток не нужны ни для лимита, ни для экрана — свои и
  -- понемногу чужие (покупатель, который больше не открывает QR).
  delete from public.client_qr_tokens x
   where x.id in (select y.id from public.client_qr_tokens y
                   where y.expires_at < pg_catalog.now() - interval '1 day'
                   order by y.expires_at limit 200);
  insert into public.client_qr_tokens (id, user_id, token_hash, expires_at)
  values (v_id, v_user, p_hash, v_expires);
  return pg_catalog.jsonb_build_object('id', v_id, 'expiresAt', v_expires);
end
$$;
--> statement-breakpoint
revoke all on function public.client_qr_issue(text) from public;
--> statement-breakpoint
grant execute on function public.client_qr_issue(text) to app_api;
--> statement-breakpoint

-- Свой код: действует / отсканирован (каким магазином и когда) / устарел.
-- Чужой код — как несуществующий.
create or replace function public.client_qr_status(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  x public.client_qr_tokens;
  v_store text;
begin
  select * into x from public.client_qr_tokens q where q.id = p_id and q.user_id = public.app_user();
  if x.id is null then
    raise exception 'client_qr: кода нет' using errcode = 'RS404';
  end if;
  if x.used_at is not null then
    select o.name into v_store from public.orgs o where o.id = x.used_org_id;
    return pg_catalog.jsonb_build_object('status', 'scanned', 'store', v_store, 'scannedAt', x.used_at);
  end if;
  return pg_catalog.jsonb_build_object(
    'status', case when x.revoked_at is null and x.expires_at > pg_catalog.now() then 'active' else 'expired' end,
    'store', null, 'scannedAt', null);
end
$$;
--> statement-breakpoint
revoke all on function public.client_qr_status(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_qr_status(uuid) to app_api;
--> statement-breakpoint

-- Скан в кабинете. Попытка пишется всегда (лимит считает и неудачные),
-- поэтому «устарел» — ответ, а не исключение. Код гаснет атомарно (update …
-- returning): два скана одного кода — один успех.
create or replace function public.org_client_qr_scan(p_hash text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_status text;
  x public.client_qr_tokens;
  v_person uuid;
  v_result text;
begin
  if public.app_surface() is distinct from 'business' or v_user is null or v_org is null then
    raise exception 'client_qr: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = v_org;
  if v_status is null or not public.app_status_can(v_status, 'read') then
    raise exception 'client_qr: магазин не работает' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members m
                  where m.org_id = v_org and m.user_id = v_user and m.status = 'active'
                    and public.app_role_can(m.role, 'clients.qrScan')) then
    raise exception 'client_qr: сканирует касса магазина' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'client_qr: хэш кода' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_qr_scan:' || v_user::text, 0));
  if (select count(*) from public.client_qr_scans s
       where s.user_id = v_user and s.created_at > pg_catalog.now() - interval '1 minute')
     >= public.app_rule_int('clientQr.scansPerMinute') then
    raise exception 'client_qr: слишком часто' using errcode = 'RS429';
  end if;

  update public.client_qr_tokens q
     set used_at = pg_catalog.now(), used_org_id = v_org, used_by = v_user
   where q.token_hash = p_hash and q.used_at is null and q.revoked_at is null
     and q.expires_at > pg_catalog.now()
     -- Человек и вход активны — иначе код не гаснет и покупатель не видит «отсканировал».
     and exists (select 1 from public.persons p join public.users u on u.id = p.user_id
                  where p.user_id = q.user_id and p.status = 'active' and u.status = 'active')
  returning * into x;

  if x.id is not null then
    select p.id into v_person
      from public.persons p join public.users u on u.id = p.user_id
     where p.user_id = x.user_id and p.status = 'active' and u.status = 'active';
  end if;
  if v_person is null then
    v_result := 'expired';
  elsif exists (select 1 from public.org_clients oc where oc.org_id = v_org and oc.person_id = v_person) then
    v_result := 'client';
  else
    v_result := 'not_client';
  end if;

  insert into public.client_qr_scans (org_id, user_id, person_id, result)
  values (v_org, v_user, v_person, v_result);
  if v_person is not null then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'person.qr_scanned', 'person', v_person, p_ip,
            pg_catalog.jsonb_build_object('result', v_result));
  end if;
  return pg_catalog.jsonb_build_object(
    'result', v_result,
    'personId', case when v_result = 'client' then v_person end);
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_qr_scan(text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_qr_scan(text, inet) to app_api;
--> statement-breakpoint

-- «Кто смотрел» (как 0066) + событие qr: какой магазин отсканировал QR.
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
                 where g.person_id = v_person and g.status = 'pending' and g.method = 'passport'
                   and g.expires_at > pg_catalog.now()),
    'access', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'id', g.id, 'store', o.name, 'since', g.approved_at)
                 order by g.approved_at desc), '[]'::jsonb)
                 from public.lookup_grants g join public.orgs o on o.id = g.org_id
                where g.person_id = v_person and public.app_history_valid(g)),
    -- Закрытые человеком и не открытые снова: последняя закрытая запись магазина.
    'closed', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'id', g.id, 'store', o.name, 'closedAt', g.revoked_at)
                 order by g.revoked_at desc), '[]'::jsonb)
                 from public.lookup_grants g join public.orgs o on o.id = g.org_id
                where g.person_id = v_person and g.method = 'passport' and g.status = 'revoked'
                  and g.revoked_at is not null
                  and not exists (select 1 from public.lookup_grants x
                                   where x.org_id = g.org_id and x.person_id = g.person_id
                                     and (public.app_history_valid(x)
                                          or (x.status = 'pending' and x.expires_at > pg_catalog.now())
                                          or (x.status = 'revoked' and x.revoked_at > g.revoked_at)))),
    'log', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'kind', e.kind, 'store', e.store, 'at', e.at) order by e.at desc), '[]'::jsonb)
              from (select * from (
                      select 'view' as kind, o.name as store, v.created_at as at
                        from public.history_views v join public.orgs o on o.id = v.org_id
                       where v.person_id = v_person
                      union all
                      select case when g.status = 'pending' then 'expired'
                                  when g.reopened then 'reopened'
                                  when g.status = 'revoked' then 'approved' else g.status end,
                             o.name, coalesce(g.decided_at, g.expires_at, g.created_at)
                        from public.lookup_grants g join public.orgs o on o.id = g.org_id
                       where g.person_id = v_person
                         and (g.status <> 'pending' or g.expires_at <= pg_catalog.now())
                      union all
                      select 'revoked', o.name, g.revoked_at
                        from public.lookup_grants g join public.orgs o on o.id = g.org_id
                       where g.person_id = v_person and g.status = 'revoked'
                      union all
                      select 'qr', o.name, s.created_at
                        from public.client_qr_scans s join public.orgs o on o.id = s.org_id
                       where s.person_id = v_person) x
                     order by x.at desc limit 100) e));
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookups() from public;
--> statement-breakpoint
grant execute on function public.client_lookups() to app_api;
