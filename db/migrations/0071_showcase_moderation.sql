-- =============================================================================
-- Миграция 0071 «showcase_moderation» (14.11.2026, фаза 3 E3.3, D-061, D-129;
-- план docs/superpowers/plans/2026-11-14-phase-3-marketplace.md §7):
--
--  1. Товар: products.listing — pending (на проверке), listed (одобрен),
--     rejected (отклонён, причина — listing_note, её видит магазин). Новый
--     товар — сразу pending (было 'off', его показ ничего не значил; старые
--     'off' → 'pending'). Правка названия, описания, характеристик (было) и
--     новое фото (products_photo_recheck) у одобренного или отклонённого —
--     снова pending; у отклонённого причина остаётся до решения.
--     Магазин сам listing и listing_note не меняет (products_guard).
--  2. Показ — одно место app_listing_shown: одобренный — всегда; на проверке —
--     только у проверенного магазина (orgs.showcase_trusted: столько
--     одобренных товаров, сколько moderation.trustedAfter, docs/07 §3) и не
--     после отказа; отклонённый — никогда. Заменяет «listing <> 'rejected'» в
--     app_catalog_shown, client_catalog_product, public_share_product,
--     client_product_request_create. Работающие магазины до этой миграции
--     уже показывали все товары — им showcase_trusted = true.
--  3. Логотип: магазин загружает в orgs.logo_pending_file_id, покупатель
--     видит orgs.logo_file_id — его ставит только площадка решением. Отказ —
--     orgs.logo_note (видит владелец), файл помечается удалённым.
--  4. Решения — admin_product_moderate / admin_logo_moderate: роль платформы
--     с правом showcase.moderate, второй шаг входа, не по своему магазину;
--     каждое — в audit_log. Очередь — admin_moderation_queue.
-- =============================================================================

alter table public.orgs
  add column showcase_trusted     boolean not null default false,
  add column logo_pending_file_id uuid references public.files(id),
  add column logo_note            text,
  add constraint orgs_logo_note_check check (logo_note is null or char_length(logo_note) <= 500);
--> statement-breakpoint
update public.orgs set showcase_trusted = true where status = 'active';
--> statement-breakpoint
alter table public.products alter column listing set default 'pending';
--> statement-breakpoint
update public.products set listing = 'pending' where listing = 'off';
--> statement-breakpoint
-- Очередь проверки: на проверке, старые сверху.
create index products_moderation_queue on public.products (updated_at, id)
  where listing = 'pending' and archived_at is null;
--> statement-breakpoint

-- ---------------------------------------------------------------- показ
create or replace function public.app_listing_shown(p_listing text, p_note text, p_trusted boolean)
returns boolean
language sql immutable
as $$
  select p_listing = 'listed'
      or (p_listing = 'pending' and coalesce(p_trusted, false) and p_note is null)
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- логотип
-- Логотип и логотип на проверке — только своя картинка каталога (0070 — только
-- logo_file_id).
create or replace function public.orgs_logo_guard() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_file uuid;
begin
  foreach v_file in array array[new.logo_file_id, new.logo_pending_file_id] loop
    continue when v_file is null
      or v_file is not distinct from old.logo_file_id
      or v_file is not distinct from old.logo_pending_file_id;
    if not exists (select 1 from public.files f
                    where f.id = v_file and f.org_id = new.id and f.bucket = 'catalog'
                      and f.deleted_at is null
                      and f.mime in ('image/jpeg', 'image/png', 'image/webp')) then
      raise exception 'orgs: логотип — только своя картинка каталога' using errcode = '42501';
    end if;
  end loop;
  return new;
end
$$;
--> statement-breakpoint
drop trigger orgs_logo_guard on public.orgs;
--> statement-breakpoint
create trigger orgs_logo_guard before update of logo_file_id, logo_pending_file_id on public.orgs
  for each row execute function public.orgs_logo_guard();
