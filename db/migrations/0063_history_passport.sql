-- =============================================================================
-- Миграция 0063 «history_passport»: история — только магазину, который ввёл
-- паспорт человека, и только после того, как человек подтвердил в приложении,
-- что дал паспорт этому магазину (решение владельца 13.11.2026, D-119; правит
-- D-116 и D-117). Рейтинг самому человеку не показываем.
--   * org_passport_entries — магазин ввёл паспорт: create_client с паспортом
--     или link_client (добавить можно только по совпавшему паспорту, 0014).
--     Пишет триггер на org_clients — других путей добавить клиента нет.
--   * Вопрос человеку — lookup_grants с method = 'passport': «Магазин X ввёл
--     ваш паспорт — это вы дали?» на «Главной». «Да, я дал» — это и есть
--     согласие, и оно **бессрочное**: действует, пока человек сам не нажмёт
--     «Закрыть доступ» (client_lookup_revoke, статус 'revoked', запись в аудит
--     person.history_revoked; магазин теряет сводку сразу, спросить снова не
--     может). Ни 30 дней, ни продления договором. «Нет, не давал» — отказ,
--     запись в аудит person.passport_denied и алерт админки (возможное чужое
--     использование паспорта). Вопрос ждёт history.passportAskDays.
--   * Звонок и код (sms_code) и запрос в приложении без паспорта (push) больше
--     не дают доступа: app_history_valid требует method = 'passport'; функции
--     кода и номера сняты. Нет приложения — нет доступа.
--   * «Мой рейтинг» покупателю закрыт: client_trust снята, политики чтения
--     покупателем — тоже. Магазину — только уровень в сводке (0062).
--   * Сотрудник магазина не отвечает за клиента своего магазина (вошёл в
--     приложение покупателя с номером, который сам вписал): RSH09 и аудит
--     person.passport_self_answer. Вторая SIM-карта — остаточный риск привязки
--     (D-079), записан в D-119.
--   * Человек удалил аккаунт (persons.user_id → null) — его доступы закрыты
--     (revoked): «Закрыть доступ» нажать уже некому.
--   * Вопрос, ушедший сам при вводе паспорта (lookup_grants.auto), не тратит
--     лимит history.perOrgDay и не идёт в алерт «запросов без договора».
--   * Сводка (как 0062) отдаёт consentSince вместо срока согласия.
-- Коды отказов: RSH06 — магазин не вводил паспорт; RSH07 — человек ответил
-- «не давал»; RSH08 — человек закрыл доступ; RSH09 — отвечает сотрудник магазина.
-- =============================================================================

alter table public.lookup_grants drop constraint if exists lookup_grants_method_check;
--> statement-breakpoint
alter table public.lookup_grants add constraint lookup_grants_method_check
  check (method in ('push', 'sms_code', 'passport'));
--> statement-breakpoint
alter table public.lookup_grants drop constraint if exists lookup_grants_status_check;
--> statement-breakpoint
alter table public.lookup_grants add constraint lookup_grants_status_check
  check (status in ('pending', 'approved', 'denied', 'expired', 'revoked'));
--> statement-breakpoint
alter table public.lookup_grants add column revoked_at timestamptz,
  add column auto boolean not null default false;
--> statement-breakpoint

create table public.org_passport_entries (
  org_id      uuid not null references public.orgs(id),
  person_id   uuid not null references public.persons(id),
  entered_by  uuid references public.users(id),
  created_at  timestamptz not null default now(),
  primary key (org_id, person_id)
);
--> statement-breakpoint
create index org_passport_entries_person_idx on public.org_passport_entries (person_id);
--> statement-breakpoint
alter table public.org_passport_entries enable row level security;
--> statement-breakpoint
create policy org_passport_entries_admin_read on public.org_passport_entries for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0061).
do $$
declare
  t text := 'org_passport_entries';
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
revoke all on public.org_passport_entries from app_api;
--> statement-breakpoint

