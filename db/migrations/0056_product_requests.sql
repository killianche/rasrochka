-- =============================================================================
-- Миграция 0056 «product_requests»: заявка в магазин из карточки товара
-- (витрина «итог», этап 2; D-105, D-107, D-111; макеты cat-x-product,
-- cat-x-apply, cat-x-sent).
--
--   * Заявка — сигнал магазину «позвоните мне»: товар, удобный срок, взнос
--     (без взноса / внесу часть), телефон и комментарий. Это пожелание:
--     условия ставит магазин, переписки нет (D-105).
--   * Покупатель — вход приложения (user_id): заявку подают и без рассрочек,
--     человека (persons) у такого входа может не быть. person_id — если вход
--     уже привязан к человеку; имя магазину показываем, только если человек —
--     его клиент (org_clients), иначе только номер (D-111).
--   * Статусов покупателю нет (D-107): отметку «обработана» (handled_at) видит
--     и ставит только магазин. Поля этапа 3 — уже здесь: archived_at (архив
--     покупателя, D-108), cancelled_at и cancel_reason (отмена покупателем,
--     D-109), buyer_deleted_at (удалил из архива — ему не видна, магазину видна).
--   * Роль API таблицу не читает и не пишет — только функции ниже:
--     client_product_request_create  — подать (ключ повтора, пределы);
--     client_product_requests        — свои заявки покупателя;
--     org_product_requests           — входящие магазина страницами (requests.view);
--     org_product_requests_unhandled — счётчик необработанных для меню;
--     org_product_request_handle     — «обработана» / снять (requests.handle).
--   * Пределы — из app_rules() (packages/rules, PRODUCT_REQUESTS).
--   * Аккаунт удалён (0036) — телефон и комментарий стираются, заявка
--     отменяется (магазин видит «отменена покупателем» и не звонит).
--
-- Коды отказов: RS404 — товара нет на витрине или в нём нет рассрочки, нет
-- заявки у магазина; RSQ01 — заявка на этот товар уже у магазина; RSQ02 —
-- заявок за сутки много; RSQ03 — ключ повтора другой заявки (другое тело);
-- RSQ04 — срока нет у магазина; RSQ05 — запись мимо функций; RSQ06 — взнос не
-- меньше цены; RSQ07 / RSQ08 / RSQ09 — заявка магазина отклонена / магазин
-- заблокирован / приостановлен; RSQ10 — заявка отменена покупателем; 22023 —
-- данные не по правилам.
-- =============================================================================

create table public.product_requests (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.orgs(id),
  product_id        uuid not null references public.products(id),
  -- Вход покупателя (приложение) и человек, если вход к нему привязан.
  user_id           uuid not null references public.users(id),
  person_id         uuid references public.persons(id),
  -- Снимок товара на момент заявки: магазин мог потом переименовать или убрать товар.
  product_title     text not null,
  price_kop         bigint not null check (price_kop > 0),
  -- Мобильный РФ; null — стёрт при удалении аккаунта.
  phone             text check (phone is null or phone ~ '^\+79[0-9]{9}$'),
  -- Удобный срок, мес.; null — сроков у магазина нет, «обсудим».
  term_months       smallint check (term_months is null or term_months between 1 and 120),
  down_kind         text not null check (down_kind in ('none', 'part')),
  -- Сколько готов внести сразу (копейки); только при «внесу часть», можно не указывать.
  down_kop          bigint,
  comment           text check (comment is null or pg_catalog.char_length(comment) <= 2000),
  idempotency_key   uuid not null unique,
  created_at        timestamptz not null default now(),
  -- Магазин отметил «обработана» (D-107): видит только магазин.
  handled_at        timestamptz,
  handled_by        uuid references public.users(id),
  -- Этап 3 (D-108, D-109).
  archived_at       timestamptz,
  cancelled_at      timestamptz,
  cancel_reason     text check (cancel_reason is null or pg_catalog.char_length(cancel_reason) <= 50),
  buyer_deleted_at  timestamptz,
  constraint product_requests_down check (
    (down_kind = 'none' and down_kop is null)
    or (down_kind = 'part' and (down_kop is null or (down_kop > 0 and down_kop < price_kop)))),
  constraint product_requests_handled check ((handled_at is null) or (handled_by is not null)),
  constraint product_requests_cancel check (cancelled_at is not null or cancel_reason is null),
  constraint product_requests_deleted check (buyer_deleted_at is null or archived_at is not null)
);
--> statement-breakpoint
create index product_requests_org on public.product_requests (org_id, created_at desc, id);
--> statement-breakpoint
create index product_requests_org_new on public.product_requests (org_id)
  where handled_at is null and cancelled_at is null;