--> statement-breakpoint
-- Под ролью API вне админки: показанный логотип магазин может только убрать,
-- новый кладёт на проверку; доверие и причину отказа ставит площадка. Новый
-- логотип на проверку снимает прошлую причину отказа.
create or replace function public.orgs_showcase_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user <> 'app_api' or public.app_surface() = 'admin' then
    return new;
  end if;
  if new.showcase_trusted is distinct from old.showcase_trusted
     or new.logo_note is distinct from old.logo_note
     or (new.logo_file_id is distinct from old.logo_file_id and new.logo_file_id is not null) then
    raise exception 'orgs: витрину магазина проверяет площадка' using errcode = '42501';
  end if;
  if new.logo_pending_file_id is distinct from old.logo_pending_file_id
     and new.logo_pending_file_id is not null then
    new.logo_note := null;
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger orgs_showcase_guard
  before update of showcase_trusted, logo_note, logo_file_id, logo_pending_file_id on public.orgs
  for each row execute function public.orgs_showcase_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- товар
-- Как 0055, но магазин показ не меняет совсем: новый — на проверку, правка
-- одобренного или отклонённого — снова на проверку.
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
    new.listing := 'pending';
    return new;
  end if;
  new.created_by := old.created_by;
  new.source := old.source;
  if new.category_id is distinct from old.category_id
     and exists (select 1 from public.categories k
                  where k.id = old.category_id and not k.installments_allowed) then
    raise exception 'products: запрещённую категорию товара меняет только площадка' using errcode = '42501';
  end if;
  if new.listing_note is distinct from old.listing_note or new.listing is distinct from old.listing then
    raise exception 'products: показ на витрине меняет только проверка площадки' using errcode = '42501';
  end if;
  if old.listing in ('listed', 'rejected')
     and (new.title is distinct from old.title or new.description is distinct from old.description
          or new.attributes is distinct from old.attributes) then
    new.listing := 'pending';
  end if;
  return new;
end
$$;
--> statement-breakpoint
-- Новое фото у одобренного или отклонённого товара — снова на проверку (на
-- фото может оказаться лицо человека, D-049).
create or replace function public.products_photo_recheck() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.products set listing = 'pending'
   where id = new.product_id and listing in ('listed', 'rejected');
  return new;
end
$$;
--> statement-breakpoint
revoke all on function public.products_photo_recheck() from public;
--> statement-breakpoint
create trigger products_photo_recheck after insert on public.product_photos
  for each row execute function public.products_photo_recheck();
--> statement-breakpoint

-- ---------------------------------------------------------------- решения площадки
-- Кто решает: админка, роль с showcase.moderate, второй шаг входа, не свой магазин.
create or replace function public.app_moderation_check(p_session uuid, p_org uuid) returns uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
begin
  if public.app_surface() is distinct from 'admin' or v_user is null then
    raise exception 'moderation: витрину проверяет админка платформы' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users u
                  where u.id = v_user and u.status = 'active'
                    and public.app_platform_role_can(u.platform_role, 'showcase.moderate')) then
    raise exception 'moderation: решать могут superadmin и moderator' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sessions s
                  where s.id = p_session and s.user_id = v_user and s.revoked_at is null
                    and s.totp_verified_at > now() - pg_catalog.make_interval(hours => public.app_rule_int('adminStep.ttlHours'))) then
    raise exception 'moderation: нужен второй шаг входа' using errcode = '42501';
  end if;
  if exists (select 1 from public.org_members m
              where m.org_id = p_org and m.user_id = v_user and m.status = 'active') then
    raise exception 'moderation: по своему магазину решает другой администратор' using errcode = '42501';
  end if;
  return v_user;
end
$$;
--> statement-breakpoint
revoke all on function public.app_moderation_check(uuid, uuid) from public;
--> statement-breakpoint

