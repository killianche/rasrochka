-- =============================================================================
-- Миграция 0060 «catalog_filters» (13.11.2026, витрина «итог», этап 5 плана
-- docs/superpowers/plans/2026-11-12-vitrina-x.md; D-114; макет cat-filters):
--
--  1. category_filters — какие характеристики раздела стоят фильтрами витрины
--     (имя характеристики из products.attributes, вид: list — список с
--     галочками, chips — чипы; порядок). Лист получает и фильтры предков
--     (корни — «Бренд»), ближний раздел переопределяет вид. Новый фильтр —
--     строка миграцией, не код. Без org_id; роль API прав не имеет — читают
--     только функции витрины.
--  2. app_catalog_shown(…, p_attrs) — фильтр по характеристикам:
--     {"Бренд": ["LG", "Haier"], "Система разморозки": ["No Frost"]};
--     значения одной характеристики — «или», разных — «и»; имя и значение —
--     без учёта регистра и пробелов по краям. Действуют только фильтры
--     выбранного раздела (и его предков): без раздела или с чужим именем —
--     не фильтрует, иначе товары пропадали бы по невидимому фильтру.
--  3. client_catalog и client_catalog_facets — параметр p_attrs (после
--     p_installment_only), проверка формы и пределов marketplace.* (22023).
--  4. client_catalog_facets — priceBins: сколько товаров в каждом из
--     marketplace.priceBins равных отрезков цены [min; max] (без фильтра цены,
--     как price), и filters: по каждому фильтру раздела значения с числом
--     товаров без своего же выбора (иначе другой бренд не добавить), до
--     marketplace.filterValuesMax, выбранные — всегда, даже с нулём;
--     valuesTotal — сколько значений всего.
-- =============================================================================

-- Ключ сравнения имён и значений характеристик: без регистра (кириллица —
-- через pg_c_utf8) и пробелов по краям.
create or replace function public.app_catalog_key(p text) returns text
language sql immutable
as $$
  select pg_catalog.lower(pg_catalog.btrim(p) collate "pg_c_utf8")
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_key(text) from public;
--> statement-breakpoint

create table public.category_filters (
  category_id int not null references public.categories(id) on delete cascade,
  attribute   text not null
    check (attribute = pg_catalog.btrim(attribute) and pg_catalog.length(attribute) between 1 and 60),
  kind        text not null default 'chips' check (kind in ('list', 'chips')),
  sort        int not null default 0,
  primary key (category_id, attribute)
);
--> statement-breakpoint
create unique index category_filters_key
  on public.category_filters (category_id, public.app_catalog_key(attribute));
--> statement-breakpoint
-- Читают только функции базы (security definer) — роли API прав не даём.
-- RLS и ограничения Б-1 — как у остальных таблиц (rls-coverage).
alter table public.category_filters enable row level security;
--> statement-breakpoint
create policy category_filters_read on public.category_filters for select
  using (public.app_surface() in ('business', 'client', 'admin'));
--> statement-breakpoint
create policy category_filters_admin on public.category_filters for all
  using (public.app_surface() = 'admin') with check (public.app_surface() = 'admin');
--> statement-breakpoint
do $$
declare
  t text := 'category_filters';
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  execute format('create policy %I on public.%I as restrictive for select using %s', t || '_org_open', t, read_ok);
  execute format('create policy %I on public.%I as restrictive for insert with check %s', t || '_org_insert', t, write_ok);
  execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                 t || '_org_update', t, write_ok, write_ok);
  execute format('create policy %I on public.%I as restrictive for delete using %s', t || '_org_delete', t, write_ok);
end
$$;
--> statement-breakpoint
revoke all on public.category_filters from public;
--> statement-breakpoint
revoke all on public.category_filters from app_api;
--> statement-breakpoint
revoke all on public.category_filters from app_system;
--> statement-breakpoint

insert into public.category_filters (category_id, attribute, kind, sort)
select c.id, v.attribute, v.kind, v.sort
  from (values
    ('phones', 'Бренд', 'list', 10),
    ('tv-audio', 'Бренд', 'list', 10),
    ('computers', 'Бренд', 'list', 10),
    ('appliances', 'Бренд', 'list', 10),
    ('furniture', 'Бренд', 'list', 10),
    ('auto', 'Бренд', 'list', 10),
    ('other', 'Бренд', 'list', 10),
    ('smartphones', 'Память', 'chips', 20),
    ('tvs', 'Диагональ', 'chips', 20),
    ('tvs', 'Разрешение', 'chips', 30),
    ('laptops', 'Оперативная память', 'chips', 20),
    ('fridges', 'Система разморозки', 'chips', 20),
    ('washers', 'Загрузка', 'chips', 20),
    ('tires', 'Сезон', 'chips', 20)
  ) as v(slug, attribute, kind, sort)
  join public.categories c on c.slug = v.slug
