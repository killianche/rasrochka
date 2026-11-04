-- =============================================================================
-- Миграция 0025 «staff» (E1.8, 03 1.3, 08 §2.2, D-082): сотрудники магазина.
-- Приглашение по номеру с ролью из STAFF.invitableRoles → человек входит по
-- этому номеру и принимает или отказывается; владелец меняет роль и отключает
-- доступ. Пишут только функции базы (как Б-5): у роли API нет прав на запись в
-- org_members и org_invites. Отключённый теряет доступ сразу — authenticate
-- читает членство на каждом запросе (status = 'active'). Последнего владельца
-- нельзя понизить или отключить; владельцем в кабинете не сделать (D-082).
-- Каждое действие — в audit_log с «было / стало».
-- =============================================================================

create table public.org_invites (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.orgs (id),
  phone         text not null check (phone ~ '^\+7\d{10}$'),
  role          text not null check (role in ('owner', 'manager', 'cashier', 'viewer')),
  display_name  text check (pg_catalog.char_length(display_name) between 1 and 40),
  invited_by    uuid not null references public.users (id),
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  decided_at    timestamptz,
  decided_by    uuid references public.users (id)
);
--> statement-breakpoint
-- Повторное приглашение того же номера — то же приглашение (не дубликат).
create unique index org_invites_one_pending on public.org_invites (org_id, phone) where status = 'pending';
--> statement-breakpoint
create index org_invites_phone on public.org_invites (phone) where status = 'pending';
--> statement-breakpoint
alter table public.org_invites enable row level security;
--> statement-breakpoint
-- Читать: сотрудник с правом staff.manage своего магазина; админка — всё.
-- Приглашённый читает своё функцией my_invites (по номеру своего входа).
create policy org_invites_business_read on public.org_invites for select
  using (public.app_surface() = 'business' and org_id = public.app_org()
         and exists (select 1 from public.org_members m
                      where m.org_id = public.app_org() and m.user_id = public.app_user()
                        and m.status = 'active' and public.app_role_can(m.role, 'staff.manage')));
--> statement-breakpoint
create policy org_invites_admin_read on public.org_invites for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
do $$
declare
  t text := 'org_invites';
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
grant select on public.org_invites to app_api;
--> statement-breakpoint

-- Членство в магазине пишут только функции ниже (и register_org): у роли API
-- запись в org_members отозвана.
revoke insert, update, delete on public.org_members from app_api;
--> statement-breakpoint

create or replace function public.app_staff_audit(p_action text, p_entity text, p_id uuid, p_meta jsonb)
returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
  values (public.app_user(), public.app_org(), p_action, p_entity, p_id, coalesce(p_meta, '{}'::jsonb))
$$;
--> statement-breakpoint
revoke all on function public.app_staff_audit(text, text, uuid, jsonb) from public;
--> statement-breakpoint

-- Сколько действующих владельцев в магазине.
create or replace function public.app_org_owners(p_org uuid) returns int
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select count(*)::int from public.org_members m
   where m.org_id = p_org and m.role = 'owner' and m.status = 'active'
$$;
--> statement-breakpoint
revoke all on function public.app_org_owners(uuid) from public;
--> statement-breakpoint

-- «Сотрудники»: люди магазина и ждущие ответа приглашения.
create or replace function public.org_staff() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('staff.manage');
  return pg_catalog.jsonb_build_object(
    'members', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', u.id, 'name', u.display_name, 'phone', u.phone, 'role', m.role,
               'status', m.status, 'since', m.created_at, 'isMe', u.id = public.app_user())
             order by (m.status = 'active') desc, (m.role = 'owner') desc, m.created_at)
        from public.org_members m join public.users u on u.id = m.user_id
       where m.org_id = public.app_org()), '[]'::jsonb),
    'invites', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', i.id, 'phone', i.phone, 'role', i.role, 'name', i.display_name,
               'createdAt', i.created_at, 'expiresAt', i.expires_at,
               'invitedByName', coalesce(u.display_name, u.phone))
             order by i.created_at desc)
        from public.org_invites i left join public.users u on u.id = i.invited_by
       where i.org_id = public.app_org() and i.status = 'pending' and i.expires_at > now()), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.org_staff() from public;
--> statement-breakpoint
grant execute on function public.org_staff() to app_api;
--> statement-breakpoint

