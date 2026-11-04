-- =============================================================================
-- Миграция 0027 «contract_operations»: операции над договором после подписи
-- (E1.9, D-083; разбор docs/reviews/2026-11-05-contract-changes-and-busy-store.md).
--
--   К-1  списание (waived) не уменьшается — ни у строки графика, ни у договора;
--   К-2  у подписанного договора на коммите: сумма действующих строк =
--        installments_total, оплачено по строке = разнесения, поля договора =
--        строки, сумма уменьшающих операций = waived_total. Новая версия
--        графика — только вставкой с версией больше всех, старая гасится
--        (is_active = false) и остаётся в истории;
--   В-1  contract_adjustments — только чтение; пишут функции ниже;
--   В-3  ключ повтора у операций.
--
-- Считает ядро (packages/core/src/installments/operations.ts) в API, база
-- сверяет и пишет. Права, причины и пределы — app_rule('operations.…')
-- (packages/rules/src/operations.ts). Коды ошибок: RSO01 — договор изменился с
-- предпросмотра; RSO02 — строки не сходятся; RSO03 — вне пределов (даты, число
-- платежей, сумма); RSO04 — причина; RSO05 — долг вырос бы (страж);
-- RSC03 — ключ повтора от другой операции; RS412 — договор не действует.
-- =============================================================================

-- ---------------------------------------------------------------- таблица операций
alter table public.contract_adjustments drop constraint contract_adjustments_kind_check;
--> statement-breakpoint
alter table public.contract_adjustments add constraint contract_adjustments_kind_check
  check (kind in ('early_payoff', 'early_payoff_discount', 'forgiveness', 'return_full', 'return_partial',
                  'bad_debt', 'restructure', 'acceleration'));
--> statement-breakpoint
alter table public.contract_adjustments
  add column idempotency_key uuid unique,
  add column payment_id uuid references public.payments(id),
  add column reason_code text,
  add column document_id uuid references public.contract_documents(id);
--> statement-breakpoint
create index on public.contract_adjustments (contract_id, created_at);
--> statement-breakpoint
-- В-1: магазин читает свои операции (политика чтения из 0000), пишет только функциями.
drop policy contract_adjustments_business on public.contract_adjustments;
--> statement-breakpoint
-- Акт возврата — документ договора, как PDF договора и лист графика.
alter table public.contract_documents drop constraint contract_documents_kind_check;
--> statement-breakpoint
alter table public.contract_documents add constraint contract_documents_kind_check
  check (kind in ('contract_pdf', 'schedule_pdf', 'return_act', 'signed_scan', 'pledge_agreement',
                  'passport', 'income', 'other'));
--> statement-breakpoint

-- ---------------------------------------------------------------- стражи (К-1, К-2)
-- График после подписи: оплачено, списано (только больше), статус — меняются;
-- строка гасится (is_active true → false) новой версией; вставка — только
-- строками новой версии (больше всех прочих, прочие уже погашены). Удалить — нельзя.
create or replace function public.contract_children_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_contract uuid := case when tg_op = 'DELETE' then old.contract_id else new.contract_id end;
  v_status text;
begin
  if tg_op = 'UPDATE' and new.contract_id is distinct from old.contract_id then
    raise exception '%: строку нельзя перенести в другой договор', tg_table_name using errcode = 'RS412';
  end if;
  select c.status into v_status from public.contracts c where c.id = v_contract;
  if v_status is null or v_status = 'draft' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' and public.app_contract_fresh(v_contract) then
    return new;
  end if;
  if tg_table_name = 'installments' then
    if tg_op = 'UPDATE' then
      if new.waived_amount < old.waived_amount then
        raise exception 'installments: списанное не возвращается в долг' using errcode = 'RSO05';
      end if;
      if (new.seq, new.version, new.due_date, new.amount, new.created_at)
         is not distinct from (old.seq, old.version, old.due_date, old.amount, old.created_at)
         and (new.is_active = old.is_active or (old.is_active and not new.is_active)) then
        return new;
      end if;
    elsif tg_op = 'INSERT' then
      -- Строки этой версии вставлены только в этой транзакции (created_at = now()
      -- транзакции), прежние — с меньшей версией и уже погашены.
      if new.is_active and new.created_at = now()
         and not exists (select 1 from public.installments i
                          where i.contract_id = v_contract
                            and ((i.version >= new.version and i.created_at < now())
                                 or (i.is_active and i.version <> new.version))) then
        return new;
      end if;
    end if;
  end if;
  raise exception '%: после отправки договора на подпись не меняется', tg_table_name using errcode = 'RS412';
