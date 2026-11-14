-- =============================================================================
-- Миграция 0068 «product_request_status»: статус заявки у магазина, заявка с
-- витрины магазина, предел в один магазин, аудит (фаза 3, E3.7–E3.8; D-122,
-- D-124; продолжает 0056–0058).
--
--   * Статус вместо отметки «обработана»: new → contacted → converted /
--     declined. Переходы — из packages/rules (REQUEST_STATUS_NEXT через
--     app_rule('productRequests.statusNext')), повтор того же — тот же ответ,
--     время не сдвигается. Отменённую покупателем не меняют (RSQ10).
--     Причина — только у отказа, по желанию; её видит только магазин.
--     Покупатель видит статус (правит D-107). Старая отметка handled_at
--     переносится в «связались»; столбцы handled_* больше не пишутся.
--   * Заявка с витрины магазина: product_id, product_title и price_kop пусты,
--     срока нет («обсудим»), взнос — пожелание без проверки цены. Одна живая
--     заявка с витрины на магазин.
--   * Пределы: perBuyerDay (было) + perBuyerStoreDay — в один магазин за
--     скользящие сутки (RSQ14), для заявок с товара и с витрины.
--   * Список магазина: новые (не отменённые) сверху, дальше по дате; курсор —
--     (ранг, время, id).
--   * Аудит: триггер пишет в audit_log каждое изменение заявки — подача,
--     статус (из → в, была ли причина — без текста), отмена, архив / возврат,
--     удаление из архива, стирание при удалении аккаунта (причина отказа
--     стирается вместе с номером). Кто — app_user() / app_org().
--   * Отменённая покупателем — магазину без номера (D-109: не звонит).
--
-- Новые коды: RSQ13 — такой переход статуса нельзя; RSQ14 — заявок в этот
-- магазин за сутки много.
-- =============================================================================

alter table public.product_requests
  add column status text not null default 'new'
    check (status in ('new', 'contacted', 'converted', 'declined')),
  add column status_at timestamptz,
  add column status_by uuid references public.users(id),
  add column decline_reason text
    check (decline_reason is null or pg_catalog.char_length(decline_reason) <= 500),
  alter column product_id drop not null,
  alter column product_title drop not null,
  alter column price_kop drop not null,
  add constraint product_requests_target check (
    (product_id is null and product_title is null and price_kop is null)
    or (product_id is not null and product_title is not null and price_kop is not null)),
  add constraint product_requests_status_at check ((status = 'new') = (status_at is null)),
  add constraint product_requests_decline check (status = 'declined' or decline_reason is null);
--> statement-breakpoint
comment on column public.product_requests.handled_at is
  'Отметка «обработана» до 0068 (перенесена в status = contacted); больше не пишется';
--> statement-breakpoint
-- Перенос отметки «обработана» в «связались» (только функциями — страж 0056).
select pg_catalog.set_config('app.product_request_fn', 'on', true);
--> statement-breakpoint
update public.product_requests
   set status = 'contacted', status_at = handled_at, status_by = handled_by
 where handled_at is not null;
--> statement-breakpoint
select pg_catalog.set_config('app.product_request_fn', '', true);
--> statement-breakpoint
drop index public.product_requests_org_new;
--> statement-breakpoint
create index product_requests_org_new on public.product_requests (org_id)
  where status = 'new' and cancelled_at is null;
--> statement-breakpoint
-- Пределы «в один магазин за сутки» и «одна живая с витрины на магазин».
create index product_requests_user_org on public.product_requests (user_id, org_id, created_at desc);
--> statement-breakpoint
drop function public.org_product_request_handle(uuid, boolean);
--> statement-breakpoint

-- ---------------------------------------------------------------- вид заявки
-- Общие поля + статус (покупателю — без причины и без того, кто менял).
create or replace function public.app_product_request_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id, 'productId', r.product_id, 'title', r.product_title, 'priceKop', r.price_kop,
    'phone', r.phone, 'termMonths', r.term_months, 'downKind', r.down_kind, 'downKop', r.down_kop,
    'comment', r.comment, 'createdAt', r.created_at, 'cancelledAt', r.cancelled_at,
    'cancelReason', r.cancel_reason, 'status', r.status, 'statusAt', r.status_at)
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_json(public.product_requests) from public;
--> statement-breakpoint
-- Как видит магазин: имя и id человека — только своего клиента (D-111; id —
-- для мастера договора), причина отказа. Истории и рейтинга нет (D-119).
-- Отменённая покупателем — без номера: магазин ему больше не звонит (D-109).
create or replace function public.app_product_request_org_json(r public.product_requests) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.app_product_request_json(r)
      || pg_catalog.jsonb_build_object('declineReason', r.decline_reason)
      || case when r.cancelled_at is not null then pg_catalog.jsonb_build_object('phone', null)
              else '{}'::jsonb end
      || coalesce((select pg_catalog.jsonb_build_object(
                            'buyerName', pg_catalog.btrim(p.first_name || ' ' || p.last_name),
                            'clientPersonId', p.id)
                     from public.persons p
                     join public.org_clients c on c.person_id = p.id and c.org_id = r.org_id
                    where p.id = r.person_id),
                  pg_catalog.jsonb_build_object('buyerName', null, 'clientPersonId', null))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_org_json(public.product_requests) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- пределы
