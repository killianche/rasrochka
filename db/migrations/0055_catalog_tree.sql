-- =============================================================================
-- Миграция 0055 «catalog_tree» (12.11.2026, витрина «итог», этап 1 плана
-- docs/superpowers/plans/2026-11-12-vitrina-x.md; D-110):
--
--  1. Разделы витрины — дерево categories (корни и листья) вместо четырёх
--     регулярок MARKETPLACE.sections, которые API передавал в базу (0050,
--     app_catalog_section). categories.match — слова для автоподбора
--     (регулярное выражение PostgreSQL по названию в нижнем регистре), только
--     у листьев. Запрещённые категории HAL-06 (0015) остаются корнями без
--     детей с installments_allowed = false — покупатель их в дереве не видит.
--  2. products.category_auto: true — раздел подбирает база по названию (лист
--     с наименьшим sort, чьи слова подошли; не подошли — null), false —
--     раздел выбрал магазин, смена названия его не трогает. Триггер
--     products_category_auto. Смена раздела больше не возвращает показанный
--     товар на проверку (products_guard).
--  3. app_catalog_shown — фильтр p_category: товар в разделе или любом его
--     потомке (app_catalog_subtree). Возвращает и category_id — для счётчиков.
--  4. client_catalog_facets — categories: число товаров в каждом разделе с
--     учётом потомков (корень — сумма листьев), без фильтра раздела.
--  5. client_catalog_categories — дерево для покупателя.
--  6. client_catalog_product — category {id, name, parentId, parentName}
--     вместо номера раздела.
--  7. app_catalog_section и параметр p_patterns удалены.
--  8. categories_guard: слова match — правильное регулярное выражение (иначе
--     подбор уронил бы запись товаров у всех магазинов), parent_id без циклов.
--  9. Товар в запрещённой категории HAL-06 (installments_allowed = false)
--     магазин из неё не выводит — это отметка площадки (products_guard).
-- =============================================================================

alter table public.products add column category_auto boolean not null default true;
--> statement-breakpoint
-- Раздел, поставленный раньше явно (запрещённые категории и т. п.), — выбор магазина.
update public.products set category_auto = false where category_id is not null;
--> statement-breakpoint
alter table public.categories add column match text;
--> statement-breakpoint

-- Разделы правит площадка (админка, миграции). Неверное выражение в match
-- уронило бы подбор, а с ним — запись любого товара любого магазина; цикл в
-- parent_id — обход дерева. Оба — понятный отказ при записи раздела.
create or replace function public.categories_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_cycle boolean;
begin
  if new.match is not null then
    begin
      perform '' ~ new.match;
    exception when others then
      raise exception 'categories: слова раздела «%» — неверное регулярное выражение: %', new.slug, sqlerrm
        using errcode = '22023';
    end;
  end if;
  if new.parent_id is not null then
    with recursive up(id) as (
      select new.parent_id
      union
      select c.parent_id from public.categories c join up on c.id = up.id
       where c.parent_id is not null
    )
    select exists (select 1 from up where up.id = new.id) into v_cycle;
    if v_cycle then
      raise exception 'categories: раздел «%» не может быть внутри самого себя', new.slug
        using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;
--> statement-breakpoint
revoke all on function public.categories_guard() from public;
--> statement-breakpoint
create trigger categories_guard before insert or update of match, parent_id on public.categories
  for each row execute function public.categories_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- дерево разделов
-- Порядок листьев (sort) — он же порядок автоподбора: первый подошедший лист.
-- Мебель — раньше всех: «Тумба под телевизор» — мебель, а не ТВ. Внутри
-- корня сначала узкие слова, общие — в конце корня.
insert into public.categories (slug, name, icon, sort, parent_id, match) values
  ('phones', 'Смартфоны и гаджеты', 'smartphone', 10, null, null),
  ('tv-audio', 'ТВ и аудио', 'tv', 20, null, null),
  ('computers', 'Ноутбуки и ПК', 'laptop', 30, null, null),
  ('appliances', 'Бытовая техника', 'refrigerator', 40, null, null),
  ('furniture', 'Мебель', 'sofa', 50, null, null),
  ('auto', 'Авто и шины', 'car', 60, null, null),
  ('other', 'Прочее', 'layout-grid', 70, null, null)
on conflict (slug) do update
  set name = excluded.name, icon = excluded.icon, sort = excluded.sort,
      parent_id = null, match = null, is_active = true, installments_allowed = true;
