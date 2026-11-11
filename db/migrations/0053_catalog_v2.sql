-- =============================================================================
-- Миграция 0053 «catalog_v2» (11.11.2026, владелец: «товары слишком просто —
-- как Ozon / Wildberries: фильтры, карточки, просмотр, описание»; план —
-- docs/superpowers/plans/2026-11-11-marketplace-v2.md):
--
--  1. Характеристики товара: products.attributes — массив
--     [{"name": "Память", "value": "256 ГБ"}] (было '{}' и нигде не писалось).
--     Форму строки проверяет API (zod), база держит массив и его длину.
--  2. app_catalog_shown — одно место «что видно покупателю и что подходит под
--     фильтры»: правила видимости 0050/0051 (магазин работает, товар активен,
--     не в архиве, не отклонён, есть или под заказ, рассрочка разрешена) +
--     поиск, раздел, магазин, цена от/до, «в наличии», «без первого взноса».
--     Лента, счётчики и витрина магазина читают только через неё.
--  3. «Без первого взноса» — app_catalog_zero_down: среди условий, которые
--     витрина считает для товара (D-068: особые условия товара, иначе
--     условия «для всех»; не «сумма вручную»; цена в границах), есть такое,
--     где взнос может быть нулевым (allow_zero_down или down_min_bp = 0) —
--     то же, что минимальный взнос ядра (packages/core quote.ts minDown).
--  4. client_catalog — новые фильтры; в строке — магазин, наличие, до 4 малых
--     фото (листать в карточке).
--  5. client_catalog_facets — «Найдено N», цена мин/макс, магазины и разделы
--     с числом товаров (каждый без своего фильтра — чтобы было из чего
--     выбрать).
--  6. client_catalog_product — + раздел, характеристики, число товаров
--     магазина.
--  7. client_catalog_store — витрина магазина: публичный профиль и число
--     товаров. В ленте магазина — и товары без рассрочки (D-055: «Только
--     оплата сразу»), в общей ленте — только с рассрочкой (0051).
--  8. Правка характеристик у товара, который уже прошёл проверку площадки,
--     возвращает его на проверку — как название и описание (products_guard).
--
-- Помощники app_catalog_* — обычные sql-функции без security definer и SET:
-- так планировщик встраивает их в запрос. Зовут их только client_catalog*
-- (security definer, search_path закреплён), execute у public отозван.
-- =============================================================================

update public.products set attributes = '[]'::jsonb where pg_catalog.jsonb_typeof(attributes) <> 'array';
--> statement-breakpoint
alter table public.products alter column attributes set default '[]'::jsonb;
--> statement-breakpoint
alter table public.products add constraint products_attributes_check
  check (pg_catalog.jsonb_typeof(attributes) = 'array' and pg_catalog.jsonb_array_length(attributes) <= 30);
--> statement-breakpoint

-- Условия, которые витрина считает для товара, разрешают нулевой взнос.
create or replace function public.app_catalog_zero_down(p_product uuid, p_org uuid, p_price bigint) returns boolean
language sql stable
as $$
  with special as (
    select t.* from public.tariff_products tp
      join public.tariffs t on t.id = tp.tariff_id and t.is_active
     where tp.product_id = p_product
  ), pool as (
    select s.price_min, s.price_max, s.allow_zero_down, s.down_min_bp
      from special s where s.applies_to = 'selected' and s.markup_mode <> 'fixed'
    union all
    select t.price_min, t.price_max, t.allow_zero_down, t.down_min_bp
      from public.tariffs t
     where not exists (select 1 from special)
       and t.org_id = p_org and t.is_active and t.applies_to <> 'selected' and t.markup_mode <> 'fixed'
  )
  select exists (select 1 from pool
                  where p_price between pool.price_min and pool.price_max
                    and (pool.allow_zero_down or pool.down_min_bp = 0))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_zero_down(uuid, uuid, bigint) from public;
--> statement-breakpoint

-- Товары витрины под фильтры. p_installment_only — общая лента (только с
-- рассрочкой, D-055); витрина магазина — все его товары.
create or replace function public.app_catalog_shown(
  p_query text, p_patterns text[], p_section int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean)
returns table (id uuid, org_id uuid, title text, price bigint, created_at timestamptz,
               stock_status text, store_name text, installments_allowed boolean)