-- Вопрос «это вы дали паспорт?»: ожидающий у магазина — один; ждёт
-- history.passportAskDays. Запись в аудит — как запрос истории.
create or replace function public.app_passport_ask(p_org uuid, p_person uuid, p_user uuid, p_ip inet,
                                                   p_auto boolean)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_id uuid := gen_random_uuid();
begin
  if p_user is null then
    return null;
  end if;
  update public.lookup_grants set status = 'expired', decided_at = pg_catalog.now()
   where org_id = p_org and person_id = p_person and status = 'pending';
  insert into public.lookup_grants (id, org_id, person_id, requested_by, method, status, expires_at, auto)
  values (v_id, p_org, p_person, p_user, 'passport', 'pending',
          pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('history.passportAskDays')),
          p_auto);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (p_user, p_org, 'person.history_request', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('method', 'passport', 'grantId', v_id, 'auto', p_auto));
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.app_passport_ask(uuid, uuid, uuid, inet, boolean) from public;
--> statement-breakpoint

-- Клиент добавлен — паспорт введён, если он у человека есть (create_client с
-- паспортом или link_client по паспорту): запись и вопрос человеку.
create or replace function public.app_org_clients_passport() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if exists (select 1 from public.persons p where p.id = new.person_id and p.passport_hash is not null) then
    insert into public.org_passport_entries (org_id, person_id, entered_by)
    values (new.org_id, new.person_id, new.created_by)
    on conflict (org_id, person_id) do nothing;
    if found then
      perform public.app_passport_ask(new.org_id, new.person_id, new.created_by, null, true);
    end if;
  end if;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_org_clients_passport() from public;
--> statement-breakpoint
create trigger org_clients_passport after insert on public.org_clients
  for each row execute function public.app_org_clients_passport();
--> statement-breakpoint

-- Уже добавленные клиенты с паспортом: запись и вопрос (демо и тестовые базы).
insert into public.org_passport_entries (org_id, person_id, entered_by, created_at)
select oc.org_id, oc.person_id, oc.created_by, oc.created_at
  from public.org_clients oc join public.persons p on p.id = oc.person_id
 where p.passport_hash is not null
on conflict do nothing;
--> statement-breakpoint
insert into public.lookup_grants (org_id, person_id, requested_by, method, status, expires_at, auto)
select e.org_id, e.person_id, e.entered_by, 'passport', 'pending',
       pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('history.passportAskDays')), true
  from public.org_passport_entries e
 where e.entered_by is not null;
--> statement-breakpoint

-- Действующее согласие — только подтверждение паспорта (D-119): «Да, я дал»,
-- и человек не закрыл доступ. Срока нет.
create or replace function public.app_history_valid(g public.lookup_grants) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select g.method = 'passport' and g.status = 'approved'
$$;
--> statement-breakpoint
revoke all on function public.app_history_valid(public.lookup_grants) from public;
--> statement-breakpoint