--> statement-breakpoint
create index product_requests_user on public.product_requests (user_id, created_at desc);
--> statement-breakpoint
alter table public.product_requests enable row level security;
--> statement-breakpoint
-- Прав у роли API нет (только функции); политики — на случай, если права дадут:
-- магазин — только свои, покупатель — только свои.
create policy product_requests_business_read on public.product_requests for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy product_requests_client_read on public.product_requests for select
  using (public.app_surface() = 'client' and user_id = public.app_user());
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0041, 0045).
do $$
declare
  t text := 'product_requests';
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
revoke all on public.product_requests from public;
--> statement-breakpoint
revoke all on public.product_requests from app_api;
--> statement-breakpoint
revoke all on public.product_requests from app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- страж «только функцией»
-- Заявка не удаляется и не переписывается: меняются только отметки (обработана,
-- архив, отмена, удалена покупателем) и стирание телефона и комментария.
create or replace function public.product_requests_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'product_requests: заявка не удаляется' using errcode = 'RSQ05';
  end if;
  if pg_catalog.current_setting('app.product_request_fn', true) is distinct from 'on' then
    raise exception 'product_requests: только функциями базы' using errcode = 'RSQ05';
  end if;
  if tg_op = 'UPDATE' and (new.id, new.org_id, new.product_id, new.user_id, new.person_id, new.product_title,
                           new.price_kop, new.term_months, new.down_kind, new.down_kop,
                           new.idempotency_key, new.created_at)
       is distinct from (old.id, old.org_id, old.product_id, old.user_id, old.person_id, old.product_title,
                         old.price_kop, old.term_months, old.down_kind, old.down_kop,
                         old.idempotency_key, old.created_at) then
    raise exception 'product_requests: заявка не переписывается' using errcode = 'RSQ05';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger product_requests_guard before insert or update or delete on public.product_requests
  for each row execute function public.product_requests_guard();
--> statement-breakpoint
-- Живое меню кабинета (0048): новая заявка и отметка — сигнал магазину.
create trigger product_requests_org_event_ins after insert on public.product_requests
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
--> statement-breakpoint
create trigger product_requests_org_event_upd after update on public.product_requests
  referencing new table as changed
  for each statement execute function public.app_org_event_notify();
--> statement-breakpoint

-- ---------------------------------------------------------------- общие части
-- Заявка в архиве покупателя: убрал сам или старше autoArchiveDays (D-108).
create or replace function public.app_product_request_archived(r public.product_requests) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select r.archived_at is not null
      or r.created_at <= now() - pg_catalog.make_interval(days => public.app_rule_int('productRequests.autoArchiveDays'))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_archived(public.product_requests) from public;
--> statement-breakpoint
-- Общие поля заявки. Отметки «обработана» здесь нет: покупателю её не отдаём (D-107).
create or replace function public.app_product_request_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id, 'productId', r.product_id, 'title', r.product_title, 'priceKop', r.price_kop,
    'phone', r.phone, 'termMonths', r.term_months, 'downKind', r.down_kind, 'downKop', r.down_kop,
    'comment', r.comment, 'createdAt', r.created_at, 'cancelledAt', r.cancelled_at,
    'cancelReason', r.cancel_reason)
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_json(public.product_requests) from public;
--> statement-breakpoint
-- Как видит покупатель: магазин с телефоном и WhatsApp, фото товара сейчас, архив.
create or replace function public.app_product_request_buyer_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.app_product_request_json(r) || pg_catalog.jsonb_build_object(
    'archived', public.app_product_request_archived(r),
    'photoFileId', (select pp.file_id from public.product_photos pp
                     join public.files f on f.id = pp.file_id and f.deleted_at is null
                    where pp.product_id = r.product_id
                    order by pp.sort, pp.file_id limit 1),
    'store', (select pg_catalog.jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone,
                                                   'whatsapp', o.whatsapp)
                from public.orgs o where o.id = r.org_id))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_buyer_json(public.product_requests) from public;
