-- =============================================================================
-- Миграция 0070 «store_logo» (14.11.2026, фаза 3 E3.1, D-128; план
-- docs/superpowers/plans/2026-11-14-phase-3-marketplace.md §6):
--
--  1. Логотип магазина — orgs.logo_file_id (колонка была с 0000): квадратная
--     картинка в files (bucket catalog), как фото товаров; ставит владелец в
--     кабинете. Ставить можно только свой файл каталога, не удалённый и
--     картинкой — проверка orgs_logo_guard (политика orgs_business_update
--     колонки не ограничивает).
--  2. app_org_logo — одно место «какой логотип показать покупателю»: файл не
--     удалён. Витрина, товар, лента и страницы /s/, /p/ отдают logoFileId;
--     подписанную ссылку делает API. Нет логотипа — инициалы (как было).
-- =============================================================================

create or replace function public.app_org_logo(p_org uuid) returns uuid
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select o.logo_file_id
    from public.orgs o
    join public.files f on f.id = o.logo_file_id and f.deleted_at is null
   where o.id = p_org
$$;
--> statement-breakpoint
revoke all on function public.app_org_logo(uuid) from public;
--> statement-breakpoint
-- Кабинет показывает свой логотип (GET /v1/org/showcase).
grant execute on function public.app_org_logo(uuid) to app_api;
--> statement-breakpoint

-- Логотип — только свой файл каталога, картинка, не удалённый. Под ролью API
-- вне админки; null (убрать) — можно всегда.
create or replace function public.orgs_logo_guard() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.logo_file_id is null or new.logo_file_id is not distinct from old.logo_file_id then
    return new;
  end if;
  if not exists (select 1 from public.files f
                  where f.id = new.logo_file_id and f.org_id = new.id and f.bucket = 'catalog'
                    and f.deleted_at is null
                    and f.mime in ('image/jpeg', 'image/png', 'image/webp')) then
    raise exception 'orgs: логотип — только своя картинка каталога' using errcode = '42501';
  end if;
  return new;
end
$$;
--> statement-breakpoint
revoke all on function public.orgs_logo_guard() from public;
--> statement-breakpoint
create trigger orgs_logo_guard before update of logo_file_id on public.orgs
  for each row execute function public.orgs_logo_guard();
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
           'storeName', g.store_name, 'storeLogoFileId', public.app_org_logo(g.org_id),
           'stockStatus', g.stock_status,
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
             'logoFileId', public.app_org_logo(o.id),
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

create or replace function public.client_catalog_store(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb;
begin
  perform public.app_catalog_check_client();
  select pg_catalog.jsonb_build_object(
           'id', o.id, 'name', o.name, 'description', o.description, 'logoFileId', public.app_org_logo(o.id),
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
--> statement-breakpoint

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
           'store', pg_catalog.jsonb_build_object('id', o.id, 'name', o.name,
                                            'logoFileId', public.app_org_logo(o.id)),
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
           'logoFileId', public.app_org_logo(o.id),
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
--> statement-breakpoint

create or replace function public.client_favorites() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.app_catalog_check_client();
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', g.id, 'orgId', g.org_id, 'title', g.title, 'priceKop', g.price,
           'storeName', g.store_name, 'storeLogoFileId', public.app_org_logo(g.org_id),
           'stockStatus', g.stock_status,
           'installmentsAllowed', g.installments_allowed,
           'sortKey', '0',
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
         order by fv.created_at desc, g.id), '[]'::jsonb)
    into v_items
    from public.favorites fv
    join public.app_catalog_shown(null, null, null, null, null, null, null, null) g on g.id = fv.product_id
   where fv.user_id = public.app_user();
  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'tariffs', (select coalesce(pg_catalog.jsonb_agg(public.app_catalog_tariff(t) order by t.sort, t.id), '[]'::jsonb)
                  from public.tariffs t
                 where t.is_active and t.markup_mode <> 'fixed'
                   and t.org_id in (select (e ->> 'orgId')::uuid from pg_catalog.jsonb_array_elements(v_items) e)));
end
$$;
--> statement-breakpoint
revoke all on function public.client_favorites() from public;
--> statement-breakpoint
grant execute on function public.client_favorites() to app_api;