-- Состояние для карточки клиента: ввёл ли магазин паспорт, ждём ли ответа,
-- действует ли согласие, ответил ли человек «не давал».
create or replace function public.app_history_state(p_org uuid, p_person uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g public.lookup_grants;
  v_status text := 'none';
  v_day_start timestamptz := public.app_business_day_start();
  v_entered boolean := exists (select 1 from public.org_passport_entries e
                                where e.org_id = p_org and e.person_id = p_person);
  v_left int;
begin
  select * into g from public.lookup_grants x
   where x.org_id = p_org and x.person_id = p_person and public.app_history_valid(x)
   order by x.approved_at desc limit 1;
  if g.id is null then
    select * into g from public.lookup_grants x
     where x.org_id = p_org and x.person_id = p_person and x.method = 'passport'
     order by x.created_at desc limit 1;
  end if;
  if g.id is not null then
    v_status := case when g.status = 'pending' and g.expires_at <= pg_catalog.now() then 'expired'
                     else g.status end;
  end if;
  v_left := greatest(0, public.app_rule_int('history.perOrgDay') - (
              select count(*) from public.lookup_grants x
               where x.org_id = p_org and x.created_at >= v_day_start and not x.auto)::int);
  return pg_catalog.jsonb_build_object(
    'status', v_status,
    'requestId', g.id,
    'expiresAt', case when v_status = 'pending' then g.expires_at end,
    'approvedAt', case when v_status = 'approved' then g.approved_at end,
    'hasApp', exists (select 1 from public.persons p where p.id = p_person and p.user_id is not null),
    'passportEntered', v_entered,
    'canAsk', v_entered and v_status in ('none', 'expired') and v_left > 0,
    'leftToday', v_left);
end
$$;
--> statement-breakpoint
revoke all on function public.app_history_state(uuid, uuid) from public;
--> statement-breakpoint

drop function if exists public.org_history_request(uuid, text, uuid, text, int, inet);
--> statement-breakpoint
drop function if exists public.org_history_code_confirm(uuid, uuid, text, inet);
--> statement-breakpoint
drop function if exists public.app_history_phone(uuid, uuid);
--> statement-breakpoint

-- Спросить снова (вопрос истёк без ответа): только магазин, который ввёл
-- паспорт; после «не давал» и после «Закрыть доступ» — нельзя. Лимит
-- history.perOrgDay.
create or replace function public.org_history_request(p_person uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_history_guard();
  v_user uuid := public.app_user();
  v_state jsonb;
  v_used int;
begin
  perform public.app_history_client(v_org, p_person);
  if not exists (select 1 from public.org_passport_entries e where e.org_id = v_org and e.person_id = p_person) then
    raise exception 'history: магазин не вводил паспорт клиента' using errcode = 'RSH06';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('history_request:' || v_org::text, 0));
  v_state := public.app_history_state(v_org, p_person);
  if v_state ->> 'status' = 'denied' then
    raise exception 'history: клиент ответил, что паспорт не давал' using errcode = 'RSH07';
  end if;
  if v_state ->> 'status' = 'revoked' then
    raise exception 'history: клиент закрыл доступ' using errcode = 'RSH08';
  end if;
  if v_state ->> 'status' in ('pending', 'approved') then
    return pg_catalog.jsonb_build_object('limited', false, 'state', v_state);
  end if;
  select count(*) into v_used from public.lookup_grants x
   where x.org_id = v_org and x.created_at >= public.app_business_day_start() and not x.auto;
  if v_used >= public.app_rule_int('history.perOrgDay') then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'person.history_denied', 'person', p_person, p_ip,
            pg_catalog.jsonb_build_object('method', 'passport'));
    return pg_catalog.jsonb_build_object('limited', true);
  end if;
  perform public.app_passport_ask(v_org, p_person, v_user, p_ip, false);
  return pg_catalog.jsonb_build_object('limited', false, 'state', public.app_history_state(v_org, p_person));
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_request(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_request(uuid, inet) to app_api;
--> statement-breakpoint

-- Покупатель: вопросы «это вы дали паспорт?», у кого есть доступ (с кнопкой
-- «Закрыть доступ») и «Кто смотрел» (как 0061; старые запросы без паспорта в
-- ожидающих не показываются — ответ на них ничего не даёт).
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
    'log', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'kind', e.kind, 'store', e.store, 'at', e.at) order by e.at desc), '[]'::jsonb)
              from (select * from (
                      select 'view' as kind, o.name as store, v.created_at as at
                        from public.history_views v join public.orgs o on o.id = v.org_id
                       where v.person_id = v_person
                      union all
                      select case when g.status = 'pending' then 'expired'
                                  when g.status = 'revoked' then 'approved' else g.status end,
                             o.name, coalesce(g.decided_at, g.expires_at, g.created_at)
                        from public.lookup_grants g join public.orgs o on o.id = g.org_id
                       where g.person_id = v_person
                         and (g.status <> 'pending' or g.expires_at <= pg_catalog.now())
                      union all
                      select 'revoked', o.name, g.revoked_at
                        from public.lookup_grants g join public.orgs o on o.id = g.org_id
                       where g.person_id = v_person and g.status = 'revoked') x
                     order by x.at desc limit 100) e));
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookups() from public;
--> statement-breakpoint
grant execute on function public.client_lookups() to app_api;
--> statement-breakpoint