on conflict do nothing;
--> statement-breakpoint

-- Фильтры раздела вместе с фильтрами предков: корень первым, ближний раздел
-- переопределяет вид одноимённого фильтра.
create or replace function public.app_catalog_filters(p_category int)
returns table (attribute text, kind text, ord int)
language sql stable
as $$
  with recursive up(id, depth) as (
    select c.id, 0 from public.categories c where c.id = p_category
    union all
    select c.parent_id, up.depth + 1
      from up join public.categories c on c.id = up.id
     where c.parent_id is not null and up.depth < 20
  ), f as (
    select distinct on (public.app_catalog_key(cf.attribute))
           cf.attribute, cf.kind, up.depth, cf.sort
      from up join public.category_filters cf on cf.category_id = up.id
     order by public.app_catalog_key(cf.attribute), up.depth
  )
  select f.attribute, f.kind,
         (pg_catalog.row_number() over (order by f.depth desc, f.sort, f.attribute))::int
    from f
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_filters(int) from public;
--> statement-breakpoint

-- Товар подходит под выбранные характеристики (только имена из p_names).
create or replace function public.app_catalog_attrs_match(p_attributes jsonb, p_attrs jsonb, p_names text[])
returns boolean
language sql immutable
as $$
  select not exists (
    select 1 from pg_catalog.jsonb_each(p_attrs) f(k, vals)
     where public.app_catalog_key(f.k) = any(p_names)
       and not exists (
         select 1 from pg_catalog.jsonb_array_elements(
                         case when pg_catalog.jsonb_typeof(p_attributes) = 'array'
                              then p_attributes else '[]'::jsonb end) e
          where pg_catalog.jsonb_typeof(e) = 'object'
            and public.app_catalog_key(e ->> 'name') = public.app_catalog_key(f.k)
            and public.app_catalog_key(e ->> 'value') in (
                  select public.app_catalog_key(v)
                    from pg_catalog.jsonb_array_elements_text(f.vals) v)))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_attrs_match(jsonb, jsonb, text[]) from public;
--> statement-breakpoint

-- Форма и пределы p_attrs; API проверяет то же, база — последняя линия.
create or replace function public.app_catalog_attrs_check(p_attrs jsonb) returns void
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_key text;
  v_vals jsonb;
begin
  if p_attrs is null then
    return;
  end if;
  if pg_catalog.jsonb_typeof(p_attrs) <> 'object'
     or (select count(*) from pg_catalog.jsonb_object_keys(p_attrs))
        > public.app_rule_int('marketplace.attrFiltersMax') then
    raise exception 'client_catalog: неверные характеристики' using errcode = '22023';
  end if;
  for v_key, v_vals in select * from pg_catalog.jsonb_each(p_attrs) loop
    if pg_catalog.length(v_key) not between 1 and public.app_rule_int('marketplace.attrTextMax')
       or pg_catalog.jsonb_typeof(v_vals) <> 'array'
       or pg_catalog.jsonb_array_length(v_vals) not between 1 and public.app_rule_int('marketplace.attrValuesMax')
       or exists (select 1 from pg_catalog.jsonb_array_elements(v_vals) x
                   where pg_catalog.jsonb_typeof(x) <> 'string'
                      or pg_catalog.length(x #>> '{}')
                         not between 1 and public.app_rule_int('marketplace.attrTextMax')) then
      raise exception 'client_catalog: неверные характеристики' using errcode = '22023';
    end if;
  end loop;
end
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_attrs_check(jsonb) from public;
--> statement-breakpoint

drop function if exists public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int);
--> statement-breakpoint
drop function if exists public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean);
--> statement-breakpoint
drop function if exists public.app_catalog_shown(text, int, uuid, bigint, bigint, boolean, boolean, boolean);
--> statement-breakpoint

-- Товары витрины под фильтры (0055) + характеристики раздела. Вызовы без
-- p_attrs (избранное, 0059) работают как раньше.
create or replace function public.app_catalog_shown(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb default null)
returns table (id uuid, org_id uuid, title text, price bigint, created_at timestamptz,
               stock_status text, store_name text, installments_allowed boolean, category_id int)
