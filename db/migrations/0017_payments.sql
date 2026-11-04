-- =============================================================================
-- Миграция 0017 «payments»: приём платежа, разнесение, сторно, «клиент сообщил
-- об оплате», выводимые поля договора и ночной пересчёт (E1.5, D-076; 04 §6,
-- §7, §9; разбор docs/reviews/2026-11-04-payments-and-session.md, угол 2).
--
--   * Платежи пишут только функции ниже (security definer); роль API не
--     вставляет и не меняет платежи, разнесение и график напрямую (0015).
--   * Разнесение считает ядро (packages/core: allocate, replayPayments) по
--     порядку из условий договора — второй реализации порядка здесь нет. База
--     сверяет: разнесение подтверждённого платежа = его сумме (отложенная
--     проверка), на строку графика — не больше её остатка, строки — активные
--     этого договора, оплачено по строке = сумме её разнесений.
--   * Сумма платежа — не больше остатка; ключ повтора с другой суммой,
--     способом или договором — отказ, а не второй платёж.
--   * Платёж не удаляется; сторно — только с причиной (код + текст), права и
--     срок — из правил (payments.reverse, PAYMENTS.reverse).
--   * Выводимые поля договора (paid_total, remaining_total, overdue_*,
--     next_due_*) и статусы строк графика пересчитывает app_contract_recalc —
--     из строк; «завершён» — ровно при нулевом остатке, сторно возвращает в
--     «действует».
--   * Права и умолчания — из app_rules() (packages/rules: ORG_ACTIONS,
--     PAYMENTS, ORG_STATUS_RULES).
-- Коды ошибок: 42501 — нет права; 22023 — неверные данные; RS404 — нет платежа
-- или договора; RS412 — не в том состоянии; RSC03 — ключ повтора уже другой
-- операции; RSP01 — разнесение не сходится; RSP02 — больше остатка; RSP03 —
-- больше очередного платежа; RSP04 — сторно чужого платежа; RSP05 — сторно
-- позже срока; RSP06 — нужна причина; RSP07 — не покупатель по договору.
-- =============================================================================

-- ---------------------------------------------------------------- данные
-- Код причины сторно (PAYMENTS.reverse.reasons); текст — в reversal_reason.
-- Взнос, снятый отменой договора (0015), — без кода, но тоже с причиной.
alter table public.payments add column reversal_code text;
--> statement-breakpoint
alter table public.payments add constraint payments_reversal_reason
  check (status <> 'reversed' or reversal_reason is not null);
--> statement-breakpoint
alter table public.payments add constraint payments_reversal_code
  check (reversal_code is null or kind = 'regular');
--> statement-breakpoint
-- Когда деньги приняты в кассу (приём, подтверждение «я оплатил»): касса за
-- день и срок сторно своим считаются от неё, а не от даты, которую указал
-- покупатель (ревью E1.5а, п. 4).
alter table public.payments add column confirmed_at timestamptz;
--> statement-breakpoint
update public.payments set confirmed_at = created_at where status in ('confirmed', 'reversed');
--> statement-breakpoint
alter table public.payments add constraint payments_confirmed_at
  check (status not in ('confirmed', 'reversed') or confirmed_at is not null);
--> statement-breakpoint
create index payments_org_confirmed on public.payments (org_id, confirmed_at) where confirmed_at is not null;
--> statement-breakpoint
-- Касса — по московскому дню приёма.
create or replace function public.app_msk_day(p_at timestamptz) returns date
language sql immutable
set search_path = pg_catalog, pg_temp
as $$ select (p_at at time zone 'Europe/Moscow')::date $$;
--> statement-breakpoint
-- Право действия магазина и что оно требует от статуса магазина — из правил
-- (ORG_ACTIONS, ORG_ACTION_NEEDS), а не своей строкой в каждой функции.
create or replace function public.app_action_guard(p_action text) returns text
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_need text := public.app_rules() -> 'orgActionNeeds' ->> p_action;
begin
  if v_need is null then
    raise exception 'app_action_guard: нет правила %', p_action using errcode = 'P0002';
  end if;
  return public.app_contract_guard(p_action, v_need);
end
$$;
--> statement-breakpoint
revoke all on function public.app_action_guard(text) from public;
--> statement-breakpoint
-- Замок договора до расчёта разнесения в API (ревью E1.5а, п. 2): параллельные
-- приём, сторно и подтверждение одного договора идут по очереди, и API
-- разносит по свежему графику. По платежу — замок его договора.
create or replace function public.payment_lock(p_contract uuid, p_payment uuid) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_contract uuid := p_contract;
  c public.contracts;