-- Общие пределы подачи (под замком на покупателя): за сутки всего (RSQ02) и в
-- один магазин (RSQ14).
create or replace function public.app_product_request_limits(p_user uuid, p_org uuid) returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if (select count(*) from public.product_requests x
       where x.user_id = p_user and x.created_at > now() - interval '24 hours')
     >= public.app_rule_int('productRequests.perBuyerDay') then
    raise exception 'product_requests: заявок за сутки много' using errcode = 'RSQ02';
  end if;
  if (select count(*) from public.product_requests x
       where x.user_id = p_user and x.org_id = p_org and x.created_at > now() - interval '24 hours')
     >= public.app_rule_int('productRequests.perBuyerStoreDay') then
    raise exception 'product_requests: заявок в магазин за сутки много' using errcode = 'RSQ14';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_limits(uuid, uuid) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- подача с товара
-- Как 0056, плюс предел в один магазин.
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

-- ---------------------------------------------------------------- подача с витрины магазина
-- Без товара: срока нет («обсудим», p_term — только null, иначе RSQ04), взнос —
-- пожелание (больше нуля, без сравнения с ценой). Магазин — работающий магазин
-- (как витрина). Одна живая заявка с витрины на магазин (RSQ01).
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
                  where o.id = p_org and o.status = 'active' and o.kind = 'store') then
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
--> statement-breakpoint

-- ---------------------------------------------------------------- «Вернуть» из архива
-- Как 0058; «одна живая» — и для заявки с витрины (товара нет — та же витрина магазина).
create or replace function public.client_product_request_archive(p_id uuid, p_archived boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests := public.app_product_request_mine(p_id);
begin
  if p_archived is null then
    raise exception 'product_requests: нужна отметка' using errcode = '22023';
  end if;
  if p_archived is distinct from public.app_product_request_archived(r) then
    if not p_archived then
      if r.cancelled_at is not null then
        raise exception 'product_requests: отменённую не вернуть' using errcode = 'RSQ12';
      end if;
      perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('product_requests:' || r.user_id::text, 0));
      if exists (select 1 from public.product_requests x
                  where x.user_id = r.user_id and x.org_id = r.org_id
                    and x.product_id is not distinct from r.product_id and x.id <> r.id
                    and x.cancelled_at is null and x.buyer_deleted_at is null
                    and not public.app_product_request_archived(x)) then
        raise exception 'product_requests: на товар уже есть заявка' using errcode = 'RSQ01';
      end if;
    end if;
    perform pg_catalog.set_config('app.product_request_fn', 'on', true);
    update public.product_requests
       set archived_at = case when p_archived then now() end,
           restored_at = case when p_archived then restored_at else now() end
     where id = r.id
    returning * into r;
    perform pg_catalog.set_config('app.product_request_fn', '', true);
  end if;
  return public.app_product_request_buyer_json(r);
end
$$;
--> statement-breakpoint
revoke all on function public.client_product_request_archive(uuid, boolean) from public;
--> statement-breakpoint
grant execute on function public.client_product_request_archive(uuid, boolean) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- Входящие страницей: новые (не отменённые) сверху, дальше по дате. Курсор —
-- (ранг, created_at, id) последней строки прошлой страницы; строк — до
-- p_limit + 1 (лишняя говорит API, что есть следующая страница).
create or replace function public.app_product_request_rank(r public.product_requests) returns int
language sql immutable
set search_path = pg_catalog, pg_temp
as $$ select case when r.status = 'new' and r.cancelled_at is null then 0 else 1 end $$;
--> statement-breakpoint
revoke all on function public.app_product_request_rank(public.product_requests) from public;
--> statement-breakpoint
drop function public.org_product_requests(boolean, timestamptz, uuid, int);
--> statement-breakpoint
create function public.org_product_requests(
  p_only_new boolean, p_before_rank int, p_before_at timestamptz, p_before_id uuid, p_limit int)
returns jsonb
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
    'items', (select coalesce(pg_catalog.jsonb_agg(public.app_product_request_org_json(r.req)
                                                     || pg_catalog.jsonb_build_object('rank', r.rnk)
                                                   order by r.rnk, (r.req).created_at desc, (r.req).id desc),
                              '[]'::jsonb)
                from (select x as req, public.app_product_request_rank(x) as rnk
                        from public.product_requests x
                       where x.org_id = v_org
                         and (p_only_new is not true or (x.status = 'new' and x.cancelled_at is null))
                         and (p_before_at is null
                              or public.app_product_request_rank(x) > p_before_rank
                              or (public.app_product_request_rank(x) = p_before_rank
                                  and (x.created_at, x.id) < (p_before_at, p_before_id)))
                       order by public.app_product_request_rank(x), x.created_at desc, x.id desc
                       limit v_limit + 1) r),
    'unhandled', (select count(*) from public.product_requests x
                   where x.org_id = v_org and x.status = 'new' and x.cancelled_at is null));
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_requests(boolean, int, timestamptz, uuid, int) from public;
--> statement-breakpoint
grant execute on function public.org_product_requests(boolean, int, timestamptz, uuid, int) to app_api;
--> statement-breakpoint
create or replace function public.org_product_requests_unhandled() returns int
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_product_request_guard('requests.view');
  return (select count(*)::int from public.product_requests x
           where x.org_id = public.app_org() and x.status = 'new' and x.cancelled_at is null);
