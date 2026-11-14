-- =============================================================================
-- Миграция 0073 «showcase_review_fixes» (14.11.2026; ревью E3.1, E3.3, E3.11 —
-- D-128…D-130):
--
--  1. Решение — о том, что модератор видел: admin_product_moderate сверяет
--     updated_at товара из очереди (p_seen), admin_logo_moderate — id файла
--     (p_file); поменялось — 409. Правка содержания товара и любое изменение
--     фото двигают updated_at (и в обход API).
--  2. Подмена картинки в обход проверки: перенос и замена файла фото
--     (update product_photos) — тоже «снова на проверку»; у файлов каталога
--     магазин не меняет key, mime, sha256, bucket, org_id, размер.
--  3. Доверие из 0071 — только магазинам, у которых уже было не меньше
--     moderation.trustedAfter товаров; остальные — первые товары после проверки.
--  4. Фото товара в «Моих заявках» — только пока товар показан.
--  5. file_on_storefront — то же правило показа, что витрина.
--  6. Очередь — только магазины с включённой витриной; логотипов — до
--     queueLimit; решения — только по магазинам (kind = 'store'), не по архиву.
-- =============================================================================

update public.orgs o set showcase_trusted = false
 where o.showcase_trusted
   and not exists (select 1 from public.audit_log a
                    where a.entity_id = o.id and a.action = 'org.showcase_trusted')
   and (select count(*) from public.products p where p.org_id = o.id and p.archived_at is null)
       -- moderation.trustedAfter (20): правила пишутся в базу после миграций.
       < 20;
--> statement-breakpoint

-- Правка содержания товара двигает updated_at и в обход API (по нему модератор
-- сверяет, что одобряет то, что видел).
create or replace function public.products_content_touch() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.title is distinct from old.title or new.description is distinct from old.description
     or new.attributes is distinct from old.attributes then
    new.updated_at := now();
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger products_content_touch before update of title, description, attributes on public.products
  for each row execute function public.products_content_touch();
--> statement-breakpoint

-- Фото: добавили, заменили файл или перенесли — снова на проверку и updated_at.
create or replace function public.products_photo_recheck() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.products
     set listing = case when listing in ('listed', 'rejected') then 'pending' else listing end,
         updated_at = now()
   where id = new.product_id;
  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products
       set listing = case when listing in ('listed', 'rejected') then 'pending' else listing end,
           updated_at = now()
     where id = old.product_id;
  end if;
  return new;
end
$$;
--> statement-breakpoint
drop trigger products_photo_recheck on public.product_photos;
--> statement-breakpoint
create trigger products_photo_recheck
  after insert or update of file_id, thumb_file_id, product_id on public.product_photos
  for each row execute function public.products_photo_recheck();
--> statement-breakpoint

-- Файл каталога — содержимое не подменить: вне админки под ролью API у
-- файлов bucket catalog меняется только deleted_at (и видимость — своим правилом).
create or replace function public.files_catalog_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'app_api' and public.app_surface() is distinct from 'admin'
     and old.bucket = 'catalog'
     and (new.key is distinct from old.key or new.mime is distinct from old.mime
          or new.sha256 is distinct from old.sha256 or new.bucket is distinct from old.bucket
          or new.org_id is distinct from old.org_id or new.size_bytes is distinct from old.size_bytes) then
    raise exception 'files: файл каталога не подменить' using errcode = '42501';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger files_catalog_guard before update on public.files
  for each row execute function public.files_catalog_guard();
--> statement-breakpoint

-- Фото товара в «Моих заявках» — только пока товар показан на витрине.
create or replace function public.app_product_request_buyer_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.app_product_request_json(r) || pg_catalog.jsonb_build_object(
    'archived', public.app_product_request_archived(r),
    'photoFileId', (select pp.file_id from public.product_photos pp
                     join public.files f on f.id = pp.file_id and f.deleted_at is null
                     join public.products x on x.id = pp.product_id
                     join public.orgs xo on xo.id = x.org_id and xo.is_listed
                    where pp.product_id = r.product_id
                      and public.app_listing_shown(x.listing, x.listing_note, xo.showcase_trusted)
                    order by pp.sort, pp.file_id limit 1),
    'store', (select pg_catalog.jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone,
                                                   'whatsapp', o.whatsapp)
                from public.orgs o where o.id = r.org_id))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_buyer_json(public.product_requests) from public;
--> statement-breakpoint

