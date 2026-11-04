-- =============================================================================
-- Миграция 0022 «business_time» (цикл 6, разбор 2026-11-05-store-first-day):
--   1. Бизнес-пояс — один источник. app_business_tz() — единственная функция с
--      поясом; её тело пишет runMigrations из packages/rules (BUSINESS_TIME),
--      здесь — запасное тело из app_rules(). Функции дня app_business_today(),
--      app_business_day(ts), app_business_day_start() заменяют app_msk_*; во
--      всех функциях базы вызовы и записанный поясом литерал переписаны на них.
--   2. «Ближайший платёж» покупателя — первая неоплаченная строка, которая ещё
--      не просрочка: в льготные дни прошедший платёж не пропадает (К-1).
--   3. Ночной пересчёт догоняет сам: app_overdue_catch_up() пересчитывает, если
--      сегодняшний бизнес-день ещё не пересчитан (API зовёт её раз в минуту, В-7).
--   4. Первый платёж — не дальше CONTRACTS.firstDue.maxDaysAhead дней (04 §5, В-6).
-- =============================================================================

-- Пояс: запасное тело — из правил; runMigrations сразу перезаписывает его
-- константой из BUSINESS_TIME (writeRules), чтобы не разбирать JSON на строку.
create or replace function public.app_business_tz() returns text
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_rules() #>> '{businessTime,timeZone}' $$;
--> statement-breakpoint
grant execute on function public.app_business_tz() to app_api;
--> statement-breakpoint
-- Бизнес-день момента.
create or replace function public.app_business_day(p_at timestamptz) returns date
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select (p_at at time zone public.app_business_tz())::date $$;
--> statement-breakpoint
-- Сегодня по бизнес-поясу — бизнес-даты договора (04 §10).
create or replace function public.app_business_today() returns date
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_business_day(now()) $$;
--> statement-breakpoint
-- Начало сегодняшнего бизнес-дня — для дневных лимитов.
create or replace function public.app_business_day_start() returns timestamptz
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select public.app_business_today()::timestamp at time zone public.app_business_tz() $$;
--> statement-breakpoint
grant execute on function public.app_business_day(timestamptz), public.app_business_today(),
  public.app_business_day_start() to app_api;
--> statement-breakpoint

-- Все функции схемы: вызовы app_msk_* → app_business_*, записанный пояс
-- (`at time zone '<Пояс/Город>'`) → app_business_tz(). Права, владелец,
-- security definer и search_path сохраняются (create or replace).
do $$
declare
  r record;
  v_def text;
begin
  for r in
    select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and p.proname not in ('app_msk_today', 'app_msk_day', 'app_msk_day_start')
       and (p.prosrc ~ 'app_msk_(today|day_start|day)\(' or p.prosrc ~ 'at time zone ''[A-Za-z_]+/[A-Za-z_]+''')
  loop
    v_def := pg_catalog.pg_get_functiondef(r.oid);
    v_def := pg_catalog.regexp_replace(v_def, 'app_msk_today\(', 'app_business_today(', 'g');
    v_def := pg_catalog.regexp_replace(v_def, 'app_msk_day_start\(', 'app_business_day_start(', 'g');
    v_def := pg_catalog.regexp_replace(v_def, 'app_msk_day\(', 'app_business_day(', 'g');
    v_def := pg_catalog.regexp_replace(v_def, 'at time zone ''[A-Za-z_]+/[A-Za-z_]+''',
                                       'at time zone public.app_business_tz()', 'g');
    execute v_def;
  end loop;
end
$$;
--> statement-breakpoint
drop function public.app_msk_today();
--> statement-breakpoint
drop function public.app_msk_day(timestamptz);
--> statement-breakpoint
drop function public.app_msk_day_start();
--> statement-breakpoint

-- Первый платёж: не дальше firstDue.maxDaysAhead дней от сегодня (04 §5).
create or replace function public.app_first_due_ok(p_first date) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select p_first is not null
     and p_first >= public.app_business_today() + public.app_rule_int('contracts.firstDue.minDaysAhead')
     and p_first <= public.app_business_today() + public.app_rule_int('contracts.firstDue.maxDaysAhead')
     and extract(day from p_first) <= public.app_rule_int('contracts.firstDue.dayMax')
