-- =============================================================================
-- Миграция 0066 «history_reopen» (D-119, правка владельца 13.11.2026: «можно»):
-- покупатель сам снова открывает доступ магазину, которому закрыл его.
--   * client_lookups: + closed — магазины, которым человек закрыл доступ и не
--     открыл снова (кнопка «Открыть доступ снова» в «Кто смотрел»); в журнале
--     «Кто смотрел» — событие reopened.
--   * client_lookup_reopen: только свой закрытый доступ (method = 'passport',
--     status = 'revoked'); новая запись approved с версией текста согласия
--     (старая revoked остаётся — история и аудит); повтор, когда доступ уже
--     открыт, — тот же ответ. Сотрудник этого магазина открыть не может (как
--     ответить «Да», RSH09: 'self' и аудит person.passport_self_answer). Аудит —
--     person.history_reopened. Лимит «Спросить снова» магазина не тратит и в
--     алерт запросов не идёт (auto = true: открыл сам человек).
--   * Магазин сам после «Закрыть доступ» спросить по-прежнему не может (RSH08):
--     решает только человек.
-- Коды: 22023 — неверная версия; RS404 — нет такой записи; RS412 — доступ не закрыт.
-- =============================================================================

alter table public.lookup_grants add column reopened boolean not null default false;
--> statement-breakpoint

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
                       where g.person_id = v_person and g.status = 'revoked') x
                     order by x.at desc limit 100) e));
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookups() from public;
--> statement-breakpoint
grant execute on function public.client_lookups() to app_api;
--> statement-breakpoint

create or replace function public.client_lookup_reopen(p_id uuid, p_version text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  g public.lookup_grants;
  v_open uuid;
  v_id uuid := gen_random_uuid();
begin
  if p_version is null or pg_catalog.char_length(p_version) not between 1 and 20 then
    raise exception 'history: версия текста согласия' using errcode = '22023';
  end if;
  select * into g from public.lookup_grants x
   where x.id = p_id and x.person_id = v_person and x.method = 'passport' for update;
  if g.id is null then
    raise exception 'history: запроса нет' using errcode = 'RS404';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('history_reopen:' || g.org_id::text || ':' || v_person::text, 0));
  -- Уже открыт (повтор нажатия, вторая вкладка) — тот же ответ.
  select x.id into v_open from public.lookup_grants x
   where x.org_id = g.org_id and x.person_id = v_person and public.app_history_valid(x)
   order by x.approved_at desc limit 1;
  if v_open is not null then
    return pg_catalog.jsonb_build_object('id', v_open, 'status', 'approved');
  end if;
  -- Только последняя запись магазина и только закрытая (как список closed):
  -- старая закрытая после нового ответа или вопроса не открывается.
  if g.status <> 'revoked'
     or exists (select 1 from public.lookup_grants x
                 where x.org_id = g.org_id and x.person_id = v_person and x.method = 'passport'
                   and x.created_at > g.created_at) then
    raise exception 'history: доступ не закрыт' using errcode = 'RS412';
  end if;
  -- Сотрудник этого магазина (вошёл с номером клиента) открыть не может — как «Да, я дал».
  if exists (select 1 from public.org_members m
              where m.org_id = g.org_id and m.user_id = public.app_user() and m.status <> 'disabled') then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), null, 'person.passport_self_answer', 'person', v_person, p_ip,
            pg_catalog.jsonb_build_object('grantId', g.id, 'orgId', g.org_id, 'reopen', true));
    return pg_catalog.jsonb_build_object('id', g.id, 'status', 'self');
  end if;
  insert into public.lookup_grants (id, org_id, person_id, requested_by, method, status, expires_at,
                                    approved_at, decided_at, consent_version, answer_ip, auto, reopened)
  values (v_id, g.org_id, v_person, g.requested_by, 'passport', 'approved', pg_catalog.now(),
          pg_catalog.now(), pg_catalog.now(), p_version, p_ip, true, true);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null, 'person.history_reopened', 'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('grantId', v_id, 'previousId', g.id, 'orgId', g.org_id,
                                        'consentVersion', p_version));
  return pg_catalog.jsonb_build_object('id', v_id, 'status', 'approved');
end
$$;
--> statement-breakpoint
revoke all on function public.client_lookup_reopen(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_lookup_reopen(uuid, text, inet) to app_api;
