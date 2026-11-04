-- =============================================================================
-- Миграция 0010 «admin_review»: вход админа платформы и проверка магазинов
-- (E1.1б; 10 §4.2, 12 §5 /admin/orgs, 05 «Раз база общая»; D-070, D-071).
--
-- 1. orgs: статус «rejected» (заявка отклонена) и причина решения, которую
--    видит владелец; кто и когда решил.
-- 2. Второй шаг входа админа (TOTP): последний принятый шаг кода (повтор
--    того же кода не проходит), отметка «второй шаг пройден» у сессии и журнал
--    попыток — для лимита и аудита входа.
-- 3. Б-1: сотрудники заблокированного магазина теряют доступ и в базе, а не
--    только в API. Ограничивающие (restrictive) политики на все таблицы под
--    RLS: поверхность business с заблокированным магазином в контексте не
--    видит ничего; с приостановленным или отклонённым — только читает.
-- 4. review_org — единственный путь сменить статус магазина: проверка роли
--    платформы, допустимый переход, причина, запись в журнал аудита — одной
--    транзакцией. Прямое обновление orgs с поверхности admin закрыто.
-- =============================================================================

-- ------------------------------------------------------------------ 1. orgs
alter table public.orgs drop constraint orgs_status_check;
--> statement-breakpoint
alter table public.orgs add constraint orgs_status_check
  check (status in ('pending', 'active', 'suspended', 'blocked', 'rejected'));
--> statement-breakpoint
alter table public.orgs
  add column review_note text check (char_length(review_note) between 1 and 500),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references public.users(id);
--> statement-breakpoint

-- ------------------------------------------------------------------ 2. TOTP
-- Номер 30-секундного шага последнего принятого кода: тот же или более ранний
-- код второй раз не принимается (RFC 6238 §5.2).
alter table public.users add column totp_last_step bigint;
--> statement-breakpoint
-- Когда выпущен текущий секрет: суточный потолок неверных кодов считается с
-- выпуска — новый код командой на сервере снимает блокировку.
alter table public.users add column totp_issued_at timestamptz;
--> statement-breakpoint
-- Второй шаг пройден в этой сессии: без отметки роль платформы не действует.
alter table public.sessions add column totp_verified_at timestamptz;
--> statement-breakpoint
-- Попытки второго шага: лимит неверных кодов и журнал входа в админку. Как и
-- остальные таблицы входа, без RLS — пишет модуль входа до контекста запроса.
create table public.admin_totp_attempts (
  id          bigserial primary key,
  user_id     uuid not null references public.users(id),
  session_id  uuid not null references public.sessions(id),
  ok          boolean not null,
  ip          inet,
  created_at  timestamptz not null default now()
);
--> statement-breakpoint
create index admin_totp_attempts_user_time on public.admin_totp_attempts (user_id, created_at desc);
--> statement-breakpoint
grant select, insert on public.admin_totp_attempts to app_api;
--> statement-breakpoint
grant usage on sequence public.admin_totp_attempts_id_seq to app_api;
--> statement-breakpoint

-- ------------------------------------------------------------------ 3. Б-1
-- Статус магазина из контекста. security definer: читает orgs без RLS (иначе
-- политика orgs ссылалась бы сама на себя), search_path закреплён, таблица —
-- со схемой. Магазина в контексте нет — null.
create or replace function public.app_org_status() returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$ select o.status from public.orgs o where o.id = public.app_org() $$;
--> statement-breakpoint
-- Можно читать данные магазина: он не заблокирован (или магазина в контексте нет).
create or replace function public.app_org_open() returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select coalesce(public.app_org_status() <> 'blocked', true) $$;
--> statement-breakpoint
-- Можно менять: магазин работает или на проверке. Приостановлен и отклонён —
-- только чтение (D-070); заблокирован — ни чтения, ни записи.
create or replace function public.app_org_writable() returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select coalesce(public.app_org_status() in ('active', 'pending'), true) $$;
--> statement-breakpoint
-- Права на три функции — как у app_org(): их вызывают политики под любой
-- ролью с доступом к таблицам, а наружу они отдают только статус магазина из
-- контекста самого запроса.
-- Ограничивающие политики складываются с разрешающими через И: доступ
-- остаётся только там, где его давала обычная политика И магазин открыт.
-- «(select …)» — один расчёт на запрос, а не на строку. Касается только
-- поверхности business: клиенты сохраняют доступ к своим договорам (05), у
-- админки и фоновых задач свои правила. audit_log — без ограничения: запись
-- «кто что смотрел» нужна и в режиме только чтения, читать его business не может.
-- Новая таблица под RLS обязана получить те же политики — это проверяет
-- apps/api/test/rls-coverage.test.ts.
do $$
declare
  t record;
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
       and c.relname <> 'audit_log'
     order by c.relname
  loop
    execute format('create policy %I on public.%I as restrictive for select using %s',
                   t.relname || '_org_open', t.relname, read_ok);
    execute format('create policy %I on public.%I as restrictive for insert with check %s',
                   t.relname || '_org_insert', t.relname, write_ok);
    execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                   t.relname || '_org_update', t.relname, write_ok, write_ok);
    execute format('create policy %I on public.%I as restrictive for delete using %s',
                   t.relname || '_org_delete', t.relname, write_ok);
  end loop;
end
$$;
--> statement-breakpoint

