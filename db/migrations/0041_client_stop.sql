-- =============================================================================
-- Миграция 0041 «client_stop»: отметка магазина «Не оформлять» (цикл 10, D-091).
--
--  1. Это не общий «чёрный список» (05 §4.4, D-047), а личная отметка магазина о
--     своём клиенте: строка с org_id, читают только сотрудники этого магазина
--     (RLS), админке платформы, другим магазинам и покупателю она не видна; в
--     рейтинг и сводку не входит.
--  2. Пишут только функции базы org_client_stop_set / org_client_stop_clear: у
--     роли API нет прав на запись, страж-триггер не пускает и владельца схемы
--     мимо функций (флаг транзакции app.client_stop_fn). Право — clients.stop
--     (владелец, packages/rules); причина — из CLIENT_STOP.reasons, для «other»
--     комментарий обязателен; в журнал — код причины, не текст.
--  3. Оформить договор такому клиенту (черновик и его правка) может только
--     роль с contracts.overrideStop и только с причиной (как contracts.overrideOverdue,
--     HAL-61); причина — в журнал договора (contract.stop_override).
--
--  4. Договор, черновик которого создали до отметки, нельзя отправить на подпись и
--     активировать без contracts.overrideStop: страж на смену статуса договора
--     пропускает только если после отметки в журнале есть contract.stop_override
--     (ревью цикла 10, п. 3). Админке отметка не видна и через аудит и журнал
--     договора (п. 2).
--
-- Коды отказов: RSS01 — клиенту отмечено «Не оформлять»; RSS02 — причина или
-- комментарий не по правилам; RSS03 — это не клиент магазина; RSS04 — запись
-- мимо функции.
-- =============================================================================

create table public.org_client_stops (
  org_id     uuid not null references public.orgs(id),
  person_id  uuid not null references public.persons(id),
  reason     text not null,
  comment    text,
  set_by     uuid references public.users(id),
  set_at     timestamptz not null default now(),
  primary key (org_id, person_id),
  constraint org_client_stops_comment_len check (comment is null or char_length(comment) <= 1000)
);
--> statement-breakpoint
alter table public.org_client_stops enable row level security;
--> statement-breakpoint
-- Только свой магазин и только кабинет: ни приложение покупателя, ни админка.
create policy org_client_stops_business_read on public.org_client_stops for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0025).
do $$
declare
  t text := 'org_client_stops';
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
revoke all on public.org_client_stops from public;
--> statement-breakpoint
grant select on public.org_client_stops to app_api;
--> statement-breakpoint
-- Права по умолчанию дали служебной роли запись — пишут только функции (ревью цикла 10, п. 7).
revoke insert, update, delete on public.org_client_stops from app_system;
--> statement-breakpoint
-- Админка платформы отметку не видит и через журналы (ревью цикла 10, п. 2): иначе
-- из аудита всех магазинов собрался бы общий список «кого не оформлять» (D-047).
drop policy audit_log_admin_read on public.audit_log;
--> statement-breakpoint
create policy audit_log_admin_read on public.audit_log for select
  using (public.app_surface() = 'admin' and action not like 'client.stop%');
--> statement-breakpoint
drop policy contract_events_read on public.contract_events;
--> statement-breakpoint
create policy contract_events_read on public.contract_events for select
  using (public.app_surface() in ('business', 'admin')
         and (public.app_surface() = 'business' or type <> 'contract.stop_override')
         and exists (select 1 from public.contracts c where c.id = contract_events.contract_id));
--> statement-breakpoint

-- ---------------------------------------------------------------- страж
create or replace function public.org_client_stops_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if coalesce(pg_catalog.current_setting('app.client_stop_fn', true), '') <> '1' then
    raise exception 'org_client_stops: только функциями базы' using errcode = 'RSS04';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
--> statement-breakpoint
create trigger org_client_stops_guard before insert or update or delete on public.org_client_stops
  for each row execute function public.org_client_stops_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- поставить