begin
  perform public.app_action_guard('contracts.view');
  if v_contract is null then
    select p.contract_id into v_contract from public.payments p
     where p.id = p_payment and p.org_id = public.app_org();
    if v_contract is null then
      raise exception 'payments: платежа нет' using errcode = 'RS404';
    end if;
  end if;
  c := public.app_contract_lock(v_contract);
  return c.id;
end
$$;
--> statement-breakpoint
revoke all on function public.payment_lock(uuid, uuid) from public;
--> statement-breakpoint
grant execute on function public.payment_lock(uuid, uuid) to app_api;
--> statement-breakpoint
revoke insert, update, delete on public.notifications from app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- сверка разнесения
-- Подтверждённый платёж по графику разнесён ровно на свою сумму; остальные
-- (ждёт, отклонён, сторно, первый взнос) — не разнесены вовсе. Проверка
-- отложена до конца транзакции: функции сначала пишут платёж, потом строки.
create or replace function public.payments_allocation_balance() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_payment uuid;
  p public.payments;
  v_sum bigint;
begin
  -- Ветки отдельно: plpgsql разбирает поле записи, даже если ветка не нужна.
  if tg_table_name = 'payments' then
    v_payment := new.id;
  elsif tg_op = 'DELETE' then
    v_payment := old.payment_id;
  else
    v_payment := new.payment_id;
  end if;
  select * into p from public.payments where id = v_payment;
  if p.id is null then return null; end if;
  select coalesce(sum(a.amount), 0) into v_sum from public.payment_allocations a where a.payment_id = v_payment;
  if p.status = 'confirmed' and p.kind = 'regular' then
    if v_sum <> p.amount then
      raise exception 'Платёж %: разнесено %, а сумма %', p.id, v_sum, p.amount using errcode = 'RSP01';
    end if;
  elsif v_sum <> 0 then
    raise exception 'Платёж %: разнесён, хотя не подтверждён по графику', p.id using errcode = 'RSP01';
  end if;
  return null;
end
$$;
--> statement-breakpoint
create constraint trigger payments_allocation_balance after insert or update on public.payments
  deferrable initially deferred for each row execute function public.payments_allocation_balance();
--> statement-breakpoint
create constraint trigger payment_allocations_balance after insert or update or delete on public.payment_allocations
  deferrable initially deferred for each row execute function public.payments_allocation_balance();
--> statement-breakpoint

-- Договор: «завершён» → «действует» — только когда сторно вернуло остаток.
create or replace function public.contracts_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  -- «Клиент видел товар» — отметка факта, не условие: ставится до начала договора.
  if old.status not in ('draft', 'awaiting_signature')
     and new.goods_inspected_at is distinct from old.goods_inspected_at then
    raise exception 'Договор %: отметка «клиент видел товар» после начала не меняется', old.number
      using errcode = 'RS412';
  end if;
  if old.status <> 'draft' and (
       new.org_id, new.number, new.person_id, new.created_by, new.source, new.deal_type,
       new.cost_price, new.clauses, new.tariff_id, new.tariff_snapshot,
       new.cash_price, new.down_payment, new.financed_amount, new.markup_amount, new.total_price,
       new.installments_total, new.term_months, new.payment_day, new.first_due_date)
     is distinct from (
       old.org_id, old.number, old.person_id, old.created_by, old.source, old.deal_type,
       old.cost_price, old.clauses, old.tariff_id, old.tariff_snapshot,
       old.cash_price, old.down_payment, old.financed_amount, old.markup_amount, old.total_price,
       old.installments_total, old.term_months, old.payment_day, old.first_due_date) then
    raise exception 'Договор %: условия после отправки на подпись не меняются', old.number
      using errcode = 'RS412';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'draft' and new.status in ('awaiting_signature', 'cancelled'))
    or (old.status = 'awaiting_signature' and new.status in ('active', 'cancelled'))
    or (old.status = 'active' and new.status in ('completed', 'cancelled', 'returned', 'written_off'))
    or (old.status = 'completed' and new.status = 'active' and new.remaining_total > 0)) then
    raise exception 'Договор %: переход % → % невозможен', old.number, old.status, new.status
      using errcode = 'RS412';
  end if;
  if new.status = 'completed' and new.remaining_total <> 0 then
    raise exception 'Договор %: завершён только при нулевом остатке', old.number using errcode = 'RS412';
  end if;
  return new;
