-- =============================================================================
-- Миграция 0014 «clients»: клиенты магазина (E1.3, D-074; 03 §1.5, 08 §3,
-- 11 §5; условия ревью Б-3).
--
--   * Человек и его паспорт — общие для платформы; магазину видно только то,
--     что нужно для работы с его клиентом, и только функциями ниже:
--     роль API не читает из persons ничего, кроме id, user_id и статуса
--     (права на колонки), и ничего не пишет.
--   * Паспорт: шифртекст AES-256-GCM (API, контекст «passport:<id>»), поиск
--     дублей — HMAC на отдельном ключе (D-023), открыто — только 4 последние
--     цифры номера (passport_tail) для маскировки. Целиком — только
--     org_client_passport(), каждый просмотр — в audit_log.
--   * Завести нового — create_client; добавить человека, который уже есть на
--     платформе, — link_client, только с доказательством: паспорт, совпавший
--     по HMAC (условие ревью Б-3; по голому id нельзя).
--   * Телефон, который знает магазин, — org_clients.phone; чужие телефоны и
--     адреса, введённые другим магазином, в карточку не попадают.
--   * Права ролей и статусы — из app_rules() (D-073): clients.view,
--     clients.create, clients.edit, clients.passportReveal.
-- =============================================================================

alter table public.persons add column passport_tail text
  check (passport_tail ~ '^\d{4}$');
--> statement-breakpoint
alter table public.persons add constraint persons_passport_parts
  check ((passport_enc is null) = (passport_hash is null)
         and (passport_hash is null) = (passport_tail is null));
--> statement-breakpoint
alter table public.org_clients add column phone text check (phone ~ '^\+7\d{10}$');
--> statement-breakpoint
alter table public.org_clients add column updated_at timestamptz not null default now();
--> statement-breakpoint
create index org_clients_org_created on public.org_clients (org_id, created_at desc);
--> statement-breakpoint

-- Роль API: из persons — только связь с пользователем и статус; остальное —
-- функциями. person_phones — только чтение своего номера (политика self).
revoke all on public.persons from app_api;
--> statement-breakpoint
grant select (id, user_id, status, merged_into) on public.persons to app_api;
--> statement-breakpoint
revoke insert, update, delete on public.person_phones from app_api;
--> statement-breakpoint
-- Телефоны своих клиентов магазин берёт из org_clients.phone (то, что ввёл он
-- сам), а не из общих телефонов человека: там номера других магазинов.
drop policy person_phones_org_clients on public.person_phones;
--> statement-breakpoint
-- org_clients — только чтение: заметку меняет org_client_set_note, клиента
-- добавляют create_client / link_client. UPDATE person_id был бы тем же
-- запрещённым INSERT чужого человека (ревью E1.3, В-5).
revoke insert, update, delete on public.org_clients from app_api;
--> statement-breakpoint

-- Общая проверка: сотрудник выбранного магазина в кабинете, роль разрешает
-- действие, статус магазина — возможность (ORG_ACTIONS / ORG_ACTION_NEEDS).
create or replace function public.app_client_guard(p_action text, p_capability text)
returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
begin
  if public.app_surface() is distinct from 'business' or public.app_user() is null
     or public.app_org() is null then
    raise exception 'clients: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = public.app_org();
  if v_status is null or not public.app_status_can(v_status, p_capability) then
    raise exception 'clients: магазину сейчас нельзя' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members m
                  where m.org_id = public.app_org() and m.user_id = public.app_user()
                    and m.status = 'active' and public.app_role_can(m.role, p_action)) then
    raise exception 'clients: роли нельзя %', p_action using errcode = '42501';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_client_guard(text, text) from public;
--> statement-breakpoint

-- Начало московских суток — для дневных лимитов (как в find_person_by_phone).
create or replace function public.app_msk_day_start() returns timestamptz
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select (date_trunc('day', now() at time zone 'Europe/Moscow')) at time zone 'Europe/Moscow' $$;
--> statement-breakpoint

-- Сколько клиентов магазин добавил сегодня (новых и по паспорту) и сколько
-- проверок паспорта не дали результата — для лимитов create_client и
-- link_client.
create or replace function public.app_clients_added_today(p_org uuid) returns bigint
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select count(*) from public.audit_log a
   where a.actor_org_id = p_org and a.action in ('client.create', 'client.link')
     and a.created_at >= public.app_msk_day_start()