-- То же правило показа, что витрина (0071, 0072).
create or replace function public.file_on_storefront(p_file uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.product_photos pp
                   join public.products p on p.id = pp.product_id
                   join public.orgs o on o.id = p.org_id
                  where (pp.file_id = p_file or pp.thumb_file_id = p_file)
                    and public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted)
                    and p.status = 'active' and p.archived_at is null
                    and o.status = 'active' and o.is_listed)
      or exists (select 1 from public.orgs o
                  where o.logo_file_id = p_file and o.status = 'active' and o.is_listed)
$$;
--> statement-breakpoint

drop function public.admin_product_moderate(uuid, text, text, inet, uuid);
--> statement-breakpoint
drop function public.admin_logo_moderate(uuid, text, text, inet, uuid);
--> statement-breakpoint

create or replace function public.admin_product_moderate(
  p_id uuid, p_decision text, p_reason text, p_ip inet, p_session uuid, p_seen timestamptz) returns text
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
  v_updated timestamptz;
  v_archived timestamptz;
begin
  select p.org_id into v_org from public.products p where p.id = p_id;
  if not found then
    raise exception 'moderation: товара нет' using errcode = 'P0002';
  end if;
  v_user := public.app_moderation_check(p_session, v_org);
  v_reason := public.app_moderation_reason(p_decision, p_reason);
  select p.listing, p.title, p.updated_at, p.archived_at into v_old, v_title, v_updated, v_archived
    from public.products p
    join public.orgs o on o.id = p.org_id and o.kind = 'store'
   where p.id = p_id for update of p;
  if not found then
    raise exception 'moderation: товара нет' using errcode = 'P0002';
  end if;
  -- Решение — о том, что модератор видел: товар поменяли после очереди или он
  -- в архиве — 409, обновите очередь.
  if v_archived is not null or p_seen is null
     or pg_catalog.date_trunc('milliseconds', v_updated) <> pg_catalog.date_trunc('milliseconds', p_seen) then
    raise exception 'moderation: товар изменился после очереди' using errcode = 'RS409';
  end if;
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
revoke all on function public.admin_product_moderate(uuid, text, text, inet, uuid, timestamptz) from public;
--> statement-breakpoint
grant execute on function public.admin_product_moderate(uuid, text, text, inet, uuid, timestamptz) to app_api;
--> statement-breakpoint

create or replace function public.admin_logo_moderate(
  p_org uuid, p_decision text, p_reason text, p_ip inet, p_session uuid, p_file uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid;
  v_reason text;
  v_pending uuid;
  v_shown uuid;
begin
  if not exists (select 1 from public.orgs o where o.id = p_org and o.kind = 'store') then
    raise exception 'moderation: магазина нет' using errcode = 'P0002';
  end if;
  v_user := public.app_moderation_check(p_session, p_org);
  v_reason := public.app_moderation_reason(p_decision, p_reason);
  select o.logo_pending_file_id, o.logo_file_id into v_pending, v_shown
    from public.orgs o where o.id = p_org for update;
  -- Решение — о том логотипе, что модератор видел (магазин мог загрузить новый).
  if v_pending is null or v_pending is distinct from p_file then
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
revoke all on function public.admin_logo_moderate(uuid, text, text, inet, uuid, uuid) from public;
--> statement-breakpoint
grant execute on function public.admin_logo_moderate(uuid, text, text, inet, uuid, uuid) to app_api;
--> statement-breakpoint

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
                        join public.orgs o on o.id = p.org_id and o.status = 'active' and o.is_listed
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
                           join public.orgs o on o.id = p.org_id and o.status = 'active' and o.is_listed
                           left join public.categories k on k.id = p.category_id
                          where p.listing = 'pending' and p.archived_at is null and p.status = 'active'
                          order by public.app_listing_shown(p.listing, p.listing_note, o.showcase_trusted),
                                   p.updated_at, p.id
                          limit v_limit) q),
    'logos', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                       'orgId', o.id, 'name', o.name,
                       'fileId', o.logo_pending_file_id,
                       'currentFileId', public.app_org_logo(o.id)) order by o.name, o.id), '[]'::jsonb)
                from (select o.* from public.orgs o
                        join public.files f on f.id = o.logo_pending_file_id and f.deleted_at is null
                       where o.status = 'active' and o.is_listed
                       order by o.name, o.id limit v_limit) o));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_moderation_queue() from public;
--> statement-breakpoint
grant execute on function public.admin_moderation_queue() to app_api;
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
  select o.is_listed into v_old from public.orgs o where o.id = p_org and o.kind = 'store' for update;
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
