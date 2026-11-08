-- =============================================================================
-- Миграция 0042 «forecast_rows_admin_overview» (цикл 11, этап 2).
--
--  1. org_forecast_rows(from, to) — платежи по графику, которые ждём в периоде:
--     одна выборка и для столбиков «Придёт по графику», и для списка платежей
--     периода по касанию столбика. org_collections считает недели и месяцы
--     суммой по ней же — сумма столбика = сумма списка (тест API).
--     Правило периода прежнее (0030): остаток неоплаченных платежей действующих
--     договоров со сроком в периоде; период, который начинается сегодня,
--     забирает и платежи с прошедшим сроком, у которых идут льготные дни.
--  2. admin_overview_stats(weeks, days, otp_max) — цифры обзора админки по
--     неделям (7 дней, последняя кончается сегодня): новые заявки магазинов,
--     активные договоры на конец недели, пришло денег (как касса: принято минус
--     сторно по бизнес-дню), доля вовремя (наступившие платежи, оплаченные не
--     позже срока и льготных дней — день оплаты как у буквы клиента, 0041);
--     споры «Это не я» на договорах, ждущих подтверждения; что сломалось за N
--     дней. Только счётчики и суммы — без имён, телефонов и паспортов; отметок
--     «Не оформлять» функция не читает. security invoker: работает под RLS
--     поверхности admin (политики *_admin_read), вне админки — отказ.
-- =============================================================================

create or replace function public.org_forecast_rows(p_from date, p_to date)
returns table (contract_id uuid, number text, person_id uuid, last_name text, first_name text,
               due_date date, amount_kop bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
begin
  perform public.app_action_guard('today.forecast');
  return query
    select c.id, c.number, c.person_id, pe.last_name, pe.first_name, i.due_date,
           (i.amount - i.paid_amount - i.waived_amount)::bigint
      from public.installments i
      join public.contracts c on c.id = i.contract_id
      join public.persons pe on pe.id = c.person_id
     where c.org_id = public.app_org() and c.status = 'active' and i.is_active
       and i.paid_amount + i.waived_amount < i.amount
       and (i.due_date between p_from and p_to
            -- Срок прошёл, льготные дни идут: ещё не просрочка — ждём в периоде, который начинается сегодня.
            or (p_from = v_today and i.due_date < v_today
                and i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) >= v_today))
     order by i.due_date, c.number;
end
$$;
--> statement-breakpoint
revoke all on function public.org_forecast_rows(date, date) from public;
--> statement-breakpoint
grant execute on function public.org_forecast_rows(date, date) to app_api;
--> statement-breakpoint
create or replace function public.org_collections() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
  v_weeks int := public.app_rule_int('collections.forecastWeeks');
  v_months int := public.app_rule_int('collections.forecastMonths');
  v_bounds int[] := array(select pg_catalog.jsonb_array_elements_text(public.app_rule('collections.agingBuckets'))::int);
begin
  perform public.app_action_guard('today.forecast');
  return pg_catalog.jsonb_build_object(
    'date', v_today,
    'weeks', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'from', w.d, 'to', w.d + 6,
               'amountKop', coalesce(f.amount, 0), 'payments', coalesce(f.n, 0)) order by w.d), '[]'::jsonb)
        from (select v_today + 7 * k as d from pg_catalog.generate_series(0, v_weeks - 1) k) w
        left join lateral (
          select sum(r.amount_kop) as amount, count(*) as n
            from public.org_forecast_rows(w.d, w.d + 6) r) f on true),
    'months', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'month', pg_catalog.to_char(m.d, 'YYYY-MM'),
               'from', greatest(m.d, v_today), 'to', (m.d + interval '1 month')::date - 1,
               'amountKop', coalesce(f.amount, 0), 'payments', coalesce(f.n, 0)) order by m.d), '[]'::jsonb)
        from (select (pg_catalog.date_trunc('month', v_today) + pg_catalog.make_interval(months => k))::date as d
                from pg_catalog.generate_series(0, v_months - 1) k) m
        left join lateral (
          select sum(r.amount_kop) as amount, count(*) as n
            from public.org_forecast_rows(greatest(m.d, v_today), (m.d + interval '1 month')::date - 1) r) f on true),
    'aging', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'fromDays', b.lo, 'toDays', b.hi,
               'contracts', coalesce(f.n, 0), 'amountKop', coalesce(f.amount, 0)) order by b.lo), '[]'::jsonb)
        from (select coalesce(v_bounds[k - 1], 0) + 1 as lo, v_bounds[k] as hi
                from pg_catalog.generate_series(1, pg_catalog.array_length(v_bounds, 1) + 1) k) b
        left join lateral (
          select count(*) as n, sum(c.overdue_amount) as amount
            from public.contracts c
           where c.org_id = public.app_org() and c.status = 'active' and c.overdue_amount > 0
             and c.overdue_days >= b.lo and (b.hi is null or c.overdue_days <= b.hi)) f on true),
    'overdueKop', (select coalesce(sum(c.overdue_amount), 0) from public.contracts c
                    where c.org_id = public.app_org() and c.status = 'active'));
