-- =============================================================================
-- Миграция 0049 «buyer_catalog» (11.11.2026, владелец: фото товара у покупателя
-- и маркетплейс «как Wildberries», первая итерация фазы 3, docs/07):
--  1. Фото товара в строке договора покупателя (photoFileId): малое фото
--     главного товара договора (contract_items → product_photos). Ссылку с
--     подписью делает API — сама база файл не отдаёт.
--  2. Витрина площадки: client_catalog (лента) и client_catalog_product
--     (товар). Читать товары чужих магазинов RLS покупателю не даёт
--     (products_client_read — только модерированная витрина, её ещё нет),
--     поэтому — функции security definer с явными полями, как client_contract:
--     без себестоимости, артикула, штрихкода, служебных заметок и полей
--     магазина кроме публичного профиля. Видно: магазин работает (проверен,
--     не приостановлен), товар активен, не в архиве, есть в наличии или под
--     заказ, не отклонён площадкой, категория (если есть) включена.
--     Рассрочка у товара — если магазин её не выключил, категория её
--     разрешает (installments_allowed) и название не из запрещённых
--     (app_goods_forbidden): тогда условия магазина идут в API для «от X ₽/мес»
--     (считает ядро, packages/core lowestMonthly), в ответ покупателю — только
--     итог.
--  3. Раздел ленты — по словам в названии (MARKETPLACE.sections,
--     packages/rules; API передаёт их сюда): app_catalog_section.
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
revoke all on function public.app_client_contract_row(public.contracts) from public;
--> statement-breakpoint

-- Раздел товара: номер первого подошедшего выражения (с 1), null — ни одного.
create or replace function public.app_catalog_section(p_title text, p_patterns text[]) returns int
language sql immutable parallel safe
set search_path = pg_catalog, pg_temp
as $$
  select min(i) from pg_catalog.generate_subscripts(p_patterns, 1) as i
   where pg_catalog.lower(p_title collate "pg_c_utf8") ~ p_patterns[i]
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_section(text, text[]) from public;
--> statement-breakpoint

-- Условия магазина в виде API (TariffKop ядра): только то, что нужно расчёту.
-- Режим «fixed» (сумма вручную) заранее не посчитать — его сюда не берут.
create or replace function public.app_catalog_tariff(t public.tariffs) returns jsonb
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', t.id, 'orgId', t.org_id, 'appliesTo', t.applies_to,
    'priceMinKop', t.price_min, 'priceMaxKop', t.price_max, 'terms', pg_catalog.to_jsonb(t.terms),
    'markup', case t.markup_mode
      when 'table' then pg_catalog.jsonb_build_object('mode', 'table', 'table', coalesce(t.markup_table, '{}'::jsonb))
      when 'per_month' then pg_catalog.jsonb_build_object('mode', 'per_month',
        'perMonthBp', coalesce(t.markup_per_month_bp, 0))
      when 'linear' then pg_catalog.jsonb_build_object('mode', 'linear',
        'baseBp', coalesce((t.markup_linear ->> 'base_bp')::int, 0),
        'perMonthBp', coalesce((t.markup_linear ->> 'per_month_bp')::int, 0))
      when 'price_ranges' then pg_catalog.jsonb_build_object('mode', 'price_ranges',
        'ranges', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                     'fromKop', r -> 'from', 'toKop', r -> 'to', 'amountsKop', r -> 'amounts'))
                     from pg_catalog.jsonb_array_elements(t.markup_ranges) r), '[]'::jsonb))
    end,
    'markupBase', t.markup_base, 'minMarkupKop', t.min_markup,
    'downMinBp', t.down_min_bp, 'downMaxBp', t.down_max_bp, 'allowZeroDown', t.allow_zero_down,
    'paymentRoundKop', t.payment_round, 'equalPayments', t.equal_payments)
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_tariff(public.tariffs) from public;
--> statement-breakpoint

-- Лента витрины. Порядок — ключ сортировки + id (курсор — пара после
-- последней строки): «новые» — по времени добавления, «дешевле» / «дороже» — по
-- цене. Отдаёт до p_limit + 1 строк: лишняя говорит API, что есть следующая
-- страница. Условия — только магазинов этой страницы.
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
     where p_after_key is null or (sort_key, id) > (p_after_key, p_after_id)
     order by sort_key, id
     limit p_limit + 1
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', g.id, 'orgId', g.org_id, 'title', g.title, 'priceKop', g.price,
           'storeName', g.store_name, 'installmentsAllowed', g.installments_allowed,
           'sortKey', g.sort_key::text,
           'photoFileId', (select coalesce(pp.thumb_file_id, pp.file_id) from public.product_photos pp
                            where pp.product_id = g.id order by pp.sort, pp.file_id limit 1),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp where tp.product_id = g.id))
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
revoke all on function public.client_catalog(text, text[], int, text, numeric, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog(text, text[], int, text, numeric, uuid, int) to app_api;
--> statement-breakpoint

-- Товар витрины: фото, описание, публичный профиль магазина и его условия.
-- Не показан на витрине (или нет такого) — null: API отвечает 404 одинаково.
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
                        from public.product_photos pp where pp.product_id = p.id),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp where tp.product_id = p.id),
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
--> statement-breakpoint
revoke all on function public.client_catalog_product(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_product(uuid) to app_api;