-- Ответ покупателя (как 0061): «Да, я дал» — бессрочное согласие с версией
-- текста (valid_until пустой); «Нет, не давал» — отказ и person.passport_denied (алерт
-- админки). Только вопросы о паспорте.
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
  select * into g from public.lookup_grants x
   where x.id = p_id and x.person_id = v_person and x.method = 'passport' for update;
  if g.id is null then
    raise exception 'history: запроса нет' using errcode = 'RS404';
  end if;
  if g.status = v_answer and g.decided_at is not null then
    return pg_catalog.jsonb_build_object('id', g.id, 'status', g.status);
  end if;
  if g.status <> 'pending' or g.expires_at <= pg_catalog.now() then
    raise exception 'history: запрос уже не действует' using errcode = 'RS412';
  end if;
  -- Сотрудник магазина отвечает за клиента своего магазина (сам вписал номер и
  -- вошёл с ним в приложение) — нельзя; в аудит для проверки (ревью D-119).
  if exists (select 1 from public.org_members m
              where m.org_id = g.org_id and m.user_id = public.app_user() and m.status <> 'disabled') then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), null, 'person.passport_self_answer', 'person', v_person, p_ip,
            pg_catalog.jsonb_build_object('grantId', g.id, 'orgId', g.org_id));
    return pg_catalog.jsonb_build_object('id', g.id, 'status', 'self');
  end if;
  if p_allow then
    update public.lookup_grants
       set status = 'approved', approved_at = pg_catalog.now(), decided_at = pg_catalog.now(),
           valid_until = null, consent_version = p_version, answer_ip = p_ip
     where id = g.id;
  else
    update public.lookup_grants set status = 'denied', decided_at = pg_catalog.now(), answer_ip = p_ip
     where id = g.id;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null,
          case when p_allow then 'person.history_approved' else 'person.passport_denied' end,
          'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('method', 'passport', 'grantId', g.id, 'orgId', g.org_id,
                                        'consentVersion', case when p_allow then p_version end));
  return pg_catalog.jsonb_build_object('id', g.id, 'status', v_answer);
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookup_answer(uuid, boolean, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_lookup_answer(uuid, boolean, text, inet) to app_api;
--> statement-breakpoint

-- «Закрыть доступ» (D-119): покупатель забирает у магазина доступ к сводке —
-- сразу (app_history_valid больше не пускает, открытые просмотры гаснут).
-- Только своё подтверждённое согласие; повтор — тот же ответ; запись в аудит.
create or replace function public.client_lookup_revoke(p_id uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  g public.lookup_grants;
begin
  select * into g from public.lookup_grants x
   where x.id = p_id and x.person_id = v_person and x.method = 'passport' for update;
  if g.id is null then
    raise exception 'history: запроса нет' using errcode = 'RS404';
  end if;
  if g.status = 'revoked' then
    return pg_catalog.jsonb_build_object('id', g.id, 'status', g.status);
  end if;
  if g.status <> 'approved' then
    raise exception 'history: доступа нет' using errcode = 'RS412';
  end if;
  update public.lookup_grants set status = 'revoked', revoked_at = pg_catalog.now()
   where id = g.id;
  update public.history_views set expires_at = pg_catalog.now()
   where org_id = g.org_id and person_id = g.person_id and expires_at > pg_catalog.now();
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null, 'person.history_revoked', 'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('grantId', g.id, 'orgId', g.org_id));
  return pg_catalog.jsonb_build_object('id', g.id, 'status', 'revoked');
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookup_revoke(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.client_lookup_revoke(uuid, inet) to app_api;
--> statement-breakpoint

-- Алерт обзора админки (как 0061) + «не давал паспорт» за
-- history.passportDeniedAlertDays: возможное чужое использование паспорта.
create or replace function public.admin_history_alerts() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_since timestamptz := pg_catalog.now() - interval '1 day';
  v_denied_since timestamptz := pg_catalog.now()
    - pg_catalog.make_interval(days => public.app_rule_int('history.passportDeniedAlertDays'));
begin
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
       where g.created_at >= v_since and not g.auto
       group by g.org_id
    ),
    lim as (
      select distinct l.actor_org_id as org_id from public.audit_log l
       where l.action = 'person.history_denied' and l.created_at >= v_since
    ),
    den as (
      select g.org_id, count(*)::int as denied from public.lookup_grants g
       where g.method = 'passport' and g.status = 'denied' and g.decided_at >= v_denied_since
       group by g.org_id
    ),
    ids as (
      select org_id from req union select org_id from lim union select org_id from den
    ),
    a as (
      select i.org_id, coalesce(r.requests, 0) as requests, coalesce(r.no_contract, 0) as no_contract,
             l.org_id is not null as limited, coalesce(d.denied, 0) as passport_denied
        from ids i
        left join req r on r.org_id = i.org_id
        left join lim l on l.org_id = i.org_id
        left join den d on d.org_id = i.org_id
    )
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'orgId', a.org_id, 'store', o.name, 'requests', a.requests,
             'noContract', a.no_contract, 'limited', a.limited, 'passportDenied', a.passport_denied)
             order by a.passport_denied desc, a.limited desc, a.no_contract desc, a.requests desc), '[]'::jsonb)
      from a join public.orgs o on o.id = a.org_id
     where a.limited or a.passport_denied > 0
        or a.no_contract >= public.app_rule_int('history.alertNoContract'));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_history_alerts() from public;