--> statement-breakpoint
-- Как видит магазин: имя — только своего клиента (D-111), отметка «обработана».
create or replace function public.app_product_request_org_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.app_product_request_json(r) || pg_catalog.jsonb_build_object(
    'handledAt', r.handled_at,
    'buyerName', (select pg_catalog.btrim(p.first_name || ' ' || p.last_name)
                    from public.persons p
                    join public.org_clients c on c.person_id = p.id and c.org_id = r.org_id
                   where p.id = r.person_id))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_org_json(public.product_requests) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- покупатель
-- Подать заявку. Порядок: ключ повтора (повтор — та же заявка, даже если товар
-- уже скрыт или сроки сменились; то же тело — иначе RSQ03), потом товар (виден
-- на витрине и с рассрочкой — условия client_catalog_product, 0055), потом
-- данные и пределы. p_terms — сроки магазина для товара (API считает их ядром,
-- catalogPlans, как карточка); пусто — сроков нет, срок обсуждают (null).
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
  if p_key is null then
    raise exception 'product_requests: нужен ключ повтора' using errcode = '22023';
  end if;
  -- Замок на покупателя: две заявки разом не проскочат пределы, повтор ждёт первую.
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
     and x.status = 'active' and x.archived_at is null and x.listing <> 'rejected'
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
  -- Срок — из сроков магазина; сроков нет — без срока.
  if (coalesce(pg_catalog.cardinality(p_terms), 0) = 0 and p_term is not null)
     or (coalesce(pg_catalog.cardinality(p_terms), 0) > 0 and (p_term is null or not (p_term = any (p_terms)))) then
    raise exception 'product_requests: такого срока у магазина нет' using errcode = 'RSQ04';
  end if;
  -- «Внесу часть» — меньше цены; «без взноса» — без суммы.
  if (p_down_kind = 'none' and p_down_kop is not null)
     or (p_down_kop is not null and (p_down_kop <= 0 or p_down_kop >= p.price)) then
    raise exception 'product_requests: взнос не меньше цены' using errcode = 'RSQ06';
  end if;
  -- Одна живая заявка на товар: не отменена и не в архиве (D-108).
  if exists (select 1 from public.product_requests x
              where x.user_id = v_user and x.product_id = p.id and x.cancelled_at is null
                and not public.app_product_request_archived(x)) then
    raise exception 'product_requests: заявка на товар уже у магазина' using errcode = 'RSQ01';
  end if;
  if (select count(*) from public.product_requests x
       where x.user_id = v_user and x.created_at > now() - interval '24 hours')
     >= public.app_rule_int('productRequests.perBuyerDay') then
    raise exception 'product_requests: заявок за сутки много' using errcode = 'RSQ02';
  end if;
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
-- Свои заявки покупателя, новые сверху (этап 3 разложит их на список и архив).
create or replace function public.client_product_requests() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_catalog_check_client();
  return (
    select coalesce(pg_catalog.jsonb_agg(public.app_product_request_buyer_json(r)
                                         order by r.created_at desc, r.id desc), '[]'::jsonb)
      from (select * from public.product_requests x
             where x.user_id = public.app_user() and x.buyer_deleted_at is null
             order by x.created_at desc, x.id desc
             limit public.app_rule_int('productRequests.buyerListMax')) r);
end
$$;
--> statement-breakpoint
revoke all on function public.client_product_requests() from public;
--> statement-breakpoint
grant execute on function public.client_product_requests() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- Проверка кабинета со своей причиной отказа: магазин заблокирован (RSQ08),
-- заявка магазина отклонена (RSQ07) или магазин приостановлен / на проверке
-- (RSQ09) — по статусу; роли нельзя — 42501 (app_action_guard).
create or replace function public.app_product_request_guard(p_action text) returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
  v_need text := public.app_rules() -> 'orgActionNeeds' ->> p_action;
begin
  if public.app_surface() is distinct from 'business' or public.app_user() is null
     or public.app_org() is null then
    raise exception 'product_requests: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = public.app_org();
  if v_status is not null and v_need is not null and not public.app_status_can(v_status, v_need) then
    if v_status = 'blocked' then
      raise exception 'product_requests: магазин заблокирован' using errcode = 'RSQ08';
    elsif v_status = 'rejected' then
      raise exception 'product_requests: заявка магазина отклонена' using errcode = 'RSQ07';
    end if;
    raise exception 'product_requests: магазину сейчас нельзя' using errcode = 'RSQ09';
  end if;
  perform public.app_action_guard(p_action);
