-- =============================================================================
-- Миграция 0079 «schedule_kind» (15.11.2026; фаза 4, п. 4; D-139). Вид графика:
-- каждый месяц, раз в 2 недели, свой (даты и суммы вручную).
--
--  1. contracts.schedule_kind (monthly / biweekly / custom; старые договоры и
--     импорт — monthly). Цена от вида не зависит: сумма строк = installments_total
--     сверяется, как и раньше (D-027). Вид заморожен с «на подписи».
--  2. payment_day: помесячно 1–28 (D-021), у остальных — число первой даты 1–31.
--  3. app_first_due_ok(дата, вид): раз в 2 недели — до biweekly.firstMaxDays дней,
--     свой — до firstDue.maxDaysAhead; у обоих — любое число месяца.
--  4. app_contract_write пишет вид и проверяет первую дату по виду; для своего
--     графика — каждая сумма от custom.minAmountKop и последний платёж не позже
--     срока условий + custom.extraMonths месяцев (app_schedule_limits).
--  5. app_contract_check (фиксация и начало): число строк по виду; раз в 2
--     недели — даты ровно через stepDays от первой; свой — до maxPayments строк и
--     последний платёж не раньше minLastDays дней от сегодня (D-030), иначе RSC17.
--  6. client_contract: prices.scheduleKind для приложения покупателя.
-- Правила — CONTRACTS.schedule (packages/rules), база читает app_rule_int.
-- =============================================================================

alter table public.contracts add column schedule_kind text not null default 'monthly'
  check (schedule_kind in ('monthly', 'biweekly', 'custom'));
--> statement-breakpoint
alter table public.contracts drop constraint contracts_payment_day_check;
--> statement-breakpoint
alter table public.contracts add constraint contracts_payment_day_check
  check (payment_day between 1 and 31 and (schedule_kind <> 'monthly' or payment_day <= 28));
--> statement-breakpoint