end
$$;
--> statement-breakpoint
-- Сменить статус (requests.handle). Переход — по productRequests.statusNext;
-- повтор того же (и той же причины) — тот же ответ, время не сдвигается.
-- Причина — только у отказа; уход из отказа её стирает.
create or replace function public.org_product_request_status(p_id uuid, p_status text, p_reason text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests;
  v_reason text := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
begin
  perform public.app_product_request_guard('requests.handle');
  if p_status is null or not (public.app_rule('productRequests.statuses') ? p_status)
     or (v_reason is not null and p_status <> 'declined')
     or (v_reason is not null
         and pg_catalog.char_length(v_reason) > public.app_rule_int('productRequests.declineReasonMax')) then
    raise exception 'product_requests: статус не по правилам' using errcode = '22023';
  end if;
  select * into r from public.product_requests x
   where x.id = p_id and x.org_id = public.app_org() for update;
  if r.id is null then
    raise exception 'product_requests: заявки нет' using errcode = 'RS404';
  end if;
  if r.cancelled_at is not null then
    raise exception 'product_requests: заявка отменена покупателем' using errcode = 'RSQ10';
  end if;
  if r.status = p_status and r.decline_reason is not distinct from v_reason then
    return public.app_product_request_org_json(r);
  end if;
  if r.status <> p_status
     and not ((public.app_rule('productRequests.statusNext') -> r.status) ? p_status) then
    raise exception 'product_requests: такой переход нельзя' using errcode = 'RSQ13';
  end if;
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  update public.product_requests
     set status = p_status,
         status_at = case when p_status = 'new' then null
                          when r.status = p_status then status_at else now() end,
         status_by = public.app_user(),
         decline_reason = v_reason
   where id = r.id
  returning * into r;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
  return public.app_product_request_org_json(r);
end
$$;
--> statement-breakpoint
revoke all on function public.org_product_request_status(uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.org_product_request_status(uuid, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- удаление аккаунта
-- Как 0056, плюс причина отказа: свободный текст магазина о покупателе стирается
-- вместе с номером и комментарием.
create or replace function public.users_product_requests_erase() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  update public.product_requests
     set phone = null, comment = null, decline_reason = null,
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

-- ---------------------------------------------------------------- аудит
-- Каждое изменение заявки — строка audit_log (entity = product_request). Одно
-- изменение может дать несколько строк (отмена уводит и в архив).
create or replace function public.product_requests_audit() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_base jsonb := pg_catalog.jsonb_build_object('orgId', new.org_id, 'productId', new.product_id);
begin
  if tg_op = 'INSERT' then
    perform public.app_staff_audit('request.create', 'product_request', new.id, v_base);
    return null;
  end if;
  -- Текст причины в журнал не пишем (журнал не стирается, причина — да): только «была ли».
  -- Стирание причины при удалении аккаунта — не смена статуса (это request.erase).
  if new.status is distinct from old.status
     or (new.decline_reason is distinct from old.decline_reason and new.decline_reason is not null) then
    perform public.app_staff_audit('request.status', 'product_request', new.id,
      v_base || pg_catalog.jsonb_build_object('from', old.status, 'to', new.status,
                                              'hasReason', new.decline_reason is not null));
  end if;
  if old.cancelled_at is null and new.cancelled_at is not null then
    perform public.app_staff_audit(
      case when new.cancel_reason = 'account_deleted' then 'request.erase' else 'request.cancel' end,
      'product_request', new.id, v_base || pg_catalog.jsonb_build_object('reason', new.cancel_reason));
  elsif old.phone is not null and new.phone is null then
    perform public.app_staff_audit('request.erase', 'product_request', new.id, v_base);
  end if;
  if new.restored_at is distinct from old.restored_at then
    perform public.app_staff_audit('request.restore', 'product_request', new.id, v_base);
  elsif old.archived_at is null and new.archived_at is not null then
    perform public.app_staff_audit('request.archive', 'product_request', new.id, v_base);
  end if;
  if old.buyer_deleted_at is null and new.buyer_deleted_at is not null then
    perform public.app_staff_audit('request.delete', 'product_request', new.id, v_base);
  end if;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.product_requests_audit() from public;
--> statement-breakpoint
create trigger product_requests_audit after insert or update on public.product_requests
  for each row execute function public.product_requests_audit();
