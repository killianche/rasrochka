-- =============================================================================
-- Миграция 0054 «client_down_paid» (11.11.2026, голос владельца «в полоске тоже
-- надо»): строка договора покупателя отдаёт принятый первый взнос (downPaidKop),
-- чтобы полоса на «Рассрочках» считалась со взносом — как герой договора.
-- Остальное — без изменений (0051).
-- =============================================================================
create or replace function public.app_client_contract_row(c public.contracts) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', c.id, 'number', c.number, 'status', c.status,
    'store', (select pg_catalog.jsonb_build_object('id', o.id, 'name', o.name) from public.orgs o where o.id = c.org_id),
    'title', (select i.name from public.contract_items i where i.contract_id = c.id order by i.amount desc, i.name limit 1),
    -- Фото главного товара (того же, чьё название в title): первое по порядку, малое.
    'photoFileId', (select coalesce(pp.thumb_file_id, pp.file_id)
                      from public.product_photos pp
                      join public.files f on f.id = coalesce(pp.thumb_file_id, pp.file_id) and f.deleted_at is null
                      join public.products p on p.id = pp.product_id and p.org_id = c.org_id
                     where pp.product_id = (select i.product_id from public.contract_items i
                                             where i.contract_id = c.id
                                             order by i.amount desc, i.name limit 1)
                     order by pp.sort, pp.file_id limit 1),
    'itemsCount', (select count(*) from public.contract_items i where i.contract_id = c.id),
    'installmentsTotalKop', c.installments_total,
    'paidKop', c.paid_total,
    'waivedKop', c.waived_total,
    -- Принятый первый взнос: на «Рассрочках» полоса заливается вместе с ним,
    -- как в карточке договора и в кабинете (голос владельца 11.11.2026).
    'downPaidKop', (select coalesce(sum(p.amount), 0) from public.payments p
                     where p.contract_id = c.id and p.status = 'confirmed' and p.kind = 'down_payment'),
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
