-- =============================================================================
-- Миграция 0026 «security_cycle6» — находки ревью безопасности E1.6г и E1.8:
--   В1  номер того, кто пригласил, — не целиком: функции отдают имя и номер
--       отдельно, API показывает имя или номер со скрытыми цифрами;
--   В2  понизить или отключить другого владельца в кабинете нельзя
--       (STAFF.ownerDemotion = "platform"), как и сделать владельцем (D-082);
--   М1  принять приглашение, уже работая в магазине, нельзя; строка владельца
--       приглашением не меняется; отключение и смена роли закрывают
--       приглашения на номер этого человека; «уже работает» — под замком;
--   М2  права перепроверяются после замка;
--   М4  вторая подпись клиента под теми же условиями — нет (приложение и звонок);
--   М6  «подтвердите, что это вы» — свой код (RSI03), а не «только приложение»;
--   М7  в аудите принятия — прежняя роль.
-- =============================================================================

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
               'invitedByName', u.display_name, 'invitedByPhone', u.phone)
             order by i.created_at desc)
        from public.org_invites i left join public.users u on u.id = i.invited_by
       where i.org_id = public.app_org() and i.status = 'pending' and i.expires_at > now()), '[]'::jsonb));
end
$$;
--> statement-breakpoint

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
             'invitedByName', u.display_name, 'invitedByPhone', u.phone, 'expiresAt', i.expires_at)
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

-- Закрыть ждущие приглашения магазина на номер этого человека (М1).
create or replace function public.app_staff_close_invites(p_org uuid, p_user uuid) returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  update public.org_invites i set status = 'revoked', decided_at = now(), decided_by = public.app_user()
    from public.users u
   where u.id = p_user and i.org_id = p_org and i.phone = u.phone and i.status = 'pending'
$$;
--> statement-breakpoint
revoke all on function public.app_staff_close_invites(uuid, uuid) from public;
--> statement-breakpoint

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
  if v_name is not null and (pg_catalog.char_length(v_name) > 40 or v_name ~ '[[:cntrl:]]'
       or v_name ~ '[​-‏‪-‮⁦-⁩﻿]') then
    raise exception 'staff: имя' using errcode = '22023';
  end if;
  -- Замок на магазин: «уже работает», лимит и приглашение — одним шагом (М1).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_owners:' || v_org::text));
  perform public.app_action_guard('staff.manage');
  if exists (select 1 from public.org_members m join public.users u on u.id = m.user_id
              where m.org_id = v_org and u.phone = p_phone and m.status = 'active') then
    raise exception 'staff: человек уже работает в магазине' using errcode = 'RSS01';
  end if;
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
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_owners:' || v_org::text));
  -- Пока ждали замка, могли понизить и нас (М2).
  perform public.app_action_guard('staff.manage');
  select * into m from public.org_members where org_id = v_org and user_id = p_user for update;
  if m.user_id is null then
    raise exception 'staff: сотрудника нет' using errcode = 'RS404';
  end if;
  if m.role = p_role then
    return;
  end if;
  if m.role = 'owner' and m.status = 'active' then
    if public.app_org_owners(v_org) <= public.app_rule_int('staff.minOwners') then
      raise exception 'staff: последний владелец' using errcode = 'RSS04';
    end if;
    -- Другого владельца — только через поддержку (В2); себя понизить можно.
    if p_user <> public.app_user() and public.app_rule('staff.ownerDemotion') #>> '{}' <> 'cabinet' then
      raise exception 'staff: владельца меняет поддержка' using errcode = 'RSS06';
    end if;
  end if;
  update public.org_members set role = p_role where org_id = v_org and user_id = p_user;
  perform public.app_staff_close_invites(v_org, p_user);
  perform public.app_staff_audit('staff.role', 'user', p_user,
    pg_catalog.jsonb_build_object('from', m.role, 'to', p_role));