$$;
--> statement-breakpoint
do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.app_contract_write'::regproc);
  if pg_catalog.strpos(v_def, 'v_first is null or v_first <= public.app_business_today()') = 0 then
    raise exception '0022: в app_contract_write не нашлась проверка первого платежа';
  end if;
  v_def := pg_catalog.replace(v_def, 'v_first is null or v_first <= public.app_business_today()',
                              'not public.app_first_due_ok(v_first)');
  execute v_def;
end
$$;
--> statement-breakpoint

-- Ближайший платёж покупателя (К-1): первая неоплаченная строка, которая ещё
-- не просрочка (дата + льготные дни ≥ сегодня), как в app_contract_recalc.
-- Прошедшая дата в льготные дни — 'late': приложение пишет «Срок был …».
create or replace function public.client_contracts() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rows jsonb;
  v_next jsonb;
  v_today date := public.app_business_today();
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(public.app_client_contract_row(c)
                    order by (c.status in ('active', 'awaiting_signature')) desc, c.next_due_date nulls last,
                             c.activated_at desc nulls last, c.number), '[]'::jsonb)
    into v_rows
    from public.contracts c where c.id in (select public.app_client_contract_ids());
  select pg_catalog.jsonb_build_object('contractId', c.id, 'number', c.number, 'date', i.due_date,
           'amountKop', i.amount - i.paid_amount - i.waived_amount,
           'late', i.due_date < v_today,
           'store', (select o.name from public.orgs o where o.id = c.org_id))
    into v_next
    from public.contracts c join public.installments i on i.contract_id = c.id
   where c.id in (select public.app_client_contract_ids()) and c.status = 'active'
     and i.is_active and i.paid_amount + i.waived_amount < i.amount
     and i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) >= v_today
   order by i.due_date, c.number, i.seq limit 1;
  return pg_catalog.jsonb_build_object(
    'summary', (select pg_catalog.jsonb_build_object(
        'remainingKop', coalesce(sum(c.remaining_total) filter (where c.status = 'active'), 0),
        'overdueKop', coalesce(sum(c.overdue_amount) filter (where c.status = 'active'), 0),
        'overdueDays', coalesce(max(c.overdue_days) filter (where c.status = 'active'), 0),
        'pendingKop', coalesce(sum(public.app_client_pending_kop(c.id)), 0),
        'next', v_next)
      from public.contracts c where c.id in (select public.app_client_contract_ids())),
    'contracts', v_rows);
end
$$;
--> statement-breakpoint

-- Какой бизнес-день пересчитан последним (одна строка).
create table public.app_clock (
  id          boolean primary key default true check (id),
  recalc_day  date not null,
  recalc_at   timestamptz not null default now()
);
--> statement-breakpoint
-- Без RLS и без прав у app_api: пишут и читают только функции ниже
-- (security definer), данных магазинов в ней нет.
revoke all on public.app_clock from app_api;
--> statement-breakpoint
-- Ночной пересчёт отмечает день; догон — если сегодня ещё не пересчитано.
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
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
--> statement-breakpoint
-- Догон: -1 — сегодня уже пересчитано (или пересчитывает другой процесс),
-- иначе — число пересчитанных договоров. Замок — один пересчёт на день.
create or replace function public.app_overdue_catch_up() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if exists (select 1 from public.app_clock where recalc_day >= public.app_business_today()) then
    return -1;
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('rasrochka.overdue_catch_up')) then
    return -1;
  end if;
  if exists (select 1 from public.app_clock where recalc_day >= public.app_business_today()) then
    return -1;
  end if;
  return public.app_overdue_nightly();
end
$$;
--> statement-breakpoint
revoke all on function public.app_overdue_catch_up() from public;
--> statement-breakpoint
grant execute on function public.app_overdue_catch_up() to app_api;
