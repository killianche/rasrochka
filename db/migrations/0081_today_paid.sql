-- =============================================================================
-- Миграция 0081 «today_paid» (15.11.2026; этап 4 переноса «Ночного сейфа», D-144).
-- «Сегодня» кабинета: строка «Уже заплатили · Ислам, Залина · принято 16 500 ₽».
--
-- org_today_paid(p_own) — кто заплатил сегодня, по людям: подтверждённые
-- платежи бизнес-дня магазина сессии (взносы тоже), без сторнированных
-- (status = 'confirmed') и без перенесённых из тетради (source = 'import' — не
-- деньги кассы, как в «Кассе»). p_own — только платежи этого сотрудника (касса
-- кассира — своя, CASH.allStaffRoles решает API); null — все.
-- Имена людей роль API напрямую не читает (persons — только через функции),
-- поэтому — security definer со своей проверкой права today.view и только
-- магазин сессии (app_org()). Только ФИО и суммы — без телефона и паспорта.
-- Граница дня — как у «Кассы»: [app_business_start(d), app_business_start(d + 1)).
-- =============================================================================

create or replace function public.org_today_paid(p_own uuid) returns jsonb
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
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'personId', x.person_id, 'lastName', x.last_name, 'firstName', x.first_name,
             'amountKop', x.amount, 'contractId', x.contract_id)
             order by x.last_at desc, x.person_id)
      from (select c.person_id, pe.last_name, pe.first_name,
                   sum(p.amount) as amount,
                   (pg_catalog.array_agg(p.contract_id order by p.confirmed_at desc, p.id))[1] as contract_id,
                   max(p.confirmed_at) as last_at
              from public.payments p
              join public.contracts c on c.id = p.contract_id and c.org_id = p.org_id
              join public.persons pe on pe.id = c.person_id
             where p.org_id = public.app_org()
               and p.status = 'confirmed' and p.source <> 'import'
               and p.confirmed_at >= v_from and p.confirmed_at < v_to
               and (p_own is null or p.received_by = p_own)
             group by c.person_id, pe.last_name, pe.first_name) x), '[]'::jsonb);
end
$$;
--> statement-breakpoint
revoke all on function public.org_today_paid(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_today_paid(uuid) to app_api;
