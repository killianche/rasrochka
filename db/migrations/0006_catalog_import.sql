-- =============================================================================
-- Миграция 0006 «catalog_import»: загрузка товаров из Excel и выгрузка (этап 3
-- плана каталога, D-056, D-057; разбор — docs/research/05 §3, §6.2).
--
-- 1. imports — вид «товары», имя файла, ход и отмена (24 часа). Одна загрузка
--    магазина пишется в каталог в каждый момент — две по одним артикулам
--    перезаписали бы друг друга.
-- 2. import_rows — каждая строка файла: что с ней сделаем (новый, обновится,
--    без изменений, пропуск, ошибка), что было и что стало — для отмены, и
--    исходные значения ячеек — для файла «строки с ошибками».
-- 3. import_photos — очередь фото по ссылкам: скачиваются в фоне после
--    загрузки. Задачи выдаёт функция claim_import_photos (security definer):
--    фоновая задача работает под app_api, а каждое фото пишет в контексте
--    магазина — как запрос человека, под теми же RLS и триггерами.
-- 4. files.source_url — откуда скачали фото: по той же ссылке повторно не качаем.
-- =============================================================================

-- ---------------------------------------------------------------- imports
alter table imports
  add column kind        text not null default 'contracts' check (kind in ('contracts', 'products')),
  add column file_name   text check (file_name is null or char_length(file_name) <= 255),
  add column started_at  timestamptz,
  add column finished_at timestamptz,
  add column undone_at   timestamptz,
  add column undone_by   uuid references users(id);
--> statement-breakpoint
create index imports_org_recent on imports (org_id, created_at desc);
--> statement-breakpoint
-- Пишется в каталог одна загрузка магазина за раз.
create unique index imports_one_running on imports (org_id) where status = 'importing';
--> statement-breakpoint

-- ---------------------------------------------------------------- import_rows
create table import_rows (
  import_id  uuid not null references imports(id) on delete cascade,
  org_id     uuid not null references orgs(id),
  row_no     int not null check (row_no > 0),             -- номер строки как в Excel
  action     text not null check (action in ('create', 'update', 'unchanged', 'skip', 'error')),
  product_id uuid references products(id),
  raw        jsonb not null default '[]',                 -- ячейки строки текстом
  after      jsonb,                                       -- что запишем
  before     jsonb,                                       -- что было (для отмены)
  issues     jsonb not null default '[]',                 -- [{field, code, level, text}]
  applied_at timestamptz,                                 -- записана в каталог: оборванная загрузка продолжится со следующей
  primary key (import_id, row_no)
);
--> statement-breakpoint
alter table import_rows enable row level security;
--> statement-breakpoint
create policy import_rows_business on import_rows for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org()
              and exists (select 1 from imports i where i.id = import_rows.import_id and i.org_id = app_org()));
--> statement-breakpoint
create policy import_rows_admin_read on import_rows for select using (app_surface() = 'admin');
--> statement-breakpoint
grant select, insert, update, delete on import_rows to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- import_photos
create table import_photos (
  id          bigserial primary key,
  import_id   uuid not null references imports(id) on delete cascade,
  org_id      uuid not null references orgs(id),
  product_id  uuid not null references products(id),
  url         text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  sort        smallint not null check (sort between 0 and 9),
  status      text not null default 'pending'
              check (status in ('pending', 'working', 'done', 'failed', 'skipped')),
  error       text,
  attempts    smallint not null default 0,
  locked_at   timestamptz,
  updated_at  timestamptz not null default now()
);
--> statement-breakpoint
create index import_photos_queue on import_photos (id) where status in ('pending', 'working');
--> statement-breakpoint
create index import_photos_import on import_photos (import_id, status);
--> statement-breakpoint
alter table import_photos enable row level security;
--> statement-breakpoint
create policy import_photos_business on import_photos for all
  using (app_surface() = 'business' and org_id = app_org())
  with check (app_surface() = 'business' and org_id = app_org()
              and exists (select 1 from imports i where i.id = import_photos.import_id and i.org_id = app_org())
              and exists (select 1 from products p where p.id = import_photos.product_id and p.org_id = app_org()));
--> statement-breakpoint
create policy import_photos_admin_read on import_photos for select using (app_surface() = 'admin');
--> statement-breakpoint
grant select, insert, update on import_photos to app_api;
--> statement-breakpoint
grant usage, select on sequence import_photos_id_seq to app_api;
--> statement-breakpoint

-- Выдать фоновой задаче до p_limit фото (≤ 20). Зависшие больше 5 минут
-- (сервер перезапустился) выдаются снова; после трёх попыток — «не удалось».
-- Кто загружал (created_by) — чтобы задача писала фото от его имени.
create or replace function public.claim_import_photos(p_limit int)
returns table (id bigint, import_id uuid, org_id uuid, user_id uuid, product_id uuid, url text, sort smallint)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.import_photos ip
     set status = 'failed', error = coalesce(ip.error, 'Не удалось скачать фото за три попытки'), updated_at = now()
   where ip.status = 'working' and ip.locked_at < now() - interval '5 minutes' and ip.attempts >= 3;
  return query
  with picked as (
    select ip.id from public.import_photos ip
     where ip.status = 'pending'
        or (ip.status = 'working' and ip.locked_at < now() - interval '5 minutes')
     order by ip.id
     limit least(greatest(p_limit, 1), 20)
     for update skip locked
  )
  update public.import_photos ip
     set status = 'working', locked_at = now(), attempts = ip.attempts + 1, updated_at = now()
    from picked, public.imports i
   where ip.id = picked.id and i.id = ip.import_id
  returning ip.id, ip.import_id, ip.org_id, i.created_by, ip.product_id, ip.url, ip.sort;
end
$$;
--> statement-breakpoint
revoke all on function public.claim_import_photos(int) from public;
--> statement-breakpoint
grant execute on function public.claim_import_photos(int) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- files
alter table files add column source_url text check (source_url is null or char_length(source_url) <= 2000);
--> statement-breakpoint
create index files_org_source_url on files (org_id, source_url) where source_url is not null;
