-- =============================================================================
-- Миграция 0072 «marketplace_flag» (14.11.2026, фаза 3 E3.11, D-130; план
-- docs/superpowers/plans/2026-11-14-phase-3-marketplace.md §8):
--
--  1. Флаг витрины на магазин — orgs.is_listed (колонка с 0000, менять может
--     только админка — orgs_verification_guard): «Товары магазина на витрине».
--     По умолчанию включён (как и было на деле: витрина is_listed не ждала,
--     docs/07 §8); выключен — товары, витрина магазина, заявки и /p/, /s/ —
--     как будто магазина на витрине нет. Кабинет и договоры работают.
--  2. admin_org_showcase — включить или выключить (showcase.moderate, второй
--     шаг, не свой магазин), в audit_log.
--  Флаг окружения — MARKETPLACE_ENABLED в API (без базы).
-- =============================================================================

alter table public.orgs alter column is_listed set default true;
--> statement-breakpoint
update public.orgs set is_listed = true where not is_listed;
--> statement-breakpoint

create or replace function public.admin_org_showcase(
  p_org uuid, p_listed boolean, p_ip inet, p_session uuid) returns boolean
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid;
  v_old boolean;
begin
  if p_listed is null then
    raise exception 'admin_org_showcase: неверное значение' using errcode = '22023';
  end if;
  select o.is_listed into v_old from public.orgs o where o.id = p_org for update;
  if not found then
    raise exception 'admin_org_showcase: магазина нет' using errcode = 'P0002';
  end if;
  v_user := public.app_moderation_check(p_session, p_org);
  if v_old = p_listed then
    return p_listed;
  end if;
  update public.orgs set is_listed = p_listed where id = p_org;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null,
          case when p_listed then 'org.showcase_on' else 'org.showcase_off' end,
          'org', p_org, p_ip, pg_catalog.jsonb_build_object('from', v_old, 'to', p_listed));
  return p_listed;
end
$$;
--> statement-breakpoint
revoke all on function public.admin_org_showcase(uuid, boolean, inet, uuid) from public;
--> statement-breakpoint
grant execute on function public.admin_org_showcase(uuid, boolean, inet, uuid) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- показ: + o.is_listed
-- Как 0071, 0070, 0068 — магазин с выключенной витриной покупателю не виден.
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
      join public.orgs o on o.id = p.org_id and o.status = 'active' and o.is_listed
      left join public.categories k on k.id = p.category_id
     where p.status = 'active' and p.archived_at is null and public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted)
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
    join public.orgs o on o.id = p.org_id and o.status = 'active' and o.is_listed
    left join public.categories k on k.id = p.category_id
    left join public.categories kp on kp.id = k.parent_id
   where p.id = p_id
     and p.status = 'active' and p.archived_at is null and public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted)
     and p.stock_status <> 'out' and coalesce(k.is_active, true);
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_product(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_product(uuid) to app_api;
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
    join public.orgs o on o.id = p.org_id and o.status = 'active' and o.is_listed
    left join public.categories k on k.id = p.category_id
   where p.id = p_id
     and p.status = 'active' and p.archived_at is null and public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted)
     and p.stock_status <> 'out' and coalesce(k.is_active, true);
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.public_share_product(uuid) from public;
--> statement-breakpoint
grant execute on function public.public_share_product(uuid) to app_api;
--> statement-breakpoint

create or replace function public.client_product_request_create(
  p_product uuid, p_key uuid, p_phone text, p_term int, p_down_kind text, p_down_kop bigint,
  p_comment text, p_terms int[])
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_comment text := nullif(pg_catalog.btrim(coalesce(p_comment, '')), '');
  p public.products;
  r public.product_requests;
