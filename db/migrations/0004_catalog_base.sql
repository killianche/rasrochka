-- =============================================================================
-- Миграция 0004 «catalog_base»: основа каталога товаров (этап 2 плана каталога,
-- D-053, D-057, D-060, D-061; разбор — docs/research/05 §6; ревью безопасности
-- 03.11.2026 — все находки закрыты здесь).
--
-- 1. Б-6: товары, фото и файлы магазина видит только сам магазин; клиенту —
--    только товар на витрине проверенного и показанного магазина.
-- 2. Витрину (listing) меняет только админка платформы: магазин может лишь
--    попросить (pending) или снять (off); правка названия, описания или
--    категории показанного товара возвращает его на проверку.
-- 3. Товар: артикул (уникален в магазине без учёта регистра — независимо от
--    локали базы; пустой — «Т-000001» по счётчику магазина), штрихкод, архив
--    вместо удаления, кто и откуда завёл (ставит база, не магазин).
-- 4. Фото: только свои файлы, не больше 10 на товар (и при переносе), малое
--    фото для списка; выдача по подписанной ссылке — функцией file_for_download.
-- =============================================================================

-- ---------------------------------------------------------------- товар: колонки
-- status — только жизнь товара в магазине; витрина — listing. Товаров ещё нет
-- (маршрутов не было), старые значения переносить не нужно.
alter table products drop constraint products_status_check;
--> statement-breakpoint
alter table products alter column status set default 'active';
--> statement-breakpoint
alter table products add constraint products_status_check check (status in ('active', 'hidden'));
--> statement-breakpoint
alter table products
  add column sku          text,
  add column barcode      text,
  add column archived_at  timestamptz,
  add column listing      text not null default 'off',
  add column listing_note text,
  add column created_by   uuid references users(id),
  add column source       text not null default 'manual';
--> statement-breakpoint
-- Управляющие и невидимые символы (как в register_org, 0002): подмена в списках.
alter table products
  add constraint products_sku_check check (
    sku is null or (char_length(sku) between 1 and 40 and sku = btrim(sku)
                    and sku !~ '[\u0001-\u001F\u007F-\u009F ­​-‏‪-‮⁠-⁤⁦-⁯﻿]')),
  add constraint products_barcode_check check (barcode is null or barcode ~ '^[0-9]{8,14}$'),
  add constraint products_listing_check check (listing in ('off', 'pending', 'listed', 'rejected')),
  add constraint products_source_check check (source in ('manual', 'contract', 'import', 'feed')),
  -- 1 млрд ₽, как граница денег в API: с наценкой ×11 суммы точны в JSON.
  add constraint products_price_max check (price <= 100000000000),
  add constraint products_title_check check (
    char_length(btrim(title)) between 1 and 200
    and title !~ '[\u0001-\u001F\u007F-\u009F­​-‏‪-‮⁠-⁤⁦-⁯﻿]'),
  add constraint products_description_check check (description is null or char_length(description) <= 5000);
--> statement-breakpoint
-- Регистр — по правилам Юникода независимо от локали базы (PG 17, pg_c_utf8):
-- при locale 'C' lower('ТВ') ≠ lower('тв'), и кириллица дала бы дубли.
create unique index products_org_sku on products (org_id, lower(sku collate "pg_c_utf8")) where sku is not null;
--> statement-breakpoint
create index products_org_barcode on products (org_id, barcode) where barcode is not null;
--> statement-breakpoint
-- Список в кабинете: свои, не в архиве, свежие сверху — курсор по (updated_at, id).
create index products_org_list on products (org_id, updated_at desc, id desc) where archived_at is null;
--> statement-breakpoint
-- Поиск «a55», «SM-A556» по части названия.
create index products_title_trgm on products using gin (lower(title) gin_trgm_ops);
--> statement-breakpoint
-- Архив вместо удаления: на товар ссылаются договоры (как payments в 0001).
revoke delete on products from app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- Б-6: товары
drop policy products_public_read on products;
--> statement-breakpoint
-- Кабинет видит свои товары политикой products_business (0000); чужие — нет.
-- Клиенту — только витрина: товар показан и активен, магазин проверен и показан,
-- категория (обязательна для витрины) активна. Блокировка магазина убирает его
-- товары сразу — условие проверяется в каждом запросе. Клиентские маршруты
-- (фаза 3) выбирают колонки явно: служебные (created_by, source, listing_note)
-- клиенту не отдаются.
create policy products_client_read on products for select
  using (app_surface() = 'client'
         and listing = 'listed' and status = 'active' and archived_at is null
         and exists (select 1 from orgs o
                      where o.id = products.org_id and o.status = 'active' and o.is_listed)
         and exists (select 1 from categories c
                      where c.id = products.category_id and c.is_active));