$$;
--> statement-breakpoint
revoke all on function public.app_clients_added_today(uuid) from public;
--> statement-breakpoint
create or replace function public.app_passport_probes_today(p_org uuid) returns bigint
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select count(*) from public.audit_log a
   where a.actor_org_id = p_org and a.action in ('client.link_denied', 'client.passport_taken')
     and a.created_at >= public.app_msk_day_start()
$$;
--> statement-breakpoint
revoke all on function public.app_passport_probes_today(uuid) from public;
--> statement-breakpoint

-- Новый человек + телефон + карточка магазина, одной транзакцией.
-- Ответ — исход: created; phone_taken — номер у человека платформы, его
-- добавляют по паспорту (link_client); passport_taken — паспорт уже на
-- платформе; lookup_limit — исчерпан лимит поиска (D-072). «Занято» — не
-- ошибка, а строка: запись в журнал должна остаться, и это ответ на вопрос
-- «есть ли такой человек», он идёт в те же лимиты, что поиск и проверка
-- паспорта (ревью E1.3: К-1, В-3). Ошибки: 42501, 22023, RS429 — лимит новых
-- клиентов или проверок паспорта на сегодня.
create or replace function public.create_client(
  p_id uuid,
  p_last text,
  p_first text,
  p_middle text,
  p_birth date,
  p_phone text,
  p_passport_enc bytea,
  p_passport_hash bytea,
  p_passport_tail text,
  p_address text,
  p_note text,
  p_ip inet
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_status text;
  v_day timestamptz := public.app_msk_day_start();
  v_last text := btrim(coalesce(p_last, ''));
  v_first text := btrim(coalesce(p_first, ''));
  v_middle text := nullif(btrim(coalesce(p_middle, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.app_client_guard('clients.create', 'lookup');
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'create_client: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  if p_id is null or char_length(v_last) not between 1 and public.app_rule_int('clients.nameMax')
     or char_length(v_first) not between 1 and public.app_rule_int('clients.nameMax')
     or (v_middle is not null and char_length(v_middle) > public.app_rule_int('clients.nameMax')) then
    raise exception 'create_client: ФИО' using errcode = '22023';
  end if;
  if p_phone is null or p_phone !~ '^\+79\d{9}$' then
    raise exception 'create_client: телефон' using errcode = '22023';
  end if;
  if p_birth is not null and (p_birth > current_date or p_birth < date '1900-01-01') then
    raise exception 'create_client: дата рождения' using errcode = '22023';
  end if;
  if (p_passport_enc is null) <> (p_passport_hash is null)
     or (p_passport_hash is null) <> (p_passport_tail is null)
     or (p_passport_hash is not null and pg_catalog.octet_length(p_passport_hash) <> 32) then
    raise exception 'create_client: паспорт' using errcode = '22023';
  end if;
  if (v_address is not null and char_length(v_address) > public.app_rule_int('clients.addressMax'))
     or (v_note is not null and char_length(v_note) > public.app_rule_int('clients.noteMax')) then
    raise exception 'create_client: длина' using errcode = '22023';
  end if;

  select o.status into v_status from public.orgs o where o.id = v_org;
  -- Замки: на магазин (лимиты), на номер и на паспорт (двое не заведут одного
  -- человека одновременно).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_create:' || v_org::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_phone:' || p_phone, 0));
  if p_passport_hash is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('person_passport:' || pg_catalog.encode(p_passport_hash, 'hex'), 0));
  end if;
  if public.app_clients_added_today(v_org) >= public.app_rule_int('clients.createPerOrgDay.' || v_status) then
    raise exception 'create_client: лимит новых клиентов на сегодня' using errcode = 'RS429';
  end if;

  if p_passport_hash is not null then
    if public.app_passport_probes_today(v_org) >= public.app_rule_int('clients.linkFailsPerOrgDay') then
      raise exception 'create_client: лимит проверок паспорта на сегодня' using errcode = 'RS429';
    end if;
    if exists (select 1 from public.persons p where p.passport_hash = p_passport_hash) then
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
      values (v_user, v_org, 'client.passport_taken', 'person', p_ip,
              pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4)));
      return 'passport_taken';
    end if;
  end if;
  -- Без паспорта ответ «номер занят / свободен» — это поиск человека (D-072):
  -- лимиты поиска проверяются до того, как смотреть номер, иначе после
  -- исчерпания лимита создание отвечало бы на тот же вопрос (ревью E1.3, В-3).
  if p_passport_hash is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup:' || v_org::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup_user:' || v_user::text, 0));
    if (select count(*) from public.audit_log a
         where a.actor_org_id = v_org and a.action = 'person.lookup' and a.created_at >= v_day)
         >= coalesce(public.app_rule_int('personLookup.perOrgDay.' || v_status), 0)
       or (select count(*) from public.audit_log a
            where a.actor_user_id = v_user and a.action = 'person.lookup' and a.created_at >= v_day)
         >= public.app_rule_int('personLookup.perUserDay') then
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
      values (v_user, v_org, 'person.lookup_denied', 'person', p_ip,
              pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4), 'via', 'create'));
      return 'lookup_limit';
    end if;
    -- Номер уже у человека платформы: второго без паспорта не заводим (дубли
    -- ломают общую историю); с паспортом — можно: номер не удостоверяет
    -- личность, его могли передать.
    if exists (select 1 from public.person_phones ph join public.persons p on p.id = ph.person_id
                where ph.phone = p_phone and p.status = 'active') then
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
      values (v_user, v_org, 'person.lookup', 'person', p_ip,
              pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4), 'found', true,
                                            'via', 'create'));
      return 'phone_taken';
    end if;
  end if;

  insert into public.persons (id, last_name, first_name, middle_name, birth_date,
                              passport_enc, passport_hash, passport_tail,
                              registration_address, created_by_org_id)
  values (p_id, v_last, v_first, v_middle, p_birth,
          p_passport_enc, p_passport_hash, p_passport_tail, v_address, v_org);
  insert into public.person_phones (person_id, phone, is_primary, added_by_org_id)
  values (p_id, p_phone, true, v_org);
  insert into public.org_clients (org_id, person_id, phone, note, created_by)
  values (v_org, p_id, p_phone, v_note, v_user);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'client.create', 'person', p_id, p_ip,
          pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4),
                                        'passport', p_passport_hash is not null));
  return 'created';
