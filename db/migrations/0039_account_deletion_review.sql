-- =============================================================================
-- Миграция 0039 «account_deletion_review»: независимое ревью диффа цикла 9.
--  * Долги на экране «Удалить аккаунт» — только сессии с подтверждённым
--    паспортом (D-079): номер мог сменить владельца, новый не видит магазины и
--    суммы прежнего. Удалить аккаунт (это номер) можно и без подтверждения.
--  * Удаление стирает и коды удаления (в них номер и userId), не только входа.
--  * Два одновременных удаления с одним ключом — второе отвечает повтором.
-- =============================================================================

create or replace function public.client_account_deletion_info() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_staff boolean;
  v_known boolean;
begin
  if public.app_surface() is distinct from 'client' or v_user is null then
    raise exception 'account: только приложение покупателя' using errcode = '42501';
  end if;
  v_staff := exists (select 1 from public.org_members m where m.user_id = v_user and m.status = 'active')
          or exists (select 1 from public.users u where u.id = v_user and u.platform_role is not null);
  v_known := public.app_client_verified();
  return pg_catalog.jsonb_build_object(
    'blocked', case when v_staff and public.app_rule_bool('accountDeletion.blockIfStaff') then 'staff' end,
    'debtsKnown', v_known,
    -- Паспорт в этой сессии не подтверждён — номер мог сменить владельца (D-079):
    -- чужие долги не показываем.
    'debts', case when not v_known then '[]'::jsonb else coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'store', o.name, 'contracts', d.n, 'remainingKop', d.remaining, 'overdueKop', d.overdue)
             order by o.name)
        from (select c.org_id, count(*)::int as n, sum(c.remaining_total)::bigint as remaining,
                     sum(c.overdue_amount)::bigint as overdue
                from public.contracts c join public.persons p on p.id = c.person_id
               where p.user_id = v_user and c.status = 'active' and c.remaining_total > 0
               group by c.org_id) d
        join public.orgs o on o.id = d.org_id), '[]'::jsonb) end);
end
$$;
--> statement-breakpoint
revoke all on function public.client_account_deletion_info() from public;
--> statement-breakpoint
grant execute on function public.client_account_deletion_info() to app_api;
--> statement-breakpoint
create or replace function public.client_account_delete(p_otp uuid, p_key uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_prior public.account_deletions;
  v_contracts int;
  v_debt boolean;
  v_persons uuid[];
begin
  -- Два одновременных запроса с одним ключом: второй ждёт первого и отвечает
  -- повтором, а не «код не подходит» (ревью цикла 9).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_delete:' || v_user::text, 0));
  select * into v_prior from public.account_deletions where idempotency_key = p_key;
  if v_prior.user_id is not null then
    if v_prior.user_id is distinct from v_user then
      raise exception 'account: ключ другого удаления' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object('deleted', true, 'replay', true);
  end if;
  if (public.client_account_deletion_info() ->> 'blocked') is not null then
    raise exception 'account: сотрудник магазина' using errcode = 'RSA01';
  end if;
  update public.otp_codes set consumed_at = now()
   where id = p_otp and purpose = 'account_delete' and context ->> 'userId' = v_user::text
     and consumed_at is null and expires_at > now();
  if not found then
    raise exception 'account: код не подходит' using errcode = 'RSA02';
  end if;
  select coalesce(pg_catalog.array_agg(p.id), '{}') into v_persons from public.persons p where p.user_id = v_user;
  select count(*)::int, coalesce(bool_or(c.status = 'active' and c.remaining_total > 0), false)
    into v_contracts, v_debt
    from public.contracts c where c.person_id = any (v_persons);
  -- Объяснения «трудно платить» — стираются (как ночное стирание, 0033).
  perform pg_catalog.set_config('app.hardship_fn', 'on', true);
  update public.hardship_requests set message = null, message_erased_at = now()
   where person_id = any (v_persons) and message is not null;
  perform pg_catalog.set_config('app.hardship_fn', '', true);
  -- Человек остаётся у магазина, но больше не привязан к входу.
  update public.persons set user_id = null, updated_at = now() where user_id = v_user;
  delete from public.devices where user_id = v_user;
  delete from public.notification_prefs where user_id = v_user;
  delete from public.favorites where user_id = v_user;
  update public.sessions set revoked_at = now() where user_id = v_user and revoked_at is null;
  -- Коды входа и удаления хранят номер (ревью цикла 9): стираются. Коды подписи
  -- договора и поручителя — доказательство у магазина, остаются.
  delete from public.otp_codes o
   where (o.phone = (select u.phone from public.users u where u.id = v_user) and o.purpose = 'login')
      or (o.purpose = 'account_delete' and o.context ->> 'userId' = v_user::text);
  update public.users set phone = null, phone_verified_at = null, display_name = null,
         status = 'deleted', deleted_at = now()
   where id = v_user;
  insert into public.account_deletions (user_id, idempotency_key, contracts, open_debt)
  values (v_user, p_key, v_contracts, v_debt);
  insert into public.audit_log (actor_user_id, action, entity, entity_id, ip, meta)
  values (v_user, 'account.deleted', 'user', v_user, p_ip,
          pg_catalog.jsonb_build_object('contracts', v_contracts, 'openDebt', v_debt));
  return pg_catalog.jsonb_build_object('deleted', true, 'replay', false);
end
$$;
--> statement-breakpoint
revoke all on function public.client_account_delete(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.client_account_delete(uuid, uuid, inet) to app_api;