--> statement-breakpoint
insert into public.categories (slug, name, icon, sort, parent_id, match)
select v.slug, v.name, v.icon, v.sort, p.id, v.match
  from (values
    -- Мебель
    ('furniture', 'sofas', 'Диваны и кресла', 'sofa', 110,
       'диван|(^|[^а-яё])кресл'),
    ('furniture', 'beds', 'Кровати и матрасы', 'bed-double', 111,
       'кроват|матрас|спальн'),
    ('furniture', 'wardrobes', 'Шкафы и комоды', 'archive', 112,
       'шкаф|комод|тумб|ков[её]р|мебел'),
    ('furniture', 'tables', 'Столы и стулья', 'armchair', 113,
       '(^|[^а-яё])стул|(^|[^а-яё])стол|обеденн'),
    ('furniture', 'kitchens', 'Кухни', 'chef-hat', 114,
       'кухн|кухонн[а-яё]* гарнитур'),
    -- Смартфоны и гаджеты
    ('phones', 'smartphones', 'Смартфоны', 'smartphone', 120,
       'смартфон|телефон|iphone|galaxy [asmz]|redmi (note|[a-z]?[0-9])|poco [a-z]?[0-9]|honor (x?[0-9]|magic)|realme'),
    ('phones', 'tablets', 'Планшеты', 'tablet', 121,
       'планшет|ipad|galaxy tab'),
    ('phones', 'headphones', 'Наушники', 'headphones', 122,
       'наушник|airpods|buds'),
    ('phones', 'watches', 'Умные часы', 'watch', 123,
       '(^|[^а-яё])часы|watch|фитнес-браслет'),
    -- ТВ и аудио
    ('tv-audio', 'tvs', 'Телевизоры', 'tv', 130,
       'телевиз|(^|[^a-z])tv([^a-z]|$)'),
    ('tv-audio', 'audio', 'Колонки и аудио', 'speaker', 131,
       'колонк|саундбар|акустик|музыкальн[а-яё]* центр'),
    ('tv-audio', 'consoles', 'Приставки', 'gamepad-2', 132,
       'playstation|xbox|nintendo|приставк|hdmi'),
    -- Ноутбуки и ПК
    ('computers', 'laptops', 'Ноутбуки', 'laptop', 140,
       'ноутбук|macbook'),
    ('computers', 'desktops', 'Компьютеры и моноблоки', 'pc-case', 141,
       'моноблок|компьютер|системн[а-яё]* блок|imac'),
    ('computers', 'monitors', 'Мониторы', 'monitor', 142,
       'монитор'),
    -- Бытовая техника
    ('appliances', 'fridges', 'Холодильники', 'refrigerator', 150,
       'холодильн|морозильн'),
    ('appliances', 'washers', 'Стиральные машины', 'washing-machine', 151,
       'стиральн|сушильн'),
    ('appliances', 'conditioners', 'Кондиционеры', 'air-vent', 152,
       'сплит|кондиционер'),
    ('appliances', 'stoves', 'Плиты и духовки', 'cooking-pot', 153,
       'плит[аыу]|духов|варочн'),
    ('appliances', 'water-heaters', 'Водонагреватели', 'heater', 154,
       'водонагрев|бойлер'),
    ('appliances', 'vacuums', 'Пылесосы', 'fan', 155,
       'пылесос'),
    ('appliances', 'small-appliances', 'Мелкая техника', 'microwave', 156,
       'микроволн|блендер|чайник|утюг|швейн|посуд|мультиварк|кофемашин|фотоаппарат'),
    -- Авто и шины
    ('auto', 'tires', 'Шины и диски', 'disc-3', 160,
       '(^|[^а-яё])шин[аыу]?([^а-яё]|$)|покрышк|автошин|литые диск|колёсн[а-яё]* диск|колесн[а-яё]* диск'),
    ('auto', 'auto-goods', 'Автотовары', 'car', 161,
       'автомобил|авто(магнитол|кресл|регистратор|компрессор)|видеорегистратор|аккумулятор')
  ) as v(parent, slug, name, icon, sort, match)
  join public.categories p on p.slug = v.parent
on conflict (slug) do update
  set name = excluded.name, icon = excluded.icon, sort = excluded.sort,
      parent_id = excluded.parent_id, match = excluded.match,
      is_active = true, installments_allowed = true;
--> statement-breakpoint

