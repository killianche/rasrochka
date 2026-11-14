-- =============================================================================
-- Миграция 0069 «catalog_search» (14.11.2026, фаза 3 E3.5, D-125; план
-- docs/superpowers/plans/2026-11-14-phase-3-marketplace.md §3):
--
--  1. Справочник городов: cities был пуст — пять городов Ингушетии. Город
--     магазина — orgs.city_id (магазин выбирает в кабинете).
--  2. Поиск с опечатками — одно место app_catalog_text_match:
--     app_search_norm — ключ сравнения (нижний регистр, ё → е, всё, кроме букв
--     и цифр, — пробел); запрос, набранный в латинской раскладке, ищется и как
--     кириллица (app_search_layout: «cfvceyu» → «самсунг»); опечатки — pg_trgm
--     (word_similarity, оператор <%, порог marketplace.searchFuzzyMin ставят
--     client_catalog*), только от 3 букв. Подстрока — LIKE по ключу (знаки
--     % и _ ключ уже заменил пробелом). GIN-индекс по ключу названия — и для
--     LIKE, и для <%.
--  3. «Без поручителей» и «без взноса» — одно правило app_catalog_tariff_fits:
--     среди условий, которые витрина считает для товара (D-068), есть такое,
--     что подходит под оба фильтра сразу (цена в границах; взнос может быть
--     нулевым; guarantors_required = 0).
--  4. app_catalog_shown — + p_no_guarantor, p_city, в строке city_id;
--     client_catalog, client_catalog_facets, app_catalog_filter_values —
--     + p_no_guarantor, p_city; в счётчиках — cities (без своего фильтра,
--     выбранный — всегда). Вызовы app_catalog_shown с восемью параметрами
--     (избранное 0059, витрина 0055) работают как раньше.
--  5. app_catalog_tariff — + guarantorsRequired: «от X ₽/мес» под фильтром
--     считается по тем же условиям, что фильтр.
-- =============================================================================

insert into public.cities (id, name)
select v.id, v.name
  from (values (1, 'Назрань'), (2, 'Магас'), (3, 'Карабулак'), (4, 'Малгобек'), (5, 'Сунжа')) as v(id, name)
 where not exists (select 1 from public.cities c where c.name = v.name)
on conflict (id) do nothing;
--> statement-breakpoint
select pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.cities', 'id'),
                         (select pg_catalog.max(id) from public.cities));
--> statement-breakpoint

-- Ключ поиска: без регистра (кириллица — через pg_c_utf8), ё = е, знаки —
-- пробелы, пробелы схлопнуты. immutable — по нему индекс.
create or replace function public.app_search_norm(p text) returns text
language sql immutable parallel safe
as $$
  select pg_catalog.btrim(pg_catalog.regexp_replace(
           pg_catalog.translate(pg_catalog.lower(p collate "pg_c_utf8"), 'ё', 'е'),
           '[^[:alnum:]]+', ' ', 'g'))
$$;
--> statement-breakpoint
revoke all on function public.app_search_norm(text) from public;
--> statement-breakpoint
-- Индекс по ключу считается при записи товара — под ролью, которая пишет.
grant execute on function public.app_search_norm(text) to app_api, app_system;
--> statement-breakpoint