-- ---------------------------------------------------------------- первая дата по виду
create or replace function public.app_first_due_ok(p_first date, p_kind text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select case p_kind
    when 'monthly' then public.app_first_due_ok(p_first)
    when 'biweekly' then p_first is not null
      and p_first >= public.app_business_today() + public.app_rule_int('contracts.firstDue.minDaysAhead')
      and p_first <= public.app_business_today() + public.app_rule_int('contracts.schedule.biweekly.firstMaxDays')
    when 'custom' then p_first is not null
      and p_first >= public.app_business_today() + public.app_rule_int('contracts.firstDue.minDaysAhead')
      and p_first <= public.app_business_today() + public.app_rule_int('contracts.firstDue.maxDaysAhead')
    else false
  end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- пределы своего графика
-- При записи черновика: суммы от minAmountKop, последний платёж — не позже срока
-- условий + extraMonths месяцев от сегодня (последний день месяца, если числа нет).
create or replace function public.app_schedule_limits(p_contract uuid) returns void
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_last date;
  v_min bigint;
begin
  select * into c from public.contracts where id = p_contract;
  if c.schedule_kind <> 'custom' then
    return;
  end if;
  select max(i.due_date), min(i.amount) into v_last, v_min
    from public.installments i where i.contract_id = p_contract and i.is_active;
  if v_min < public.app_rule_int('contracts.schedule.custom.minAmountKop')
     or v_last > (public.app_business_today()
                  + pg_catalog.make_interval(months => c.term_months
                      + public.app_rule_int('contracts.schedule.custom.extraMonths')))::date then
    raise exception 'Договор %: свой график вне пределов (сумма платежа, срок)', c.number
      using errcode = '22023';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_schedule_limits(uuid) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- форма графика
-- Число строк и даты по виду: помесячно — как было (= срок); раз в 2 недели —
-- perMonth × срок и ровно через stepDays; свой — от 3 до maxPayments.
create or replace function public.app_schedule_shape_ok(c public.contracts, p_n int) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select case c.schedule_kind
    when 'monthly' then p_n = c.term_months
    when 'biweekly' then p_n = c.term_months * public.app_rule_int('contracts.schedule.biweekly.perMonth')
      and not exists (
        select 1 from public.installments i
         where i.contract_id = c.id and i.is_active
           and i.due_date <> c.first_due_date
               + (i.seq - 1) * public.app_rule_int('contracts.schedule.biweekly.stepDays'))
    when 'custom' then p_n <= public.app_rule_int('contracts.schedule.custom.maxPayments')
    else false
  end
$$;
--> statement-breakpoint
revoke all on function public.app_schedule_shape_ok(public.contracts, int) from public;
--> statement-breakpoint

do $$
declare v_def text;
  -- Заменить ровно одно известное место в теле функции, иначе — отказ миграции.
  procedure_text text;
begin
  -- app_contract_write: вид графика.
  v_def := pg_catalog.pg_get_functiondef('public.app_contract_write'::regproc);
  foreach procedure_text in array array[
    'v_first date := (p_terms ->> ''firstDueDate'')::date;',
    'not public.app_first_due_ok(v_first)',
    'term_months, payment_day, first_due_date, remaining_total, clauses)',
    'v_term, v_day, v_first, v_cash + v_markup - v_down, v_clauses)',
    'first_due_date = v_first, remaining_total',
    'perform public.app_contract_check(c.id);'
  ] loop
    if pg_catalog.strpos(v_def, procedure_text) = 0 then
      raise exception '0079: в app_contract_write не нашлось «%»', procedure_text;
    end if;
  end loop;
  v_def := pg_catalog.replace(v_def, 'v_first date := (p_terms ->> ''firstDueDate'')::date;',
    'v_first date := (p_terms ->> ''firstDueDate'')::date;
  v_kind text := coalesce(nullif(p_terms ->> ''scheduleKind'', ''''), ''monthly'');');
  v_def := pg_catalog.replace(v_def, 'not public.app_first_due_ok(v_first)',
    'not public.app_first_due_ok(v_first, v_kind)');
  v_def := pg_catalog.replace(v_def, 'term_months, payment_day, first_due_date, remaining_total, clauses)',
    'term_months, payment_day, first_due_date, remaining_total, clauses, schedule_kind)');
  v_def := pg_catalog.replace(v_def, 'v_term, v_day, v_first, v_cash + v_markup - v_down, v_clauses)',
    'v_term, v_day, v_first, v_cash + v_markup - v_down, v_clauses, v_kind)');
  v_def := pg_catalog.replace(v_def, 'first_due_date = v_first, remaining_total',
    'first_due_date = v_first, schedule_kind = v_kind, remaining_total');
  v_def := pg_catalog.replace(v_def, 'perform public.app_contract_check(c.id);',
    'perform public.app_schedule_limits(c.id);
  perform public.app_contract_check(c.id);');
  execute v_def;

  -- app_contract_check: число строк и даты по виду; свой — полное погашение позже 60 дней.
  v_def := pg_catalog.pg_get_functiondef('public.app_contract_check'::regproc);
  if pg_catalog.strpos(v_def, 'if v_n <> c.term_months or v_n < 3') = 0 then
    raise exception '0079: в app_contract_check не нашлась проверка числа платежей';
  end if;
  v_def := pg_catalog.replace(v_def, 'if v_n <> c.term_months or v_n < 3',
    'if c.schedule_kind = ''custom'' and (select max(i.due_date) from public.installments i
        where i.contract_id = p_contract and i.is_active)
        < public.app_business_today() + public.app_rule_int(''contracts.schedule.custom.minLastDays'') then
    raise exception ''Договор %: последний платёж своего графика — раньше чем через 60 дней, поменяйте даты'', c.number
      using errcode = ''RSC17'';
  end if;
  if not public.app_schedule_shape_ok(c, v_n) or v_n < 3');
  execute v_def;

  -- contracts_frozen_guard: вид графика заморожен вместе с условиями.
  v_def := pg_catalog.pg_get_functiondef('public.contracts_frozen_guard'::regproc);
  if pg_catalog.strpos(v_def, 'new.payment_day, new.first_due_date)') = 0
     or pg_catalog.strpos(v_def, 'old.payment_day, old.first_due_date)') = 0 then
    raise exception '0079: в contracts_frozen_guard не нашёлся список условий';
  end if;
  v_def := pg_catalog.replace(v_def, 'new.payment_day, new.first_due_date)',
    'new.payment_day, new.first_due_date, new.schedule_kind)');
  v_def := pg_catalog.replace(v_def, 'old.payment_day, old.first_due_date)',
    'old.payment_day, old.first_due_date, old.schedule_kind)');
  execute v_def;

  -- client_contract: вид графика покупателю.
  v_def := pg_catalog.pg_get_functiondef('public.client_contract'::regproc);
  if pg_catalog.strpos(v_def, '''termMonths'', c.term_months)') = 0 then
    raise exception '0079: в client_contract не нашлись цены';
  end if;
  v_def := pg_catalog.replace(v_def, '''termMonths'', c.term_months)',
    '''termMonths'', c.term_months, ''scheduleKind'', c.schedule_kind)');
  execute v_def;
end
$$;