-- Лист для товара по названию: первый по sort, чьи слова подошли; нет — null.
-- Только раздел дерева покупателя: работает, разрешён, родитель — тоже.
create or replace function public.app_catalog_pick(p_title text) returns int
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select c.id from public.categories c
   where c.match is not null and c.is_active and c.installments_allowed
     and (c.parent_id is null
          or exists (select 1 from public.categories p
                      where p.id = c.parent_id and p.is_active and p.installments_allowed))
     and not exists (select 1 from public.categories k where k.parent_id = c.id)
     and pg_catalog.lower(p_title collate "pg_c_utf8") ~ c.match
   order by c.sort, c.id
   limit 1
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_pick(text) from public;
--> statement-breakpoint

-- Догрузка: товары без раздела — автоподбор (до триггера: он счёл бы это выбором).
update public.products set category_id = public.app_catalog_pick(title) where category_id is null;
--> statement-breakpoint

-- Раздел товара: явный выбор магазина (category_id поменяли, category_auto не
-- трогали, или category_auto = false) держится; «подобрать сам» (category_id
-- пуст или category_auto) — лист по словам названия, заново при смене названия.
-- security definer: подбор видит все разделы при любой роли (импорт, кабинет).
create or replace function public.products_category_auto() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.category_auto := new.category_id is null;
  elsif new.category_id is distinct from old.category_id
        and new.category_auto is not distinct from old.category_auto then
    new.category_auto := new.category_id is null;
  end if;
  if new.category_id is null then
    new.category_auto := true;
  end if;
  if new.category_auto and (tg_op = 'INSERT' or new.category_id is null
                            or new.title is distinct from old.title or not old.category_auto) then
    new.category_id := public.app_catalog_pick(new.title);
  end if;
  return new;
end
$$;
--> statement-breakpoint
revoke all on function public.products_category_auto() from public;
--> statement-breakpoint
-- Имя раньше products_guard по алфавиту: проверка видит уже итоговый раздел.
create trigger products_category_auto before insert or update of title, category_id, category_auto
  on public.products for each row execute function public.products_category_auto();
--> statement-breakpoint

-- Раздел — не то, что покупатель читает в карточке как слова магазина: его
-- смена не возвращает показанный товар на проверку (0053 — возвращала).
-- Но запрещённая категория HAL-06 — отметка площадки: магазин из неё товар
-- не выводит (иначе запрет рассрочки пропал бы без проверки), D-110.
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
  if new.category_id is distinct from old.category_id
     and exists (select 1 from public.categories k
                  where k.id = old.category_id and not k.installments_allowed) then
    raise exception 'products: запрещённую категорию товара меняет только площадка' using errcode = '42501';
  end if;
  if new.listing_note is distinct from old.listing_note
     or (new.listing is distinct from old.listing and new.listing not in ('off', 'pending')) then
    raise exception 'products: показ на витрине меняет только проверка площадки' using errcode = '42501';
  end if;
  if old.listing = 'listed' and new.listing = 'listed'
     and (new.title is distinct from old.title or new.description is distinct from old.description
          or new.attributes is distinct from old.attributes) then
    new.listing := 'pending';
  end if;
  return new;
end
$$;
--> statement-breakpoint

-- Раздел и все его потомки (id), как массив.
create or replace function public.app_catalog_subtree(p_category int) returns int[]
language sql stable
as $$
  with recursive t(id) as (
    select c.id from public.categories c where c.id = p_category
    union
    select c.id from public.categories c join t on c.parent_id = t.id
  )
  select coalesce(pg_catalog.array_agg(t.id), array[]::int[]) from t
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_subtree(int) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- витрина
drop function if exists public.client_catalog(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int);
--> statement-breakpoint
drop function if exists public.client_catalog_facets(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean);
--> statement-breakpoint
drop function if exists public.client_catalog_product(uuid, text[]);
--> statement-breakpoint
drop function if exists public.client_catalog_store(uuid);
--> statement-breakpoint
drop function if exists public.app_catalog_shown(text, text[], int, uuid, bigint, bigint, boolean, boolean, boolean);
--> statement-breakpoint
drop function if exists public.app_catalog_section(text, text[]);
--> statement-breakpoint

-- Товары витрины под фильтры (0053), раздел — с потомками.
create or replace function public.app_catalog_shown(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean)
returns table (id uuid, org_id uuid, title text, price bigint, created_at timestamptz,
               stock_status text, store_name text, installments_allowed boolean, category_id int)
language sql stable
as $$
  select x.* from (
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
  ) x
   where (p_installment_only is not true or x.installments_allowed)
     and (p_zero_down is not true
          or (x.installments_allowed and public.app_catalog_zero_down(x.id, x.org_id, x.price)))