begin
  perform public.app_catalog_check_client();
  if p_key is null or p_product is null then
    raise exception 'product_requests: нужен ключ повтора и товар' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('product_requests:' || v_user::text, 0));
  select * into r from public.product_requests where idempotency_key = p_key;
  if r.id is not null then
    if r.user_id is distinct from v_user or r.product_id is distinct from p_product
       or r.phone is distinct from p_phone or r.term_months is distinct from p_term
       or r.down_kind is distinct from p_down_kind or r.down_kop is distinct from p_down_kop
       or r.comment is distinct from v_comment then
      raise exception 'product_requests: ключ повтора другой заявки' using errcode = 'RSQ03';
    end if;
    return public.app_product_request_buyer_json(r) || pg_catalog.jsonb_build_object('replay', true);
  end if;
  select x.* into p
    from public.products x
    join public.orgs o on o.id = x.org_id and o.status = 'active' and o.kind = 'store' and o.is_listed
    left join public.categories k on k.id = x.category_id
   where x.id = p_product
     and x.status = 'active' and x.archived_at is null and public.app_listing_shown(x.listing, x.listing_note, o.showcase_trusted)
     and x.stock_status <> 'out' and coalesce(k.is_active, true)
     and x.installment_enabled and coalesce(k.installments_allowed, true)
     and not public.app_goods_forbidden(x.title);
  if p.id is null then
    raise exception 'product_requests: товара нет на витрине' using errcode = 'RS404';
  end if;
  if p_phone is null or p_phone !~ '^\+79[0-9]{9}$'
     or p_down_kind is null or not (public.app_rule('productRequests.downKinds') ? p_down_kind)
     or (p_term is not null and (p_term < 1 or p_term > 120))
     or (v_comment is not null
         and pg_catalog.char_length(v_comment) > public.app_rule_int('productRequests.commentMax')) then
    raise exception 'product_requests: данные не по правилам' using errcode = '22023';
  end if;
  if (coalesce(pg_catalog.cardinality(p_terms), 0) = 0 and p_term is not null)
     or (coalesce(pg_catalog.cardinality(p_terms), 0) > 0 and (p_term is null or not (p_term = any (p_terms)))) then
    raise exception 'product_requests: такого срока у магазина нет' using errcode = 'RSQ04';
  end if;
  if (p_down_kind = 'none' and p_down_kop is not null)
     or (p_down_kop is not null and (p_down_kop <= 0 or p_down_kop >= p.price)) then
    raise exception 'product_requests: взнос не меньше цены' using errcode = 'RSQ06';
  end if;
  if exists (select 1 from public.product_requests x
              where x.user_id = v_user and x.product_id = p.id and x.cancelled_at is null
                and not public.app_product_request_archived(x)) then
    raise exception 'product_requests: заявка на товар уже у магазина' using errcode = 'RSQ01';
  end if;
  perform public.app_product_request_limits(v_user, p.org_id);
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  insert into public.product_requests (org_id, product_id, user_id, person_id, product_title, price_kop,
                                       phone, term_months, down_kind, down_kop, comment, idempotency_key)
  values (p.org_id, p.id, v_user, public.app_person(), p.title, p.price,
          p_phone, p_term, p_down_kind, p_down_kop, v_comment, p_key)
  returning * into r;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
  return public.app_product_request_buyer_json(r) || pg_catalog.jsonb_build_object('replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.client_product_request_create(uuid, uuid, text, int, text, bigint, text, int[]) from public;
--> statement-breakpoint
grant execute on function public.client_product_request_create(uuid, uuid, text, int, text, bigint, text, int[]) to app_api;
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
   where o.id = p_id and o.status = 'active' and o.kind = 'store' and o.is_listed;
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.client_catalog_store(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_catalog_store(uuid) to app_api;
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
   where o.id = p_id and o.status = 'active' and o.kind = 'store' and o.is_listed;
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.public_share_store(uuid) from public;
--> statement-breakpoint
grant execute on function public.public_share_store(uuid) to app_api;
--> statement-breakpoint

create or replace function public.client_store_request_create(
  p_org uuid, p_key uuid, p_phone text, p_term int, p_down_kind text, p_down_kop bigint, p_comment text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_comment text := nullif(pg_catalog.btrim(coalesce(p_comment, '')), '');
  r public.product_requests;
begin
  perform public.app_catalog_check_client();
  if p_key is null or p_org is null then
    raise exception 'product_requests: нужен ключ повтора и магазин' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('product_requests:' || v_user::text, 0));
  select * into r from public.product_requests where idempotency_key = p_key;
  if r.id is not null then
    if r.user_id is distinct from v_user or r.product_id is not null or r.org_id is distinct from p_org
       or r.phone is distinct from p_phone or r.term_months is distinct from p_term
       or r.down_kind is distinct from p_down_kind or r.down_kop is distinct from p_down_kop
       or r.comment is distinct from v_comment then
      raise exception 'product_requests: ключ повтора другой заявки' using errcode = 'RSQ03';
    end if;
    return public.app_product_request_buyer_json(r) || pg_catalog.jsonb_build_object('replay', true);
  end if;
  if not exists (select 1 from public.orgs o
                  where o.id = p_org and o.status = 'active' and o.kind = 'store' and o.is_listed) then
    raise exception 'product_requests: магазина нет на витрине' using errcode = 'RS404';
  end if;
  if p_phone is null or p_phone !~ '^\+79[0-9]{9}$'
     or p_down_kind is null or not (public.app_rule('productRequests.downKinds') ? p_down_kind)
     or (v_comment is not null
         and pg_catalog.char_length(v_comment) > public.app_rule_int('productRequests.commentMax')) then
    raise exception 'product_requests: данные не по правилам' using errcode = '22023';
  end if;
  if p_term is not null then
    raise exception 'product_requests: срок с витрины обсуждают' using errcode = 'RSQ04';
  end if;
  if (p_down_kind = 'none' and p_down_kop is not null) or (p_down_kop is not null and p_down_kop <= 0) then
    raise exception 'product_requests: взнос не по правилам' using errcode = 'RSQ06';
  end if;
  if exists (select 1 from public.product_requests x
              where x.user_id = v_user and x.org_id = p_org and x.product_id is null
                and x.cancelled_at is null and not public.app_product_request_archived(x)) then
    raise exception 'product_requests: заявка с витрины уже у магазина' using errcode = 'RSQ01';
  end if;
  perform public.app_product_request_limits(v_user, p_org);
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  insert into public.product_requests (org_id, product_id, user_id, person_id, product_title, price_kop,
                                       phone, term_months, down_kind, down_kop, comment, idempotency_key)
  values (p_org, null, v_user, public.app_person(), null, null,
          p_phone, null, p_down_kind, p_down_kop, v_comment, p_key)
  returning * into r;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
  return public.app_product_request_buyer_json(r) || pg_catalog.jsonb_build_object('replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.client_store_request_create(uuid, uuid, text, int, text, bigint, text) from public;
--> statement-breakpoint
grant execute on function public.client_store_request_create(uuid, uuid, text, int, text, bigint, text) to app_api;