-- Запрос в латинской раскладке как кириллица: «[jkjlbkmybr» → «холодильник».
-- Только если в запросе нет кириллицы, но есть латинская буква (знаки с
-- кириллических клавиш [ ] ; ' , . ` тоже переводятся: «;tkt;j» — «железо»),
-- и вышло не меньше 2 букв: одна «,» — не «б» на весь каталог; иначе null.
create or replace function public.app_search_layout(p text) returns text
language sql immutable parallel safe
as $$
  select case
    when pg_catalog.lower(p collate "pg_c_utf8") ~ '[a-z]'
         and pg_catalog.lower(p collate "pg_c_utf8") !~ '[а-яё]'
         and pg_catalog.length(public.app_search_norm(pg_catalog.translate(
               pg_catalog.lower(p collate "pg_c_utf8"),
               'qwertyuiop[]asdfghjkl;''zxcvbnm,.`',
               'йцукенгшщзхъфывапролджэячсмитьбюё'))) >= 2
      then public.app_search_norm(pg_catalog.translate(
             pg_catalog.lower(p collate "pg_c_utf8"),
             'qwertyuiop[]asdfghjkl;''zxcvbnm,.`',
             'йцукенгшщзхъфывапролджэячсмитьбюё'))
  end
$$;
--> statement-breakpoint
revoke all on function public.app_search_layout(text) from public;
--> statement-breakpoint

create index products_title_search_trgm
  on public.products using gin (public.app_search_norm(title) public.gin_trgm_ops);
--> statement-breakpoint

-- Товар подходит под строку поиска: подстрока ключа, слова (tsvector), похожее
-- слово (опечатка) — и то же для запроса в чужой раскладке. Обычная sql-функция:
-- планировщик встраивает её, и с постоянным запросом работают индексы.
create or replace function public.app_catalog_text_match(p_title text, p_search tsvector, p_query text)
returns boolean
language sql stable parallel safe
as $$
  select p_query is null
      or (public.app_search_norm(p_query) <> ''
          and public.app_search_norm(p_title) like '%' || public.app_search_norm(p_query) || '%')
      -- В запросе одни знаки («+», ««»): ключ пуст — подстрокой, как до 0069.
      or (public.app_search_norm(p_query) = ''
          and pg_catalog.strpos(pg_catalog.lower(p_title collate "pg_c_utf8"),
                                pg_catalog.lower(p_query collate "pg_c_utf8")) > 0)
      or p_search @@ pg_catalog.plainto_tsquery('russian', p_query)
      or (pg_catalog.length(public.app_search_norm(p_query)) >= 3
          and public.app_search_norm(p_query) operator(public.<%) public.app_search_norm(p_title))
      or (public.app_search_layout(p_query) is not null
          and (public.app_search_norm(p_title) like '%' || public.app_search_layout(p_query) || '%'
               or (pg_catalog.length(public.app_search_layout(p_query)) >= 3
                   and public.app_search_layout(p_query) operator(public.<%) public.app_search_norm(p_title))))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_text_match(text, tsvector, text) from public;
--> statement-breakpoint

-- Порог похожести для <% — из правил; на транзакцию (вызовы идут в ней).
create or replace function public.app_catalog_search_setup() returns void
language sql volatile
as $$
  select pg_catalog.set_config('pg_trgm.word_similarity_threshold',
                               public.app_rule('marketplace.searchFuzzyMin') #>> '{}', true);
  select null::void
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_search_setup() from public;
--> statement-breakpoint

-- Среди условий, которые витрина считает для товара (D-068, как 0053), есть
-- такое, что подходит под выбранные фильтры условий сразу.
create or replace function public.app_catalog_tariff_fits(
  p_product uuid, p_org uuid, p_price bigint, p_zero_down boolean, p_no_guarantor boolean)
returns boolean
language sql stable
as $$
  with special as (
    select t.* from public.tariff_products tp
      join public.tariffs t on t.id = tp.tariff_id and t.is_active
     where tp.product_id = p_product
  ), pool as (
    select s.price_min, s.price_max, s.allow_zero_down, s.down_min_bp, s.guarantors_required
      from special s where s.applies_to = 'selected' and s.markup_mode <> 'fixed'
    union all
    select t.price_min, t.price_max, t.allow_zero_down, t.down_min_bp, t.guarantors_required
      from public.tariffs t
     where not exists (select 1 from special)
       and t.org_id = p_org and t.is_active and t.applies_to <> 'selected' and t.markup_mode <> 'fixed'
  )
  select exists (select 1 from pool
                  where p_price between pool.price_min and pool.price_max
                    and (p_zero_down is not true or pool.allow_zero_down or pool.down_min_bp = 0)
                    and (p_no_guarantor is not true or pool.guarantors_required = 0))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_tariff_fits(uuid, uuid, bigint, boolean, boolean) from public;
--> statement-breakpoint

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
    'paymentRoundKop', t.payment_round, 'equalPayments', t.equal_payments,
    'guarantorsRequired', t.guarantors_required)
$$;
--> statement-breakpoint

drop function if exists public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, text, numeric, uuid, int);
--> statement-breakpoint
drop function if exists public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb);
--> statement-breakpoint
drop function if exists public.app_catalog_filter_values(text, jsonb, text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb);
--> statement-breakpoint
drop function if exists public.app_catalog_shown(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb);
--> statement-breakpoint