-- Причина отказа: обязательна, до review.reasonMax, без скрытых символов.
create or replace function public.app_moderation_reason(p_decision text, p_reason text) returns text
language plpgsql immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'moderation: неверное решение' using errcode = '22023';
  end if;
  if p_decision = 'reject' and v_reason is null then
    raise exception 'moderation: нужна причина' using errcode = '22023';
  end if;
  if p_decision = 'approve' then
    return null;
  end if;
  if char_length(v_reason) > public.app_rule_int('review.reasonMax')
     or v_reason ~ '[\u0001-\u001F\u007F-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]' then
    raise exception 'moderation: причина длиннее правила или со скрытыми символами' using errcode = '22023';
  end if;
  return v_reason;
end
$$;
--> statement-breakpoint
revoke all on function public.app_moderation_reason(text, text) from public;
--> statement-breakpoint

create or replace function public.admin_product_moderate(
  p_id uuid, p_decision text, p_reason text, p_ip inet, p_session uuid) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid;
  v_reason text;
  v_old text;
  v_new text;
  v_org uuid;
  v_title text;
  v_trusted boolean;
begin
  select p.org_id into v_org from public.products p where p.id = p_id;
  if not found then
    raise exception 'moderation: товара нет' using errcode = 'P0002';
  end if;
  v_user := public.app_moderation_check(p_session, v_org);
  v_reason := public.app_moderation_reason(p_decision, p_reason);
  select p.listing, p.title into v_old, v_title from public.products p where p.id = p_id for update;
  if not ((public.app_rule('moderation.next') -> p_decision -> 'from') ? v_old) then
    raise exception 'moderation: из % решение % невозможно', v_old, p_decision using errcode = 'RS409';
  end if;
  v_new := public.app_rule('moderation.next') -> p_decision ->> 'to';
  update public.products set listing = v_new, listing_note = v_reason where id = p_id;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null,
          case p_decision when 'approve' then 'product.approve' else 'product.reject' end,
          'product', p_id, p_ip,
          pg_catalog.jsonb_build_object('from', v_old, 'to', v_new, 'title', v_title,
                                        'orgId', v_org, 'reason', v_reason));
  -- Первые trustedAfter товаров одобрены — дальше новые видны сразу (docs/07 §3).
  if p_decision = 'approve' then
    select o.showcase_trusted into v_trusted from public.orgs o where o.id = v_org for update;
    if not v_trusted
       and (select count(*) from public.products p
             where p.org_id = v_org and p.listing = 'listed')
           >= public.app_rule_int('moderation.trustedAfter') then
      update public.orgs set showcase_trusted = true where id = v_org;
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
      values (v_user, null, 'org.showcase_trusted', 'org', v_org, p_ip,
              pg_catalog.jsonb_build_object('after', public.app_rule_int('moderation.trustedAfter')));
    end if;
  end if;
  return v_new;
end
$$;
--> statement-breakpoint
revoke all on function public.admin_product_moderate(uuid, text, text, inet, uuid) from public;
--> statement-breakpoint
grant execute on function public.admin_product_moderate(uuid, text, text, inet, uuid) to app_api;
--> statement-breakpoint

create or replace function public.admin_logo_moderate(
  p_org uuid, p_decision text, p_reason text, p_ip inet, p_session uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid;
  v_reason text;
  v_pending uuid;
  v_shown uuid;
begin
  if not exists (select 1 from public.orgs o where o.id = p_org) then
    raise exception 'moderation: магазина нет' using errcode = 'P0002';
  end if;
  v_user := public.app_moderation_check(p_session, p_org);
  v_reason := public.app_moderation_reason(p_decision, p_reason);
  select o.logo_pending_file_id, o.logo_file_id into v_pending, v_shown
    from public.orgs o where o.id = p_org for update;
  if v_pending is null then
    raise exception 'moderation: логотипа на проверке нет' using errcode = 'RS409';
  end if;
  if p_decision = 'approve' then
    update public.files set deleted_at = now() where id = v_shown and deleted_at is null;
    update public.orgs set logo_file_id = v_pending, logo_pending_file_id = null, logo_note = null
     where id = p_org;
  else
    update public.files set deleted_at = now() where id = v_pending and deleted_at is null;
    update public.orgs set logo_pending_file_id = null, logo_note = v_reason where id = p_org;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null,
          case p_decision when 'approve' then 'org.logo_approve' else 'org.logo_reject' end,
          'org', p_org, p_ip, pg_catalog.jsonb_build_object('fileId', v_pending, 'reason', v_reason));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_logo_moderate(uuid, text, text, inet, uuid) from public;
