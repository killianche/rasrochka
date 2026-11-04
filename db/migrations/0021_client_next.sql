-- =============================================================================
-- Миграция 0021 «client_next»: «Ближайший платёж» в сводке покупателя — только
-- сегодняшний или будущий (снимки E1.6в: у покупателя с просрочкой карточка
-- показывала «Ближайший платёж 25 сентября» — дату в прошлом). Просроченное —
-- на плашке «Просрочка».
-- =============================================================================

-- «Рассрочки»: сводка и договоры. Суммы — выводимые поля договора
-- (app_contract_recalc, 0017), второй формулы остатка и просрочки нет.
create or replace function public.client_contracts() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rows jsonb;
  v_next jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(public.app_client_contract_row(c)
                    order by (c.status in ('active', 'awaiting_signature')) desc, c.next_due_date nulls last,
                             c.activated_at desc nulls last, c.number), '[]'::jsonb)
    into v_rows
    from public.contracts c where c.id in (select public.app_client_contract_ids());
  -- Ближайший платёж — первая неоплаченная строка графика с сегодняшней или
  -- будущей датой: просроченное — на плашке «Просрочка», не «ближайший» (0021).
  select pg_catalog.jsonb_build_object('contractId', c.id, 'number', c.number, 'date', i.due_date,
           'amountKop', i.amount - i.paid_amount - i.waived_amount,
           'store', (select o.name from public.orgs o where o.id = c.org_id))
    into v_next
    from public.contracts c join public.installments i on i.contract_id = c.id
   where c.id in (select public.app_client_contract_ids()) and c.status = 'active'
     and i.is_active and i.paid_amount + i.waived_amount < i.amount and i.due_date >= public.app_msk_today()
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