-- Товары витрины под фильтры (0060) + «без поручителей», город магазина и
-- поиск с опечатками.
create or replace function public.app_catalog_shown(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb default null,
  p_no_guarantor boolean default null, p_city int default null)
returns table (id uuid, org_id uuid, title text, price bigint, created_at timestamptz,
               stock_status text, store_name text, installments_allowed boolean, category_id int,
               city_id smallint)
language sql stable
as $$
  select x.id, x.org_id, x.title, x.price, x.created_at, x.stock_status, x.name,
         x.installments_allowed, x.category_id, x.city_id from (
    select p.id, p.org_id, p.title, p.price, p.created_at, p.stock_status, o.name,
           p.installment_enabled and coalesce(k.installments_allowed, true)
             and not public.app_goods_forbidden(p.title) as installments_allowed,
           p.category_id, o.city_id
      from public.products p
      join public.orgs o on o.id = p.org_id and o.status = 'active'
      left join public.categories k on k.id = p.category_id
     where p.status = 'active' and p.archived_at is null and p.listing <> 'rejected'
       and p.stock_status <> 'out' and coalesce(k.is_active, true)
       and public.app_catalog_text_match(p.title, p.search, p_query)
       and (p_category is null
            or p.category_id in (select pg_catalog.unnest(public.app_catalog_subtree(p_category))))
       and (p_org is null or p.org_id = p_org)
       and (p_city is null or o.city_id = p_city)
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
     and ((p_zero_down is not true and p_no_guarantor is not true)
          or (x.installments_allowed
              and public.app_catalog_tariff_fits(x.id, x.org_id, x.price, p_zero_down, p_no_guarantor)))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_shown(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int) from public;
--> statement-breakpoint

create or replace function public.client_catalog(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb, p_no_guarantor boolean, p_city int,
  p_sort text, p_after_key numeric, p_after_id uuid, p_limit int) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
-- Запрос с фильтрами — каждый раз своим планом: в общем плане «p_query is
-- null or …» не сворачивается, и индексы поиска не работают.
set plan_cache_mode = force_custom_plan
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
  perform public.app_catalog_search_setup();
  with shown as (
    select s.*,
           case p_sort when 'price_asc' then s.price::numeric
                       when 'price_desc' then -s.price::numeric
                       else -(extract(epoch from s.created_at) * 1000000) end as sort_key
      from public.app_catalog_shown(p_query, p_category, p_org,
                                    p_price_from, p_price_to, p_in_stock, p_zero_down,
                                    p_installment_only, p_attrs, p_no_guarantor, p_city) s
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
revoke all on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int, text, numeric, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int, text, numeric, uuid, int) to app_api;
--> statement-breakpoint

-- Значения одного фильтра раздела с числами (0060) — под всеми фильтрами, кроме своего.
create or replace function public.app_catalog_filter_values(
  p_attribute text, p_selected jsonb,
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb, p_no_guarantor boolean, p_city int) returns jsonb
language sql stable
as $$
  with cnt as (
    select public.app_catalog_key(e ->> 'value') as k,
           pg_catalog.min(pg_catalog.btrim(e ->> 'value')) as label,
           count(distinct s.id) as n
      from public.app_catalog_shown(p_query, p_category, p_org, p_price_from, p_price_to,
                                    p_in_stock, p_zero_down, p_installment_only, p_attrs,
                                    p_no_guarantor, p_city) s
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
revoke all on function public.app_catalog_filter_values(text, jsonb, text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int) from public;
--> statement-breakpoint

-- Счётчики (0060) + города магазинов.
create or replace function public.client_catalog_facets(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean, p_attrs jsonb, p_no_guarantor boolean, p_city int) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
-- Запрос с фильтрами — каждый раз своим планом: в общем плане «p_query is
-- null or …» не сворачивается, и индексы поиска не работают.
set plan_cache_mode = force_custom_plan
as $$
declare
  v_bins int;
  v_prices bigint[];
begin
  perform public.app_catalog_check_client();
  perform public.app_catalog_attrs_check(p_attrs);
  perform public.app_catalog_search_setup();
  v_bins := public.app_rule_int('marketplace.priceBins');
  -- Цены подходящих товаров без фильтра цены — для price и priceBins разом.
  v_prices := array(select s.price from public.app_catalog_shown(
                      p_query, p_category, p_org, null, null, p_in_stock, p_zero_down,
                      p_installment_only, p_attrs, p_no_guarantor, p_city) s);
  return pg_catalog.jsonb_build_object(
    'total', (select count(*) from public.app_catalog_shown(
                p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
                p_installment_only, p_attrs, p_no_guarantor, p_city)),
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
                             p_installment_only, p_attrs, p_no_guarantor, p_city) s
                          group by s.org_id, s.store_name
                         union all
                         select o.id, o.name, 0
                           from public.orgs o
                          where o.id = p_org and o.status = 'active'
                            and not exists (select 1 from public.app_catalog_shown(
                                  p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock,
                                  p_zero_down, p_installment_only, p_attrs, p_no_guarantor, p_city))) y
                        order by y.org_id = p_org desc nulls last, y.n desc, y.store_name, y.org_id limit 50) x),
    -- Города магазинов (без фильтра города); выбранный — всегда, даже с нулём.
    'cities', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                        'id', c.id, 'name', c.name, 'count', coalesce(n.cnt, 0))
                        order by coalesce(n.cnt, 0) desc, c.name, c.id), '[]'::jsonb)
                 from public.cities c
                 left join (select s.city_id, count(*) as cnt
                              from public.app_catalog_shown(
                                p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock,
                                p_zero_down, p_installment_only, p_attrs, p_no_guarantor, null) s
                             where s.city_id is not null
                             group by s.city_id) n on n.city_id = c.id
                where (c.is_active and n.cnt is not null) or c.id = p_city),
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
            p_installment_only, null, p_no_guarantor, p_city) s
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
                        where public.app_catalog_key(a.k) <> public.app_catalog_key(f.attribute)),
                      p_no_guarantor, p_city)
               order by f.ord), '[]'::jsonb)
        from public.app_catalog_filters(p_category) f) end);
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean, jsonb, boolean, int) to app_api;
--> statement-breakpoint