language sql stable
as $$
  select x.id, x.org_id, x.title, x.price, x.created_at, x.stock_status, x.name,
         x.installments_allowed, x.category_id from (
    select p.id, p.org_id, p.title, p.price, p.created_at, p.stock_status, o.name,
           p.installment_enabled and coalesce(k.installments_allowed, true)
             and not public.app_goods_forbidden(p.title) as installments_allowed,
           p.category_id
      from public.products p
      join public.orgs o on o.id = p.org_id and o.status = 'active'
      left join public.categories k on k.id = p.category_id
     where p.status = 'active' and p.archived_at is null and p.listing <> 'rejected'
       and p.stock_status <> 'out' and coalesce(k.is_active, true)
       and (p_query is null
            or pg_catalog.strpos(pg_catalog.lower(p.title collate "pg_c_utf8"),
                                 pg_catalog.lower(p_query collate "pg_c_utf8")) > 0
            or p.search @@ pg_catalog.plainto_tsquery('russian', p_query))
       and (p_category is null
            or p.category_id in (select pg_catalog.unnest(public.app_catalog_subtree(p_category))))
       and (p_org is null or p.org_id = p_org)
       and (p_price_from is null or p.price >= p_price_from)
       and (p_price_to is null or p.price <= p_price_to)
       and (p_in_stock is not true or p.stock_status = 'in_stock')
       and (p_attrs is null or p_category is null
            or public.app_catalog_attrs_match(
                 p.attributes, p_attrs,
                 (select coalesce(pg_catalog.array_agg(public.app_catalog_key(f.attribute)), array[]::text[])
                    from public.app_catalog_filters(p_category) f)))
  ) x
   where (p_installment_only is not true or x.installments_allowed)
     and (p_zero_down is not true
          or (x.installments_allowed and public.app_catalog_zero_down(x.id, x.org_id, x.price)))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_shown(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb) from public;
--> statement-breakpoint

create or replace function public.client_catalog(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb,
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
  perform public.app_catalog_attrs_check(p_attrs);
  with shown as (
    select s.*,
           case p_sort when 'price_asc' then s.price::numeric
                       when 'price_desc' then -s.price::numeric
                       else -(extract(epoch from s.created_at) * 1000000) end as sort_key
      from public.app_catalog_shown(p_query, p_category, p_org,
                                    p_price_from, p_price_to, p_in_stock, p_zero_down,
                                    p_installment_only, p_attrs) s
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
revoke all on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, text, numeric, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, text, numeric, uuid, int) to app_api;
--> statement-breakpoint

-- Значения одного фильтра с числами: под всеми фильтрами, кроме своего
-- (p_attrs уже без него); p_selected — выбранные значения этого фильтра.
create or replace function public.app_catalog_filter_values(
  p_attribute text, p_selected jsonb,
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb) returns jsonb
language sql stable
as $$
  with cnt as (
    select public.app_catalog_key(e ->> 'value') as k,
           pg_catalog.min(pg_catalog.btrim(e ->> 'value')) as label,
           count(distinct s.id) as n
      from public.app_catalog_shown(p_query, p_category, p_org, p_price_from, p_price_to,
                                    p_in_stock, p_zero_down, p_installment_only, p_attrs) s
      join public.products p on p.id = s.id
     cross join lateral pg_catalog.jsonb_array_elements(
                  case when pg_catalog.jsonb_typeof(p.attributes) = 'array'
                       then p.attributes else '[]'::jsonb end) e
     where pg_catalog.jsonb_typeof(e) = 'object'
       and public.app_catalog_key(e ->> 'name') = public.app_catalog_key(p_attribute)
       and coalesce(pg_catalog.btrim(e ->> 'value'), '') <> ''
     group by 1
  ), own as (
    select public.app_catalog_key(v) as k, pg_catalog.min(pg_catalog.btrim(v)) as label
      from pg_catalog.jsonb_array_elements_text(coalesce(p_selected, '[]'::jsonb)) v
     group by 1
  ), allv as (
    select cnt.k, cnt.label, cnt.n, own.k is not null as picked
      from cnt left join own on own.k = cnt.k
    union all
    select own.k, own.label, 0, true
      from own where not exists (select 1 from cnt where cnt.k = own.k)
  ), top as (
    select * from allv
     order by picked desc, n desc, label
     limit public.app_rule_int('marketplace.filterValuesMax')
  )
  select pg_catalog.jsonb_build_object(
    'valuesTotal', (select count(*) from allv),
    'values', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                        'value', top.label, 'count', top.n) order by top.n desc, top.label), '[]'::jsonb)
                 from top))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_filter_values(text, jsonb, text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb) from public;
--> statement-breakpoint