-- «Пригласить по номеру»: роль — из STAFF.invitableRoles; уже работающий —
-- отказ; тот же номер в ожидании — то же приглашение с новой ролью и сроком.
create or replace function public.org_staff_invite(p_phone text, p_role text, p_name text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_old public.org_invites;
  v_id uuid;
  v_expires timestamptz := now() + pg_catalog.make_interval(hours => public.app_rule_int('staff.inviteTtlHours'));
begin
  perform public.app_action_guard('staff.manage');
  if p_phone !~ '^\+7\d{10}$' then
    raise exception 'staff: номер' using errcode = '22023';
  end if;
  if not (public.app_rule('staff.invitableRoles') ? p_role) then
    raise exception 'staff: эту роль не дать приглашением' using errcode = 'RSS03';
  end if;
  if v_name is not null and pg_catalog.char_length(v_name) > 40 then
    raise exception 'staff: имя' using errcode = '22023';
  end if;
  if exists (select 1 from public.org_members m join public.users u on u.id = m.user_id
              where m.org_id = v_org and u.phone = p_phone and m.status = 'active') then
    raise exception 'staff: человек уже работает в магазине' using errcode = 'RSS01';
  end if;
  -- Защита от рассылки по чужим номерам — замок на магазин, считаем за бизнес-день.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_invite:' || v_org::text));
  if (select count(*) from public.org_invites i
       where i.org_id = v_org and i.created_at >= public.app_business_day_start())
     >= public.app_rule_int('staff.invitesPerDay') then
    raise exception 'staff: приглашений за день больше нельзя' using errcode = 'RSS02';
  end if;
  select * into v_old from public.org_invites i
   where i.org_id = v_org and i.phone = p_phone and i.status = 'pending' for update;
  if v_old.id is not null then
    update public.org_invites set role = p_role, display_name = coalesce(v_name, display_name),
           invited_by = public.app_user(), expires_at = v_expires
     where id = v_old.id;
    v_id := v_old.id;
  else
    insert into public.org_invites (org_id, phone, role, display_name, invited_by, expires_at)
    values (v_org, p_phone, p_role, v_name, public.app_user(), v_expires)
    returning id into v_id;
  end if;
  perform public.app_staff_audit('staff.invite', 'org_invite', v_id, pg_catalog.jsonb_build_object(
    'phoneTail', pg_catalog.right(p_phone, 4), 'from', v_old.role, 'to', p_role, 'again', v_old.id is not null));
  return pg_catalog.jsonb_build_object('id', v_id, 'again', v_old.id is not null);
end
$$;
--> statement-breakpoint
revoke all on function public.org_staff_invite(text, text, text) from public;
--> statement-breakpoint
grant execute on function public.org_staff_invite(text, text, text) to app_api;
--> statement-breakpoint

-- «Отозвать приглашение».
create or replace function public.org_staff_invite_revoke(p_id uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v public.org_invites;
begin
  perform public.app_action_guard('staff.manage');
  select * into v from public.org_invites where id = p_id and org_id = public.app_org() for update;
  if v.id is null then
    raise exception 'staff: приглашения нет' using errcode = 'RS404';
  end if;
  if v.status <> 'pending' then
    return;
  end if;
  update public.org_invites set status = 'revoked', decided_at = now(), decided_by = public.app_user()
   where id = p_id;
  perform public.app_staff_audit('staff.invite_revoke', 'org_invite', p_id,
    pg_catalog.jsonb_build_object('from', 'pending', 'to', 'revoked', 'role', v.role));
end
$$;
--> statement-breakpoint
revoke all on function public.org_staff_invite_revoke(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_staff_invite_revoke(uuid) to app_api;
--> statement-breakpoint

-- Сменить роль: только на роль из STAFF.invitableRoles (владельцем — нет,
-- D-082); последнего владельца не понизить.
create or replace function public.org_staff_set_role(p_user uuid, p_role text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  m public.org_members;
begin
  perform public.app_action_guard('staff.manage');
  if not (public.app_rule('staff.invitableRoles') ? p_role) then
    raise exception 'staff: эту роль в кабинете не дать' using errcode = 'RSS03';
  end if;
  -- Замок на магазин: два владельца одновременно не понизят друг друга до нуля владельцев.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_owners:' || v_org::text));
  select * into m from public.org_members where org_id = v_org and user_id = p_user for update;
  if m.user_id is null then
    raise exception 'staff: сотрудника нет' using errcode = 'RS404';
  end if;
  if m.role = p_role then
    return;
  end if;
  if m.role = 'owner' and m.status = 'active'
     and public.app_org_owners(v_org) <= public.app_rule_int('staff.minOwners') then
    raise exception 'staff: последний владелец' using errcode = 'RSS04';
  end if;
  update public.org_members set role = p_role where org_id = v_org and user_id = p_user;
  perform public.app_staff_audit('staff.role', 'user', p_user,
    pg_catalog.jsonb_build_object('from', m.role, 'to', p_role));
end
$$;
--> statement-breakpoint
revoke all on function public.org_staff_set_role(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.org_staff_set_role(uuid, text) to app_api;
--> statement-breakpoint

-- «Отключить доступ»: сразу — следующий запрос этого сотрудника получает отказ.
create or replace function public.org_staff_disable(p_user uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  m public.org_members;
begin
  perform public.app_action_guard('staff.manage');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_owners:' || v_org::text));
  select * into m from public.org_members where org_id = v_org and user_id = p_user for update;
  if m.user_id is null then
    raise exception 'staff: сотрудника нет' using errcode = 'RS404';
  end if;
  if m.status = 'disabled' then
    return;
  end if;
  if m.role = 'owner' and m.status = 'active'
     and public.app_org_owners(v_org) <= public.app_rule_int('staff.minOwners') then
    raise exception 'staff: последний владелец' using errcode = 'RSS04';
  end if;
  update public.org_members set status = 'disabled' where org_id = v_org and user_id = p_user;
  perform public.app_staff_audit('staff.disable', 'user', p_user,
    pg_catalog.jsonb_build_object('from', m.status, 'to', 'disabled', 'role', m.role));
end
$$;
--> statement-breakpoint
revoke all on function public.org_staff_disable(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_staff_disable(uuid) to app_api;
--> statement-breakpoint

-- Мои приглашения: по номеру этого входа, ещё действуют, магазин не закрыт.
create or replace function public.my_invites() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_phone text;
begin
  if public.app_surface() is distinct from 'business' or public.app_user() is null then
    raise exception 'staff: только кабинет магазина' using errcode = '42501';
  end if;
  select u.phone into v_phone from public.users u where u.id = public.app_user();
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'id', i.id, 'orgId', o.id, 'orgName', o.name, 'role', i.role,
             'invitedByName', coalesce(u.display_name, u.phone), 'expiresAt', i.expires_at)
           order by i.created_at desc)
      from public.org_invites i
      join public.orgs o on o.id = i.org_id
      left join public.users u on u.id = i.invited_by
     where i.phone = v_phone and i.status = 'pending' and i.expires_at > now()
       and public.app_status_can(o.status, 'read')
       and not exists (select 1 from public.org_members m
                        where m.org_id = i.org_id and m.user_id = public.app_user() and m.status = 'active')),
    '[]'::jsonb);
end
$$;
--> statement-breakpoint
revoke all on function public.my_invites() from public;
--> statement-breakpoint
grant execute on function public.my_invites() to app_api;
--> statement-breakpoint

-- «Принять» / «Отказаться». Чужое приглашение (другой номер) — как несуществующее.
create or replace function public.invite_answer(p_id uuid, p_accept boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v public.org_invites;
  v_phone text;
  v_org_status text;
  v_before public.org_members;
begin
  if public.app_surface() is distinct from 'business' or public.app_user() is null then
    raise exception 'staff: только кабинет магазина' using errcode = '42501';
  end if;
  select u.phone into v_phone from public.users u where u.id = public.app_user();
  select * into v from public.org_invites where id = p_id and phone = v_phone for update;
  if v.id is null then
    raise exception 'staff: приглашения нет' using errcode = 'RS404';
  end if;
  if v.status = 'accepted' and p_accept then
    return pg_catalog.jsonb_build_object('orgId', v.org_id, 'already', true);
  end if;
  if v.status = 'declined' and not p_accept then
    return pg_catalog.jsonb_build_object('orgId', v.org_id, 'already', true);
  end if;
  if v.status <> 'pending' or v.expires_at <= now() then
    raise exception 'staff: приглашение больше не действует' using errcode = 'RSS05';
  end if;
  select o.status into v_org_status from public.orgs o where o.id = v.org_id;
  if p_accept and not public.app_status_can(v_org_status, 'read') then
    raise exception 'staff: магазин закрыт' using errcode = 'RSS05';
  end if;
  update public.org_invites set status = case when p_accept then 'accepted' else 'declined' end,
         decided_at = now(), decided_by = public.app_user()
   where id = p_id;
  if p_accept then
    select * into v_before from public.org_members where org_id = v.org_id and user_id = public.app_user();
    insert into public.org_members (org_id, user_id, role, status, invited_by)
    values (v.org_id, public.app_user(), v.role, 'active', v.invited_by)
    on conflict (org_id, user_id) do update set role = excluded.role, status = 'active',
                                               invited_by = excluded.invited_by;
    update public.users set display_name = v.display_name
     where id = public.app_user() and display_name is null and v.display_name is not null;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
  values (public.app_user(), v.org_id, case when p_accept then 'staff.accept' else 'staff.decline' end,
          'org_invite', p_id, pg_catalog.jsonb_build_object(
            'role', v.role, 'from', coalesce(v_before.status, 'none'),
            'to', case when p_accept then 'active' else coalesce(v_before.status, 'none') end));
  return pg_catalog.jsonb_build_object('orgId', v.org_id, 'already', false);
end
$$;
--> statement-breakpoint
revoke all on function public.invite_answer(uuid, boolean) from public;
--> statement-breakpoint
grant execute on function public.invite_answer(uuid, boolean) to app_api;
