-- =============================================================================
-- Миграция 0038 «client_home_hardship»: мелочь Х-12 разбора цикла 8.
--  * В строке договора покупателя — почему «Мне сейчас трудно платить» подать
--    нельзя (hardshipBlock: open / too_many / not_active, null — можно), той же
--    функцией app_hardship_block, что и экран заявления. Главная не показывает
--    кнопку, которая ведёт на «Заявление уже у магазина».
-- =============================================================================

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
    'hardshipBlock', public.app_hardship_block(c),
    'activatedAt', c.activated_at,
    'closedAt', c.closed_at,
    'awaitsMe', c.status = 'awaiting_signature' and not c.confirmed_by_client
                and c.client_disputed_at is null and c.person_id = public.app_person()
                and public.app_rule_bool('contracts.confirm.app'))
$$;
--> statement-breakpoint
revoke all on function public.app_client_contract_row(public.contracts) from public;
