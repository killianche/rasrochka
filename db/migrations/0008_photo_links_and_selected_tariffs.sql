-- =============================================================================
-- Миграция 0008 «photo_links_and_selected_tariffs» (этап 5 плана каталога,
-- D-053, D-059).
--
-- 1. photo_links — «Снять телефоном»: QR в карточке товара открывает на
--    телефоне страницу загрузки фото для этого товара. Ссылка живёт 15 минут,
--    работает для одного товара и не больше 10 снимков; в базе — только
--    sha256 ссылки (утечка таблицы не даёт рабочих ссылок). Телефон без входа
--    находит ссылку функцией photo_link_resolve (security definer); само фото
--    пишется в контексте магазина от имени того, кто показал QR, — под теми же
--    RLS, триггерами и пределом 10 фото.
-- 2. Особые условия: tariffs.applies_to = 'selected' и tariff_products — для
--    выбранных товаров. У товара, выбранного в особых условиях, считаются
--    только они (общие к нему не применяются) — решение D-068.
-- =============================================================================

-- ---------------------------------------------------------------- photo_links
create table photo_links (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id),
  product_id  uuid not null references products(id),
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by  uuid not null references users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  uploads     smallint not null default 0 check (uploads between 0 and 10),
  check (expires_at > created_at and expires_at <= created_at + interval '15 minutes')
);
--> statement-breakpoint
create index photo_links_product on photo_links (product_id) where revoked_at is null;
--> statement-breakpoint
alter table photo_links enable row level security;
--> statement-breakpoint
create policy photo_links_business on photo_links for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org()
              and exists (select 1 from products p where p.id = photo_links.product_id and p.org_id = app_org()));
--> statement-breakpoint
-- Ссылку создаёт сотрудник от своего имени — не от чужого.
create policy photo_links_business_insert on photo_links as restrictive for insert
  with check (created_by = app_user());
--> statement-breakpoint
create policy photo_links_admin_read on photo_links for select using (app_surface() = 'admin');
--> statement-breakpoint
-- Менять можно только отзыв и счётчик снимков: срок и автора — нет.
grant select, insert on photo_links to app_api;
--> statement-breakpoint
grant update (revoked_at, uploads) on photo_links to app_api;
--> statement-breakpoint

-- Действующая ссылка по sha256: что за товар и чей магазин (для страницы на
-- телефоне). Истёкшая, отозванная, товар в архиве, магазин не работает или
-- тот, кто показал QR, больше не владелец или продавец этого магазина
-- (уволили, сменили роль, заблокировали) — пусто: как вход в кабинет.
create or replace function public.photo_link_resolve(p_hash text)
returns table (id uuid, org_id uuid, product_id uuid, user_id uuid, expires_at timestamptz,
               uploads smallint, product_title text, store_name text, photos int)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select l.id, l.org_id, l.product_id, l.created_by, l.expires_at, l.uploads, p.title, o.name,
         (select count(*)::int from public.product_photos pp where pp.product_id = p.id)
    from public.photo_links l
    join public.products p on p.id = l.product_id
    join public.orgs o on o.id = l.org_id
    join public.users u on u.id = l.created_by
    join public.org_members m on m.org_id = l.org_id and m.user_id = l.created_by
   where l.token_hash = p_hash and l.revoked_at is null and l.expires_at > now()
     and p.archived_at is null and o.status in ('pending', 'active')
     and u.status = 'active' and m.status = 'active' and m.role in ('owner', 'manager')
$$;
--> statement-breakpoint
revoke all on function public.photo_link_resolve(text) from public;
--> statement-breakpoint
grant execute on function public.photo_link_resolve(text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- особые условия
alter table tariffs add column applies_to text not null default 'all' check (applies_to in ('all', 'selected'));
--> statement-breakpoint
create table tariff_products (
  tariff_id  uuid not null references tariffs(id),
  product_id uuid not null references products(id),
  org_id     uuid not null references orgs(id),
  primary key (tariff_id, product_id)
);
--> statement-breakpoint
create index tariff_products_product on tariff_products (product_id);
--> statement-breakpoint
alter table tariff_products enable row level security;
--> statement-breakpoint
create policy tariff_products_business on tariff_products for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org()
              and exists (select 1 from tariffs t where t.id = tariff_products.tariff_id and t.org_id = app_org())
              and exists (select 1 from products p where p.id = tariff_products.product_id and p.org_id = app_org()));
--> statement-breakpoint
create policy tariff_products_admin_read on tariff_products for select using (app_surface() = 'admin');
--> statement-breakpoint
grant select, insert, delete on tariff_products to app_api;