end
$$;
--> statement-breakpoint
-- Списано по договору не уменьшается (К-1): прощённое не возвращается в долг.
create or replace function public.contracts_waived_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.waived_total < old.waived_total then
    raise exception 'Договор %: списанное не возвращается в долг', old.number using errcode = 'RSO05';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contracts_waived_guard before update on public.contracts
  for each row execute function public.contracts_waived_guard();
--> statement-breakpoint

-- Сверка договора на коммите (К-2, В-2): подписанная сумма графика, оплачено =
-- разнесения, поля договора = строки, операции = списано.
create or replace function public.app_contract_balance_check(p_contract uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_amount bigint;
  v_paid bigint;
  v_waived bigint;
  v_ops bigint;
begin
  select * into c from public.contracts where id = p_contract;
  -- Черновик ещё считается; отменённый не меняется (заморозка) — у него сверять нечего.
  if c.id is null or c.status in ('draft', 'cancelled') then return; end if;
  select coalesce(sum(i.amount), 0), coalesce(sum(i.paid_amount), 0), coalesce(sum(i.waived_amount), 0)
    into v_amount, v_paid, v_waived
    from public.installments i where i.contract_id = p_contract and i.is_active;
  if v_amount <> c.installments_total then
    raise exception 'Договор %: сумма графика % не равна подписанной %', c.number, v_amount, c.installments_total
      using errcode = 'RSO05';
  end if;
  if (v_paid, v_waived) is distinct from (c.paid_total, c.waived_total) then
    raise exception 'Договор %: оплачено и списано по графику не сходятся с договором', c.number
      using errcode = 'RSO05';
  end if;
  if exists (
    select 1 from public.installments i
     where i.contract_id = p_contract and i.is_active
       and i.paid_amount <> coalesce((select sum(a.amount) from public.payment_allocations a
                                        join public.payments p on p.id = a.payment_id and p.status = 'confirmed'
                                       where a.installment_id = i.id), 0)) then
    raise exception 'Договор %: оплачено по графику не сходится с платежами', c.number using errcode = 'RSP01';
  end if;
  select coalesce(sum(a.amount), 0) into v_ops from public.contract_adjustments a
   where a.contract_id = p_contract
     and a.kind in ('early_payoff', 'early_payoff_discount', 'forgiveness', 'return_full', 'return_partial', 'bad_debt');
  if v_ops <> c.waived_total then
    raise exception 'Договор %: списано % без операции (операции на %)', c.number, c.waived_total, v_ops
      using errcode = 'RSO05';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_balance_check(uuid) from public;
--> statement-breakpoint
-- Отложенный триггер срабатывает на коммите уже от роли API (вне функции
-- операции) — поэтому security definer: сверка читает операции и разнесения.
create or replace function public.contract_balance_guard() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  -- Ветки отдельно: plpgsql разбирает поле записи, даже если ветка не нужна.
  if tg_table_name = 'contracts' then
    perform public.app_contract_balance_check(new.id);
  else
    perform public.app_contract_balance_check(new.contract_id);
  end if;
  return null;
end
$$;
--> statement-breakpoint
create constraint trigger installments_balance_guard after insert or update on public.installments
  deferrable initially deferred for each row execute function public.contract_balance_guard();
--> statement-breakpoint
create constraint trigger contracts_balance_guard after update on public.contracts
  deferrable initially deferred for each row execute function public.contract_balance_guard();
--> statement-breakpoint
create constraint trigger contract_adjustments_balance_guard after insert on public.contract_adjustments
  deferrable initially deferred for each row execute function public.contract_balance_guard();
--> statement-breakpoint
-- Операции не правятся и не удаляются: журнал.
create or replace function public.contract_adjustments_append_only() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  raise exception 'contract_adjustments: запись операции не меняется' using errcode = 'RS412';
end
$$;
--> statement-breakpoint
create trigger contract_adjustments_append_only before update or delete on public.contract_adjustments
  for each row execute function public.contract_adjustments_append_only();
--> statement-breakpoint

-- ---------------------------------------------------------------- общие части
-- Право операции (operations.action → ORG_ACTIONS) и статус магазина.
create or replace function public.app_operation_guard(p_kind text) returns text
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_action text := public.app_rule('operations.action') ->> p_kind;
begin
  if v_action is null then
    raise exception 'operations: вид %', p_kind using errcode = '22023';
  end if;
  return public.app_action_guard(v_action);
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_guard(text) from public;
--> statement-breakpoint
-- Причина: код из правил вида, «другое» — с текстом; текст не длиннее reasonMax.
create or replace function public.app_operation_reason(p_kind text, p_code text, p_text text) returns text
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_code is null or not (public.app_rule('operations.reasons') -> p_kind ? p_code)
     or (public.app_rule('operations.textRequiredFor') ? p_code and coalesce(btrim(p_text), '') = '')
     or pg_catalog.length(coalesce(p_text, '')) > public.app_rule_int('operations.reasonMax') then
    raise exception 'operations: причина' using errcode = 'RSO04';
  end if;
  return coalesce(nullif(btrim(p_text), ''), p_code);
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_reason(text, text, text) from public;
--> statement-breakpoint
-- Повтор с тем же ключом: тот же ответ; ключ другой операции — отказ.
create or replace function public.app_operation_replay(p_key uuid, p_contract uuid, p_kind text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare a public.contract_adjustments;
begin
  if p_key is null then
    raise exception 'operations: нужен ключ повтора' using errcode = '22023';
  end if;
  select * into a from public.contract_adjustments where idempotency_key = p_key;
  if a.id is null then return null; end if;
  if a.contract_id <> p_contract or a.payload ->> 'op' is distinct from p_kind then
    raise exception 'operations: ключ повтора уже использован' using errcode = 'RSC03';
  end if;
  return (a.payload -> 'result') || pg_catalog.jsonb_build_object('replay', true);
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_replay(uuid, uuid, text) from public;
--> statement-breakpoint
-- Договор действует и не изменился с предпросмотра (остаток тот же).
create or replace function public.app_operation_start(p_contract uuid, p_expected bigint) returns public.contracts
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  c := public.app_contract_lock(p_contract);
  if c.status <> 'active' then
    raise exception 'operations: договор не действует' using errcode = 'RS412';
  end if;
  if p_expected is distinct from c.remaining_total then
    raise exception 'operations: договор изменился' using errcode = 'RSO01';
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_start(uuid, bigint) from public;
--> statement-breakpoint
-- Действующий график как [{seq, due, amount, paid, waived}] — «было» в журнале.
create or replace function public.app_schedule_json(p_contract uuid) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'seq', i.seq, 'due', i.due_date, 'amount', i.amount, 'paid', i.paid_amount,
           'waived', i.waived_amount) order by i.due_date, i.seq), '[]'::jsonb)
    from public.installments i where i.contract_id = p_contract and i.is_active