end
$$;
--> statement-breakpoint

-- График сверяется при начале договора («на подписи» → «действует»), а не
-- при возврате завершённого в «действует» после сторно: у завершённого первая
-- дата обычно уже прошла (ревью E1.5а, п. 1).
create or replace function public.contracts_schedule_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.status = 'active' and old.status = 'awaiting_signature' and new.source <> 'import' then
    perform public.app_contract_check(new.id);
  end if;
  return new;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- пересчёт
-- Статусы строк графика и выводимые поля договора — из строк (04 §9.1, §9.2).
-- Льготные дни — из снимка условий договора (graceDays). Оплачено по строке
-- обязано совпасть с суммой её разнесений, иначе — ошибка (RSP01).
create or replace function public.app_contract_recalc(p_contract uuid) returns public.contracts
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_today date := public.app_msk_today();
  v_grace int;
  v_paid bigint;
  v_waived bigint;
  v_overdue bigint;
  v_oldest date;
  v_next record;
begin
  select * into c from public.contracts where id = p_contract for update;
  if c.id is null then
    raise exception 'payments: договора нет' using errcode = 'RS404';
  end if;
  if exists (
    select 1 from public.installments i
     where i.contract_id = p_contract and i.is_active
       and i.paid_amount <> coalesce((select sum(a.amount) from public.payment_allocations a
                                        join public.payments p on p.id = a.payment_id and p.status = 'confirmed'
                                       where a.installment_id = i.id), 0)) then
    raise exception 'Договор %: оплачено по графику не сходится с платежами', c.number using errcode = 'RSP01';
  end if;
  v_grace := coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0);
  update public.installments i set
    status = case
      when i.paid_amount + i.waived_amount >= i.amount then
        case when i.paid_amount = 0 and i.waived_amount > 0 then 'waived' else 'paid' end
      when i.due_date + v_grace < v_today then 'overdue'
      when i.due_date <= v_today then 'due'
      when i.paid_amount > 0 then 'partial'
      else 'upcoming' end,
    paid_at = case when i.paid_amount + i.waived_amount >= i.amount then coalesce(i.paid_at, now()) end
   where i.contract_id = p_contract and i.is_active and i.status <> 'cancelled';
  select coalesce(sum(i.paid_amount), 0), coalesce(sum(i.waived_amount), 0),
         coalesce(sum(i.amount - i.paid_amount - i.waived_amount)
                    filter (where i.due_date + v_grace < v_today), 0),
         min(i.due_date) filter (where i.due_date + v_grace < v_today and i.paid_amount + i.waived_amount < i.amount)
    into v_paid, v_waived, v_overdue, v_oldest
    from public.installments i where i.contract_id = p_contract and i.is_active;
  select i.due_date, i.amount - i.paid_amount - i.waived_amount as open into v_next
    from public.installments i
   where i.contract_id = p_contract and i.is_active and i.paid_amount + i.waived_amount < i.amount
   order by i.due_date, i.seq limit 1;
  update public.contracts set
    paid_total = v_paid,
    waived_total = v_waived,
    remaining_total = installments_total - v_paid - v_waived,
    overdue_amount = v_overdue,
    overdue_days = coalesce(v_today - v_oldest, 0),
    next_due_date = v_next.due_date,
    next_due_amount = v_next.open,
    status = case
      when status = 'active' and installments_total - v_paid - v_waived = 0 then 'completed'
      when status = 'completed' and installments_total - v_paid - v_waived > 0 then 'active'
      else status end,
    closed_at = case
      when status = 'active' and installments_total - v_paid - v_waived = 0 then now()
      when status = 'completed' and installments_total - v_paid - v_waived > 0 then null
      else closed_at end,
    updated_at = now()
   where id = p_contract
  returning * into c;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_recalc(uuid) from public;
--> statement-breakpoint

-- Ночной пересчёт просрочки (04 §9.1, 00:05 по Москве): все действующие
-- договоры. Команда — pnpm --filter @rasrochka/api overdue:nightly.
create or replace function public.app_overdue_nightly() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_n int := 0;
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
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_overdue_nightly() from public;
--> statement-breakpoint
grant execute on function public.app_overdue_nightly() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- разнесение
-- Записать разнесение платежа: p_allocations — [{seq, amount}] от ядра.
create or replace function public.app_payment_allocate(c public.contracts, p_payment uuid, p_allocations jsonb)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  a jsonb;
  v_seq int;
  v_amount bigint;
  i public.installments;