-- Счётчики (0055) + столбики цены и фильтры раздела.
create or replace function public.client_catalog_facets(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_bins int;
  v_prices bigint[];
begin
  perform public.app_catalog_check_client();
  perform public.app_catalog_attrs_check(p_attrs);
  v_bins := public.app_rule_int('marketplace.priceBins');
  -- Цены подходящих товаров без фильтра цены — для price и priceBins разом.
  v_prices := array(select s.price from public.app_catalog_shown(
                      p_query, p_category, p_org, null, null, p_in_stock, p_zero_down,
                      p_installment_only, p_attrs) s);
  return pg_catalog.jsonb_build_object(
    'total', (select count(*) from public.app_catalog_shown(
                p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
                p_installment_only, p_attrs)),
    'price', (select pg_catalog.jsonb_build_object('minKop', min(x.p), 'maxKop', max(x.p))
                from pg_catalog.unnest(v_prices) x(p)),
    -- Столбики: отрезок i (1…v_bins) — цены [min + (i−1)·w; min + i·w),
    -- w = (max + 1 − min) / v_bins, как считает приложение по price.
    'priceBins', (with s as (select x.p as price from pg_catalog.unnest(v_prices) x(p)),
                  b as (select min(s.price) as lo, max(s.price) as hi from s)
                  select case when b.lo is null then '[]'::jsonb else (
                    select pg_catalog.jsonb_agg(coalesce(n.cnt, 0) order by g.i)
                      from pg_catalog.generate_series(1, v_bins) g(i)
                      left join (select pg_catalog.width_bucket(s.price::numeric, b.lo::numeric,
                                                                (b.hi + 1)::numeric, v_bins) as i,
                                        count(*) as cnt
                                   from s group by 1) n on n.i = g.i) end
                    from b),
    -- Выбранный магазин — всегда в списке, даже с нулём под другими фильтрами:
    -- иначе его не снять.
    'stores', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                        'id', x.org_id, 'name', x.store_name, 'count', x.n) order by x.n desc, x.store_name, x.org_id), '[]'::jsonb)
                 from (select y.org_id, y.store_name, y.n from (
                         select s.org_id, s.store_name, count(*) as n
                           from public.app_catalog_shown(
                             p_query, p_category, null, p_price_from, p_price_to, p_in_stock, p_zero_down,
                             p_installment_only, p_attrs) s
                          group by s.org_id, s.store_name
                         union all
                         select o.id, o.name, 0
                           from public.orgs o
                          where o.id = p_org and o.status = 'active'
                            and not exists (select 1 from public.app_catalog_shown(
                                  p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock,
                                  p_zero_down, p_installment_only, p_attrs))) y
                        order by y.org_id = p_org desc nulls last, y.n desc, y.store_name, y.org_id limit 50) x),
    -- Разделы — без фильтра раздела, значит и без характеристик (они — его).
    'categories', case when p_org is not null then '[]'::jsonb else (
      with recursive up(leaf, id) as (
        select c.id, c.id from public.categories c
        union
        select up.leaf, c.parent_id from up join public.categories c on c.id = up.id
         where c.parent_id is not null
      ), per as (
        select s.category_id, count(*) as n
          from public.app_catalog_shown(
            p_query, null, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
            p_installment_only) s
         where s.category_id is not null
         group by s.category_id
      )
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'count', x.n)
                                           order by x.id), '[]'::jsonb)
        from (select up.id, sum(per.n)::bigint as n
                from per join up on up.leaf = per.category_id
                join public.categories c on c.id = up.id and c.is_active and c.installments_allowed
               group by up.id) x) end,
    -- Фильтры раздела: без раздела — нет. С выбранным магазином — есть: иначе
    -- выбранные характеристики фильтровали бы ленту невидимо.
    'filters', case when p_category is null then '[]'::jsonb else (
      select coalesce(pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object('name', f.attribute, 'kind', f.kind)
                 || public.app_catalog_filter_values(
                      f.attribute,
                      (select pg_catalog.jsonb_agg(v order by v)
                         from pg_catalog.jsonb_each(coalesce(p_attrs, '{}'::jsonb)) a(k, vals),
                              pg_catalog.jsonb_array_elements_text(a.vals) v
                        where public.app_catalog_key(a.k) = public.app_catalog_key(f.attribute)),
                      p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock,
                      p_zero_down, p_installment_only,
                      (select coalesce(pg_catalog.jsonb_object_agg(a.k, a.vals), '{}'::jsonb)
                         from pg_catalog.jsonb_each(coalesce(p_attrs, '{}'::jsonb)) a(k, vals)
                        where public.app_catalog_key(a.k) <> public.app_catalog_key(f.attribute)))
               order by f.ord), '[]'::jsonb)
        from public.app_catalog_filters(p_category) f) end);
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb) to app_api;