--> statement-breakpoint
-- Модерация витрины — админка платформы.
create policy products_admin_moderate on products for update
  using (app_surface() = 'admin') with check (app_surface() = 'admin');
--> statement-breakpoint

-- ---------------------------------------------------------------- счётчик номеров магазина
-- Номера внутри магазина (артикулы «Т-000001», позже номера договоров).
-- Читать — свой магазин; увеличивать — только функция next_org_number.
create table org_counters (
  org_id  uuid not null references orgs(id),
  name    text not null check (name in ('sku')),
  value   bigint not null default 0 check (value >= 0),
  primary key (org_id, name)
);
--> statement-breakpoint
alter table org_counters enable row level security;
--> statement-breakpoint
create policy org_counters_business_read on org_counters for select
  using (app_surface() = 'business' and org_id = app_org());
--> statement-breakpoint
grant select on org_counters to app_api;
--> statement-breakpoint
create or replace function public.next_org_number(p_org uuid, p_name text) returns bigint
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_value bigint;
begin
  insert into public.org_counters as c (org_id, name, value) values (p_org, p_name, 1)
  on conflict (org_id, name) do update set value = c.value + 1
  returning c.value into v_value;
  return v_value;
end
$$;
--> statement-breakpoint
revoke all on function public.next_org_number(uuid, text) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- товар: триггеры
-- Артикул: пробелы (в т. ч. неразрывные и табуляция) по краям и подряд — одним
-- пробелом; пустой — «Т-000001» по счётчику (D-057), номер, совпавший с
-- введённым вручную, пропускаем. Номер не обрезается после 999 999.
create or replace function public.products_assign_sku() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n bigint;
  v_sku text;
begin
  if new.sku is not null then
    new.sku := pg_catalog.btrim(pg_catalog.regexp_replace(new.sku, '[\s ]+', ' ', 'g'));
    if new.sku = '' then
      new.sku := null;
    end if;
  end if;
  if new.sku is null then
    loop
      v_n := public.next_org_number(new.org_id, 'sku');
      v_sku := 'Т-' || pg_catalog.lpad(v_n::text, greatest(6, pg_catalog.char_length(v_n::text)), '0');
      exit when not exists (
        select 1 from public.products p
         where p.org_id = new.org_id and lower(p.sku collate "pg_c_utf8") = lower(v_sku collate "pg_c_utf8"));
    end loop;
    new.sku := v_sku;
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger products_assign_sku before insert or update of sku on products
  for each row execute function public.products_assign_sku();
--> statement-breakpoint
revoke all on function public.products_assign_sku() from public;
--> statement-breakpoint
-- Под ролью API: кто завёл — всегда текущий пользователь, откуда — не меняется;
-- витрину магазин может только попросить (pending) или снять (off), показывает
-- и отклоняет — админка; правка показанного товара возвращает его на проверку.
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
          or new.category_id is distinct from old.category_id) then
    new.listing := 'pending';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger products_guard before insert or update on products
  for each row execute function public.products_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- Б-6: файлы и фото
