-- =============================================================================
-- Миграция 0029 «collections» (E1.9б, D-084): прогноз поступлений по графикам
-- и возраст долга для «Сегодня». Границы групп и глубина прогноза —
-- app_rule('collections.…') (packages/rules/src/collections.ts); очередь «С кого
-- начинать» сортирует API тем же правилом (collectionOrder).
--   weeks  — недели от сегодня: [сегодня + 7k, сегодня + 7k + 6];
--   months — календарные месяцы, текущий — с сегодня;
--   aging  — действующие договоры с просрочкой по давности первого неоплаченного
--            платежа (overdue_days): 1–7, 8–30, 31–90, больше 90;
--   прогноз — открытое по будущим платежам (без просроченного: оно в aging).
-- =============================================================================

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
          select sum(i.amount - i.paid_amount - i.waived_amount) as amount, count(*) as n
            from public.installments i join public.contracts c on c.id = i.contract_id
           where c.org_id = public.app_org() and c.status = 'active' and i.is_active
             and i.paid_amount + i.waived_amount < i.amount
             and i.due_date between w.d and w.d + 6) f on true),
    'months', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'month', pg_catalog.to_char(m.d, 'YYYY-MM'),
               'amountKop', coalesce(f.amount, 0), 'payments', coalesce(f.n, 0)) order by m.d), '[]'::jsonb)
        from (select (pg_catalog.date_trunc('month', v_today) + pg_catalog.make_interval(months => k))::date as d
                from pg_catalog.generate_series(0, v_months - 1) k) m
        left join lateral (
          select sum(i.amount - i.paid_amount - i.waived_amount) as amount, count(*) as n
            from public.installments i join public.contracts c on c.id = i.contract_id
           where c.org_id = public.app_org() and c.status = 'active' and i.is_active
             and i.paid_amount + i.waived_amount < i.amount
             and i.due_date >= greatest(m.d, v_today)
             and i.due_date < (m.d + interval '1 month')::date) f on true),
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
revoke all on function public.org_collections() from public;
--> statement-breakpoint
grant execute on function public.org_collections() to app_api;