create or replace function public.org_client_stop_set(p_person uuid, p_reason text, p_comment text)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_rules jsonb := public.app_rule('clientMark') -> 'stop';
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  perform public.app_contract_guard('clients.stop', 'write');
  if not exists (select 1 from public.org_clients oc where oc.org_id = v_org and oc.person_id = p_person) then
    raise exception 'client_stop: это не клиент магазина' using errcode = 'RSS03';
  end if;
  if p_reason is null or not ((v_rules -> 'reasons') ? p_reason)
     or ((v_rules -> 'commentRequired') ? p_reason and v_comment is null)
     or char_length(coalesce(v_comment, '')) > (v_rules ->> 'commentMax')::int then
    raise exception 'client_stop: причина или комментарий' using errcode = 'RSS02';
  end if;
  perform pg_catalog.set_config('app.client_stop_fn', '1', true);
  insert into public.org_client_stops (org_id, person_id, reason, comment, set_by, set_at)
  values (v_org, p_person, p_reason, v_comment, public.app_user(), pg_catalog.now())
  on conflict (org_id, person_id) do update
    set reason = excluded.reason, comment = excluded.comment,
        set_by = excluded.set_by, set_at = excluded.set_at;
  perform pg_catalog.set_config('app.client_stop_fn', '', true);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
  values (public.app_user(), v_org, 'client.stop_set', 'person', p_person,
          pg_catalog.jsonb_build_object('reason', p_reason));
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_stop_set(uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.org_client_stop_set(uuid, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- снять
create or replace function public.org_client_stop_clear(p_person uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_reason text;
begin
  perform public.app_contract_guard('clients.stop', 'write');
  perform pg_catalog.set_config('app.client_stop_fn', '1', true);
  delete from public.org_client_stops s where s.org_id = v_org and s.person_id = p_person
  returning s.reason into v_reason;
  perform pg_catalog.set_config('app.client_stop_fn', '', true);
  if v_reason is not null then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
    values (public.app_user(), v_org, 'client.stop_clear', 'person', p_person,
            pg_catalog.jsonb_build_object('reason', v_reason));
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_stop_clear(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_client_stop_clear(uuid) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- оформление договора
-- Отметка есть — оформить можно только с правом contracts.overrideStop и причиной.
-- Возвращает true, если отметка была (причину пишет журнал договора).
create or replace function public.app_client_stop_guard(p_person uuid, p_override text) returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_role text;
  v_override text := nullif(btrim(coalesce(p_override, '')), '');
begin
  if not exists (select 1 from public.org_client_stops s
                  where s.org_id = public.app_org() and s.person_id = p_person) then
    return false;
  end if;
  select m.role into v_role from public.org_members m
   where m.org_id = public.app_org() and m.user_id = public.app_user() and m.status = 'active';
  if v_role is null or not public.app_role_can(v_role, 'contracts.overrideStop') or v_override is null
     or char_length(v_override) > public.app_rule_int('contracts.reasonMax') then
    raise exception 'contracts: клиенту отмечено «Не оформлять»' using errcode = 'RSS01';
  end if;
  return true;
end
$$;
--> statement-breakpoint
revoke all on function public.app_client_stop_guard(uuid, text) from public;
--> statement-breakpoint

create or replace function public.create_contract_draft(
  p_id uuid, p_person uuid, p_terms jsonb, p_items jsonb, p_schedule jsonb, p_override text, p_ip inet
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_number text;
  v_stop boolean;
  c public.contracts;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  if p_id is null then
    raise exception 'create_contract_draft: id' using errcode = '22023';
  end if;
  v_stop := public.app_client_stop_guard(p_person, p_override);
  -- Номер — в этой же транзакции: откат вернёт счётчик, дыр нет.
  v_number := (public.app_rule('contracts') ->> 'numberPrefix')
              || pg_catalog.lpad(public.next_org_number(v_org, 'contract')::text,
                                 public.app_rule_int('contracts.numberDigits'), '0');
  c := public.app_contract_write(p_id, p_person, p_terms, p_items, p_schedule, p_override, v_number);
  perform public.app_contract_event(c, 'contract.draft', pg_catalog.jsonb_build_object(
    'totalKop', c.total_price, 'termMonths', c.term_months, 'ip', host(p_ip)));
  if v_stop then
    perform public.app_contract_event(c, 'contract.stop_override',
      pg_catalog.jsonb_build_object('reason', btrim(p_override)));
  end if;
  return c.number;
end
$$;
--> statement-breakpoint
create or replace function public.update_contract_draft(
  p_id uuid, p_person uuid, p_terms jsonb, p_items jsonb, p_schedule jsonb, p_override text, p_ip inet
) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_stop boolean;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  v_stop := public.app_client_stop_guard(p_person, p_override);
  c := public.app_contract_write(p_id, p_person, p_terms, p_items, p_schedule, p_override, null);
  perform public.app_contract_event(c, 'contract.draft_updated', pg_catalog.jsonb_build_object(
    'totalKop', c.total_price, 'termMonths', c.term_months, 'ip', host(p_ip)));
  if v_stop then
    perform public.app_contract_event(c, 'contract.stop_override',
      pg_catalog.jsonb_build_object('reason', btrim(p_override)));
  end if;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- подпись и активация
create or replace function public.contracts_stop_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare v_set timestamptz;
begin
  if old.status = 'draft' and new.status not in ('draft', 'cancelled') then
    select s.set_at into v_set from public.org_client_stops s
     where s.org_id = new.org_id and s.person_id = new.person_id;
    if v_set is not null and not exists (
         select 1 from public.contract_events e
          where e.contract_id = new.id and e.type = 'contract.stop_override' and e.created_at >= v_set) then
      raise exception 'contracts: клиенту отмечено «Не оформлять»' using errcode = 'RSS01';
    end if;
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contracts_stop_guard before update of status on public.contracts
  for each row execute function public.contracts_stop_guard();