-- =============================================================================
-- Ссылки /p/:товар и /s/:магазин (E3.10, D-126): страницу с превью отдаёт API
-- без входа (контекст system). Видно то же, что в ленте покупателя
-- (client_catalog_product / client_catalog_store, 0055), и только публичные
-- поля: ни телефонов, ни служебного. Нет или скрыт — null (API отвечает 404
-- одинаково).
-- =============================================================================
create or replace function public.public_share_product(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  select pg_catalog.jsonb_build_object(
           'id', p.id, 'title', p.title, 'priceKop', p.price,
           'installmentsAllowed', p.installment_enabled and coalesce(k.installments_allowed, true)
                                    and not public.app_goods_forbidden(p.title),
           -- Первое фото по порядку магазина — для превью в мессенджере.
           'photoFileId', (select pp.file_id
                             from public.product_photos pp
                             join public.files f on f.id = pp.file_id and f.deleted_at is null
                            where pp.product_id = p.id
                            order by pp.sort, pp.file_id limit 1),
           'tariffIds', (select coalesce(pg_catalog.jsonb_agg(tp.tariff_id), '[]'::jsonb)
                           from public.tariff_products tp
                           join public.tariffs t on t.id = tp.tariff_id and t.is_active
                          where tp.product_id = p.id),
           'store', pg_catalog.jsonb_build_object('id', o.id, 'name', o.name),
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
revoke all on function public.public_share_product(uuid) from public;
--> statement-breakpoint
grant execute on function public.public_share_product(uuid) to app_api;
--> statement-breakpoint

create or replace function public.public_share_store(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  select pg_catalog.jsonb_build_object(
           'id', o.id, 'name', o.name, 'description', o.description, 'address', o.address,
           'productsCount', (select count(*) from public.app_catalog_shown(
                               null, null, o.id, null, null, false, false, false)),
           -- Превью магазина — фото его самого нового товара на витрине.
           'photoFileId', (select pp.file_id
                             from public.app_catalog_shown(null, null, o.id, null, null, false, false, false) s
                             join public.product_photos pp on pp.product_id = s.id
                             join public.files f on f.id = pp.file_id and f.deleted_at is null
                            order by s.created_at desc, s.id, pp.sort, pp.file_id limit 1))
    into v
    from public.orgs o
   where o.id = p_id and o.status = 'active' and o.kind = 'store';
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.public_share_store(uuid) from public;
--> statement-breakpoint
grant execute on function public.public_share_store(uuid) to app_api;
