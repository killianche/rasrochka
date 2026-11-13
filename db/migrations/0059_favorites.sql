-- =============================================================================
-- Миграция 0059 «favorites»: избранное покупателя (витрина, D-113; сердечко в
-- макетах cat-x-home и cat-x-product).
--
--   * Таблица favorites — с 0000 (вход, товар, когда); RLS — только свой вход.
--     Пишут и читают только функции ниже (security definer, явные поля).
--   * Сердечко ставится на товар, который виден на витрине (app_catalog_shown);
--     снять можно всегда. Повтор — тот же ответ (по состоянию).
--   * Больше marketplace.favoritesMax не сохранить (RSF01); замок на вход —
--     два сердечка разом не проскочат предел.
--   * Список — товары, которые сейчас на витрине, новые сверху, в формате
--     ленты client_catalog (те же фото, условия для «от X ₽/мес»). Товар ушёл
--     с витрины — в списке не виден, сердечко остаётся до возвращения.
--   * Удаление аккаунта стирает избранное (0036, 0039).
-- =============================================================================

create or replace function public.client_favorite_set(p_product uuid, p_favorite boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
begin
  perform public.app_catalog_check_client();
  if p_product is null or p_favorite is null then
    raise exception 'favorites: неверный запрос' using errcode = '22023';
  end if;
  if p_favorite then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('favorites:' || v_user::text, 0));
    if not exists (select 1 from public.favorites f
                    where f.user_id = v_user and f.product_id = p_product) then
      if not exists (select 1 from public.app_catalog_shown(null, null, null, null, null, null, null, null) s
                      where s.id = p_product) then
        raise exception 'favorites: товара нет на витрине' using errcode = 'RS404';
      end if;
      if (select count(*) from public.favorites f where f.user_id = v_user)
         >= public.app_rule_int('marketplace.favoritesMax') then
        raise exception 'favorites: избранное заполнено' using errcode = 'RSF01';
      end if;
      insert into public.favorites (user_id, product_id) values (v_user, p_product);
    end if;
  else
    delete from public.favorites f where f.user_id = v_user and f.product_id = p_product;
  end if;
  return pg_catalog.jsonb_build_object('productId', p_product, 'favorite', p_favorite);
end
$$;
--> statement-breakpoint
revoke all on function public.client_favorite_set(uuid, boolean) from public;
--> statement-breakpoint
grant execute on function public.client_favorite_set(uuid, boolean) to app_api;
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
           'storeName', g.store_name, 'stockStatus', g.stock_status,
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
