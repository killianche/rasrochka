-- =============================================================================
-- Миграция 0031 «hardship»: «Мне сейчас трудно платить» и отметка просрочки
-- (E1.10, D-085; 03 1.25, 04 §12.3, 05 §4.5, 08 §1.2 и §4.5). Плюс Р-13 цикла 7.
--
--  1. Заявление (hardship_requests) и отметку (contracts.delinquency_*) пишут
--     только функции базы: у роли API нет прав на таблицу, политики прямой
--     вставки и решения удалены; страж-триггер не пускает и владельца схемы
--     мимо функций (флаг транзакции app.hardship_fn / app.delinquency_fn).
--  2. client_hardship_request — покупатель подаёт заявление: только по своему
--     действующему договору, одно открытое, не больше HARDSHIP.perContractWindow
--     за окно, объяснение — по правилам, ключ повтора.
--  3. Отсрочка (contract_restructure) в той же транзакции закрывает открытое
--     заявление как granted; отказ — org_hardship_decline с причиной; договор
--     закрылся — заявление закрывается само (contract_closed).
--  4. contract_delinquency_set — отметка и снятие с обязательной причиной; вид —
--     по правам роли; не раньше DELINQUENCY.minOverdueDays; «злостная» — не при
--     открытом заявлении.
--  5. Объяснение покупателя — личное: читают только функции своего магазина и
--     самого покупателя; в журнал и аудит идёт только код причины; через
--     HARDSHIP.messageKeepDays после решения ночной пересчёт его стирает.
--  6. Р-13: предел «+extendMonthsMax» у отсрочки — от последней даты
--     подписанного графика (версия 1), а не текущего: повторные отсрочки больше
--     не добавляют ещё по 12 месяцев.
--
-- Коды отказов: RSH01 — заявление уже открыто; RSH02 — заявлений за окно
-- много; RSH03 — заявление уже решено; RSH04 — причина или текст не по
-- правилам; RSD01 — причина отметки; RSD02 — рано (дни просрочки); RSD03 —
-- «злостная» при открытом заявлении; RSD04 — та же отметка; RSD05 — запись мимо
-- функции; RS412 — договор не действует; RSC03 — ключ повтора чужого объекта.
-- =============================================================================

-- ---------------------------------------------------------------- права роли API
revoke insert, update, delete, select on public.hardship_requests from app_api;
--> statement-breakpoint
revoke insert, update, delete on public.delinquency_disputes from app_api;
--> statement-breakpoint
drop policy if exists hardship_client_insert on public.hardship_requests;
--> statement-breakpoint
drop policy if exists hardship_business_decide on public.hardship_requests;
--> statement-breakpoint
drop policy if exists delinquency_disputes_client_open on public.delinquency_disputes;
--> statement-breakpoint
drop policy if exists delinquency_disputes_business_update on public.delinquency_disputes;
--> statement-breakpoint

-- ---------------------------------------------------------------- столбцы заявления
alter table public.hardship_requests
  add column reason_code text not null default 'unspecified',
  add column idempotency_key uuid unique,
  add column decision_code text,
  add column decided_key uuid unique,
  add column adjustment_id uuid references public.contract_adjustments(id),
  add column message_erased_at timestamptz,
  add constraint hardship_decided_consistent check ((status = 'open') = (decided_at is null)),
  add constraint hardship_decision_code check ((status = 'open') = (decision_code is null)),
  add constraint hardship_message_len check (message is null or char_length(message) <= 2000);
--> statement-breakpoint
create unique index hardship_one_open on public.hardship_requests (contract_id) where status = 'open';
--> statement-breakpoint
create index hardship_created on public.hardship_requests (contract_id, created_at);
--> statement-breakpoint

-- ---------------------------------------------------------------- стражи «только функцией»
create or replace function public.hardship_requests_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'hardship_requests: заявление не удаляется' using errcode = 'RSD05';
  end if;
  if pg_catalog.current_setting('app.hardship_fn', true) is distinct from 'on' then
    raise exception 'hardship_requests: только функциями базы' using errcode = 'RSD05';
  end if;
  if tg_op = 'UPDATE' and (new.contract_id, new.person_id, new.created_at, new.reason_code, new.idempotency_key)
       is distinct from (old.contract_id, old.person_id, old.created_at, old.reason_code, old.idempotency_key) then
    raise exception 'hardship_requests: заявление не переписывается' using errcode = 'RSD05';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger hardship_requests_guard before insert or update or delete on public.hardship_requests
  for each row execute function public.hardship_requests_guard();
