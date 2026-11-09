-- =============================================================================
-- Миграция 0045 «client_documents»: фото документов клиента (E1.3б, D-049;
-- 03 §1.5, 08 §3 «Клиент»).
--
--   * Снимок документа — учёт магазина о своём клиенте: строка с org_id,
--     другим магазинам, админке и покупателю не видна. Лица клиента в системе
--     нет (D-049), здесь — только документ.
--   * Байты — в хранилище файлов (бакет «client-docs»), зашифрованы API
--     (AES-256-GCM, контекст «client-doc:<человек>:<файл>»). База хранит учёт:
--     ключ, тип, размер, хэш. Два файла на снимок: полный и сильно размытое
--     малое превью (в нём ничего не прочитать).
--   * Роль API таблицу не читает и не пишет — только функции ниже:
--     org_client_document_add     — добавить (clients.edit, предел на клиента);
--     org_client_documents        — список для карточки, без байтов
--                                   (clients.documents — те же роли, что паспорт);
--     org_client_document_view    — полный просмотр: роли clients.passportReveal
--                                   в работающем магазине, дневные лимиты, каждый
--                                   просмотр — в audit_log;
--     org_client_document_delete  — убрать (clients.edit), байты стирает API.
--   * Правила — из app_rules() (packages/rules, CLIENTS.document…).
--
-- Коды отказов: RSK01 — нет такого клиента у магазина; RSK02 — у клиента уже
-- предельное число снимков; RS429 — лимит просмотров на сегодня; 22023 —
-- неверные данные файла.
-- =============================================================================

create table public.client_documents (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.orgs(id),
  person_id        uuid not null references public.persons(id),
  file_id          uuid not null references public.files(id),
  preview_file_id  uuid not null references public.files(id),
  created_by       uuid references public.users(id),
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  deleted_by       uuid references public.users(id)
);
--> statement-breakpoint
create index client_documents_person on public.client_documents (org_id, person_id, created_at)
  where deleted_at is null;
--> statement-breakpoint
alter table public.client_documents enable row level security;
--> statement-breakpoint
-- Только свой магазин и только кабинет. Прав у роли API нет — политика на случай,
-- если права когда-нибудь дадут: тогда и так не дальше своего магазина.
create policy client_documents_business_read on public.client_documents for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0041).
do $$
declare
  t text := 'client_documents';
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  execute format('create policy %I on public.%I as restrictive for select using %s', t || '_org_open', t, read_ok);
  execute format('create policy %I on public.%I as restrictive for insert with check %s', t || '_org_insert', t, write_ok);
  execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                 t || '_org_update', t, write_ok, write_ok);
  execute format('create policy %I on public.%I as restrictive for delete using %s', t || '_org_delete', t, write_ok);
