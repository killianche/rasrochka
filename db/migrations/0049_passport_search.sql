-- =============================================================================
-- Миграция 0049 «passport_search»: поиск клиента и рассрочки по серии и номеру
-- паспорта (голос владельца 11.11.2026).
--
--   * Паспорт в базе зашифрован; искать можно только целиком — по HMAC серии и
--     номера (persons.passport_hash, D-074). Хэш считает API тем же ключом, что
--     и при записи; по части номера не ищем (иначе пришлось бы хранить его
--     открыто).
--   * В списки клиентов и договоров — параметр p_passport_hash: совпадение
--     хэша — ещё одно «или» к ФИО и телефону. Права, фильтры и колонки — как
--     в 0014 и 0046; ищем только среди своих клиентов (org_clients, app_org()).
-- =============================================================================
drop function public.org_client_list(text, int, int);
--> statement-breakpoint
create or replace function public.org_client_list(p_q text, p_limit int, p_offset int,
                                                  p_passport_hash bytea)
returns table (person_id uuid, last_name text, first_name text, middle_name text, phone text,
               passport_tail text, created_at timestamptz, total bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_name text := case when v_q is null then null else public.norm_name(v_q) end;
  v_digits text := nullif(pg_catalog.regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
begin
  perform public.app_client_guard('clients.view', 'read');
  return query
  select p.id, p.last_name, p.first_name, p.middle_name, c.phone, p.passport_tail, c.created_at,
         count(*) over ()
    from public.org_clients c
    join public.persons p on p.id = c.person_id
   where c.org_id = public.app_org()
     and (v_q is null
          or pg_catalog.strpos(public.norm_name(p.last_name || ' ' || p.first_name || ' '
                                                || coalesce(p.middle_name, '')), v_name) > 0
          or (v_digits is not null and char_length(v_digits) >= 3
              and pg_catalog.strpos(c.phone, v_digits) > 0)
          or (p_passport_hash is not null and p.passport_hash = p_passport_hash))
   order by c.created_at desc, p.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end
$$;
--> statement-breakpoint
revoke all on function public.org_client_list(text, int, int, bytea) from public;
--> statement-breakpoint
grant execute on function public.org_client_list(text, int, int, bytea) to app_api;
--> statement-breakpoint
drop function public.org_contract_list(text, text, uuid, boolean, uuid, date, date, int, int);
--> statement-breakpoint
create or replace function public.org_contract_list(
  p_status text, p_q text, p_person uuid, p_overdue boolean, p_seller uuid, p_from date, p_to date,
  p_limit int, p_offset int, p_passport_hash bytea)
returns table (id uuid, number text, status text, person_id uuid, last_name text, first_name text,
               middle_name text, phone text, total_price bigint, down_payment bigint, remaining_total bigint,
               waived_total bigint,
               term_months smallint, next_due_date date, next_due_amount bigint, overdue_amount bigint,
               overdue_days int, created_by uuid, seller_name text, created_at timestamptz, total bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_name text := case when v_q is null then null else public.norm_name(v_q) end;
  v_digits text := nullif(pg_catalog.regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
begin
  perform public.app_contract_guard('contracts.view', 'read');
  return query
  select c.id, c.number, c.status, c.person_id, p.last_name, p.first_name, p.middle_name, oc.phone,
         c.total_price, c.down_payment, c.remaining_total, c.waived_total, c.term_months, c.next_due_date, c.next_due_amount,
         case when c.status = 'active' then c.overdue_amount else 0 end,
         case when c.status = 'active' then c.overdue_days else 0 end,
         c.created_by, u.display_name, c.created_at, count(*) over ()
    from public.contracts c
    join public.persons p on p.id = c.person_id
    left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
    left join public.users u on u.id = c.created_by
   where c.org_id = public.app_org()
     and (p_status is null or c.status = p_status)
     and (p_person is null or c.person_id = p_person)
     and (not coalesce(p_overdue, false) or (c.status = 'active' and c.overdue_amount > 0))
     and (p_seller is null or c.created_by = p_seller)
     and (p_from is null or public.app_business_day(c.created_at) >= p_from)
     and (p_to is null or public.app_business_day(c.created_at) <= p_to)
     and (v_q is null
          or pg_catalog.strpos(public.norm_name(c.number), v_name) > 0
          or pg_catalog.strpos(public.norm_name(p.last_name || ' ' || p.first_name || ' '
                                                || coalesce(p.middle_name, '')), v_name) > 0
          or (v_digits is not null and char_length(v_digits) >= 3 and pg_catalog.strpos(oc.phone, v_digits) > 0)
          or (p_passport_hash is not null and p.passport_hash = p_passport_hash))
   order by c.created_at desc, c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_list(text, text, uuid, boolean, uuid, date, date, int, int, bytea) from public;
--> statement-breakpoint
grant execute on function public.org_contract_list(text, text, uuid, boolean, uuid, date, date, int, int, bytea) to app_api;
