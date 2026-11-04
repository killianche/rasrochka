-- =============================================================================
-- Миграция 0012 «person_lookup»: Б-3 — люди платформы только через функции
-- (E1.3; 05 «Раз база общая», 11 §5; D-072).
--
-- persons и person_phones — общие для всех магазинов. До 0012 у них не было
-- RLS, и любой запрос роли API видел всех людей. Теперь:
--   * человек видит себя (поверхности client и business, persons.user_id);
--   * магазин видит людей, которые уже его клиенты (org_clients);
--   * админка платформы — всех (просмотр — с аудитом в коде админки);
--   * «есть ли человек на платформе» по телефону — только функцией
--     find_person_by_phone: лимит запросов в день на магазин, запись в аудит,
--     наружу — только «Имя Ф.» и признак «уже ваш клиент», без истории.
-- Писать в persons напрямую роль API не может: людей создают функции
-- (появятся с карточкой клиента E1.3).
-- =============================================================================

alter table public.persons enable row level security;
--> statement-breakpoint
alter table public.person_phones enable row level security;
--> statement-breakpoint
-- org_clients: магазин не может сам вписать в свои клиенты чужого человека —
-- так он открыл бы себе его строку целиком (ревью Б-3). Клиента заводит
-- только функция с доказательством (E1.3), политика — без INSERT.
drop policy org_clients_business on public.org_clients;
--> statement-breakpoint
create policy org_clients_business_read on public.org_clients for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy org_clients_business_update on public.org_clients for update
  using (public.app_surface() = 'business' and org_id = public.app_org())
  with check (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy org_clients_business_delete on public.org_clients for delete
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy persons_self on public.persons for select
  using (public.app_surface() in ('client', 'business') and user_id = public.app_user());
--> statement-breakpoint
create policy persons_org_clients on public.persons for select
  using (public.app_surface() = 'business'
         and exists (select 1 from public.org_clients c
                      where c.org_id = public.app_org() and c.person_id = persons.id));
--> statement-breakpoint
create policy persons_admin_read on public.persons for select using (public.app_surface() = 'admin');
--> statement-breakpoint
create policy person_phones_self on public.person_phones for select
  using (public.app_surface() in ('client', 'business')
         and person_id = public.app_person());
--> statement-breakpoint
create policy person_phones_org_clients on public.person_phones for select
  using (public.app_surface() = 'business'
         and exists (select 1 from public.org_clients c
                      where c.org_id = public.app_org() and c.person_id = person_phones.person_id));
--> statement-breakpoint
create policy person_phones_admin_read on public.person_phones for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
-- Ограничения Б-1 (0010) — как у остальных таблиц под RLS.
do $$
declare
  t text;
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  foreach t in array array['persons', 'person_phones'] loop
    execute format('create policy %I on public.%I as restrictive for select using %s',
                   t || '_org_open', t, read_ok);
    execute format('create policy %I on public.%I as restrictive for insert with check %s',
                   t || '_org_insert', t, write_ok);
    execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                   t || '_org_update', t, write_ok, write_ok);
    execute format('create policy %I on public.%I as restrictive for delete using %s',
                   t || '_org_delete', t, write_ok);
  end loop;
end
$$;
--> statement-breakpoint

-- Поиск человека по телефону (D-072). Кто: владелец или продавец магазина
-- в кабинете («добавить клиента», 03 §2), магазин работает или на проверке
-- (только чтение и блок — нельзя). Лимиты за московские сутки: на магазин —
-- 50 у работающего, 20 у магазина на проверке; на человека по всем его
-- магазинам — 50 (иначе три заявки «на проверке» дали бы 60). Каждый поиск —
-- в audit_log («person.lookup», телефон — 4 последние цифры), отказ по
-- лимиту — тоже («person.lookup_denied»): так админка видит перебор.
-- Наружу id человека — только если он уже клиент этого магазина: чужой id
-- не нужен, клиента заводят функцией с доказательством (E1.3).
--
-- Ошибки: 42501 — не кабинет, не та роль или магазин не может писать;
-- 22023 — неверный телефон; 25000 — не READ COMMITTED (лимит иначе не
-- держится). Лимит исчерпан — строка с limited = true (не ошибка: запись об
-- отказе в журнале не должна откатиться).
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
  v_user_limit constant int := 50;
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Europe/Moscow')) at time zone 'Europe/Moscow';
begin
  if public.app_surface() is distinct from 'business' or v_user is null or v_org is null then
    raise exception 'find_person_by_phone: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = v_org;
  if v_status is null or v_status not in ('active', 'pending') then
    raise exception 'find_person_by_phone: магазин не может заводить клиентов' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members m
                  where m.org_id = v_org and m.user_id = v_user and m.status = 'active'
                    and m.role in ('owner', 'manager')) then
    raise exception 'find_person_by_phone: искать могут владелец и продавец' using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\+79\d{9}$' then
    raise exception 'find_person_by_phone: телефон в виде +79XXXXXXXXX' using errcode = '22023';
  end if;
  -- Лимит держится на снимке каждого оператора (как в register_org).
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'find_person_by_phone: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;

  v_limit := case when v_status = 'active' then 50 else 20 end;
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
revoke all on function public.find_person_by_phone(text, inet) from public;
--> statement-breakpoint
grant execute on function public.find_person_by_phone(text, inet) to app_api;