--> statement-breakpoint
grant execute on function public.admin_logo_moderate(uuid, text, text, inet, uuid) to app_api;
--> statement-breakpoint

-- Очередь: товары на проверке работающих магазинов (сначала скрытые от
-- покупателя — новый магазин или после отказа, потом старые) и логотипы.
create or replace function public.admin_moderation_queue() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_limit int := public.app_rule_int('moderation.queueLimit');
begin
  if public.app_surface() is distinct from 'admin'
     or not exists (select 1 from public.users u
                     where u.id = public.app_user() and u.status = 'active'
                       and public.app_platform_role_can(u.platform_role, 'admin.view')) then
    raise exception 'moderation: очередь видит админка платформы' using errcode = '42501';
  end if;
  return pg_catalog.jsonb_build_object(
    'productsTotal', (select count(*) from public.products p
                        join public.orgs o on o.id = p.org_id and o.status = 'active'
                       where p.listing = 'pending' and p.archived_at is null and p.status = 'active'),
    'products', (select coalesce(pg_catalog.jsonb_agg(q.j order by q.shown, q.updated_at, q.id), '[]'::jsonb)
                   from (select p.id, p.updated_at,
                                public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted) as shown,
                                pg_catalog.jsonb_build_object(
                                  'id', p.id, 'title', p.title, 'description', p.description,
                                  'priceKop', p.price, 'attributes', p.attributes,
                                  'category', k.name, 'previousReason', p.listing_note,
                                  'shown', public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted),
                                  'updatedAt', p.updated_at,
                                  'store', pg_catalog.jsonb_build_object('id', o.id, 'name', o.name,
                                                                         'trusted', o.showcase_trusted),
                                  'photos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                                'fileId', pp.file_id,
                                                'thumbFileId', coalesce(pp.thumb_file_id, pp.file_id))
                                                order by pp.sort, pp.file_id), '[]'::jsonb)
                                               from public.product_photos pp
                                               join public.files f on f.id = pp.file_id and f.deleted_at is null
                                              where pp.product_id = p.id)) as j
                           from public.products p
                           join public.orgs o on o.id = p.org_id and o.status = 'active'
                           left join public.categories k on k.id = p.category_id
                          where p.listing = 'pending' and p.archived_at is null and p.status = 'active'
                          order by public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted),
                                   p.updated_at, p.id
                          limit v_limit) q),
    'logos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                       'orgId', o.id, 'name', o.name,
                       'fileId', o.logo_pending_file_id,
                       'currentFileId', public.app_org_logo(o.id)) order by o.name, o.id), '[]'::jsonb)
                from public.orgs o
                join public.files f on f.id = o.logo_pending_file_id and f.deleted_at is null
               where o.status = 'active'));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_moderation_queue() from public;
--> statement-breakpoint
grant execute on function public.admin_moderation_queue() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- показ: функции витрины
-- Как раньше (0069, 0070, 0068), но «не отклонён» → app_listing_shown.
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
    join public.orgs o on o.id = p.org_id and o.status = 'active'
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
    join public.orgs o on o.id = p.org_id and o.status = 'active'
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
    join public.orgs o on o.id = x.org_id and o.status = 'active' and o.kind = 'store'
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
