-- =============================================================================
-- Миграция 0058 «product_request_restore_lock»: «Вернуть» под замком покупателя
-- (правка ревью этапа 3, D-112).
--
-- Проверка «одна живая заявка на товар» (RSQ01) в «Вернуть» шла без замка:
-- два «Вернуть» на две заявки одного товара или «Вернуть» вместе с новой
-- подачей проходили оба и давали две живые заявки. Теперь «Вернуть» берёт тот
-- же замок на покупателя, что и подача (0056), до проверки. Порядок замков
-- один и тот же (строка заявки, затем замок покупателя; подача строк не
-- блокирует), взаимной блокировки нет.
-- =============================================================================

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
      -- Тот же замок на покупателя, что у подачи (0056): «Вернуть» и подача
      -- (или два «Вернуть») разом не дадут двух живых заявок на товар.
      perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('product_requests:' || r.user_id::text, 0));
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
