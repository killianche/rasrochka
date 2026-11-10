-- =============================================================================
-- Миграция 0047 «today_fast»: «Сегодня» отвечает быстрее (Н-6).
--
--   * org_today() больше не собирает «я оплатил» (claims): по D-097 таких
--     оплат нет, API их выбрасывал. Договоры — те же поля и порядок, что в 0017.
--   * Граница бизнес-дня — моментом: app_business_start(d) = полночь дня d по
--     поясу магазина. Условие «created_at в дне d» = [start(d), start(d + 1)) —
--     так работает индекс, а app_business_day(col) считался на каждой строке.
--   * org_reminded_today() — по такому диапазону (индекс contract_events_reminded).
--   * Индекс сторно по дню (касса дня, «Сегодня», выгрузка за месяц).
--   Права те же: security definer, свой search_path, app_action_guard('today.view'),
--   только магазин сессии (app_org()), revoke/grant как в 0017.
-- =============================================================================

-- Полночь бизнес-дня p_day (момент). Для диапазонов вместо app_business_day(col).
create or replace function public.app_business_start(p_day date) returns timestamptz
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select p_day::timestamp at time zone public.app_business_tz() $$;
--> statement-breakpoint
revoke all on function public.app_business_start(date) from public;
--> statement-breakpoint
grant execute on function public.app_business_start(date) to app_api;
--> statement-breakpoint

-- «Сегодня»: договоры, по которым ждём сегодня или просрочка (без claims, D-097).
create or replace function public.org_today() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_today date := public.app_business_today();
begin
  perform public.app_action_guard('today.view');
  return pg_catalog.jsonb_build_object(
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
--> statement-breakpoint

-- Сколько раз сегодня напоминали — по диапазону моментов бизнес-дня.
create or replace function public.org_reminded_today() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date;
  v_from timestamptz;
  v_to timestamptz;
begin
  perform public.app_action_guard('today.view');
  v_today := public.app_business_today();
  v_from := public.app_business_start(v_today);
  v_to := public.app_business_start(v_today + 1);
  return (select coalesce(pg_catalog.jsonb_object_agg(x.contract_id, x.n), '{}'::jsonb)
            from (select e.contract_id, count(*) as n from public.contract_events e
                   where e.org_id = public.app_org() and e.type = 'contract.reminded'
                     and e.created_at >= v_from and e.created_at < v_to
                   group by e.contract_id) x);
end
$$;
--> statement-breakpoint
revoke all on function public.org_reminded_today() from public;
--> statement-breakpoint
grant execute on function public.org_reminded_today() to app_api;
--> statement-breakpoint

-- Сторно за день (касса дня, «Сегодня», выгрузка): диапазон reversed_at в магазине.
create index if not exists payments_org_reversed on public.payments (org_id, reversed_at)
  where reversed_at is not null;