$$;
--> statement-breakpoint
revoke all on function public.app_schedule_json(uuid) from public;
--> statement-breakpoint
-- Списать по строкам [{seq, amount}] от ядра: каждая часть > 0 и не больше открытого.
create or replace function public.app_operation_waive(p_contract uuid, p_waivers jsonb) returns bigint
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  w jsonb;
  v_seq int;
  v_amount bigint;
  i public.installments;
  v_total bigint := 0;
begin
  if p_waivers is null or pg_catalog.jsonb_typeof(p_waivers) <> 'array' then
    raise exception 'operations: нет списаний' using errcode = 'RSO02';
  end if;
  for w in select * from pg_catalog.jsonb_array_elements(p_waivers) loop
    v_seq := (w ->> 'seq')::int;
    v_amount := (w ->> 'amount')::bigint;
    select * into i from public.installments
     where contract_id = p_contract and is_active and seq = v_seq for update;
    if i.id is null or v_amount is null or v_amount <= 0
       or v_amount > i.amount - i.paid_amount - i.waived_amount then
      raise exception 'operations: списание по платежу % не сходится', v_seq using errcode = 'RSO02';
    end if;
    update public.installments set waived_amount = waived_amount + v_amount where id = i.id;
    v_total := v_total + v_amount;
  end loop;
  return v_total;
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_waive(uuid, jsonb) from public;
--> statement-breakpoint
-- Лист для печати (новый график, акт возврата): файл PDF от API — в документы договора.
create or replace function public.app_operation_sheet(c public.contracts, p_sheet jsonb) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_file uuid := (p_sheet ->> 'fileId')::uuid;
  v_sha text := p_sheet ->> 'sha256';
  v_size bigint := (p_sheet ->> 'size')::bigint;
  v_kind text := p_sheet ->> 'kind';
  v_doc uuid;