--> statement-breakpoint
grant execute on function public.admin_history_alerts() to app_api;
--> statement-breakpoint

-- «Мой рейтинг» покупателю закрыт (D-119): функции и политик чтения нет.
drop function if exists public.client_trust();
--> statement-breakpoint
drop policy if exists person_scores_client_read on public.person_scores;
--> statement-breakpoint
drop policy if exists person_score_history_client_read on public.person_score_history;
--> statement-breakpoint

-- Человек удалил аккаунт (0036/0039: persons.user_id → null): его доступы
-- закрыты — «Закрыть доступ» нажать уже некому (ревью D-119).
create or replace function public.app_persons_history_logout() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.lookup_grants set status = 'revoked', revoked_at = pg_catalog.now()
   where person_id = new.id and method = 'passport' and status = 'approved';
  if found then
    update public.history_views set expires_at = pg_catalog.now()
     where person_id = new.id and expires_at > pg_catalog.now();
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
    values (old.user_id, null, 'person.history_revoked', 'person', new.id,
            pg_catalog.jsonb_build_object('reason', 'account_deleted'));
  end if;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_persons_history_logout() from public;
--> statement-breakpoint
create trigger persons_history_logout after update of user_id on public.persons
  for each row when (old.user_id is not null and new.user_id is null)
  execute function public.app_persons_history_logout();
--> statement-breakpoint

-- Сводка (05 §3) — как в 0062, но вместо срока согласия — когда человек дал
-- доступ (consentSince): доступ бессрочный до «Закрыть доступ» (D-119). Просмотр — запись history_views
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
    -- Рейтинг (E2.2, D-117): магазину — только уровень, без баллов и причин.
    'ratingTier', coalesce(
      (select s.tier from public.person_scores s where s.person_id = p_person),
      public.app_rating_score(public.app_rating_facts(p_person)) ->> 'tier'),
    'watermark', pg_catalog.jsonb_build_object(
      'store', (select o.name from public.orgs o where o.id = v_org),
      'staff', (select coalesce(u.display_name, '') from public.users u where u.id = v.viewed_by),
      'at', v.created_at),
    'viewUntil', v.expires_at,
    'consentSince', g.approved_at);
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_summary(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_summary(uuid, inet) to app_api;