end
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_guard(text) from public;
--> statement-breakpoint
-- Входящие страницей, новые сверху; p_only_new — только необработанные и не
-- отменённые. Курсор — (created_at, id) последней строки прошлой страницы;
-- строк — до p_limit + 1 (лишняя говорит API, что есть следующая страница).
create or replace function public.org_product_requests(
  p_only_new boolean, p_before_at timestamptz, p_before_id uuid, p_limit int) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid;
  v_limit int := least(greatest(coalesce(p_limit, 1), 1), public.app_rule_int('productRequests.pageMax'));
begin
  perform public.app_product_request_guard('requests.view');
  v_org := public.app_org();
  return pg_catalog.jsonb_build_object(
    'items', (select coalesce(pg_catalog.jsonb_agg(public.app_product_request_org_json(r)
                                                   order by r.created_at desc, r.id desc), '[]'::jsonb)
                from (select * from public.product_requests x
                       where x.org_id = v_org
                         and (p_only_new is not true or (x.handled_at is null and x.cancelled_at is null))
                         and (p_before_at is null or (x.created_at, x.id) < (p_before_at, p_before_id))
                       order by x.created_at desc, x.id desc
                       limit v_limit + 1) r),
    'unhandled', (select count(*) from public.product_requests x
                   where x.org_id = v_org and x.handled_at is null and x.cancelled_at is null));
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_requests(boolean, timestamptz, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.org_product_requests(boolean, timestamptz, uuid, int) to app_api;
--> statement-breakpoint
create or replace function public.org_product_requests_unhandled() returns int
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_product_request_guard('requests.view');
  return (select count(*)::int from public.product_requests x
           where x.org_id = public.app_org() and x.handled_at is null and x.cancelled_at is null);
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_requests_unhandled() from public;
--> statement-breakpoint
grant execute on function public.org_product_requests_unhandled() to app_api;
--> statement-breakpoint
-- «Обработана» и снять отметку. Повтор того же — тот же ответ, время не
-- сдвигается. Отменённую покупателем не отмечают (RSQ10): ему уже не звонят.
create or replace function public.org_product_request_handle(p_id uuid, p_handled boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests;
begin
  perform public.app_product_request_guard('requests.handle');
  if p_handled is null then
    raise exception 'product_requests: нужна отметка' using errcode = '22023';
  end if;
  select * into r from public.product_requests x
   where x.id = p_id and x.org_id = public.app_org() for update;
  if r.id is null then
    raise exception 'product_requests: заявки нет' using errcode = 'RS404';
  end if;
  if r.cancelled_at is not null then
    raise exception 'product_requests: заявка отменена покупателем' using errcode = 'RSQ10';
  end if;
  if p_handled is distinct from (r.handled_at is not null) then
    perform pg_catalog.set_config('app.product_request_fn', 'on', true);
    update public.product_requests
       set handled_at = case when p_handled then now() end,
           handled_by = case when p_handled then public.app_user() end
     where id = r.id
    returning * into r;
    perform pg_catalog.set_config('app.product_request_fn', '', true);
  end if;
  return public.app_product_request_org_json(r);
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_request_handle(uuid, boolean) from public;
--> statement-breakpoint
grant execute on function public.org_product_request_handle(uuid, boolean) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- удаление аккаунта
-- Аккаунт удалён (client_account_delete, 0039): номер и комментарий стираются,
-- живые заявки отменяются — магазин видит «отменена покупателем» и не звонит.
create or replace function public.users_product_requests_erase() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  update public.product_requests
     set phone = null, comment = null,
         cancelled_at = coalesce(cancelled_at, now()),
         cancel_reason = case when cancelled_at is null then 'account_deleted' else cancel_reason end
   where user_id = new.id;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.users_product_requests_erase() from public;
--> statement-breakpoint
create trigger users_product_requests_erase after update of status on public.users
  for each row when (old.status is distinct from 'deleted' and new.status = 'deleted')
  execute function public.users_product_requests_erase();