end
$$;
--> statement-breakpoint
revoke all on public.client_documents from public;
--> statement-breakpoint
revoke all on public.client_documents from app_api;
--> statement-breakpoint
revoke all on public.client_documents from app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- добавить
-- Файлы учитываются здесь же (bucket client-docs): ключ — только наш
-- «client-docs/<магазин>/<файл>», иначе подложили бы чужой файл.
create or replace function public.org_client_document_add(
  p_person uuid, p_doc uuid,
  p_file uuid, p_mime text, p_size bigint, p_sha text,
  p_preview uuid, p_preview_mime text, p_preview_size bigint, p_preview_sha text,
  p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
begin
  perform public.app_client_guard('clients.edit', 'write');
  if not exists (select 1 from public.org_clients c where c.org_id = v_org and c.person_id = p_person) then
    raise exception 'client_documents: это не клиент магазина' using errcode = 'RSK01';
  end if;
  if p_doc is null or p_file is null or p_preview is null or p_file = p_preview
     or p_mime is null or p_mime not in ('image/jpeg', 'image/png', 'image/webp')
     or p_preview_mime is null or p_preview_mime not in ('image/jpeg', 'image/png', 'image/webp')
     or coalesce(p_size, 0) <= 0 or coalesce(p_preview_size, 0) <= 0
     or coalesce(p_sha, '') !~ '^[0-9a-f]{64}$' or coalesce(p_preview_sha, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'client_documents: данные файла' using errcode = '22023';
  end if;
  -- Замок на клиента в магазине: две загрузки разом не проскочат предел.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('client_docs:' || v_org::text || ':' || p_person::text, 0));
  if (select count(*) from public.client_documents d
       where d.org_id = v_org and d.person_id = p_person and d.deleted_at is null)
     >= public.app_rule_int('clients.documentPhotosPerClient') then
    raise exception 'client_documents: предел снимков у клиента' using errcode = 'RSK02';
  end if;
  insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
  values (p_file, 'client-docs', 'client-docs/' || v_org::text || '/' || p_file::text, p_mime,
          p_size, p_sha, 'private', public.app_user(), v_org),
         (p_preview, 'client-docs', 'client-docs/' || v_org::text || '/' || p_preview::text, p_preview_mime,
          p_preview_size, p_preview_sha, 'private', public.app_user(), v_org);
  insert into public.client_documents (id, org_id, person_id, file_id, preview_file_id, created_by)
  values (p_doc, v_org, p_person, p_file, p_preview, public.app_user());
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), v_org, 'client.document_add', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('document', p_doc));
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_document_add(uuid, uuid, uuid, text, bigint, text, uuid, text, bigint, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_document_add(uuid, uuid, uuid, text, bigint, text, uuid, text, bigint, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- список
-- Для карточки: id, файл размытого превью и дата. Полного файла здесь нет.
-- Магазин на проверке видит превью своих снимков (read), открыть полностью —
-- только работающий (org_client_document_view).
create or replace function public.org_client_documents(p_person uuid)
returns table (id uuid, preview_file uuid, preview_key text, preview_mime text, created_at timestamptz)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_client_guard('clients.documents', 'read');
  if not exists (select 1 from public.org_clients c
                  where c.org_id = public.app_org() and c.person_id = p_person) then
    raise exception 'client_documents: это не клиент магазина' using errcode = 'RSK01';
  end if;
  return query
  select d.id, f.id, f.key, f.mime, d.created_at
    from public.client_documents d
    join public.files f on f.id = d.preview_file_id
   where d.org_id = public.app_org() and d.person_id = p_person and d.deleted_at is null
   order by d.created_at, d.id;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_documents(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_client_documents(uuid) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- просмотр
-- Полный снимок: каждый просмотр — в audit_log, дневные лимиты на магазин и
-- сотрудника (как паспорт, свои счётчики). Ответ — файл, его тип и имя
-- магазина для водяного знака; нет строки — снимка нет (404).
create or replace function public.org_client_document_view(p_person uuid, p_doc uuid, p_ip inet)
returns table (file_id uuid, file_key text, mime text, org_name text)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_file uuid;
  v_key text;
  v_mime text;
  v_day timestamptz := public.app_business_day_start();
begin
  perform public.app_client_guard('clients.passportReveal', 'passportReveal');
  select f.id, f.key, f.mime into v_file, v_key, v_mime
    from public.client_documents d join public.files f on f.id = d.file_id
   where d.id = p_doc and d.org_id = v_org and d.person_id = p_person
     and d.deleted_at is null and f.deleted_at is null;
  if v_key is null then
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('document_view:' || v_org::text, 0));
  if (select count(*) from public.audit_log a
       where a.actor_org_id = v_org and a.action = 'client.document_view' and a.created_at >= v_day)
       >= public.app_rule_int('clients.documentViewsPerOrgDay')
     or (select count(*) from public.audit_log a
          where a.actor_user_id = public.app_user() and a.action = 'client.document_view' and a.created_at >= v_day)
       >= public.app_rule_int('clients.documentViewsPerUserDay') then
    raise exception 'client_documents: лимит просмотров на сегодня' using errcode = 'RS429';
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), v_org, 'client.document_view', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('document', p_doc));
  return query select v_file, v_key, v_mime, o.name from public.orgs o where o.id = v_org;
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_document_view(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_document_view(uuid, uuid, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- убрать
-- Строка и учёт файлов помечаются удалёнными, ответ — ключи байтов: их стирает
-- API сразу после транзакции. Нет строки — снимка нет (404).
create or replace function public.org_client_document_delete(p_person uuid, p_doc uuid, p_ip inet)
returns table (file_key text, preview_key text)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_file uuid;
  v_preview uuid;
begin
  perform public.app_client_guard('clients.edit', 'write');
  update public.client_documents d set deleted_at = now(), deleted_by = public.app_user()
   where d.id = p_doc and d.org_id = v_org and d.person_id = p_person and d.deleted_at is null
  returning d.file_id, d.preview_file_id into v_file, v_preview;
  if v_file is null then
    return;
  end if;
  update public.files f set deleted_at = now() where f.id in (v_file, v_preview);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), v_org, 'client.document_delete', 'person', p_person, p_ip,
          pg_catalog.jsonb_build_object('document', p_doc));
  return query
  select (select f.key from public.files f where f.id = v_file),
         (select f.key from public.files f where f.id = v_preview);
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_document_delete(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_client_document_delete(uuid, uuid, inet) to app_api;