$$;
--> statement-breakpoint
revoke all on function public.app_catalog_shown(text, int, uuid, bigint, bigint, boolean, boolean, boolean) from public;
--> statement-breakpoint

create or replace function public.client_catalog(
  p_query text, p_category int, p_org uuid,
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
      from public.app_catalog_shown(p_query, p_category, p_org,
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
revoke all on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.client_catalog(text, int, uuid, bigint, bigint, boolean, boolean, boolean, text, numeric, uuid, int) to app_api;
--> statement-breakpoint

-- Счётчики (0053). Разделы — без фильтра раздела, число с учётом потомков:
-- товар листа считается и в листе, и в его корне. Только разделы дерева
-- покупателя и только с товарами. На витрине магазина (p_org) дерева нет —
-- разделы не считаем.
create or replace function public.client_catalog_facets(
  p_query text, p_category int, p_org uuid,
  p_price_from bigint, p_price_to bigint, p_in_stock boolean, p_zero_down boolean,
  p_installment_only boolean) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_catalog_check_client();
  return pg_catalog.jsonb_build_object(
    'total', (select count(*) from public.app_catalog_shown(
                p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock, p_zero_down,
                p_installment_only)),
    'price', (select pg_catalog.jsonb_build_object('minKop', min(s.price), 'maxKop', max(s.price))
                from public.app_catalog_shown(
                  p_query, p_category, p_org, null, null, p_in_stock, p_zero_down,
                  p_installment_only) s),
    -- Выбранный магазин — всегда в списке, даже с нулём под другими фильтрами:
    -- иначе его не снять.
    'stores', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                        'id', x.org_id, 'name', x.store_name, 'count', x.n) order by x.n desc, x.store_name, x.org_id), '[]'::jsonb)
                 from (select y.org_id, y.store_name, y.n from (
                         select s.org_id, s.store_name, count(*) as n
                           from public.app_catalog_shown(
                             p_query, p_category, null, p_price_from, p_price_to, p_in_stock, p_zero_down,
                             p_installment_only) s
                          group by s.org_id, s.store_name
                         union all
                         select o.id, o.name, 0
                           from public.orgs o
                          where o.id = p_org and o.status = 'active'
                            and not exists (select 1 from public.app_catalog_shown(
                                  p_query, p_category, p_org, p_price_from, p_price_to, p_in_stock,
                                  p_zero_down, p_installment_only))) y
                        order by y.org_id = p_org desc nulls last, y.n desc, y.store_name, y.org_id limit 50) x),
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
               group by up.id) x) end);
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_facets(text, int, uuid, bigint, bigint, boolean, boolean, boolean) to app_api;
--> statement-breakpoint

-- Дерево разделов для покупателя: только работающие и разрешённые для
-- рассрочки (запрещённые HAL-06 — нет); лист, чей корень скрыт, — тоже нет.
create or replace function public.client_catalog_categories() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_catalog_check_client();
  return (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                    'id', c.id, 'parentId', c.parent_id, 'name', c.name, 'icon', c.icon, 'sort', c.sort)
                    order by c.sort, c.id), '[]'::jsonb)
            from public.categories c
            left join public.categories p on p.id = c.parent_id
           where c.is_active and c.installments_allowed
             and (c.parent_id is null or (p.is_active and p.installments_allowed)));
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_categories() from public;
--> statement-breakpoint
grant execute on function public.client_catalog_categories() to app_api;
--> statement-breakpoint

create or replace function public.client_catalog_product(p_id uuid) returns jsonb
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
           -- Раздел — только из дерева покупателя (запрещённые HAL-06 — null).
           'category', case when k.id is not null and k.installments_allowed then
                         pg_catalog.jsonb_build_object('id', k.id, 'name', k.name,
                                                       'parentId', kp.id, 'parentName', kp.name) end,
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
                                 null, null, o.id, null, null, false, false, false))),
           'tariffs', (select coalesce(pg_catalog.jsonb_agg(public.app_catalog_tariff(t) order by t.sort, t.id), '[]'::jsonb)
                         from public.tariffs t
                        where t.org_id = p.org_id and t.is_active and t.markup_mode <> 'fixed'))
    into v
    from public.products p
    join public.orgs o on o.id = p.org_id and o.status = 'active'
    left join public.categories k on k.id = p.category_id
    left join public.categories kp on kp.id = k.parent_id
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
--> statement-breakpoint

-- Витрина магазина (0053) — та же, только без p_patterns.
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
                               null, null, o.id, null, null, false, false, false)))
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