end
$$;
--> statement-breakpoint
create or replace function public.admin_overview_stats(p_weeks int, p_days int, p_otp_max int)
returns jsonb
language plpgsql stable security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
  v_since timestamptz := pg_catalog.now() - pg_catalog.make_interval(days => p_days);
begin
  if public.app_surface() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return pg_catalog.jsonb_build_object(
    'weeks', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'from', w.f, 'to', w.t,
               'newOrgs', (select count(*) from public.orgs o
                            where public.app_business_day(o.created_at) between w.f and w.t),
               'activeContracts', (
                 select count(*) from public.contracts c
                  where c.activated_at is not null and public.app_business_day(c.activated_at) <= w.t
                    and (c.closed_at is null or public.app_business_day(c.closed_at) > w.t)),
               'receivedKop', (
                 select coalesce(sum(p.amount) filter (
                          where p.status in ('confirmed', 'reversed')
                            and public.app_business_day(p.confirmed_at) between w.f and w.t), 0)
                      - coalesce(sum(p.amount) filter (
                          where p.status = 'reversed'
                            and public.app_business_day(p.reversed_at) between w.f and w.t), 0)
                   from public.payments p),
               'due', d.due, 'onTime', d.on_time) order by w.f), '[]'::jsonb)
        from (select v_today - 7 * k - 6 as f, v_today - 7 * k as t
                from pg_catalog.generate_series(0, p_weeks - 1) k) w
        left join lateral (
          -- Наступившие платежи недели: срок и льготные дни прошли или платёж закрыт.
          select count(*) as due,
                 count(*) filter (where x.settled and x.paid_day <= x.due_date + x.grace) as on_time
            from (
              select i.due_date, coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) as grace,
                     i.paid_amount + i.waived_amount >= i.amount as settled,
                     coalesce((select max(p.paid_on) from public.payment_allocations a
                                 join public.payments p on p.id = a.payment_id
                                where a.installment_id = i.id and p.status = 'confirmed'),
                              public.app_business_day(i.paid_at)) as paid_day
                from public.installments i join public.contracts c on c.id = i.contract_id
               where i.is_active and i.due_date between w.f and w.t
                 and c.status in ('active', 'completed', 'returned', 'written_off')
                 and (i.paid_amount + i.waived_amount >= i.amount
                      or i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) < v_today)) x) d on true),
    'orgsActive', (select count(*) from public.orgs where status = 'active'),
    'disputes', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'orgId', c.org_id, 'store', o.name, 'number', c.number,
               'reason', c.client_dispute_reason, 'at', c.client_disputed_at)
               order by c.client_disputed_at desc), '[]'::jsonb)
        from public.contracts c join public.orgs o on o.id = c.org_id
       where c.status = 'awaiting_signature' and c.client_disputed_at is not null
         and not c.confirmed_by_client),
    'broken', pg_catalog.jsonb_build_object(
      'adminStepFailed', (select count(*) from public.admin_totp_attempts
                           where not ok and created_at >= v_since),
      'notificationsFailed', (select count(*) from public.notifications
                               where status = 'failed' and created_at >= v_since),
      'notificationsSent', (select count(*) from public.notifications where created_at >= v_since),
      'codesLocked', (select count(*) from public.otp_codes
                       where attempts >= p_otp_max and consumed_at is null and created_at >= v_since)));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_overview_stats(int, int, int) from public;
--> statement-breakpoint
grant execute on function public.admin_overview_stats(int, int, int) to app_api;
