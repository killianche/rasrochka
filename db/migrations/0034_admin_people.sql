-- =============================================================================
-- Миграция 0034 «admin_people»: «Админка: Люди» (03 1.20; разбор цикла 8,
-- угол 2, П-2 и П-3). Поиск человека по номеру или ФИО (Ӏ = I = 1 = l) и
-- карточка: в каких магазинах, договоры (только чтение), входы, коды
-- подтверждения из журнала (без самих кодов). Только функциями базы: роль
-- платформы из правил (platformActions['admin.view']), второй шаг входа не
-- старше adminStep.ttlHours. Каждый поиск и каждый просмотр — в аудит.
-- Объяснение «трудно платить» админка не получает — только факт заявления.
-- =============================================================================

create or replace function public.app_admin_guard() returns uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_user uuid := public.app_user();
begin
  if public.app_surface() is distinct from 'admin' or v_user is null then
    raise exception 'admin: только админка платформы' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users u
                  where u.id = v_user and u.status = 'active'
                    and (public.app_rules() -> 'platformActions' -> 'admin.view') ? u.platform_role) then
    raise exception 'admin: нет роли платформы' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sessions s
                  where s.id = public.app_session() and s.user_id = v_user and s.revoked_at is null
                    and s.totp_verified_at > now() - pg_catalog.make_interval(
                          hours => public.app_rule_int('adminStep.ttlHours'))) then
    raise exception 'admin: нужен второй шаг входа' using errcode = '42501';
  end if;
  return v_user;
end
$$;
--> statement-breakpoint
revoke all on function public.app_admin_guard() from public;
--> statement-breakpoint
-- Номер человека: подтверждённые номера карточек магазинов и номер входа.
create or replace function public.app_person_phones(p_person uuid) returns text[]
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(array_agg(distinct x.phone order by x.phone), '{}')
    from (select pp.phone from public.person_phones pp where pp.person_id = p_person
          union select u.phone from public.persons p join public.users u on u.id = p.user_id
                 where p.id = p_person) x
$$;
--> statement-breakpoint
revoke all on function public.app_person_phones(uuid) from public;
--> statement-breakpoint
create or replace function public.admin_people_search(p_q text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_admin_guard();
  v_q text := btrim(coalesce(p_q, ''));
  v_digits text := pg_catalog.regexp_replace(v_q, '\D', '', 'g');
  v_phone text;
  v_kind text;
  v_items jsonb;
begin
  if pg_catalog.char_length(v_q) < 2 or pg_catalog.char_length(v_q) > 80 then
    raise exception 'admin: запрос от 2 до 80 знаков' using errcode = '22023';
  end if;
  if pg_catalog.char_length(v_digits) >= 10 and v_digits = pg_catalog.regexp_replace(v_q, '[\s()+-]', '', 'g') then
    v_kind := 'phone';
    v_phone := '+7' || pg_catalog.right(v_digits, 10);
  else
    v_kind := 'name';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', p.id, 'lastName', p.last_name, 'firstName', p.first_name, 'middleName', p.middle_name,
           'birthYear', extract(year from p.birth_date)::int,
           'phones', public.app_person_phones(p.id),
           'stores', (select count(*) from public.org_clients oc where oc.person_id = p.id),
           'contracts', (select count(*) from public.contracts c where c.person_id = p.id and c.status <> 'draft'))
           order by p.last_name, p.first_name), '[]'::jsonb)
    into v_items
    from (select * from public.persons x
           where x.status <> 'merged'
             and ((v_kind = 'phone' and (exists (select 1 from public.person_phones pp
                                                   where pp.person_id = x.id and pp.phone = v_phone)
                                        or exists (select 1 from public.users u
                                                    where u.id = x.user_id and u.phone = v_phone)))
               or (v_kind = 'name' and pg_catalog.strpos(public.norm_name(
                     x.last_name || ' ' || x.first_name || ' ' || coalesce(x.middle_name, '')),
                     public.norm_name(v_q)) > 0))
           order by x.last_name, x.first_name limit 20) p;
  -- В аудит — кто искал и как (номер или имя), сколько нашёл; сам запрос — нет:
  -- в нём номер или ФИО человека.
  insert into public.audit_log (actor_user_id, action, entity, ip, meta)
  values (v_user, 'admin.person_search', 'person', p_ip,
          pg_catalog.jsonb_build_object('kind', v_kind, 'found', pg_catalog.jsonb_array_length(v_items)));
  return pg_catalog.jsonb_build_object('kind', v_kind, 'items', v_items);
end
$$;
--> statement-breakpoint
revoke all on function public.admin_people_search(text, inet) from public;
--> statement-breakpoint
grant execute on function public.admin_people_search(text, inet) to app_api;
--> statement-breakpoint
create or replace function public.admin_person_card(p_person uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_admin_guard();
  p public.persons;
  v_phones text[];
begin
  select * into p from public.persons where id = p_person;
  if p.id is null then
    raise exception 'admin: человека нет' using errcode = 'RS404';
  end if;
  v_phones := public.app_person_phones(p.id);
  insert into public.audit_log (actor_user_id, action, entity, entity_id, ip)
  values (v_user, 'admin.person_view', 'person', p.id, p_ip);
  return pg_catalog.jsonb_build_object(
    'id', p.id, 'lastName', p.last_name, 'firstName', p.first_name, 'middleName', p.middle_name,
    'birthYear', extract(year from p.birth_date)::int,
    'hasApp', p.user_id is not null,
    'phones', v_phones,
    'stores', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'orgId', o.id, 'name', o.name, 'since', oc.created_at) order by oc.created_at), '[]'::jsonb)
                 from public.org_clients oc join public.orgs o on o.id = oc.org_id
                where oc.person_id = p.id),
    'contracts', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                    'id', c.id, 'number', c.number, 'store', o.name, 'status', c.status,
                    'remainingKop', c.remaining_total, 'overdueKop', c.overdue_amount,
                    'overdueDays', c.overdue_days, 'createdAt', c.created_at,
                    'clientConfirmed', c.confirmed_by_client,
                    'clientDisputed', c.client_disputed_at is not null,
                    -- Факт заявления «трудно платить» и вид отметки — без объяснения и причины.
                    'hardshipOpen', exists (select 1 from public.hardship_requests h
                                             where h.contract_id = c.id and h.status = 'open'),
                    'delinquency', c.delinquency_status) order by c.created_at desc), '[]'::jsonb)
                    from public.contracts c join public.orgs o on o.id = c.org_id
                   where c.person_id = p.id and c.status <> 'draft'),
    'logins', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'app', s.app, 'at', s.created_at, 'lastUsedAt', s.last_used_at,
                 'revoked', s.revoked_at is not null,
                 'identityVerified', s.identity_verified_at is not null) order by s.created_at desc), '[]'::jsonb)
                 from (select * from public.sessions s0 where s0.user_id = p.user_id
                        order by s0.created_at desc limit 10) s),
    -- Коды подтверждения (вход, звонок по договору): когда, зачем, чем кончилось.
    -- Самого кода нет — в базе только HMAC.
    'codes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'phone', o.phone, 'purpose', o.purpose, 'at', o.created_at,
                'attempts', o.attempts,
                'state', case when o.consumed_at is not null then 'used'
                              when o.attempts >= 5 then 'locked'
                              when o.expires_at < now() then 'expired'
                              else 'waiting' end) order by o.created_at desc), '[]'::jsonb)
                from (select * from public.otp_codes o0 where o0.phone = any (v_phones)
                       order by o0.created_at desc limit 20) o));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_person_card(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.admin_person_card(uuid, inet) to app_api;