language sql stable
as $$
  select x.* from (
    select p.id, p.org_id, p.title, p.price, p.created_at, p.stock_status, o.name,
           p.installment_enabled and coalesce(k.installments_allowed, true)
             and not public.app_goods_forbidden(p.title) as installments_allowed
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
       and (p_org is null or p.org_id = p_org)
       and (p_price_from is null or p.price >= p_price_from)
       and (p_price_to is null or p.price <= p_price_to)
       and (p_in_stock is not true or p.stock_status = 'in_stock')
  ) x
   where (p_installment_only is not true or x.installments_allowed)
     and (p_zero_down is not true
          or (x.installments_allowed and public.app_catalog_zero_down(x.id, x.org_id, x.price)))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_shown(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean) from public;
--> statement-breakpoint

create or replace function public.app_catalog_check_client() returns void
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_check_client() from public;
--> statement-breakpoint
grant execute on function public.app_catalog_check_client() to app_api;
--> statement-breakpoint

drop function if exists public.client_catalog(text, text[], int, text, numeric, uuid, int);
--> statement-breakpoint
create or replace function public.client_catalog(
  p_query text, p_patterns text[], p_section int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean,
  p_sort text, p_after_key numeric, p_after_id uuid, p_limit int) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.app_catalog_check_client();
  if p_sort is null or p_sort not in ('new', 'price_asc', 'price_desc')
     or p_limit is null or p_limit not between 1 and 100 then
    raise exception 'client_catalog: неверный запрос' using errcode = '22023';
  end if;
  with shown as (
    select s.*,
           case p_sort when 'price_asc' then s.price::numeric
                       when 'price_desc' then -s.price::numeric
                       else -(extract(epoch from s.created_at) * 1000000) end as sort_key
      from public.app_catalog_shown(p_query, p_patterns, p_section, p_org,
                                    p_price_from, p_price_to, p_in_stock, p_zero_down,
                                    p_installment_only) s
  ), page as (
    select * from shown
     where p_after_key is null or (sort_key, id) > (p_after_key, p_after_id)
     order by sort_key, id
     limit p_limit + 1
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', g.id, 'orgId', g.org_id, 'title', g.title, 'priceKop', g.price,
           'storeName', g.store_name, 'stockStatus', g.stock_status,
           'installmentsAllowed', g.installments_allowed,
           'sortKey', g.sort_key::text,
           -- До 4 малых фото по порядку магазина — листать прямо в карточке.
           'photoFileIds', (select coalesce(pg_catalog.jsonb_agg(x.f order by x.sort, x.file_id), '[]'::jsonb)
                              from (select coalesce(pp.thumb_file_id, pp.file_id) as f, pp.sort, pp.file_id
                                      from public.product_photos pp
                                      join public.files f on f.id = coalesce(pp.thumb_file_id, pp.file_id)
                                                         and f.deleted_at is null
                                     where pp.product_id = g.id
                                     order by pp.sort, pp.file_id limit 4) x),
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
revoke all on function public.client_catalog(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int) to app_api;
--> statement-breakpoint

-- Счётчики для шапки и шторки фильтров. Каждый счётчик — без своего фильтра:
-- цены — без фильтра цены, магазины — без фильтра магазина (выбранный — всегда
-- в списке), разделы — без фильтра раздела; «найдено» — со всеми.
create or replace function public.client_catalog_facets(
  p_query text, p_patterns text[], p_section int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_catalog_check_client();
  return pg_catalog.jsonb_build_object(
    'total', (select count(*) from public.app_catalog_shown(
                p_query, p_patterns, p_section, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
                p_installment_only)),
    'price', (select pg_catalog.jsonb_build_object('minKop', min(s.price), 'maxKop', max(s.price))
                from public.app_catalog_shown(
                  p_query, p_patterns, p_section, p_org, null, null, p_in_stock, p_zero_down,
                  p_installment_only) s),
    -- Выбранный магазин — всегда в списке, даже с нулём под другими фильтрами:
    -- иначе его не снять.
    'stores', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                        'id', x.org_id, 'name', x.store_name, 'count', x.n) order by x.n desc, x.store_name, x.org_id), '[]'::jsonb)
                 from (select y.org_id, y.store_name, y.n from (
                         select s.org_id, s.store_name, count(*) as n
                           from public.app_catalog_shown(
                             p_query, p_patterns, p_section, null, p_price_from, p_price_to, p_in_stock, p_zero_down,
                             p_installment_only) s
                          group by s.org_id, s.store_name
                         union all
                         select o.id, o.name, 0
                           from public.orgs o
                          where o.id = p_org and o.status = 'active'
                            and not exists (select 1 from public.app_catalog_shown(
                                  p_query, p_patterns, p_section, p_org, p_price_from, p_price_to, p_in_stock,
                                  p_zero_down, p_installment_only))) y
                        order by y.org_id = p_org desc nulls last, y.n desc, y.store_name, y.org_id limit 50) x),
    'sections', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                          'index', x.section, 'count', x.n) order by x.section), '[]'::jsonb)
                   from (select public.app_catalog_section(s.title, p_patterns) as section, count(*) as n
                           from public.app_catalog_shown(
                             p_query, p_patterns, null, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
                             p_installment_only) s
                          group by 1) x
                  where x.section is not null));
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_facets(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_facets(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean) to app_api;
--> statement-breakpoint

drop function if exists public.client_catalog_product(uuid);
--> statement-breakpoint
create or replace function public.client_catalog_product(p_id uuid, p_patterns text[]) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  perform public.app_catalog_check_client();
  select pg_catalog.jsonb_build_object(
           'id', p.id, 'orgId', p.org_id, 'title', p.title, 'description', p.description,
           'priceKop', p.price, 'stockStatus', p.stock_status,
           'installmentsAllowed', p.installment_enabled and coalesce(k.installments_allowed, true)
                                    and not public.app_goods_forbidden(p.title),
           'section', public.app_catalog_section(p.title, p_patterns),
           -- Только строки «название — значение» (форму пишет API; база держит массив).
           'attributes', (select coalesce(pg_catalog.jsonb_agg(a order by n), '[]'::jsonb)
                            from pg_catalog.jsonb_array_elements(
                                   case when pg_catalog.jsonb_typeof(p.attributes) = 'array'
                                        then p.attributes else '[]'::jsonb end) with ordinality as e(a, n)
                           where pg_catalog.jsonb_typeof(a -> 'name') = 'string'
                             and pg_catalog.jsonb_typeof(a -> 'value') = 'string'),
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
             'id', o.id, 'name', o.name, 'address', o.address, 'phone', o.phone, 'whatsapp', o.whatsapp,
             -- Часы работы — текстом, если магазин их указал («Пн–Сб 9:00–19:00»).
             'hours', case when pg_catalog.jsonb_typeof(o.hours) = 'string' then o.hours #>> '{}' end,
             'productsCount', (select count(*) from public.app_catalog_shown(
                                 null, p_patterns, null, o.id, null, null, false, false, false))),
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
revoke all on function public.client_catalog_product(uuid, text[]) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_product(uuid, text[]) to app_api;
--> statement-breakpoint

-- Витрина магазина: публичный профиль (как в карточке товара) и число товаров.
-- Магазин не работает — null (как товар, которого нет).
create or replace function public.client_catalog_store(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  perform public.app_catalog_check_client();
  select pg_catalog.jsonb_build_object(
           'id', o.id, 'name', o.name, 'description', o.description,
           'address', o.address, 'phone', o.phone, 'whatsapp', o.whatsapp,
           'hours', case when pg_catalog.jsonb_typeof(o.hours) = 'string' then o.hours #>> '{}' end,
           'since', coalesce(o.verified_at, o.created_at)::date,
           'productsCount', (select count(*) from public.app_catalog_shown(
                               null, array[]::text[], null, o.id, null, null, false, false, false)))
    into v
    from public.orgs o
   where o.id = p_id and o.status = 'active' and o.kind = 'store';
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_store(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_store(uuid) to app_api;
--> statement-breakpoint

-- Характеристики видит покупатель: их правка у проверенного товара — снова
-- на проверку, как название и описание (0004).
create or replace function public.products_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user <> 'app_api' or public.app_surface() = 'admin' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := public.app_user();
    if new.listing not in ('off', 'pending') or new.listing_note is not null then
      raise exception 'products: показ на витрине меняет только проверка площадки' using errcode = '42501';
    end if;
    return new;
  end if;
  new.created_by := old.created_by;
  new.source := old.source;
  if new.listing_note is distinct from old.listing_note
     or (new.listing is distinct from old.listing and new.listing not in ('off', 'pending')) then
    raise exception 'products: показ на витрине меняет только проверка площадки' using errcode = '42501';
  end if;
  if old.listing = 'listed' and new.listing = 'listed'
     and (new.title is distinct from old.title or new.description is distinct from old.description
          or new.category_id is distinct from old.category_id
          or new.attributes is distinct from old.attributes) then
    new.listing := 'pending';
  end if;
  return new;
end
$$;
