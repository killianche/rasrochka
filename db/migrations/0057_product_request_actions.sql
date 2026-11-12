-- =============================================================================
-- Миграция 0057 «product_request_actions»: действия покупателя с заявкой
-- (витрина «итог», этап 3; D-108, D-109, D-112; макеты cat-x-requests,
-- cat-x-archive, cat-x-req-menu, cat-x-req-cancel, cat-x-req-undo).
--
--   * «Убрать в архив» и «Вернуть» — обратимо, без подтверждения (тост
--     «Вернуть» в приложении). Заявка старше autoArchiveDays уходит в архив
--     сама; «Вернуть» такую — ещё autoArchiveDays в списке (restored_at).
--   * «Отменить заявку» — необратимо: причина по желанию (cancelReasons),
--     заявка уходит в архив с меткой «отменена», магазин видит «отменена
--     покупателем» и больше не может её отметить (0056, RSQ10). Отменённую
--     из архива не вернуть.
--   * «Удалить» — только из архива: заявка пропадает у покупателя
--     (buyer_deleted_at), у магазина остаётся как была.
--   * Все действия — по своей заявке входа (user_id); чужая и удалённая — 404.
--     Повтор того же действия — тот же ответ (идемпотентно по состоянию).
--
-- Коды отказов: RS404 — заявки нет; RSQ01 — вернуть нельзя: на этот товар уже
-- есть живая заявка; RSQ11 — удалить можно только из архива; RSQ12 —
-- отменённую не вернуть и не отменить снова с другой причиной; 22023 —
-- причина не из списка.
-- =============================================================================

alter table public.product_requests add column restored_at timestamptz;
--> statement-breakpoint

-- Заявка в архиве покупателя: убрал сам или старше autoArchiveDays с подачи
-- (или с «Вернуть», если возвращал).
create or replace function public.app_product_request_archived(r public.product_requests) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select r.archived_at is not null
      or coalesce(r.restored_at, r.created_at)
         <= now() - pg_catalog.make_interval(days => public.app_rule_int('productRequests.autoArchiveDays'))
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_archived(public.product_requests) from public;
--> statement-breakpoint

-- Своя заявка покупателя под замком (не удалённая); нет — RS404.
create or replace function public.app_product_request_mine(p_id uuid) returns public.product_requests
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests;
begin
  perform public.app_catalog_check_client();
  select * into r from public.product_requests x
   where x.id = p_id and x.user_id = public.app_user() and x.buyer_deleted_at is null
     for update;
  if r.id is null then
    raise exception 'product_requests: заявки нет' using errcode = 'RS404';
  end if;
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_product_request_mine(uuid) from public;
--> statement-breakpoint

-- «Убрать в архив» (p_archived = true) и «Вернуть» (false).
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
      -- Вернуть — снова живая: вторая живая на тот же товар не нужна.
      if exists (select 1 from public.product_requests x
                  where x.user_id = r.user_id and x.product_id = r.product_id and x.id <> r.id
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

-- «Отменить заявку»: причина по желанию; заявка — в архив с меткой «отменена».
create or replace function public.client_product_request_cancel(p_id uuid, p_reason text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests := public.app_product_request_mine(p_id);
begin
  if p_reason is not null and not (public.app_rule('productRequests.cancelReasons') ? p_reason) then
    raise exception 'product_requests: причина не из списка' using errcode = '22023';
  end if;
  if r.cancelled_at is not null then
    -- Повтор с той же причиной — тот же ответ; другая — отказ (отмена уже записана).
    if r.cancel_reason is distinct from p_reason then
      raise exception 'product_requests: заявка уже отменена' using errcode = 'RSQ12';
    end if;
    return public.app_product_request_buyer_json(r);
  end if;
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  update public.product_requests
     set cancelled_at = now(), cancel_reason = p_reason, archived_at = coalesce(archived_at, now())
   where id = r.id
  returning * into r;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
  return public.app_product_request_buyer_json(r);
end
$$;
--> statement-breakpoint
revoke all on function public.client_product_request_cancel(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.client_product_request_cancel(uuid, text) to app_api;
--> statement-breakpoint

-- «Удалить» из архива: у покупателя пропадает, у магазина остаётся.
-- Повтор (уже удалена) — RS404, как чужая: заявки у покупателя больше нет.
create or replace function public.client_product_request_delete(p_id uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.product_requests := public.app_product_request_mine(p_id);
begin
  if not public.app_product_request_archived(r) then
    raise exception 'product_requests: удалить можно только из архива' using errcode = 'RSQ11';
  end if;
  perform pg_catalog.set_config('app.product_request_fn', 'on', true);
  update public.product_requests
     set buyer_deleted_at = now(), archived_at = coalesce(archived_at, now())
   where id = r.id;
  perform pg_catalog.set_config('app.product_request_fn', '', true);
end
$$;
--> statement-breakpoint
revoke all on function public.client_product_request_delete(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_product_request_delete(uuid) to app_api;