--> statement-breakpoint
create or replace function public.contracts_delinquency_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if (new.delinquency_status, new.delinquency_reason, new.delinquency_set_at)
       is distinct from (old.delinquency_status, old.delinquency_reason, old.delinquency_set_at)
     and pg_catalog.current_setting('app.delinquency_fn', true) is distinct from 'on' then
    raise exception 'contracts: отметку просрочки ставит только функция базы' using errcode = 'RSD05';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contracts_delinquency_guard before update on public.contracts
  for each row execute function public.contracts_delinquency_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- общие части
-- Заявление в JSON. p_message — показывать ли объяснение (свой магазин с правом
-- hardship.decide и сам покупатель); журнал и админка его не получают.
create or replace function public.app_hardship_json(r public.hardship_requests, p_message boolean) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id, 'contractId', r.contract_id, 'status', r.status, 'reasonCode', r.reason_code,
    'message', case when p_message then r.message end,
    'messageErased', r.message_erased_at is not null,
    'createdAt', r.created_at, 'decidedAt', r.decided_at,
    'decisionCode', r.decision_code, 'decisionNote', r.decision_note,
    'adjustmentId', r.adjustment_id,
    'waitingDays', public.app_business_today() - public.app_business_day(r.created_at))
$$;
--> statement-breakpoint
revoke all on function public.app_hardship_json(public.hardship_requests, boolean) from public;
--> statement-breakpoint
create or replace function public.app_hardship_audit(c public.contracts, p_action text, p_id uuid, p_meta jsonb)
returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
  values (public.app_user(), c.org_id, p_action, 'contract', c.id,
          coalesce(p_meta, '{}'::jsonb) || pg_catalog.jsonb_build_object('id', p_id))
$$;
--> statement-breakpoint
revoke all on function public.app_hardship_audit(public.contracts, text, uuid, jsonb) from public;
--> statement-breakpoint
-- Закрыть открытое заявление договора (отсрочка дана или договор закрыт).
create or replace function public.app_hardship_close(c public.contracts, p_status text, p_code text, p_adjustment uuid)
returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.hardship_requests;
  v_n int := 0;
begin
  for r in select * from public.hardship_requests h where h.contract_id = c.id and h.status = 'open' for update loop
    perform pg_catalog.set_config('app.hardship_fn', 'on', true);
    update public.hardship_requests set status = p_status, decision_code = p_code, decided_at = now(),
           decided_by = public.app_user(), adjustment_id = p_adjustment
     where id = r.id;
    perform pg_catalog.set_config('app.hardship_fn', '', true);
    perform public.app_contract_event(c,
      case when p_code = 'restructured' then 'contract.hardship_granted' else 'contract.hardship_closed' end,
      pg_catalog.jsonb_build_object('requestId', r.id, 'decisionCode', p_code, 'adjustmentId', p_adjustment));
    perform public.app_hardship_audit(c, 'hardship.' || p_status, r.id,
      pg_catalog.jsonb_build_object('decisionCode', p_code));
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_hardship_close(public.contracts, text, text, uuid) from public;
--> statement-breakpoint
-- Договор перестал действовать (оплачен, возврат, прощение, отмена) — заявление
-- больше не нужно: закрывается само, покупатель видит «Договор закрыт».
create or replace function public.contracts_hardship_close() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_hardship_close(new, 'declined', 'contract_closed', null);
  return null;
end
$$;
--> statement-breakpoint
create trigger contracts_hardship_close after update of status on public.contracts
  for each row when (old.status = 'active' and new.status <> 'active')
  execute function public.contracts_hardship_close();
--> statement-breakpoint