end
$$;
--> statement-breakpoint
revoke all on function public.create_client(uuid, text, text, text, date, text, bytea, bytea, text, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.create_client(uuid, text, text, text, date, text, bytea, bytea, text, text, text, inet) to app_api;
--> statement-breakpoint

-- Человек уже на платформе → клиент магазина. Доказательство — паспорт,
-- совпавший по HMAC, и фамилия (norm_name): продавец держит документ в руках
-- и видит, чей он (ревью Б-3; E1.3 В-1 — по одним серии и номеру чужие
-- данные не отдаются). Неудача — одинаковый ответ «не совпало» и запись в
-- журнал; неудачи и «паспорт уже есть» при создании — один дневной лимит,
-- успешные добавления — в лимит новых клиентов.
-- Ответ: id человека или null (не совпало). Ошибки: 42501, 22023, RS429.
create or replace function public.link_client(p_phone text, p_last text, p_passport_hash bytea, p_ip inet)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_status text;
  v_person uuid;
begin
  perform public.app_client_guard('clients.create', 'lookup');
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'link_client: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  if p_phone is null or p_phone !~ '^\+79\d{9}$' or p_passport_hash is null
     or pg_catalog.octet_length(p_passport_hash) <> 32
     or char_length(btrim(coalesce(p_last, ''))) not between 1 and public.app_rule_int('clients.nameMax') then
    raise exception 'link_client: телефон, фамилия и паспорт' using errcode = '22023';
  end if;
  select o.status into v_status from public.orgs o where o.id = v_org;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_create:' || v_org::text, 0));
  if public.app_passport_probes_today(v_org) >= public.app_rule_int('clients.linkFailsPerOrgDay')
     or public.app_clients_added_today(v_org) >= public.app_rule_int('clients.createPerOrgDay.' || v_status) then
    raise exception 'link_client: лимит на сегодня' using errcode = 'RS429';
  end if;

  select p.id into v_person from public.persons p
   where p.passport_hash = p_passport_hash and p.status = 'active'
     and public.norm_name(p.last_name) = public.norm_name(btrim(p_last));
  if v_person is null then
    -- Наружу ответ один — «не совпало». Админке (журнал магазину не виден) —
    -- признак «паспорт есть, фамилия другая»: так находится чужой захват
    -- паспорта или опечатка первого магазина (ревью E1.3, Н-1; разбор — D-074).
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    select v_user, v_org, 'client.link_denied', 'person', p.id, p_ip,
           pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4),
                                         'passportKnown', p.id is not null)
      from (select null::uuid as dummy) d
      left join public.persons p on p.passport_hash = p_passport_hash;
    return null;
  end if;

  insert into public.org_clients (org_id, person_id, phone, created_by)
  values (v_org, v_person, p_phone, v_user)
  on conflict (org_id, person_id) do nothing;
  if found then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'client.link', 'person', v_person, p_ip,
            pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4)));
  end if;
  return v_person;