begin
  if p_allocations is null or pg_catalog.jsonb_typeof(p_allocations) <> 'array' then
    raise exception 'payments: нет разнесения' using errcode = 'RSP01';
  end if;
  for a in select * from pg_catalog.jsonb_array_elements(p_allocations) loop
    v_seq := (a ->> 'seq')::int;
    v_amount := (a ->> 'amount')::bigint;
    select * into i from public.installments
     where contract_id = c.id and is_active and seq = v_seq for update;
    if i.id is null or v_amount is null or v_amount <= 0
       or v_amount > i.amount - i.paid_amount - i.waived_amount then
      raise exception 'payments: разнесение на платёж % не сходится', v_seq using errcode = 'RSP01';
    end if;
    insert into public.payment_allocations (payment_id, installment_id, amount) values (p_payment, i.id, v_amount);
    update public.installments set paid_amount = paid_amount + v_amount where id = i.id;
  end loop;
end
$$;
--> statement-breakpoint
revoke all on function public.app_payment_allocate(public.contracts, uuid, jsonb) from public;
--> statement-breakpoint

-- Чек клиенту (04 §6.3): SMS на телефон из карточки магазина. Текст пишет API
-- из packages/texts; отправляет провайдер API (на dev и демо — журнал).
create or replace function public.app_payment_receipt(c public.contracts, p_payment uuid, p_text text)
returns uuid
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
  values (c.person_id, v_phone, c.org_id, c.id, 'payment.receipt', 'sms',
          pg_catalog.jsonb_build_object('paymentId', p_payment, 'text', p_text))
  returning id into v_id;
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.app_payment_receipt(public.contracts, uuid, text) from public;
--> statement-breakpoint

-- Провайдер отправил или не смог отправить SMS магазина.
create or replace function public.payment_receipt_sent(p_id uuid, p_ok boolean, p_provider_id text, p_error text)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.notifications
     set status = case when p_ok then 'sent' else 'failed' end,
         sent_at = case when p_ok then now() end,
         provider_message_id = p_provider_id, error = left(p_error, 500)
   where id = p_id and org_id = public.app_org() and status = 'queued';