-- ---------------------------------------------------------------- покупатель
-- Свой договор покупателя (не поручителя) из видимых ему.
create or replace function public.app_client_buyer_contract(p_id uuid, p_action text) returns public.contracts
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if not public.app_client_verified() or public.app_person() is null then
    raise exception 'client: подтвердите, что это вы' using errcode = '42501';
  end if;
  if not coalesce((public.app_rules() -> 'clientActions' -> p_action) ? 'buyer', false) then
    raise exception 'client: нельзя %', p_action using errcode = '42501';
  end if;
  select * into c from public.contracts x
   where x.id = p_id and x.person_id = public.app_person()
     and x.id in (select public.app_client_contract_ids());
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_client_buyer_contract(uuid, text) from public;
--> statement-breakpoint
-- Почему подать нельзя (null — можно).
create or replace function public.app_hardship_block(c public.contracts) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when not (public.app_rule('hardship.contractStatuses') ? c.status) or c.remaining_total <= 0 then 'not_active'
    when exists (select 1 from public.hardship_requests h where h.contract_id = c.id and h.status = 'open') then 'open'
    when (select count(*) from public.hardship_requests h
           where h.contract_id = c.id
             and h.created_at > now() - pg_catalog.make_interval(days => public.app_rule_int('hardship.perContractWindow.days')))
         >= public.app_rule_int('hardship.perContractWindow.max') then 'too_many'
  end