begin
  if p_sheet is null or pg_catalog.jsonb_typeof(p_sheet) = 'null' then return null; end if;
  if v_file is null or v_sha !~ '^[0-9a-f]{64}$' or v_size is null or v_size <= 0
     or v_kind not in ('schedule_pdf', 'return_act') then
    raise exception 'operations: лист' using errcode = '22023';
  end if;
  insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
  values (v_file, 'contracts', p_sheet ->> 'key', 'application/pdf', v_size, v_sha, 'private',
          public.app_user(), c.org_id);
  insert into public.contract_documents (contract_id, kind, file_id, sha256, created_by)
  values (c.id, v_kind, v_file, v_sha, public.app_user())
  returning id into v_doc;
  return v_doc;
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_sheet(public.contracts, jsonb) from public;
--> statement-breakpoint
-- SMS покупателю об операции (как чек, 04 §6.3): текст — API из packages/texts.
create or replace function public.app_operation_notice(c public.contracts, p_code text, p_text text) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_phone text;
  v_id uuid;
begin
  if p_text is null or p_text = '' then return null; end if;
  select oc.phone into v_phone from public.org_clients oc
   where oc.org_id = c.org_id and oc.person_id = c.person_id;
  if v_phone is null then return null; end if;
  insert into public.notifications (person_id, phone, org_id, contract_id, code, channel, payload)
  values (c.person_id, v_phone, c.org_id, c.id, p_code, 'sms', pg_catalog.jsonb_build_object('text', p_text))
  returning id into v_id;
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_notice(public.contracts, text, text) from public;
--> statement-breakpoint
-- Записать операцию: «было / стало», ответ для повтора, событие журнала с хэшем.
create or replace function public.app_operation_record(
  c public.contracts, p_kind text, p_op text, p_amount bigint, p_reason_code text, p_reason text,
  p_key uuid, p_payment uuid, p_doc uuid, p_before jsonb, p_extra jsonb, p_notice_code text, p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  a_id uuid := pg_catalog.gen_random_uuid();
  v_after public.contracts;
  v_note uuid;
  v_result jsonb;
begin
  select * into v_after from public.contracts where id = c.id;
  v_note := public.app_operation_notice(v_after, p_notice_code, p_notice);
  v_result := pg_catalog.jsonb_build_object(
    'adjustmentId', a_id, 'kind', p_op, 'amountKop', p_amount, 'paymentId', p_payment,
    'documentId', p_doc, 'notificationId', v_note, 'replay', false,
    'remainingBeforeKop', c.remaining_total, 'remainingKop', v_after.remaining_total,
    'status', v_after.status) || coalesce(p_extra, '{}'::jsonb);
  insert into public.contract_adjustments (id, contract_id, kind, amount, reason, reason_code, payload,
                                           created_by, idempotency_key, payment_id, document_id)
  values (a_id, c.id, p_kind, p_amount, p_reason, p_reason_code,
          pg_catalog.jsonb_build_object('op', p_op, 'before', p_before,
                                        'after', public.app_schedule_json(c.id), 'result', v_result),
          public.app_user(), p_key, p_payment, p_doc);
  perform public.app_contract_event(v_after, 'contract.' || p_op, pg_catalog.jsonb_build_object(
    'adjustmentId', a_id, 'amountKop', p_amount, 'reasonCode', p_reason_code, 'reason', p_reason,
    'remainingBeforeKop', c.remaining_total, 'remainingKop', v_after.remaining_total,
    'paymentId', p_payment) || coalesce(p_extra, '{}'::jsonb));
  return v_result;
end
$$;
--> statement-breakpoint
revoke all on function public.app_operation_record(public.contracts, text, text, bigint, text, text, uuid, uuid,
  uuid, jsonb, jsonb, text, text) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- досрочное погашение
-- Весь остаток: скидка (только с правом contracts.discount, с причиной) списывается
-- с последних платежей, остальное — платёж по графику; договор закрыт.
create or replace function public.contract_early_payoff(
  p_contract uuid, p_key uuid, p_expected bigint, p_method text, p_discount bigint,
  p_reason_code text, p_reason_text text, p_waivers jsonb, p_allocations jsonb,
  p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_replay jsonb;
  v_reason text;
  v_before jsonb;
  v_pay bigint;
  v_payment uuid;
  v_result jsonb;
begin
  perform public.app_operation_guard('early_payoff');
  if p_discount is null or p_discount < 0 then
    raise exception 'operations: скидка' using errcode = 'RSO03';
  end if;
  if p_discount > 0 then
    perform public.app_action_guard(public.app_rule('operations.earlyPayoff') ->> 'discountAction');
    v_reason := public.app_operation_reason('early_payoff', p_reason_code, p_reason_text);
  end if;
  if p_method is null or not (public.app_rule('payments.methods') ? p_method) then
    raise exception 'operations: способ оплаты' using errcode = '22023';
  end if;
  perform public.app_contract_lock(p_contract);
  v_replay := public.app_operation_replay(p_key, p_contract, 'early_payoff');
  if v_replay is not null then return v_replay; end if;
  c := public.app_operation_start(p_contract, p_expected);
  if p_discount >= c.remaining_total then
    raise exception 'operations: скидка не меньше остатка' using errcode = 'RSO03';
  end if;
  v_pay := c.remaining_total - p_discount;
  v_before := public.app_schedule_json(c.id);
  if p_discount > 0 and public.app_operation_waive(c.id, p_waivers) <> p_discount then
    raise exception 'operations: скидка по платежам не сходится' using errcode = 'RSO02';
  end if;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               received_by, idempotency_key, kind, comment, confirmed_at)
  values (c.org_id, c.id, v_pay, public.app_business_today(), p_method, 'merchant', 'confirmed',
          public.app_user(), p_key, 'regular', null, now())
  returning id into v_payment;
  perform public.app_payment_allocate(c, v_payment, p_allocations);
  perform public.app_contract_recalc(c.id);
  if (select x.remaining_total from public.contracts x where x.id = c.id) <> 0 then
    raise exception 'operations: после досрочки остался долг' using errcode = 'RSO02';
  end if;
  -- Без скидки причина не нужна: это платёж; в журнал — вид операции.
  v_result := public.app_operation_record(c, 'early_payoff', 'early_payoff', p_discount,
    case when p_discount > 0 then p_reason_code end, coalesce(v_reason, 'early_payoff'), p_key, v_payment, null, v_before,
    pg_catalog.jsonb_build_object('payKop', v_pay, 'method', p_method), 'contract.early_payoff', p_notice);
  return v_result;
end
$$;
--> statement-breakpoint
revoke all on function public.contract_early_payoff(uuid, uuid, bigint, text, bigint, text, text, jsonb, jsonb, text)
  from public;
--> statement-breakpoint
grant execute on function public.contract_early_payoff(uuid, uuid, bigint, text, bigint, text, text, jsonb, jsonb, text)
  to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- прощение и уменьшение цены
-- С последних платежей (строки от ядра). Прощён весь остаток — «прощён»
-- (written_off); цена уменьшена на весь остаток — «товар возвращён».
create or replace function public.contract_waive(
  p_contract uuid, p_key uuid, p_expected bigint, p_kind text, p_amount bigint, p_waivers jsonb,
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
  v_doc uuid;
begin
  if p_kind not in ('forgive', 'return_partial') then
    raise exception 'operations: вид %', p_kind using errcode = '22023';
  end if;
  perform public.app_operation_guard(p_kind);
  v_reason := public.app_operation_reason(p_kind, p_reason_code, p_reason_text);
  perform public.app_contract_lock(p_contract);
  v_replay := public.app_operation_replay(p_key, p_contract, p_kind);
  if v_replay is not null then return v_replay; end if;
  c := public.app_operation_start(p_contract, p_expected);
  if p_amount is null or p_amount <= 0 or p_amount > c.remaining_total then
    raise exception 'operations: сумма' using errcode = 'RSO03';
  end if;
  v_before := public.app_schedule_json(c.id);
  if public.app_operation_waive(c.id, p_waivers) <> p_amount then
    raise exception 'operations: списание по платежам не сходится' using errcode = 'RSO02';
  end if;
  if p_amount = c.remaining_total then
    update public.contracts set status = case when p_kind = 'forgive' then 'written_off' else 'returned' end,
           closed_at = now(), updated_at = now()
     where id = c.id;
  end if;
  perform public.app_contract_recalc(c.id);
  v_doc := public.app_operation_sheet(c, p_sheet);
  return public.app_operation_record(c, case when p_kind = 'forgive' then 'forgiveness' else 'return_partial' end,
    p_kind, p_amount, p_reason_code, v_reason, p_key, null, v_doc, v_before, null,
    'contract.' || p_kind, p_notice);
end
$$;
--> statement-breakpoint
revoke all on function public.contract_waive(uuid, uuid, bigint, text, bigint, jsonb, text, text, jsonb, text)
  from public;
--> statement-breakpoint
grant execute on function public.contract_waive(uuid, uuid, bigint, text, bigint, jsonb, text, text, jsonb, text)
  to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- возврат всего товара
-- Остаток аннулирован (списан), строки — «отменён», договор — «товар возвращён»;
-- к возврату — подтверждённый взнос и всё оплаченное, без удержаний (HAL-80/81).
create or replace function public.contract_return_full(
  p_contract uuid, p_key uuid, p_expected bigint, p_waivers jsonb, p_refund bigint,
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
  v_annulled bigint;
  v_refund bigint;
  v_doc uuid;
begin
  perform public.app_operation_guard('return_full');
  v_reason := public.app_operation_reason('return_full', p_reason_code, p_reason_text);
  perform public.app_contract_lock(p_contract);
  v_replay := public.app_operation_replay(p_key, p_contract, 'return_full');
  if v_replay is not null then return v_replay; end if;
  c := public.app_operation_start(p_contract, p_expected);
  v_annulled := c.remaining_total;
  v_refund := c.paid_total + coalesce((select sum(p.amount) from public.payments p
                                        where p.contract_id = c.id and p.kind = 'down_payment'
                                          and p.status = 'confirmed'), 0);
  if p_refund is distinct from v_refund then
    raise exception 'operations: сумма к возврату не сходится' using errcode = 'RSO02';
  end if;
  v_before := public.app_schedule_json(c.id);
  if public.app_operation_waive(c.id, p_waivers) <> v_annulled then
    raise exception 'operations: аннулировано не всё' using errcode = 'RSO02';
  end if;
  update public.contracts set status = 'returned', closed_at = now(), updated_at = now() where id = c.id;
  perform public.app_contract_recalc(c.id);
  update public.installments set status = 'cancelled' where contract_id = c.id and is_active;
  v_doc := public.app_operation_sheet(c, p_sheet);
  return public.app_operation_record(c, 'return_full', 'return_full', v_annulled, p_reason_code, v_reason,
    p_key, null, v_doc, v_before, pg_catalog.jsonb_build_object('refundKop', v_refund),
    'contract.return_full', p_notice);
end
$$;
--> statement-breakpoint
revoke all on function public.contract_return_full(uuid, uuid, bigint, jsonb, bigint, text, text, jsonb, text)
  from public;
--> statement-breakpoint
grant execute on function public.contract_return_full(uuid, uuid, bigint, jsonb, bigint, text, text, jsonb, text)
  to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- отсрочка
-- Новый график от ядра: [{seq, due, amount, paid, waived}]. База сверяет:
-- сумма = подписанной; каждая строка с оплатой или списанием осталась с тем же
-- номером, датой, оплачено и списано (сумма — прежняя или закрыта на оплаченное);
-- открытые строки — прежние или перенесены; новые — без оплат, число 1–28, первая
-- — от завтра до firstDueMaxDays, последняя — не позже прежней + extendMonthsMax,
-- не больше paymentsMax. Старая версия гасится, разнесения переходят на новую.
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
  v_today date := public.app_business_today();
  v_doc uuid;
  v_fresh int;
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
  select max(i.due_date) into v_last from public.installments i where i.contract_id = c.id and i.is_active;
  select count(*) into v_fresh from pg_temp.op_rows r
   where not exists (select 1 from public.installments i where i.contract_id = c.id and i.is_active and i.seq = r.seq);
  if v_fresh = 0
     or exists (select 1 from pg_temp.op_rows r
                 where not exists (select 1 from public.installments i
                                    where i.contract_id = c.id and i.is_active and i.seq = r.seq)
                   and (r.paid <> 0 or r.waived <> 0 or extract(day from r.due) > 28 or r.due <= v_today
                        or r.due > v_last + pg_catalog.make_interval(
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
  return public.app_operation_record(c, 'restructure', 'restructure', 0, p_reason_code, v_reason, p_key,
    null, v_doc, v_before, pg_catalog.jsonb_build_object('payments', v_fresh, 'version', v_version),
    'contract.restructure', p_notice);
end
$$;
--> statement-breakpoint
revoke all on function public.contract_restructure(uuid, uuid, bigint, jsonb, text, text, jsonb, text) from public;
--> statement-breakpoint
grant execute on function public.contract_restructure(uuid, uuid, bigint, jsonb, text, text, jsonb, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- чтение
-- Операции договора для карточки и приложения покупателя: вид, сумма, когда,
-- к возврату; без причины-текста покупателю (её видит магазин в журнале).
create or replace function public.app_contract_operations(p_contract uuid, p_for_client boolean) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', a.id, 'kind', a.payload ->> 'op', 'amountKop', a.amount, 'createdAt', a.created_at,
           'refundKop', (a.payload -> 'result' ->> 'refundKop')::bigint,
           'reasonCode', case when p_for_client then null else a.reason_code end,
           'documentId', case when p_for_client then null else a.document_id end)
           order by a.created_at), '[]'::jsonb)
    from public.contract_adjustments a where a.contract_id = p_contract
$$;
--> statement-breakpoint
revoke all on function public.app_contract_operations(uuid, boolean) from public;
--> statement-breakpoint
create or replace function public.org_contract_operations(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_contract_guard('contracts.view', 'read');
  if not exists (select 1 from public.contracts c where c.id = p_id and c.org_id = public.app_org()) then
    raise exception 'contracts: договора нет' using errcode = 'RS404';
  end if;
  return public.app_contract_operations(p_id, false);
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_operations(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_contract_operations(uuid) to app_api;
--> statement-breakpoint
create or replace function public.client_contract_operations(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_id is null or p_id not in (select public.app_client_contract_ids()) then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  return public.app_contract_operations(p_id, true);
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract_operations(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_contract_operations(uuid) to app_api;