-- Публичный файл (фото витрины, логотип) — только клиенту и админке, и только
-- если на него ссылается показанный товар или логотип показанного магазина.
alter table product_photos add column thumb_file_id uuid references files(id);
--> statement-breakpoint
drop policy files_public_read on files;
--> statement-breakpoint
-- Проверка — функцией security definer (как app_is_guarantor в 0000): политика
-- фото ссылается на files, и прямой подзапрос к product_photos отсюда замкнул
-- бы политики друг на друга (42P17, бесконечная рекурсия).
create or replace function public.file_on_storefront(p_file uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.product_photos pp
                   join public.products p on p.id = pp.product_id
                   join public.orgs o on o.id = p.org_id
                  where (pp.file_id = p_file or pp.thumb_file_id = p_file)
                    and p.listing = 'listed' and p.status = 'active' and p.archived_at is null
                    and o.status = 'active' and o.is_listed)
      or exists (select 1 from public.orgs o
                  where o.logo_file_id = p_file and o.status = 'active' and o.is_listed)
$$;
--> statement-breakpoint
revoke all on function public.file_on_storefront(uuid) from public;
--> statement-breakpoint
grant execute on function public.file_on_storefront(uuid) to app_api;
--> statement-breakpoint
create policy files_public_read on files for select
  using (visibility = 'public' and app_surface() = 'client' and public.file_on_storefront(files.id));
--> statement-breakpoint
-- Делает файл публичным только площадка (вместе с показом товара на витрине).
create or replace function public.files_visibility_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'app_api' and public.app_surface() is distinct from 'admin'
     and new.visibility = 'public'
     and (tg_op = 'INSERT' or old.visibility is distinct from 'public') then
    raise exception 'files: публичным файл делает только площадка' using errcode = '42501';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger files_visibility_guard before insert or update of visibility on files
  for each row execute function public.files_visibility_guard();
--> statement-breakpoint
-- К своему товару — только свои файлы: внешний ключ RLS не проверяет.
drop policy product_photos_business on product_photos;
--> statement-breakpoint
create policy product_photos_business on product_photos for all
  using (app_surface() = 'business'
         and exists (select 1 from products p where p.id = product_photos.product_id and p.org_id = app_org()))
  with check (app_surface() = 'business'
         and exists (select 1 from products p where p.id = product_photos.product_id and p.org_id = app_org())
         and exists (select 1 from files f where f.id = product_photos.file_id and f.org_id = app_org())
         and (product_photos.thumb_file_id is null
              or exists (select 1 from files f where f.id = product_photos.thumb_file_id and f.org_id = app_org())));
--> statement-breakpoint
create unique index product_photos_sort on product_photos (product_id, sort);
--> statement-breakpoint
-- Предел 10 фото — и при вставке, и при переносе на другой товар. Права
-- вызывающего (security invoker): магазин считает и блокирует только свои
-- товары, о чужих по ошибке ничего не узнать. Подсчёт держится на снимке
-- каждого оператора — только READ COMMITTED (как register_org).
create or replace function public.product_photos_limit() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.product_id = old.product_id then
    return new;
  end if;
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'product_photos: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  perform 1 from public.products where id = new.product_id for update;
  if (select count(*) from public.product_photos where product_id = new.product_id) >= 10 then
    raise exception 'product_photos: не больше 10 фото у товара' using errcode = 'RS413';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger product_photos_limit before insert or update of product_id on product_photos
  for each row execute function public.product_photos_limit();
--> statement-breakpoint
-- Выдача файла по подписанной ссылке (GET /v1/files/:id?exp&sig): право — сама
-- подпись, контекста входа у <img> нет; функция отдаёт только то, что нужно
-- для чтения байтов, и только фото каталога (не документы), не удалённые.
create or replace function public.file_for_download(p_id uuid)
returns table (bucket text, key text, mime text)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select f.bucket, f.key, f.mime from public.files f
   where f.id = p_id and f.bucket = 'catalog' and f.deleted_at is null
$$;
--> statement-breakpoint
revoke all on function public.file_for_download(uuid) from public;
--> statement-breakpoint
grant execute on function public.file_for_download(uuid) to app_api;