$$;
--> statement-breakpoint
revoke all on function public.app_hardship_block(public.contracts) from public;
--> statement-breakpoint
create or replace function public.client_hardship_request(p_id uuid, p_key uuid, p_reason text, p_message text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  r public.hardship_requests;
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_block text;
begin
  c := public.app_client_buyer_contract(p_id, 'client.hardship.create');
  select * into c from public.contracts where id = c.id for update;
  if p_key is null then
    raise exception 'hardship: нужен ключ повтора' using errcode = '22023';
  end if;
  select * into r from public.hardship_requests where idempotency_key = p_key;
  if r.id is not null then
    if r.contract_id <> c.id then
      raise exception 'hardship: ключ повтора другого договора' using errcode = 'RSC03';
    end if;
    return public.app_hardship_json(r, true) || pg_catalog.jsonb_build_object('replay', true);
  end if;
  if p_reason is null or not (public.app_rule('hardship.reasons') ? p_reason)
     or (v_message is not null and pg_catalog.char_length(v_message) > public.app_rule_int('hardship.messageMax'))
     or (public.app_rule('hardship.textRequiredFor') ? p_reason and v_message is null) then
    raise exception 'hardship: причина или объяснение не по правилам' using errcode = 'RSH04';
  end if;
  v_block := public.app_hardship_block(c);
  if v_block = 'not_active' then
    raise exception 'hardship: договор не действует' using errcode = 'RS412';
  elsif v_block = 'open' then
    raise exception 'hardship: заявление уже у магазина' using errcode = 'RSH01';
  elsif v_block = 'too_many' then
    raise exception 'hardship: заявлений за окно много' using errcode = 'RSH02';
  end if;
  perform pg_catalog.set_config('app.hardship_fn', 'on', true);
  insert into public.hardship_requests (contract_id, person_id, message, reason_code, idempotency_key)
  values (c.id, public.app_person(), v_message, p_reason, p_key)
  returning * into r;
  perform pg_catalog.set_config('app.hardship_fn', '', true);
  -- В журнал — факт и код причины; объяснение личное, его там нет.
  perform public.app_contract_event(c, 'contract.hardship_requested', pg_catalog.jsonb_build_object(
    'requestId', r.id, 'reasonCode', p_reason, 'hasMessage', v_message is not null));
  return public.app_hardship_json(r, true) || pg_catalog.jsonb_build_object('replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.client_hardship_request(uuid, uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.client_hardship_request(uuid, uuid, text, text) to app_api;
--> statement-breakpoint
-- Что видит покупатель в договоре: заявления, можно ли подать, отметка.
-- Поручителю (если ему когда-нибудь откроют договор) — null: заявление и
-- отметка — дело покупателя и магазина.
create or replace function public.client_contract_hardship(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into c from public.contracts x
   where x.id = p_id and x.id in (select public.app_client_contract_ids());
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  if c.person_id is distinct from public.app_person() then
    return null;
  end if;
  return pg_catalog.jsonb_build_object(
    'requests', (select coalesce(pg_catalog.jsonb_agg(public.app_hardship_json(h, true) order by h.created_at desc), '[]'::jsonb)
                   from (select * from public.hardship_requests x where x.contract_id = c.id
                          order by x.created_at desc limit 10) h),
    'block', public.app_hardship_block(c),
    'delinquency', pg_catalog.jsonb_build_object('status', c.delinquency_status, 'setAt', c.delinquency_set_at));
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract_hardship(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_contract_hardship(uuid) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- «Просят отсрочку» в «Сегодня»: открытые заявления своего магазина, суммы и счётчики.
create or replace function public.org_hardship_requests() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('hardship.decide');
  return (
    select pg_catalog.jsonb_build_object(
      'count', count(*),
      'overdueKop', coalesce(sum(c.overdue_amount), 0),
      'items', coalesce(pg_catalog.jsonb_agg(public.app_hardship_json(h, true) || pg_catalog.jsonb_build_object(
        'number', c.number, 'lastName', p.last_name, 'firstName', p.first_name,
        'overdueKop', c.overdue_amount, 'overdueDays', c.overdue_days, 'remainingKop', c.remaining_total,
        'restructures', (select count(*) from public.contract_adjustments a
                          where a.contract_id = c.id and a.kind = 'restructure'))
        order by h.created_at), '[]'::jsonb))
      from public.hardship_requests h
      join public.contracts c on c.id = h.contract_id and c.org_id = public.app_org()
      join public.persons p on p.id = c.person_id
     where h.status = 'open');
end
$$;
--> statement-breakpoint
revoke all on function public.org_hardship_requests() from public;
--> statement-breakpoint
grant execute on function public.org_hardship_requests() to app_api;
--> statement-breakpoint
-- Метка «просит отсрочку» в очереди «С кого начинать»: только факт, без объяснения.
create or replace function public.org_hardship_open_contracts() returns uuid[]
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('today.view');
  return array(select h.contract_id from public.hardship_requests h
                 join public.contracts c on c.id = h.contract_id and c.org_id = public.app_org()
                where h.status = 'open');
end
$$;
--> statement-breakpoint
revoke all on function public.org_hardship_open_contracts() from public;
--> statement-breakpoint
grant execute on function public.org_hardship_open_contracts() to app_api;
--> statement-breakpoint
-- Карточка договора: заявления и отметка. Объяснение — только роли с hardship.decide.
create or replace function public.org_contract_hardship(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_role text := public.app_action_guard('contracts.view');
  v_msg boolean;
  c public.contracts;
begin
  v_msg := public.app_role_can(v_role, 'hardship.decide');
  select * into c from public.contracts where id = p_id and org_id = public.app_org();
  if c.id is null then
    raise exception 'contracts: договора нет' using errcode = 'RS404';
  end if;
  return pg_catalog.jsonb_build_object(
    'requests', (select coalesce(pg_catalog.jsonb_agg(public.app_hardship_json(h, v_msg) order by h.created_at desc), '[]'::jsonb)
                   from (select * from public.hardship_requests x where x.contract_id = c.id
                          order by x.created_at desc limit 20) h),
    'delinquency', pg_catalog.jsonb_build_object(
      'status', c.delinquency_status, 'reason', c.delinquency_reason, 'setAt', c.delinquency_set_at,
      'setByName', (select coalesce(u.display_name, '') from public.contract_events e
                      left join public.users u on u.id = e.actor_user_id
                     where e.contract_id = c.id and e.type = 'contract.delinquency_set'
                     order by e.id desc limit 1)),
    'overdueDays', c.overdue_days, 'overdueKop', c.overdue_amount);
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_hardship(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_contract_hardship(uuid) to app_api;
--> statement-breakpoint
create or replace function public.org_hardship_decline(p_request uuid, p_key uuid, p_code text, p_text text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.hardship_requests;
  c public.contracts;
  v_text text := nullif(btrim(coalesce(p_text, '')), '');
begin
  perform public.app_action_guard('hardship.decide');
  select h.* into r from public.hardship_requests h
    join public.contracts x on x.id = h.contract_id and x.org_id = public.app_org()
   where h.id = p_request;
  if r.id is null then
    raise exception 'hardship: заявления нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(r.contract_id);
  if p_key is null then
    raise exception 'hardship: нужен ключ повтора' using errcode = '22023';
  end if;
  select * into r from public.hardship_requests where decided_key = p_key;
  if r.id is not null then
    if r.id <> p_request then
      raise exception 'hardship: ключ повтора другого заявления' using errcode = 'RSC03';
    end if;
    return public.app_hardship_json(r, true) || pg_catalog.jsonb_build_object('replay', true);
  end if;
  select * into r from public.hardship_requests where id = p_request for update;
  if r.status <> 'open' then
    raise exception 'hardship: заявление уже решено' using errcode = 'RSH03';
  end if;
  if p_code is null or not (public.app_rule('hardship.declineReasons') ? p_code)
     or (v_text is not null and pg_catalog.char_length(v_text) > public.app_rule_int('hardship.declineTextMax'))
     or (public.app_rule('hardship.textRequiredFor') ? p_code and v_text is null) then
    raise exception 'hardship: причина отказа не по правилам' using errcode = 'RSH04';
  end if;
  perform pg_catalog.set_config('app.hardship_fn', 'on', true);
  update public.hardship_requests set status = 'declined', decision_code = p_code, decision_note = v_text,
         decided_by = public.app_user(), decided_at = now(), decided_key = p_key
   where id = r.id
  returning * into r;
  perform pg_catalog.set_config('app.hardship_fn', '', true);
  perform public.app_contract_event(c, 'contract.hardship_declined', pg_catalog.jsonb_build_object(
    'requestId', r.id, 'decisionCode', p_code));
  perform public.app_hardship_audit(c, 'hardship.declined', r.id, pg_catalog.jsonb_build_object('decisionCode', p_code));
  return public.app_hardship_json(r, true) || pg_catalog.jsonb_build_object('replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.org_hardship_decline(uuid, uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.org_hardship_decline(uuid, uuid, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- отметка просрочки
create or replace function public.contract_delinquency_set(p_contract uuid, p_key uuid, p_status text, p_reason text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_mark text;
  v_len int;
begin
  perform public.app_action_guard('contracts.view');
  if p_key is null or p_status is null
     or not (p_status = 'none' or public.app_rule('delinquency.marks') ? p_status) then
    raise exception 'delinquency: вид отметки' using errcode = '22023';
  end if;
  c := public.app_contract_lock(p_contract);
  -- Повтор (второе нажатие, обрыв связи): тот же ответ, без второй записи.
  if exists (select 1 from public.contract_events e
              where e.contract_id = c.id and e.type in ('contract.delinquency_set', 'contract.delinquency_cleared')
                and e.payload ->> 'key' = p_key::text) then
    return pg_catalog.jsonb_build_object('status', c.delinquency_status, 'setAt', c.delinquency_set_at, 'replay', true);
  end if;
  -- Снять — тем, кто может поставить текущую отметку; поставить — по виду.
  v_mark := case when p_status = 'none' then c.delinquency_status else p_status end;
  if v_mark = 'none' then
    raise exception 'delinquency: отметки нет' using errcode = 'RSD04';
  end if;
  perform public.app_action_guard(public.app_rule('delinquency.action') ->> v_mark);
  if c.status <> 'active' then
    raise exception 'delinquency: договор не действует' using errcode = 'RS412';
  end if;
  if p_status = c.delinquency_status then
    raise exception 'delinquency: такая отметка уже стоит' using errcode = 'RSD04';
  end if;
  v_len := pg_catalog.char_length(coalesce(v_reason, ''));
  if v_len < public.app_rule_int('delinquency.reason.min') or v_len > public.app_rule_int('delinquency.reason.max') then
    raise exception 'delinquency: нужна причина' using errcode = 'RSD01';
  end if;
  if p_status <> 'none' then
    if c.overdue_days < public.app_rule_int('delinquency.minOverdueDays.' || p_status) then
      raise exception 'delinquency: рано' using errcode = 'RSD02';
    end if;
    if public.app_rule('delinquency.blockedByOpenHardship') ? p_status
       and exists (select 1 from public.hardship_requests h where h.contract_id = c.id and h.status = 'open') then
      raise exception 'delinquency: покупатель просит отсрочку' using errcode = 'RSD03';
    end if;
  end if;
  perform pg_catalog.set_config('app.delinquency_fn', 'on', true);
  update public.contracts
     set delinquency_status = p_status,
         delinquency_reason = case when p_status = 'none' then null else v_reason end,
         delinquency_set_at = case when p_status = 'none' then null else now() end,
         updated_at = now()
   where id = c.id;
  perform pg_catalog.set_config('app.delinquency_fn', '', true);
  perform public.app_contract_event(c,
    case when p_status = 'none' then 'contract.delinquency_cleared' else 'contract.delinquency_set' end,
    pg_catalog.jsonb_build_object('key', p_key, 'status', p_status, 'previous', c.delinquency_status,
                                  'reason', v_reason, 'overdueDays', c.overdue_days));
  perform public.app_hardship_audit(c, 'contract.delinquency', c.id, pg_catalog.jsonb_build_object(
    'status', p_status, 'previous', c.delinquency_status));
  select * into c from public.contracts where id = c.id;
  return pg_catalog.jsonb_build_object('status', c.delinquency_status, 'setAt', c.delinquency_set_at, 'replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.contract_delinquency_set(uuid, uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.contract_delinquency_set(uuid, uuid, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- стирание объяснений
create or replace function public.app_hardship_erase() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_n int;
begin
  perform pg_catalog.set_config('app.hardship_fn', 'on', true);
  update public.hardship_requests set message = null, message_erased_at = now()
   where status <> 'open' and message is not null
     and decided_at < now() - pg_catalog.make_interval(days => public.app_rule_int('hardship.messageKeepDays'));
  get diagnostics v_n = row_count;
  perform pg_catalog.set_config('app.hardship_fn', '', true);
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_hardship_erase() from public;
--> statement-breakpoint
create or replace function public.app_overdue_nightly() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_n int := 0;
  v_today date := public.app_business_today();
begin
  for v_id in select c.id from public.contracts c where c.status = 'active' order by c.id loop
    -- Сбой одного договора (например, разнесение не сходится) не роняет
    -- остальные: предупреждение в журнал PostgreSQL (ревью E1.5а, п. 8).
    begin
      perform public.app_contract_recalc(v_id);
      v_n := v_n + 1;
    exception when others then
      raise warning 'app_overdue_nightly: договор %: %', v_id, sqlerrm;
    end;
  end loop;
  -- Объяснения покупателей после срока хранения (E1.10, D-085).
  perform public.app_hardship_erase();
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- отсрочка: Р-13 и заявление
create or replace function public.contract_restructure(
  p_contract uuid, p_key uuid, p_expected bigint, p_rows jsonb,
  p_reason_code text, p_reason_text text, p_sheet jsonb, p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_replay jsonb;
  v_reason text;
  v_before jsonb;
  v_version smallint;
  v_last date;
  v_signed_last date;
  v_today date := public.app_business_today();
  v_doc uuid;
  v_fresh int;
  v_result jsonb;
begin
  perform public.app_operation_guard('restructure');
  v_reason := public.app_operation_reason('restructure', p_reason_code, p_reason_text);
  perform public.app_contract_lock(p_contract);
  v_replay := public.app_operation_replay(p_key, p_contract, 'restructure');
  if v_replay is not null then return v_replay; end if;
  c := public.app_operation_start(p_contract, p_expected);
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array' then
    raise exception 'operations: нет графика' using errcode = 'RSO02';
  end if;
  create temporary table if not exists pg_temp.op_rows (
    seq int, due date, amount bigint, paid bigint, waived bigint) on commit drop;
  truncate pg_temp.op_rows;
  insert into pg_temp.op_rows
  select (r ->> 'seq')::int, (r ->> 'due')::date, (r ->> 'amount')::bigint,
         coalesce((r ->> 'paid')::bigint, 0), coalesce((r ->> 'waived')::bigint, 0)
    from pg_catalog.jsonb_array_elements(p_rows) as r;
  if exists (select 1 from pg_temp.op_rows where seq is null or seq <= 0 or due is null or amount is null
                or amount <= 0 or paid < 0 or waived < 0 or paid + waived > amount)
     or (select count(distinct seq) from pg_temp.op_rows) <> (select count(*) from pg_temp.op_rows)
     or (select coalesce(sum(amount), 0) from pg_temp.op_rows) <> c.installments_total then
    raise exception 'operations: новый график не сходится с подписанной суммой' using errcode = 'RSO02';
  end if;
  -- Оплаченное и списанное — на месте; открытые прежние строки — без изменений или перенесены.
  if exists (
    select 1 from public.installments i
      left join pg_temp.op_rows r on r.seq = i.seq
     where i.contract_id = c.id and i.is_active
       and ((i.paid_amount + i.waived_amount > 0
             and (r.seq is null or r.due <> i.due_date or r.paid <> i.paid_amount or r.waived <> i.waived_amount
                  or (r.amount <> i.amount and r.amount <> i.paid_amount + i.waived_amount)))
         or (i.paid_amount + i.waived_amount = 0 and r.seq is not null
             and (r.due <> i.due_date or r.amount <> i.amount or r.paid <> 0 or r.waived <> 0)))) then
    raise exception 'operations: оплаченные строки графика меняться не могут' using errcode = 'RSO02';
  end if;
  -- Срок открытых денег только отодвигается (ревью цикла 7): к любой дате по новому
  -- графику открыто не больше, чем по прежнему — иначе отсрочка стала бы ускорением.
  if exists (
    select 1 from (select r.due as d from pg_temp.op_rows r
                   union select i.due_date from public.installments i
                          where i.contract_id = c.id and i.is_active) dd
     where (select coalesce(sum(r.amount - r.paid - r.waived), 0) from pg_temp.op_rows r where r.due <= dd.d)
         > (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0) from public.installments i
             where i.contract_id = c.id and i.is_active and i.due_date <= dd.d)) then
    raise exception 'operations: отсрочка не может приблизить платежи' using errcode = 'RSO03';
  end if;
  select max(i.due_date) into v_last from public.installments i where i.contract_id = c.id and i.is_active;
  -- Р-13: предел — от последней даты подписанного графика (первая версия), а не текущего.
  select max(i.due_date) into v_signed_last from public.installments i
   where i.contract_id = c.id
     and i.version = (select min(x.version) from public.installments x where x.contract_id = c.id);
  select count(*) into v_fresh from pg_temp.op_rows r
   where not exists (select 1 from public.installments i where i.contract_id = c.id and i.is_active and i.seq = r.seq);
  if v_fresh = 0
     or exists (select 1 from pg_temp.op_rows r
                 where not exists (select 1 from public.installments i
                                    where i.contract_id = c.id and i.is_active and i.seq = r.seq)
                   and (r.paid <> 0 or r.waived <> 0 or extract(day from r.due) > 28 or r.due <= v_today
                        or r.due > coalesce(v_signed_last, v_last) + pg_catalog.make_interval(
                                     months => public.app_rule_int('operations.restructure.extendMonthsMax'))))
     or (select min(r.due) from pg_temp.op_rows r
          where not exists (select 1 from public.installments i
                             where i.contract_id = c.id and i.is_active and i.seq = r.seq))
        > v_today + public.app_rule_int('operations.restructure.firstDueMaxDays')
     or v_fresh > public.app_rule_int('operations.restructure.paymentsMax') then
    raise exception 'operations: даты или число новых платежей вне правил' using errcode = 'RSO03';
  end if;
  v_before := public.app_schedule_json(c.id);
  select coalesce(max(i.version), 0) + 1 into v_version from public.installments i where i.contract_id = c.id;
  update public.installments set is_active = false where contract_id = c.id and is_active;
  insert into public.installments (contract_id, seq, version, due_date, amount, paid_amount, waived_amount, paid_at)
  select c.id, r.seq, v_version, r.due, r.amount, r.paid, r.waived,
         (select o.paid_at from public.installments o
           where o.contract_id = c.id and o.version = v_version - 1 and o.seq = r.seq)
    from pg_temp.op_rows r;
  -- Разнесения оплаченных строк — на те же строки новой версии.
  update public.payment_allocations a set installment_id = n.id
    from public.installments o
    join public.installments n on n.contract_id = o.contract_id and n.seq = o.seq and n.version = v_version
   where a.installment_id = o.id and o.contract_id = c.id and o.version = v_version - 1;
  perform public.app_contract_recalc(c.id);
  v_doc := public.app_operation_sheet(c, p_sheet);
  v_result := public.app_operation_record(c, 'restructure', 'restructure', 0, p_reason_code, v_reason, p_key,
    null, v_doc, v_before, pg_catalog.jsonb_build_object('payments', v_fresh, 'version', v_version),
    'contract.restructure', p_notice);
  -- Отсрочка отвечает на заявление «трудно платить» (E1.10): закрыть его в той же транзакции.
  perform public.app_hardship_close(c, 'granted', 'restructured', (v_result ->> 'adjustmentId')::uuid);
  return v_result;
end
$$;