end
$$;
--> statement-breakpoint
revoke all on function public.payment_receipt_sent(uuid, boolean, text, text) from public;
--> statement-breakpoint
grant execute on function public.payment_receipt_sent(uuid, boolean, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- приём
-- Принять платёж по графику. Ответ: {paymentId, notificationId, replay}.
-- Повтор того же ключа с тем же договором, суммой и способом — тот же платёж
-- (двойное нажатие); с другими — отказ RSC03.
create or replace function public.payment_accept(
  p_contract uuid, p_amount bigint, p_method text, p_key uuid, p_allocations jsonb,
  p_comment text, p_receipt text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  p public.payments;
  v_id uuid;
  v_note uuid;
begin
  perform public.app_action_guard('payments.accept');
  if p_key is null then
    raise exception 'payments: нужен ключ повтора' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_method is null
     or not (public.app_rule('payments.methods') ? p_method)
     or pg_catalog.length(coalesce(p_comment, '')) > public.app_rule_int('payments.commentMax') then
    raise exception 'payments: сумма, способ или комментарий' using errcode = '22023';
  end if;
  -- Замок договора — до проверки ключа: параллельное двойное нажатие ждёт здесь.
  c := public.app_contract_lock(p_contract);
  select * into p from public.payments where idempotency_key = p_key;
  if p.id is not null then
    if p.contract_id <> p_contract or p.amount <> p_amount or p.method <> p_method
       or p.kind <> 'regular' or p.source <> 'merchant' then
      raise exception 'payments: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return pg_catalog.jsonb_build_object('paymentId', p.id, 'notificationId', null, 'replay', true);
  end if;
  if c.status <> 'active' then
    raise exception 'payments: договор не действует' using errcode = 'RS412';
  end if;
  if p_amount > c.remaining_total then
    raise exception 'payments: больше остатка' using errcode = 'RSP02';
  end if;
  if not public.app_rule_bool('payments.overNextAllowed') and p_amount > coalesce(c.next_due_amount, 0) then
    raise exception 'payments: больше очередного платежа' using errcode = 'RSP03';
  end if;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               received_by, idempotency_key, kind, comment, confirmed_at)
  values (c.org_id, p_contract, p_amount, public.app_msk_today(), p_method, 'merchant', 'confirmed',
          public.app_user(), p_key, 'regular', nullif(p_comment, ''), now())
  returning id into v_id;
  perform public.app_payment_allocate(c, v_id, p_allocations);
  c := public.app_contract_recalc(p_contract);
  perform public.app_contract_event(c, 'payment.accepted', pg_catalog.jsonb_build_object(
    'paymentId', v_id, 'amountKop', p_amount, 'method', p_method, 'allocations', p_allocations,
    'remainingKop', c.remaining_total));
  v_note := public.app_payment_receipt(c, v_id, p_receipt);
  return pg_catalog.jsonb_build_object('paymentId', v_id, 'notificationId', v_note, 'replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.payment_accept(uuid, bigint, text, uuid, jsonb, text, text) from public;
--> statement-breakpoint
grant execute on function public.payment_accept(uuid, bigint, text, uuid, jsonb, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- сторно
-- Сторно с причиной. p_allocations — новое разнесение ВСЕХ оставшихся
-- подтверждённых платежей договора по графику: {paymentId: [{seq, amount}]}
-- (ядро, replayPayments). Кто какой платёж и до какого дня — правила.
create or replace function public.payment_reverse(
  p_payment uuid, p_code text, p_text text, p_allocations jsonb, p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_role text;
  p public.payments;
  c public.contracts;
  r record;
  v_note uuid;
begin
  v_role := public.app_action_guard('payments.reverse');
  select * into p from public.payments where id = p_payment and org_id = public.app_org();
  if p.id is null then
    raise exception 'payments: платежа нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(p.contract_id);
  select * into p from public.payments where id = p_payment for update;
  if p.status <> 'confirmed' or p.kind <> 'regular' then
    raise exception 'payments: платёж уже изменился' using errcode = 'RS412';
  end if;
  if not (public.app_rule('payments.reverse.anyRoles') ? v_role) then
    if not (public.app_rule('payments.reverse.ownRoles') ? v_role) then
      raise exception 'payments: роли нельзя сторно' using errcode = '42501';
    end if;
    if p.received_by is distinct from public.app_user() then
      raise exception 'payments: сторно чужого платежа' using errcode = 'RSP04';
    end if;
    if public.app_msk_day(p.confirmed_at) < public.app_msk_today() - public.app_rule_int('payments.reverse.ownDays') then
      raise exception 'payments: сторно позже срока' using errcode = 'RSP05';
    end if;
  end if;
  if p_code is null or not (public.app_rule('payments.reverse.reasons') ? p_code) then
    raise exception 'payments: причина сторно' using errcode = 'RSP06';
  end if;
  if (public.app_rule('payments.reverse.textRequiredFor') ? p_code and coalesce(btrim(p_text), '') = '')
     or pg_catalog.length(coalesce(p_text, '')) > public.app_rule_int('payments.reasonMax') then
    raise exception 'payments: нужен текст причины' using errcode = 'RSP06';
  end if;
  if p_allocations is null or pg_catalog.jsonb_typeof(p_allocations) <> 'object' then
    raise exception 'payments: нет нового разнесения' using errcode = 'RSP01';
  end if;
  update public.payments set status = 'reversed', reversed_at = now(), reversed_by = public.app_user(),
         reversal_code = p_code, reversal_reason = coalesce(nullif(btrim(p_text), ''), p_code)
   where id = p_payment;
  -- Разнесение остальных — заново: старое снимаем, новое от ядра.
  delete from public.payment_allocations a using public.payments x
   where a.payment_id = x.id and x.contract_id = c.id;
  update public.installments set paid_amount = 0 where contract_id = c.id and is_active;
  for r in select x.id from public.payments x
            where x.contract_id = c.id and x.status = 'confirmed' and x.kind = 'regular'
            order by x.created_at, x.id loop
    perform public.app_payment_allocate(c, r.id, p_allocations -> r.id::text);
  end loop;
  c := public.app_contract_recalc(c.id);
  perform public.app_contract_event(c, 'payment.reversed', pg_catalog.jsonb_build_object(
    'paymentId', p_payment, 'amountKop', p.amount, 'code', p_code, 'reason', p_text,
    'allocations', p_allocations, 'remainingKop', c.remaining_total));
  v_note := public.app_payment_receipt(c, p_payment, p_notice);
  return pg_catalog.jsonb_build_object('paymentId', p_payment, 'notificationId', v_note,
                                       'remainingKop', c.remaining_total);
end
$$;
--> statement-breakpoint
revoke all on function public.payment_reverse(uuid, text, text, jsonb, text) from public;
--> statement-breakpoint
grant execute on function public.payment_reverse(uuid, text, text, jsonb, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- «я оплатил»
-- Покупатель сообщает об оплате переводом (08 §4.3): платёж «ждёт», скриншот —
-- файл в хранилище API. Только по своему действующему договору.
create or replace function public.payment_claim(
  p_contract uuid, p_amount bigint, p_method text, p_key uuid, p_paid_on date,
  p_file uuid, p_file_key text, p_mime text, p_size bigint, p_sha text, p_comment text)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  p public.payments;
  v_id uuid;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'payments: только из приложения покупателя' using errcode = '42501';
  end if;
  select ct.* into c from public.contracts ct join public.persons pe on pe.id = ct.person_id
   where ct.id = p_contract and pe.user_id = public.app_user() for update of ct;
  if c.id is null then
    raise exception 'payments: не ваш договор' using errcode = 'RSP07';
  end if;
  if p_key is null or p_amount is null or p_amount <= 0 or p_method not in ('card_transfer', 'bank_transfer')
     or p_paid_on is null or p_paid_on > public.app_msk_today()
     or p_paid_on < public.app_msk_today() - public.app_rule_int('payments.claimMaxAgeDays')
     or pg_catalog.length(coalesce(p_comment, '')) > public.app_rule_int('payments.commentMax') then
    raise exception 'payments: сумма, способ или дата' using errcode = '22023';
  end if;
  select * into p from public.payments where idempotency_key = p_key;
  if p.id is not null then
    if p.contract_id <> p_contract or p.amount <> p_amount or p.source <> 'client_report' then
      raise exception 'payments: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return p.id;
  end if;
  if c.status <> 'active' then
    raise exception 'payments: договор не действует' using errcode = 'RS412';
  end if;
  if p_paid_on < coalesce(public.app_msk_day(c.activated_at), p_paid_on) then
    raise exception 'payments: оплата раньше начала договора' using errcode = '22023';
  end if;
  if p_amount > c.remaining_total then
    raise exception 'payments: больше остатка' using errcode = 'RSP02';
  end if;
  if p_file is not null then
    if p_mime not in ('image/jpeg', 'image/png', 'image/webp') or p_size <= 0
       or p_size > public.app_rule_int('payments.claimFileMaxBytes') or p_sha !~ '^[0-9a-f]{64}$' then
      raise exception 'payments: скриншот' using errcode = '22023';
    end if;
    insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
    values (p_file, 'payments', p_file_key, p_mime, p_size, p_sha, 'private', public.app_user(), c.org_id);
  end if;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               reported_by_user_id, evidence_file_id, idempotency_key, kind, comment)
  values (c.org_id, p_contract, p_amount, p_paid_on, p_method, 'client_report', 'pending',
          public.app_user(), p_file, p_key, 'regular', nullif(p_comment, ''))
  returning id into v_id;
  perform public.app_contract_event(c, 'payment.claimed',
    pg_catalog.jsonb_build_object('paymentId', v_id, 'amountKop', p_amount, 'method', p_method));
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.payment_claim(uuid, bigint, text, uuid, date, uuid, text, text, bigint, text, text) from public;
--> statement-breakpoint
grant execute on function public.payment_claim(uuid, bigint, text, uuid, date, uuid, text, text, bigint, text, text) to app_api;
--> statement-breakpoint

-- Магазин: подтвердить «я оплатил» (с разнесением от ядра) или «не нашёл» с причиной.
create or replace function public.payment_claim_decide(
  p_payment uuid, p_confirm boolean, p_reason text, p_allocations jsonb, p_receipt text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.payments;
  c public.contracts;
  v_note uuid;
begin
  perform public.app_action_guard('payments.confirmClaim');
  select * into p from public.payments where id = p_payment and org_id = public.app_org();
  if p.id is null then
    raise exception 'payments: платежа нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(p.contract_id);
  select * into p from public.payments where id = p_payment for update;
  if p.status <> 'pending' then
    -- Повтор того же решения (двойное нажатие) — тот же ответ.
    if (p_confirm and p.status = 'confirmed') or (not p_confirm and p.status = 'rejected') then
      return pg_catalog.jsonb_build_object('paymentId', p.id, 'notificationId', null, 'replay', true);
    end if;
    raise exception 'payments: сообщение уже рассмотрено' using errcode = 'RS412';
  end if;
  if not p_confirm then
    if coalesce(btrim(p_reason), '') = '' or pg_catalog.length(p_reason) > public.app_rule_int('payments.reasonMax') then
      raise exception 'payments: нужна причина' using errcode = 'RSP06';
    end if;
    update public.payments set status = 'rejected', reject_reason = btrim(p_reason), received_by = public.app_user()
     where id = p_payment;
    perform public.app_contract_event(c, 'payment.claim_rejected', pg_catalog.jsonb_build_object(
      'paymentId', p_payment, 'reason', btrim(p_reason)));
    return pg_catalog.jsonb_build_object('paymentId', p_payment, 'notificationId', null, 'replay', false);
  end if;
  if c.status <> 'active' then
    raise exception 'payments: договор не действует' using errcode = 'RS412';
  end if;
  if p.amount > c.remaining_total then
    raise exception 'payments: больше остатка' using errcode = 'RSP02';
  end if;
  update public.payments set status = 'confirmed', received_by = public.app_user(), confirmed_at = now()
   where id = p_payment;
  perform public.app_payment_allocate(c, p_payment, p_allocations);
  c := public.app_contract_recalc(c.id);
  perform public.app_contract_event(c, 'payment.claim_confirmed', pg_catalog.jsonb_build_object(
    'paymentId', p_payment, 'amountKop', p.amount, 'allocations', p_allocations,
    'remainingKop', c.remaining_total));
  v_note := public.app_payment_receipt(c, p_payment, p_receipt);
  return pg_catalog.jsonb_build_object('paymentId', p_payment, 'notificationId', v_note, 'replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.payment_claim_decide(uuid, boolean, text, jsonb, text) from public;
--> statement-breakpoint
grant execute on function public.payment_claim_decide(uuid, boolean, text, jsonb, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- первый взнос
-- Как в 0015; право — payments.accept (было payments.record, D-076). После
-- начала — пересчёт выводимых полей из графика.
create or replace function public.contract_activate(p_id uuid, p_method text, p_key uuid, p_ip inet)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_payment uuid;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  if p_key is null then
    raise exception 'contracts: нужен ключ повтора' using errcode = '22023';
  end if;
  c := public.app_contract_lock(p_id);
  select p.id into v_payment from public.payments p where p.idempotency_key = p_key;
  if v_payment is not null then
    if not exists (select 1 from public.payments p where p.id = v_payment and p.contract_id = p_id) then
      raise exception 'contracts: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return v_payment;
  end if;
  if c.status = 'active' and c.down_payment = 0
     and exists (select 1 from public.contract_events e where e.contract_id = p_id and e.type = 'contract.activated'
                   and e.payload ->> 'key' = p_key::text) then
    return null;
  end if;
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  if not exists (select 1 from public.contract_signatures s
                  where s.contract_id = p_id and s.role = 'client'
                    and s.document_sha256 = public.app_contract_doc_sha(p_id)) then
    raise exception 'contracts: клиент ещё не подтвердил договор' using errcode = 'RSC09';
  end if;
  if c.down_payment > 0 then
    perform public.app_action_guard('payments.accept');
    if p_method is null or not (public.app_rule('contracts.downMethods') ? p_method) then
      raise exception 'contracts: способ взноса' using errcode = '22023';
    end if;
    insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                                 received_by, idempotency_key, kind, confirmed_at)
    values (c.org_id, p_id, c.down_payment, public.app_msk_today(), p_method, 'merchant', 'confirmed',
            public.app_user(), p_key, 'down_payment', now())
    returning id into v_payment;
  end if;
  update public.contracts set status = 'active', activated_at = now(), signed_on = public.app_msk_today(),
         risk_transferred_at = now(), updated_at = now()
   where id = p_id;
  c := public.app_contract_recalc(p_id);
  perform public.app_contract_event(c, 'contract.activated', pg_catalog.jsonb_build_object(
    'key', p_key, 'downPaymentKop', c.down_payment, 'method', p_method, 'paymentId', v_payment,
    'ip', host(p_ip)));
  return v_payment;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- список договоров
-- Фильтры E1.5 (08 §3): есть просрочка, кто оформил, когда оформлен. Просрочка —
-- выводимое поле договора (app_contract_recalc, с льготными днями), а не своя
-- формула списка.
drop function public.org_contract_list(text, text, uuid, int, int);
--> statement-breakpoint
create or replace function public.org_contract_list(
  p_status text, p_q text, p_person uuid, p_overdue boolean, p_seller uuid, p_from date, p_to date,
  p_limit int, p_offset int)
returns table (id uuid, number text, status text, person_id uuid, last_name text, first_name text,
               middle_name text, phone text, total_price bigint, down_payment bigint, remaining_total bigint,
               term_months smallint, next_due_date date, next_due_amount bigint, overdue_amount bigint,
               overdue_days int, created_by uuid, seller_name text, created_at timestamptz, total bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_name text := case when v_q is null then null else public.norm_name(v_q) end;
  v_digits text := nullif(pg_catalog.regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
begin
  perform public.app_contract_guard('contracts.view', 'read');
  return query
  select c.id, c.number, c.status, c.person_id, p.last_name, p.first_name, p.middle_name, oc.phone,
         c.total_price, c.down_payment, c.remaining_total, c.term_months, c.next_due_date, c.next_due_amount,
         case when c.status = 'active' then c.overdue_amount else 0 end,
         case when c.status = 'active' then c.overdue_days else 0 end,
         c.created_by, u.display_name, c.created_at, count(*) over ()
    from public.contracts c
    join public.persons p on p.id = c.person_id
    left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
    left join public.users u on u.id = c.created_by
   where c.org_id = public.app_org()
     and (p_status is null or c.status = p_status)
     and (p_person is null or c.person_id = p_person)
     and (not coalesce(p_overdue, false) or (c.status = 'active' and c.overdue_amount > 0))
     and (p_seller is null or c.created_by = p_seller)
     and (p_from is null or (c.created_at at time zone 'Europe/Moscow')::date >= p_from)
     and (p_to is null or (c.created_at at time zone 'Europe/Moscow')::date <= p_to)
     and (v_q is null
          or pg_catalog.strpos(public.norm_name(c.number), v_name) > 0
          or pg_catalog.strpos(public.norm_name(p.last_name || ' ' || p.first_name || ' '
                                                || coalesce(p.middle_name, '')), v_name) > 0
          or (v_digits is not null and char_length(v_digits) >= 3 and pg_catalog.strpos(oc.phone, v_digits) > 0))
   order by c.created_at desc, c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_list(text, text, uuid, boolean, uuid, date, date, int, int) from public;
--> statement-breakpoint
grant execute on function public.org_contract_list(text, text, uuid, boolean, uuid, date, date, int, int) to app_api;
--> statement-breakpoint

-- Выводимые поля уже начатых договоров — по новым правилам (льготные дни, next_due_*).
select public.app_overdue_nightly();
--> statement-breakpoint

-- ---------------------------------------------------------------- «Сегодня»
-- Имена и телефоны клиентов роль API читает только функциями (0014): одним
-- JSON — сообщения «я оплатил» и договоры, по которым ждём сегодня или просрочка.
create or replace function public.org_today() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_today date := public.app_msk_today();
begin
  perform public.app_action_guard('today.view');
  return pg_catalog.jsonb_build_object(
    'claims', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'paymentId', p.id, 'contractId', c.id, 'number', c.number,
               'client', pg_catalog.jsonb_build_object('personId', pe.id, 'lastName', pe.last_name,
                                                        'firstName', pe.first_name, 'phone', oc.phone),
               'amountKop', p.amount, 'method', p.method, 'paidOn', p.paid_on, 'comment', p.comment,
               'hasEvidence', p.evidence_file_id is not null, 'createdAt', p.created_at)
             order by p.created_at)
        from public.payments p
        join public.contracts c on c.id = p.contract_id
        join public.persons pe on pe.id = c.person_id
        left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
       where p.org_id = public.app_org() and p.status = 'pending'), '[]'::jsonb),
    'contracts', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'contractId', c.id, 'number', c.number,
               'client', pg_catalog.jsonb_build_object('personId', pe.id, 'lastName', pe.last_name,
                                                        'firstName', pe.first_name, 'phone', oc.phone),
               'nextDueKop', c.next_due_amount, 'nextDueDate', c.next_due_date,
               'overdueKop', c.overdue_amount, 'overdueDays', c.overdue_days, 'remainingKop', c.remaining_total)
             order by c.overdue_days desc, c.next_due_date, c.number)
        from public.contracts c
        join public.persons pe on pe.id = c.person_id
        left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
       where c.org_id = public.app_org() and c.status = 'active'
         and (c.overdue_amount > 0 or c.next_due_date <= v_today)), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.org_today() from public;
--> statement-breakpoint
grant execute on function public.org_today() to app_api;
