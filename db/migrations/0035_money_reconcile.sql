-- =============================================================================
-- Миграция 0035 «money_reconcile»: разбор цикла 9, угол 1 «Деньги сходятся
-- везде» и мелочи Р-15, Р-16.
--  * Д-1: «Оплачено» у покупателя — только деньги (paid_total), списанное
--    магазином (скидка, прощение, возврат) — отдельной суммой waivedKop.
--    Раньше списанное шло в «Оплачено»: простили 1 111,11 ₽ — «оплачено» выросло.
--  * Д-2: отменённый договор ничего не должен: остаток, просрочка и ближайший
--    платёж обнуляются тем же действием, что и отмена (раньше оставались от
--    начала договора — в кабинете, у покупателя на экране договора и в админке).
--  * Р-15: сверка графика на коммите — раз на договор в операторе, а не на
--    каждую строку графика (≈13 сверок на один платёж).
--  * Р-16: неиспользуемый вид операции early_payoff_discount убран.
-- =============================================================================

-- ---------------------------------------------------------------- Д-1
create or replace function public.app_client_contract_row(c public.contracts) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', c.id, 'number', c.number, 'status', c.status,
    'store', (select pg_catalog.jsonb_build_object('id', o.id, 'name', o.name) from public.orgs o where o.id = c.org_id),
    'title', (select i.name from public.contract_items i where i.contract_id = c.id order by i.amount desc, i.name limit 1),
    'itemsCount', (select count(*) from public.contract_items i where i.contract_id = c.id),
    'installmentsTotalKop', c.installments_total,
    'paidKop', c.paid_total,
    'waivedKop', c.waived_total,
    'remainingKop', c.remaining_total,
    'installmentsCount', (select count(*) from public.installments i where i.contract_id = c.id and i.is_active),
    'installmentsPaid', (select count(*) from public.installments i where i.contract_id = c.id and i.is_active
                          and i.paid_amount + i.waived_amount >= i.amount),
    'nextDueDate', c.next_due_date,
    'nextDueKop', c.next_due_amount,
    'overdueKop', c.overdue_amount,
    'overdueDays', c.overdue_days,
    'pendingKop', public.app_client_pending_kop(c.id),
    'activatedAt', c.activated_at,
    'closedAt', c.closed_at,
    'awaitsMe', c.status = 'awaiting_signature' and not c.confirmed_by_client
                and c.client_disputed_at is null and c.person_id = public.app_person()
                and public.app_rule_bool('contracts.confirm.app'))
$$;
--> statement-breakpoint
revoke all on function public.app_client_contract_row(public.contracts) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- Д-2
-- Остаток = график − оплачено − списано; у отменённого — ноль (долга нет).
alter table public.contracts drop constraint contracts_check5;
--> statement-breakpoint
-- Уже отменённые (демо, тесты) — те же нули.
update public.contracts set remaining_total = 0, overdue_amount = 0, overdue_days = 0,
       next_due_date = null, next_due_amount = null
 where status = 'cancelled'
   and (remaining_total <> 0 or overdue_amount <> 0 or next_due_date is not null);
--> statement-breakpoint
-- Отложенные сверки (contracts_balance_guard) — сейчас, иначе ALTER TABLE ниже
-- откажет («pending trigger events») на базе с данными (демо, прод).
set constraints all immediate;
--> statement-breakpoint
set constraints all deferred;
--> statement-breakpoint
alter table public.contracts add constraint contracts_remaining_check
  check ((status = 'cancelled' and remaining_total = 0)
      or (status <> 'cancelled' and remaining_total = installments_total - paid_total - waived_total));
--> statement-breakpoint
create or replace function public.cancel_contract(p_id uuid, p_reason text, p_ip inet) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_role text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_role := public.app_contract_guard('contracts.cancel', 'write');
  c := public.app_contract_lock(p_id);
  if v_role <> 'owner' and c.created_by is distinct from public.app_user() then
    raise exception 'contracts: продавец отменяет только свой договор' using errcode = 'RSC11';
  end if;
  if v_reason is null or char_length(v_reason) > public.app_rule_int('contracts.reasonMax') then
    raise exception 'contracts: причина отмены' using errcode = '22023';
  end if;
  if c.status = 'active' then
    if c.activated_at < now() - make_interval(hours => public.app_rule_int('contracts.cancelHours'))
       or c.paid_total > 0 or c.waived_total > 0
       or exists (select 1 from public.payments p where p.contract_id = p_id and p.status in ('pending', 'confirmed')
                    and p.kind <> 'down_payment') then
      raise exception 'contracts: отменить уже нельзя' using errcode = 'RSC04';
    end if;
    update public.payments set status = 'reversed', reversed_at = now(), reversed_by = public.app_user(),
           reversal_reason = v_reason
     where contract_id = p_id and status = 'confirmed' and kind = 'down_payment';
    update public.installments set status = 'cancelled' where contract_id = p_id and is_active;
  elsif c.status not in ('draft', 'awaiting_signature') then
    raise exception 'contracts: отменить нельзя' using errcode = 'RS412';
  end if;
  update public.otp_codes set consumed_at = now()
   where purpose = 'contract_confirm' and context ->> 'contractId' = p_id::text and consumed_at is null;
  -- Отменённый ничего не должен: остаток, просрочка и ближайший платёж — нули.
  update public.contracts set status = 'cancelled', closed_at = now(), updated_at = now(),
         remaining_total = 0, overdue_amount = 0, overdue_days = 0,
         next_due_date = null, next_due_amount = null
   where id = p_id;
  perform public.app_contract_event(c, 'contract.cancelled', pg_catalog.jsonb_build_object(
    'reason', v_reason, 'from', c.status, 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.cancel_contract(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.cancel_contract(uuid, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- Р-15
-- Отложенные триггеры срабатывают на коммите все вместе: сверять договор
-- достаточно раз за оператор (statement_timestamp у них общий). Если кто-то
-- включит проверку раньше (set constraints … immediate), следующий оператор
-- сверит договор заново — отметка привязана к времени оператора.
create or replace function public.contract_balance_guard() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_mark text;
begin
  -- Ветки отдельно: plpgsql разбирает поле записи, даже если ветка не нужна.
  if tg_table_name = 'contracts' then
    v_id := new.id;
  else
    v_id := new.contract_id;
  end if;
  v_mark := v_id::text || '@' || pg_catalog.statement_timestamp()::text || ';';
  if pg_catalog.strpos(coalesce(pg_catalog.current_setting('app.balance_checked', true), ''), v_mark) > 0 then
    return null;
  end if;
  perform public.app_contract_balance_check(v_id);
  perform pg_catalog.set_config('app.balance_checked',
    coalesce(pg_catalog.current_setting('app.balance_checked', true), '') || v_mark, true);
  return null;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Р-16
alter table public.contract_adjustments drop constraint contract_adjustments_kind_check;
--> statement-breakpoint
alter table public.contract_adjustments add constraint contract_adjustments_kind_check
  check (kind in ('early_payoff', 'forgiveness', 'return_full', 'return_partial',
                  'bad_debt', 'restructure', 'acceleration'));
--> statement-breakpoint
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
     and a.kind in ('early_payoff', 'forgiveness', 'return_full', 'return_partial', 'bad_debt');
  if v_ops <> c.waived_total then
    raise exception 'Договор %: списано % без операции (операции на %)', c.number, c.waived_total, v_ops
      using errcode = 'RSO05';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_balance_check(uuid) from public;
