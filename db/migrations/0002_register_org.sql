-- =============================================================================
-- Миграция 0002 «register_org»: регистрация магазина (03 US-02, D-051).
--
-- У orgs нет политики INSERT, а org_members пишет только сотрудник своего
-- магазина, — так и должно остаться: прямой insert под app_api запрещён.
-- Магазин создаёт одна функция: в одной транзакции магазин со статусом
-- pending, регистрирующий — владелец, запись в журнал аудита.
--
-- security definer + search_path = pg_catalog, pg_temp, таблицы — со схемой
-- (как app_person): подложить свою «orgs» во временной схеме нельзя.
-- Кто регистрирует — только из контекста RLS (app_user), не из параметров.
--
-- Ошибки: 42501 — не бизнес-кабинет, нет пользователя или он заблокирован;
-- 22023 — неверное поле (API проверяет те же правила раньше и отвечает 400);
-- RS409 — уже 3 заявки на проверке (код класса RS — наш, API отвечает 409
-- org.too_many_pending); 25000 — не READ COMMITTED (лимит иначе не держится).
-- =============================================================================
create or replace function public.register_org(
  p_kind text,
  p_name text,
  p_inn text,
  p_address text,
  p_phone text,
  p_ip inet
) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_name text := btrim(coalesce(p_name, ''));
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  -- Управляющие и невидимые символы (Cc, Cf): подмена названия в списках
  -- админки (U+200B, смена направления текста U+202E и т. п.).
  v_hidden constant text :=
    '[\u0001-\u001F\u007F-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]';
  v_org uuid;
  v_pending int;
begin
  if public.app_surface() is distinct from 'business' or v_user is null then
    raise exception 'register_org: магазин регистрируют из бизнес-кабинета' using errcode = '42501';
  end if;
  -- Второй рубеж после проверки входа в API: заблокированный не регистрирует.
  if not exists (select 1 from public.users u where u.id = v_user and u.status = 'active') then
    raise exception 'register_org: пользователь не активен' using errcode = '42501';
  end if;
  -- Лимит ниже держится на снимке каждого оператора: при REPEATABLE READ и
  -- выше снимок взят до замка, и параллельные запросы прошли бы его вместе.
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'register_org: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;

  if p_kind is null or p_kind not in ('store', 'installment_company') then
    raise exception 'register_org: неверный тип магазина' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 120 or v_name ~ v_hidden then
    raise exception 'register_org: название от 2 до 120 видимых символов' using errcode = '22023';
  end if;
  if p_inn is not null and p_inn !~ '^\d{10}(\d{2})?$' then
    raise exception 'register_org: ИНН — 10 или 12 цифр' using errcode = '22023';
  end if;
  if v_address is not null and (char_length(v_address) > 300 or v_address ~ v_hidden) then
    raise exception 'register_org: адрес до 300 видимых символов' using errcode = '22023';
  end if;
  if p_phone is not null and p_phone !~ '^\+79\d{9}$' then
    raise exception 'register_org: телефон в виде +79XXXXXXXXX' using errcode = '22023';
  end if;

  -- Лимит — по тому, кто регистрировал (журнал аудита), а не по роли owner:
  -- роль можно передать или навязать другому. Считается под замком на
  -- пользователя: два одновременных запроса не проскочат его вместе.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('register_org:' || v_user::text, 0));
  select count(*) into v_pending
    from public.audit_log a
    join public.orgs o on o.id = a.entity_id
   where a.action = 'org.register' and a.entity = 'org' and a.actor_user_id = v_user
     and o.status = 'pending';
  if v_pending >= 3 then
    raise exception 'register_org: уже 3 заявки на проверке' using errcode = 'RS409';
  end if;

  insert into public.orgs (kind, name, inn, address, phone, status)
  values (p_kind, v_name, p_inn, v_address, p_phone, 'pending')
  returning id into v_org;

  insert into public.org_members (org_id, user_id, role, status)
  values (v_org, v_user, 'owner', 'active');

  -- Название и ИНН — на момент регистрации: потом владелец может их поменять.
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'org.register', 'org', v_org, p_ip,
          pg_catalog.jsonb_build_object('kind', p_kind, 'name', v_name, 'inn', p_inn));

  return v_org;
end
$$;
--> statement-breakpoint
-- По умолчанию функцию может вызвать любой (PUBLIC) — оставляем только API.
revoke all on function public.register_org(text, text, text, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.register_org(text, text, text, text, text, inet) to app_api;
--> statement-breakpoint
-- =============================================================================
-- Проверку магазина делает только админка платформы. Политика
-- orgs_business_update (0000) не ограничивает колонки, а роль API одна на все
-- поверхности, поэтому колоночные права не помогут — нужен триггер: под ролью
-- app_api статус, отметки проверки и показ в маркетплейсе меняет только
-- поверхность admin. Функции security definer и фоновые задачи (app_system)
-- работают от своей роли, их триггер не трогает.
-- =============================================================================
create or replace function public.orgs_verification_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'app_api' and public.app_surface() is distinct from 'admin'
     and (new.status is distinct from old.status
          or new.verified_at is distinct from old.verified_at
          or new.verified_by is distinct from old.verified_by
          or new.is_listed is distinct from old.is_listed) then
    raise exception 'orgs: статус и проверку магазина меняет только админка платформы'
      using errcode = '42501';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger orgs_verification_guard before update of status, verified_at, verified_by, is_listed
  on public.orgs for each row execute function public.orgs_verification_guard();
