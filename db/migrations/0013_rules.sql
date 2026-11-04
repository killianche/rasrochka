-- =============================================================================
-- Миграция 0013 «rules»: правила платформы в базе — из одного модуля
-- packages/rules (D-073). Роли, что можно в каждом статусе магазина и лимиты
-- функции и политики читают из app_rules(); её тело после каждой миграции
-- перезаписывает runMigrations значением sqlRules() из того же модуля
-- (apps/api/src/db/migrate.ts). Здесь — начальное тело (пустое: до первого
-- runMigrations правил нет) и перевод функций, где роли, статусы и числа
-- раньше были написаны своими списками: app_org_open, app_org_writable,
-- register_org, find_person_by_phone, photo_link_resolve, review_org,
-- product_photos_limit. Поведение то же; сверка — test/rules-sync.test.ts.
-- =============================================================================

create or replace function public.app_rules() returns jsonb
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select '{}'::jsonb $$;
--> statement-breakpoint
-- Значение по пути «personLookup.perOrgDay.active». Ключи с точкой (действия
-- «products.edit») — через app_role_can.
create or replace function public.app_rule(p_path text) returns jsonb
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_rules() #> pg_catalog.string_to_array(p_path, '.') $$;
--> statement-breakpoint
-- Нет правила — ошибка, а не тихий null: забытый ключ не должен открыть доступ.
create or replace function public.app_rule_int(p_path text) returns int
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v jsonb := public.app_rule(p_path);
begin
  if v is null or pg_catalog.jsonb_typeof(v) <> 'number' then
    raise exception 'app_rule_int: нет правила %', p_path using errcode = 'P0002';
  end if;
  return v::int;
end
$$;
--> statement-breakpoint
create or replace function public.app_rule_bool(p_path text) returns boolean
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v jsonb := public.app_rule(p_path);
begin
  if v is null or pg_catalog.jsonb_typeof(v) <> 'boolean' then
    raise exception 'app_rule_bool: нет правила %', p_path using errcode = 'P0002';
  end if;
  return v::boolean;