end
$$;
--> statement-breakpoint
revoke all on function public.link_client(text, text, bytea, inet) from public;
--> statement-breakpoint
grant execute on function public.link_client(text, text, bytea, inet) to app_api;
--> statement-breakpoint

-- Список клиентов магазина с поиском: ФИО (norm_name: Ӏ = I = 1 = l, ё = е)
-- или цифры телефона (от трёх, в том числе последние). Наружу — без паспорта
-- и без чужих телефонов и адресов.
create or replace function public.org_client_list(p_q text, p_limit int, p_offset int)
returns table (person_id uuid, last_name text, first_name text, middle_name text, phone text,
               passport_tail text, created_at timestamptz, total bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_name text := case when v_q is null then null else public.norm_name(v_q) end;
  v_digits text := nullif(pg_catalog.regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
begin
  perform public.app_client_guard('clients.view', 'read');
  return query
  select p.id, p.last_name, p.first_name, p.middle_name, c.phone, p.passport_tail, c.created_at,
         count(*) over ()
    from public.org_clients c
    join public.persons p on p.id = c.person_id
   where c.org_id = public.app_org()
     and (v_q is null
          or pg_catalog.strpos(public.norm_name(p.last_name || ' ' || p.first_name || ' '
                                                || coalesce(p.middle_name, '')), v_name) > 0
          or (v_digits is not null and char_length(v_digits) >= 3
              and pg_catalog.strpos(c.phone, v_digits) > 0))
   order by c.created_at desc, p.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_list(text, int, int) from public;
--> statement-breakpoint
grant execute on function public.org_client_list(text, int, int) to app_api;
--> statement-breakpoint

-- Карточка своего клиента. Адрес — только если человека завёл этот магазин
-- (адрес ввёл он сам); телефон — тот, что знает магазин.
create or replace function public.org_client_card(p_person uuid)
returns table (person_id uuid, last_name text, first_name text, middle_name text,
               birth_date date, phone text, address text, passport_tail text,
               note text, created_at timestamptz, created_here boolean)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_client_guard('clients.view', 'read');
  return query
  select p.id, p.last_name, p.first_name, p.middle_name, p.birth_date, c.phone,
         case when p.created_by_org_id = c.org_id then p.registration_address end,
         p.passport_tail, c.note, c.created_at, p.created_by_org_id = c.org_id
    from public.org_clients c
    join public.persons p on p.id = c.person_id
   where c.org_id = public.app_org() and c.person_id = p_person;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_card(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_client_card(uuid) to app_api;
--> statement-breakpoint

-- Паспорт целиком (шифртекст — расшифровывает API) — только своему клиенту и
-- только магазину, который паспорт вписал (11 §5; ревью E1.3 В-1), ролям
-- clients.passportReveal в работающем магазине (В-2), с дневным лимитом
-- просмотров; каждый раз — запись в audit_log.
-- Ответ: шифртекст или null (паспорта нет). Ошибки: 42501, RS403 — паспорт
-- вписал другой магазин, RS429 — лимит просмотров.
create or replace function public.org_client_passport(p_person uuid, p_ip inet)
returns bytea
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_enc bytea;
  v_own boolean;
  v_day timestamptz := public.app_msk_day_start();
begin
  perform public.app_client_guard('clients.passportReveal', 'passportReveal');
  select p.passport_enc, p.created_by_org_id = c.org_id into v_enc, v_own
    from public.org_clients c join public.persons p on p.id = c.person_id
   where c.org_id = public.app_org() and c.person_id = p_person;
  if v_enc is null then
    return null;
  end if;
  if not v_own then
    raise exception 'org_client_passport: паспорт вписал другой магазин' using errcode = 'RS403';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('passport_view:' || public.app_org()::text, 0));
  if (select count(*) from public.audit_log a
       where a.actor_org_id = public.app_org() and a.action = 'client.passport_view' and a.created_at >= v_day)
       >= public.app_rule_int('clients.passportViewsPerOrgDay')
     or (select count(*) from public.audit_log a
          where a.actor_user_id = public.app_user() and a.action = 'client.passport_view' and a.created_at >= v_day)
       >= public.app_rule_int('clients.passportViewsPerUserDay') then
    raise exception 'org_client_passport: лимит просмотров на сегодня' using errcode = 'RS429';
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip)
  values (public.app_user(), public.app_org(), 'client.passport_view', 'person', p_person, p_ip);
  return v_enc;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_passport(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_passport(uuid, inet) to app_api;
--> statement-breakpoint

-- Заметка магазина о клиенте (clients.edit). Только своя карточка.
create or replace function public.org_client_set_note(p_person uuid, p_note text, p_ip inet)
returns boolean
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.app_client_guard('clients.edit', 'write');
  if v_note is not null and char_length(v_note) > public.app_rule_int('clients.noteMax') then
    raise exception 'org_client_set_note: длина' using errcode = '22023';
  end if;
  update public.org_clients c set note = v_note, updated_at = now()
   where c.org_id = public.app_org() and c.person_id = p_person;
  if not found then
    return false;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip)
  values (public.app_user(), public.app_org(), 'client.update', 'person', p_person, p_ip);
  return true;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_set_note(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_set_note(uuid, text, inet) to app_api;
--> statement-breakpoint

-- Поиск по телефону (D-072): человек с подтверждённым номером — раньше
-- остальных, затем самая ранняя запись. Паспорт, вписанный магазином, не
-- поднимает запись: его никто не проверял, и магазин, заведший фиктивного
-- человека с чужим номером и выдуманным паспортом, подменял бы «Имя Ф.» для
-- всех (ревью E1.3, В-4). Подтверждение номера клиентом — фаза 2 (05 §1.1).
create or replace function public.find_person_by_phone(p_phone text, p_ip inet)
-- «is_found», а не «found»: FOUND в PL/pgSQL — служебная переменная.
returns table (person_id uuid, is_found boolean, display_name text, is_client boolean,
               left_today int, limited boolean)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_org uuid := public.app_org();
  v_status text;
  v_limit int;
  v_used int;
  v_used_user int;
  v_person uuid;
  v_first text;
  v_last text;
  v_client boolean;
  v_user_limit int := public.app_rule_int('personLookup.perUserDay');
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Europe/Moscow')) at time zone 'Europe/Moscow';
begin
  if public.app_surface() is distinct from 'business' or v_user is null or v_org is null then
    raise exception 'find_person_by_phone: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = v_org;
  if v_status is null or not public.app_status_can(v_status, 'lookup') then
    raise exception 'find_person_by_phone: магазин не может заводить клиентов' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members m
                  where m.org_id = v_org and m.user_id = v_user and m.status = 'active'
                    and public.app_role_can(m.role, 'persons.lookup')) then
    raise exception 'find_person_by_phone: искать могут владелец и продавец' using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\+79\d{9}$' then
    raise exception 'find_person_by_phone: телефон в виде +79XXXXXXXXX' using errcode = '22023';
  end if;
  -- Лимит держится на снимке каждого оператора (как в register_org).
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'find_person_by_phone: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;

  v_limit := coalesce(public.app_rule_int('personLookup.perOrgDay.' || v_status), 0);
  -- Замки на магазин и на человека: параллельные запросы не проскочат лимиты.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup:' || v_org::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup_user:' || v_user::text, 0));
  select count(*) into v_used from public.audit_log a
   where a.actor_org_id = v_org and a.action = 'person.lookup' and a.created_at >= v_day_start;
  select count(*) into v_used_user from public.audit_log a
   where a.actor_user_id = v_user and a.action = 'person.lookup' and a.created_at >= v_day_start;
  if v_used >= v_limit or v_used_user >= v_user_limit then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
    values (v_user, v_org, 'person.lookup_denied', 'person', p_ip,
            pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4),
                                          'byUser', v_used_user >= v_user_limit));
    person_id := null; is_found := false; display_name := null; is_client := false;
    left_today := 0; limited := true;
    return next;
    return;
  end if;

  select p.id, p.first_name, p.last_name into v_person, v_first, v_last
    from public.person_phones ph join public.persons p on p.id = ph.person_id
   where ph.phone = p_phone and p.status = 'active'
   order by ph.verified_at desc nulls last, ph.is_primary desc, p.created_at
   limit 1;
  v_client := v_person is not null and exists (
    select 1 from public.org_clients c where c.org_id = v_org and c.person_id = v_person);

  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'person.lookup', 'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4), 'found', v_person is not null));

  is_found := v_person is not null;
  is_client := coalesce(v_client, false);
  person_id := case when is_client then v_person end;
  -- «Мурад А.»: достаточно, чтобы продавец спросил «это вы?», и не раскрывает
  -- фамилию и историю тому, у кого человек ещё не клиент.
  display_name := case when v_person is null then null
                       else v_first || coalesce(' ' || left(v_last, 1) || '.', '') end;
  left_today := greatest(0, least(v_limit - v_used, v_user_limit - v_used_user) - 1);
  limited := false;
  return next;
end
$$;
