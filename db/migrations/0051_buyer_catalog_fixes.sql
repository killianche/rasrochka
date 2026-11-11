-- =============================================================================
-- Миграция 0051 «buyer_catalog_fixes» (11.11.2026, ревью витрины 0050):
--
--   * Фото в строке договора покупателя — только товара того же магазина
--     (contract_items.product_id не проверяется на магазин при оформлении).
--   * Фото удалённых файлов в ленте и карточке товара не отдаём.
--   * Общая лента — только товары с рассрочкой (D-055): золото, товар с
--     выключенной рассрочкой и запрещённая категория в ленту не идут; по
--     прямой ссылке товар открывается, без «от X ₽/мес».
--   * Особые условия товара — только включённые: API по ним решает, что
--     общие условия к товару не применяются (D-068).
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
create or replace function public.client_catalog(
  p_query text, p_patterns text[], p_section int, p_sort text,
  p_after_key numeric, p_after_id uuid, p_limit int) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_items jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if p_sort is null or p_sort not in ('new', 'price_asc', 'price_desc')
     or p_limit is null or p_limit not between 1 and 100 then
    raise exception 'client_catalog: неверный запрос' using errcode = '22023';
  end if;
  with shown as (
    select p.id, p.org_id, p.title, p.price, o.name as store_name,
           p.installment_enabled and coalesce(k.installments_allowed, true)
             and not public.app_goods_forbidden(p.title) as installments_allowed,
           case p_sort when 'price_asc' then p.price::numeric
                       when 'price_desc' then -p.price::numeric
                       else -(extract(epoch from p.created_at) * 1000000) end as sort_key
      from public.products p
      join public.orgs o on o.id = p.org_id and o.status = 'active'
      left join public.categories k on k.id = p.category_id
     where p.status = 'active' and p.archived_at is null and p.listing <> 'rejected'
       and p.stock_status <> 'out' and coalesce(k.is_active, true)
       and (p_query is null
            or pg_catalog.strpos(pg_catalog.lower(p.title collate "pg_c_utf8"),
                                 pg_catalog.lower(p_query collate "pg_c_utf8")) > 0
            or p.search @@ pg_catalog.plainto_tsquery('russian', p_query))
       and (p_section is null or public.app_catalog_section(p.title, p_patterns) = p_section)
  ), page as (
    select * from shown
     where installments_allowed
       and (p_after_key is null or (sort_key, id) > (p_after_key, p_after_id))
     order by sort_key, id
     limit p_limit + 1
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', g.id, 'orgId', g.org_id, 'title', g.title, 'priceKop', g.price,
           'storeName', g.store_name, 'installmentsAllowed', g.installments_allowed,
           'sortKey', g.sort_key::text,
           'photoFileId', (select coalesce(pp.thumb_file_id, pp.file_id) from public.product_photos pp
                             join public.files f on f.id = coalesce(pp.thumb_file_id, pp.file_id)
                                                and f.deleted_at is null
                            where pp.product_id = g.id order by pp.sort, pp.file_id limit 1),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp
                           join public.tariffs t on t.id = tp.tariff_id and t.is_active
                          where tp.product_id = g.id))
         order by g.sort_key, g.id), '[]'::jsonb)
    into v_items
    from page g;
  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'tariffs', (select coalesce(pg_catalog.jsonb_agg(public.app_catalog_tariff(t) order by t.sort, t.id), '[]'::jsonb)
                  from public.tariffs t
                 where t.is_active and t.markup_mode <> 'fixed'
                   and t.org_id in (select (e ->> 'orgId')::uuid from pg_catalog.jsonb_array_elements(v_items) e)));
end
$$;
--> statement-breakpoint
create or replace function public.client_catalog_product(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select pg_catalog.jsonb_build_object(
           'id', p.id, 'orgId', p.org_id, 'title', p.title, 'description', p.description,
           'priceKop', p.price, 'stockStatus', p.stock_status,
           'installmentsAllowed', p.installment_enabled and coalesce(k.installments_allowed, true)
                                    and not public.app_goods_forbidden(p.title),
           'photos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                         'fileId', pp.file_id, 'thumbFileId', coalesce(pp.thumb_file_id, pp.file_id))
                         order by pp.sort, pp.file_id), '[]'::jsonb)
                        from public.product_photos pp
                        join public.files f on f.id = pp.file_id and f.deleted_at is null
                       where pp.product_id = p.id),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp
                           join public.tariffs t on t.id = tp.tariff_id and t.is_active
                          where tp.product_id = p.id),
           'store', pg_catalog.jsonb_build_object(
             'name', o.name, 'address', o.address, 'phone', o.phone,
             -- Часы работы — текстом, если магазин их указал («Пн–Сб 9:00–19:00»).
             'hours', case when pg_catalog.jsonb_typeof(o.hours) = 'string' then o.hours #>> '{}' end),
           'tariffs', (select coalesce(pg_catalog.jsonb_agg(public.app_catalog_tariff(t) order by t.sort, t.id), '[]'::jsonb)
                         from public.tariffs t
                        where t.org_id = p.org_id and t.is_active and t.markup_mode <> 'fixed'))
    into v
    from public.products p
    join public.orgs o on o.id = p.org_id and o.status = 'active'
    left join public.categories k on k.id = p.category_id
   where p.id = p_id
     and p.status = 'active' and p.archived_at is null and p.listing <> 'rejected'
     and p.stock_status <> 'out' and coalesce(k.is_active, true);
  return v;
end
$$;