end
$$;
--> statement-breakpoint
-- Матрица прав: роль сотрудника и действие (ORG_ACTIONS).
create or replace function public.app_role_can(p_role text, p_action text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select coalesce((public.app_rules() -> 'orgActions' -> p_action) ? p_role, false) $$;
--> statement-breakpoint
create or replace function public.app_platform_role_can(p_role text, p_action text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select coalesce((public.app_rules() -> 'platformActions' -> p_action) ? p_role, false) $$;
--> statement-breakpoint
-- Статус магазина и возможность (ORG_STATUS_RULES): read, write, lookup …
create or replace function public.app_status_can(p_status text, p_capability text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select coalesce((public.app_rules() -> 'orgStatus' -> p_status ->> p_capability)::boolean, false) $$;
--> statement-breakpoint
-- Как в 0010: магазин не выбран — true (решают остальные политики).
create or replace function public.app_org_open() returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_org_status() is null or public.app_status_can(public.app_org_status(), 'read') $$;
--> statement-breakpoint
create or replace function public.app_org_writable() returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_org_status() is null or public.app_status_can(public.app_org_status(), 'write') $$;
--> statement-breakpoint
create or replace function public.register_org(
  p_kind text,
  p_name text,
  p_inn text,
  p_address text,
  p_phone text,
  p_ip inet
) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_name text := btrim(coalesce(p_name, ''));
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  -- Управляющие и невидимые символы (Cc, Cf): подмена названия в списках
  -- админки (U+200B, смена направления текста U+202E и т. п.).
  v_hidden constant text :=
    '[\u0001-\u001F\u007F-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]';
  v_org uuid;
  v_pending int;
begin
  if public.app_surface() is distinct from 'business' or v_user is null then
    raise exception 'register_org: магазин регистрируют из бизнес-кабинета' using errcode = '42501';
  end if;
  -- Второй рубеж после проверки входа в API: заблокированный не регистрирует.
  if not exists (select 1 from public.users u where u.id = v_user and u.status = 'active') then
    raise exception 'register_org: пользователь не активен' using errcode = '42501';
  end if;
  -- Лимит ниже держится на снимке каждого оператора: при REPEATABLE READ и
  -- выше снимок взят до замка, и параллельные запросы прошли бы его вместе.
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'register_org: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;

  if p_kind is null or p_kind not in ('store', 'installment_company') then
    raise exception 'register_org: неверный тип магазина' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 120 or v_name ~ v_hidden then
    raise exception 'register_org: название от 2 до 120 видимых символов' using errcode = '22023';
  end if;
  if p_inn is not null and p_inn !~ '^\d{10}(\d{2})?$' then
    raise exception 'register_org: ИНН — 10 или 12 цифр' using errcode = '22023';
  end if;
  if v_address is not null and (char_length(v_address) > 300 or v_address ~ v_hidden) then
    raise exception 'register_org: адрес до 300 видимых символов' using errcode = '22023';
  end if;
  if p_phone is not null and p_phone !~ '^\+79\d{9}$' then
    raise exception 'register_org: телефон в виде +79XXXXXXXXX' using errcode = '22023';
  end if;

  -- Лимит — по тому, кто регистрировал (журнал аудита), а не по роли owner:
  -- роль можно передать или навязать другому. Считается под замком на
  -- пользователя: два одновременных запроса не проскочат его вместе.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('register_org:' || v_user::text, 0));
  select count(*) into v_pending
    from public.audit_log a
    join public.orgs o on o.id = a.entity_id
   where a.action = 'org.register' and a.entity = 'org' and a.actor_user_id = v_user
     and (o.status = 'pending'
          or (o.status = 'rejected' and public.app_rule_bool('registration.countRejectedInLimit')));
  if v_pending >= public.app_rule_int('registration.maxPendingPerUser') then
    raise exception 'register_org: лимит заявок на проверке' using errcode = 'RS409';
  end if;
  -- Вопросы владельцу (04.11): заявка от владельца заблокированного магазина
  -- и с ИНН заблокированного магазина. Ответ — строка в packages/rules.
  if not public.app_rule_bool('registration.blockedOwnerMayApply') and exists (
       select 1 from public.org_members m join public.orgs o on o.id = m.org_id
        where m.user_id = v_user and m.role = 'owner' and o.status = 'blocked') then
    raise exception 'register_org: владелец заблокированного магазина' using errcode = 'RS403';
  end if;
  if p_inn is not null and not public.app_rule_bool('registration.blockedInnMayApply') and exists (
       select 1 from public.orgs o where o.inn = p_inn and o.status = 'blocked') then
    raise exception 'register_org: ИНН заблокированного магазина' using errcode = 'RS406';
  end if;

  insert into public.orgs (kind, name, inn, address, phone, status)
  values (p_kind, v_name, p_inn, v_address, p_phone, 'pending')
  returning id into v_org;

  insert into public.org_members (org_id, user_id, role, status)
  values (v_org, v_user, 'owner', 'active');

  -- Название и ИНН — на момент регистрации: потом владелец может их поменять.
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'org.register', 'org', v_org, p_ip,
          pg_catalog.jsonb_build_object('kind', p_kind, 'name', v_name, 'inn', p_inn));

  return v_org;
end
$$;
--> statement-breakpoint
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
   order by ph.is_primary desc, ph.verified_at desc nulls last, p.created_at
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
--> statement-breakpoint
create or replace function public.photo_link_resolve(p_hash text)
returns table (id uuid, org_id uuid, product_id uuid, user_id uuid, expires_at timestamptz,
               uploads smallint, product_title text, store_name text, photos int)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select l.id, l.org_id, l.product_id, l.created_by, l.expires_at, l.uploads, p.title, o.name,
         (select count(*)::int from public.product_photos pp where pp.product_id = p.id)
    from public.photo_links l
    join public.products p on p.id = l.product_id
    join public.orgs o on o.id = l.org_id
    join public.users u on u.id = l.created_by
    join public.org_members m on m.org_id = l.org_id and m.user_id = l.created_by
   where l.token_hash = p_hash and l.revoked_at is null and l.expires_at > now()
     and p.archived_at is null and public.app_status_can(o.status, 'photoByPhone')
     and u.status = 'active' and m.status = 'active' and public.app_role_can(m.role, 'products.photoByPhone')
$$;
--> statement-breakpoint
create or replace function public.review_org(
  p_org uuid,
  p_action text,
  p_reason text,
  p_ip inet,
  p_session uuid
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  -- Управляющие и невидимые символы (Cc, Cf) — как в register_org.
  v_hidden constant text :=
    '[\u0001-\u001F\u007F-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]';
  v_old text;
  v_new text;
  v_name text;
  v_verified timestamptz;
begin
  if public.app_surface() is distinct from 'admin' or v_user is null then
    raise exception 'review_org: магазины проверяет админка платформы' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users u
                  where u.id = v_user and u.status = 'active'
                    and public.app_platform_role_can(u.platform_role, 'orgs.review')) then
    raise exception 'review_org: решать могут superadmin и moderator' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sessions s
                  where s.id = p_session and s.user_id = v_user and s.revoked_at is null
                    and s.totp_verified_at > now() - pg_catalog.make_interval(hours => public.app_rule_int('adminStep.ttlHours'))) then
    raise exception 'review_org: нужен второй шаг входа' using errcode = '42501';
  end if;
  if exists (select 1 from public.org_members m
              where m.org_id = p_org and m.user_id = v_user and m.status = 'active') then
    raise exception 'review_org: по своему магазину решает другой администратор' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('approve', 'reject', 'block', 'restore') then
    raise exception 'review_org: неверное действие' using errcode = '22023';
  end if;
  if p_action in ('reject', 'block') and v_reason is null then
    raise exception 'review_org: нужна причина' using errcode = '22023';
  end if;
  if v_reason is not null and (char_length(v_reason) > public.app_rule_int('review.reasonMax') or v_reason ~ v_hidden) then
    raise exception 'review_org: причина длиннее правила или со скрытыми символами' using errcode = '22023';
  end if;

  select o.status, o.name, o.verified_at into v_old, v_name, v_verified
    from public.orgs o where o.id = p_org for update;
  if not found then
    raise exception 'review_org: магазина нет' using errcode = 'P0002';
  end if;

  v_new := case
    when p_action = 'approve' and v_old = 'pending' then 'active'
    when p_action = 'reject' and v_old = 'pending' then 'rejected'
    when p_action = 'block' and v_old in ('pending', 'active', 'suspended') then 'blocked'
    when p_action = 'restore' and v_old = 'blocked' and v_verified is not null then 'active'
    when p_action = 'restore' and v_old in ('blocked', 'rejected') then 'pending'
  end;
  if v_new is null then
    raise exception 'review_org: из статуса % действие % невозможно', v_old, p_action
      using errcode = 'RS409';
  end if;

  update public.orgs set
    status = v_new,
    -- Причину видит владелец; одобрение и возврат её снимают.
    review_note = case when p_action in ('reject', 'block') then v_reason end,
    reviewed_at = now(),
    reviewed_by = v_user,
    verified_at = case when p_action = 'approve' then now() else verified_at end,
    verified_by = case when p_action = 'approve' then v_user else verified_by end
  where id = p_org;

  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, 'org.' || p_action, 'org', p_org, p_ip,
          pg_catalog.jsonb_build_object('from', v_old, 'to', v_new, 'name', v_name,
                                        'reason', v_reason));
  return v_new;
end
$$;
--> statement-breakpoint
create or replace function public.product_photos_limit() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.product_id = old.product_id then
    return new;
  end if;
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'product_photos: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  perform 1 from public.products where id = new.product_id for update;
  if (select count(*) from public.product_photos where product_id = new.product_id)
     >= public.app_rule_int('products.photosPerProduct') then
    raise exception 'product_photos: лимит фото у товара' using errcode = 'RS413';
  end if;
  return new;
end
$$;