end
$$;
--> statement-breakpoint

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
  perform public.app_action_guard('staff.manage');
  select * into m from public.org_members where org_id = v_org and user_id = p_user for update;
  if m.user_id is null then
    raise exception 'staff: сотрудника нет' using errcode = 'RS404';
  end if;
  if m.status = 'disabled' then
    perform public.app_staff_close_invites(v_org, p_user);
    return;
  end if;
  if m.role = 'owner' and m.status = 'active' then
    if public.app_org_owners(v_org) <= public.app_rule_int('staff.minOwners') then
      raise exception 'staff: последний владелец' using errcode = 'RSS04';
    end if;
    if p_user <> public.app_user() and public.app_rule('staff.ownerDemotion') #>> '{}' <> 'cabinet' then
      raise exception 'staff: владельца меняет поддержка' using errcode = 'RSS06';
    end if;
  end if;
  update public.org_members set status = 'disabled' where org_id = v_org and user_id = p_user;
  -- Ждущее приглашение не вернёт доступ без решения владельца (М1).
  perform public.app_staff_close_invites(v_org, p_user);
  perform public.app_staff_audit('staff.disable', 'user', p_user,
    pg_catalog.jsonb_build_object('from', m.status, 'to', 'disabled', 'role', m.role));
end
$$;
--> statement-breakpoint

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
  select * into v from public.org_invites where id = p_id and phone = v_phone;
  if v.id is null then
    raise exception 'staff: приглашения нет' using errcode = 'RS404';
  end if;
  -- Тот же замок, что у приглашения, смены роли и отключения (М1).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('staff_owners:' || v.org_id::text));
  select * into v from public.org_invites where id = p_id for update;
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
  select * into v_before from public.org_members where org_id = v.org_id and user_id = public.app_user() for update;
  if p_accept and v_before.user_id is not null and (v_before.status = 'active' or v_before.role = 'owner') then
    -- Уже работает (или владелец) — приглашение роль не меняет.
    raise exception 'staff: человек уже работает в магазине' using errcode = 'RSS01';
  end if;
  update public.org_invites set status = case when p_accept then 'accepted' else 'declined' end,
         decided_at = now(), decided_by = public.app_user()
   where id = p_id;
  if p_accept then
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
            'role', v.role, 'fromRole', v_before.role, 'from', coalesce(v_before.status, 'none'),
            'to', case when p_accept then 'active' else coalesce(v_before.status, 'none') end));
  return pg_catalog.jsonb_build_object('orgId', v.org_id, 'already', false);
end
$$;
--> statement-breakpoint

-- М6: «подтвердите, что это вы» — свой код.
do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.app_client_own_contract'::regproc);
  if pg_catalog.strpos(v_def, 'raise exception ''client: подтвердите, что это вы'' using errcode = ''42501''') = 0 then
    raise exception '0026: в app_client_own_contract не нашлась проверка личности';
  end if;
  v_def := pg_catalog.replace(v_def, 'raise exception ''client: подтвердите, что это вы'' using errcode = ''42501''',
                              'raise exception ''client: подтвердите, что это вы'' using errcode = ''RSI03''');
  execute v_def;
end
$$;
--> statement-breakpoint

-- М4: подпись клиента под этими условиями уже есть (бумага, звонок или
-- приложение) — второй нет: в приложении — тот же ответ, звонком — отказ.
do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.client_contract_confirm'::regproc);
  if pg_catalog.strpos(v_def, '  if c.confirmed_by_client then') = 0 then
    raise exception '0026: в client_contract_confirm не нашлась проверка подтверждения';
  end if;
  v_def := pg_catalog.replace(v_def, '  if c.confirmed_by_client then',
    '  if c.confirmed_by_client or exists (select 1 from public.contract_signatures s
       where s.contract_id = c.id and s.role = ''client''
         and s.document_sha256 = public.app_contract_doc_sha(c.id)) then');
  v_def := pg_catalog.replace(v_def, '''already'', true, ''method'', c.confirmation_method',
    '''already'', true, ''method'', coalesce(c.confirmation_method, (select s.method from public.contract_signatures s
       where s.contract_id = c.id and s.role = ''client'' order by s.signed_at desc limit 1))');
  execute v_def;

  v_def := pg_catalog.pg_get_functiondef('public.contract_sign_confirm'::regproc);
  if pg_catalog.strpos(v_def, '  select * into o from public.otp_codes x where x.id = p_otp for update;') = 0 then
    raise exception '0026: в contract_sign_confirm не нашёлся код';
  end if;
  v_def := pg_catalog.replace(v_def, '  select * into o from public.otp_codes x where x.id = p_otp for update;',
    '  if exists (select 1 from public.contract_signatures s
              where s.contract_id = p_id and s.role = ''client''
                and s.document_sha256 = public.app_contract_doc_sha(p_id)) then
    raise exception ''contracts: клиент уже подтвердил эти условия'' using errcode = ''RS412'';
  end if;
  select * into o from public.otp_codes x where x.id = p_otp for update;');
  execute v_def;
end
$$;