-- ------------------------------------------------------------------ 4. review_org
-- Статус магазина меняет только эта функция (в 0000 его могла менять любая
-- строка с поверхности admin — политика orgs_admin_update снимается ниже).
--
-- Переходы (D-071):
--   approve  pending                    → active    (отметка «проверен»)
--   reject   pending                    → rejected  (причина обязательна)
--   block    pending, active, suspended → blocked   (причина обязательна)
--   restore  blocked → active, если магазин уже проверяли, иначе pending;
--            rejected → pending (на проверку заново)
--
-- Второй рубеж после API: сессия этого человека с пройденным вторым шагом не
-- старше 12 часов (как в authenticate) и решение не по своему магазину —
-- админ, который сам сотрудник магазина, решать по нему не может.
--
-- Ошибки: 42501 — не админка, роль без права решать (support, finance), нет
-- свежего второго шага или свой магазин; 22023 — неверное действие или
-- причина; P0002 — нет магазина; RS409 — переход из текущего статуса
-- невозможен (API отвечает 409).
create or replace function public.review_org(
  p_org uuid,
  p_action text,
  p_reason text,
  p_ip inet,
  p_session uuid
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  -- Управляющие и невидимые символы (Cc, Cf) — как в register_org.
  v_hidden constant text :=
    '[\u0001-\u001F\u007F-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]';
  v_old text;
  v_new text;
  v_name text;
  v_verified timestamptz;
begin
  if public.app_surface() is distinct from 'admin' or v_user is null then
    raise exception 'review_org: магазины проверяет админка платформы' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users u
                  where u.id = v_user and u.status = 'active'
                    and u.platform_role in ('superadmin', 'moderator')) then
    raise exception 'review_org: решать могут superadmin и moderator' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sessions s
                  where s.id = p_session and s.user_id = v_user and s.revoked_at is null
                    and s.totp_verified_at > now() - interval '12 hours') then
    raise exception 'review_org: нужен второй шаг входа' using errcode = '42501';
  end if;
  if exists (select 1 from public.org_members m
              where m.org_id = p_org and m.user_id = v_user and m.status = 'active') then
    raise exception 'review_org: по своему магазину решает другой администратор' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('approve', 'reject', 'block', 'restore') then
    raise exception 'review_org: неверное действие' using errcode = '22023';
  end if;
  if p_action in ('reject', 'block') and v_reason is null then
    raise exception 'review_org: нужна причина' using errcode = '22023';
  end if;
  if v_reason is not null and (char_length(v_reason) > 500 or v_reason ~ v_hidden) then
    raise exception 'review_org: причина до 500 видимых символов' using errcode = '22023';
  end if;

  select o.status, o.name, o.verified_at into v_old, v_name, v_verified
    from public.orgs o where o.id = p_org for update;
  if not found then
    raise exception 'review_org: магазина нет' using errcode = 'P0002';
  end if;

  v_new := case
    when p_action = 'approve' and v_old = 'pending' then 'active'
    when p_action = 'reject' and v_old = 'pending' then 'rejected'
    when p_action = 'block' and v_old in ('pending', 'active', 'suspended') then 'blocked'
    when p_action = 'restore' and v_old = 'blocked' and v_verified is not null then 'active'
    when p_action = 'restore' and v_old in ('blocked', 'rejected') then 'pending'
  end;
  if v_new is null then
    raise exception 'review_org: из статуса % действие % невозможно', v_old, p_action
      using errcode = 'RS409';
  end if;

  update public.orgs set
    status = v_new,
    -- Причину видит владелец; одобрение и возврат её снимают.
    review_note = case when p_action in ('reject', 'block') then v_reason end,
    reviewed_at = now(),
    reviewed_by = v_user,
    verified_at = case when p_action = 'approve' then now() else verified_at end,
    verified_by = case when p_action = 'approve' then v_user else verified_by end
  where id = p_org;

  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, 'org.' || p_action, 'org', p_org, p_ip,
          pg_catalog.jsonb_build_object('from', v_old, 'to', v_new, 'name', v_name,
                                        'reason', v_reason));
  return v_new;
end
$$;
--> statement-breakpoint
revoke all on function public.review_org(uuid, text, text, inet, uuid) from public;
--> statement-breakpoint
grant execute on function public.review_org(uuid, text, text, inet, uuid) to app_api;
--> statement-breakpoint
drop policy orgs_admin_update on public.orgs;

--> statement-breakpoint

-- ------------------------------------------------------------------ 5. Заодно
-- Решение админа и его причину меняет только review_org: владелец через
-- orgs_business_update не перепишет причину и отметки решения (guard из 0002
-- + новые колонки). Причину отдаёт только /v1/me и только владельцу; закрыть
-- её и в orgs_read — вместе с Б-4 (лишние колонки клиентам не отдавать).
create or replace function public.orgs_verification_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'app_api' and public.app_surface() is distinct from 'admin'
     and (new.status is distinct from old.status
          or new.verified_at is distinct from old.verified_at
          or new.verified_by is distinct from old.verified_by
          or new.is_listed is distinct from old.is_listed
          or new.review_note is distinct from old.review_note
          or new.reviewed_at is distinct from old.reviewed_at
          or new.reviewed_by is distinct from old.reviewed_by) then
    raise exception 'orgs: статус и проверку магазина меняет только админка платформы'
      using errcode = '42501';
  end if;
  return new;
end
$$;
--> statement-breakpoint
-- Фото по ссылкам из Excel не качаются для закрытого магазина (заблокирован,
-- приостановлен, отклонён): запись туда всё равно запрещена (п. 3), а воркер
-- трижды ходил бы на чужой адрес и писал бы «не удалось скачать». Такие фото —
-- «пропущено» с понятной причиной.
create or replace function public.claim_import_photos(p_limit int)
returns table (id bigint, import_id uuid, org_id uuid, user_id uuid, product_id uuid, url text, sort smallint)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.import_photos ip
     set status = 'skipped', error = 'Магазин закрыт для изменений — фото не загружено', updated_at = now()
    from public.orgs o
   where o.id = ip.org_id and o.status not in ('pending', 'active')
     and ip.status in ('pending', 'working');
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
