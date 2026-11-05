-- =============================================================================
-- Миграция 0036 «account_deletion»: удаление аккаунта покупателя (03 1.22,
-- US-14, D-089; Apple 5.1.1(v), Google Play) и Д-7 разбора цикла 9.
--  * Удаление — только функцией базы client_account_delete после кода на номер
--    аккаунта (purpose account_delete). Сразу: учётная запись (номер, имя),
--    все сессии, устройства, настройки уведомлений, избранное, объяснения
--    «трудно платить». Остаётся у магазина: человек (ФИО, паспорт), его номер в
--    карточке клиента, договоры, графики, платежи — долг не меняется. Правила —
--    accountDeletion (packages/rules/src/account.ts).
--  * Тем же номером можно войти снова: номер освобождается (users.phone = null у
--    удалённого), договоры вернутся после проверки паспорта (D-079).
--  * Аудит — без личных данных: кто (id), сколько договоров, был ли долг.
--  * Д-7: предупреждение 1.26 «у клиента просрочка» — с льготными днями из
--    условий договора, как везде, а не «дата прошла».
-- =============================================================================

-- ---------------------------------------------------------------- Д-7
create or replace function public.app_person_overdue(p_org uuid, p_person uuid) returns bigint
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  -- Та же формула, что у app_contract_recalc (0017): дата + льготные дни из
  -- снимка условий раньше сегодня, строка оплачена не полностью.
  select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0)::bigint
    from public.contracts c join public.installments i on i.contract_id = c.id and i.is_active
   where c.org_id = p_org and c.person_id = p_person and c.status = 'active'
     and i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) < public.app_business_today()
     and i.paid_amount + i.waived_amount < i.amount
$$;
--> statement-breakpoint
revoke all on function public.app_person_overdue(uuid, uuid) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- схема
alter table public.users alter column phone drop not null;
--> statement-breakpoint
alter table public.users add constraint users_deleted_no_phone
  check (status <> 'deleted' or (phone is null and deleted_at is not null));
--> statement-breakpoint
alter table public.otp_codes drop constraint otp_codes_purpose_check;
--> statement-breakpoint
alter table public.otp_codes add constraint otp_codes_purpose_check
  check (purpose in ('login', 'contract_confirm', 'lookup', 'guarantor_confirm', 'account_delete'));
--> statement-breakpoint
-- Журнал удалений: повтор с тем же ключом (обрыв связи) отвечает «удалено», хотя
-- сессии уже нет. Только функциями; личных данных нет.
create table public.account_deletions (
  user_id uuid primary key references public.users (id),
  idempotency_key uuid not null unique,
  deleted_at timestamptz not null default now(),
  contracts int not null,
  open_debt boolean not null
);
--> statement-breakpoint
revoke all on public.account_deletions from app_api, app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- что будет
-- Экран «Удалить аккаунт»: можно ли, и что останется у магазина — договоры с
-- остатком по магазинам (только свои, по привязке человека к входу).
create or replace function public.client_account_deletion_info() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_staff boolean;
begin
  if public.app_surface() is distinct from 'client' or v_user is null then
    raise exception 'account: только приложение покупателя' using errcode = '42501';
  end if;
  v_staff := exists (select 1 from public.org_members m where m.user_id = v_user and m.status = 'active')
          or exists (select 1 from public.users u where u.id = v_user and u.platform_role is not null);
  return pg_catalog.jsonb_build_object(
    'blocked', case when v_staff and public.app_rule_bool('accountDeletion.blockIfStaff') then 'staff' end,
    'debts', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'store', o.name, 'contracts', d.n, 'remainingKop', d.remaining, 'overdueKop', d.overdue)
             order by o.name)
        from (select c.org_id, count(*)::int as n, sum(c.remaining_total)::bigint as remaining,
                     sum(c.overdue_amount)::bigint as overdue
                from public.contracts c join public.persons p on p.id = c.person_id
               where p.user_id = v_user and c.status = 'active' and c.remaining_total > 0
               group by c.org_id) d
        join public.orgs o on o.id = d.org_id), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.client_account_deletion_info() from public;
--> statement-breakpoint
grant execute on function public.client_account_deletion_info() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- код
-- Код удаления — на номер аккаунта; не чаще accountDeletion.codesPerDay в сутки.
create or replace function public.client_account_delete_start(p_otp uuid, p_hash text, p_ttl int, p_ip inet)
returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_user();
  v_phone text;
begin
  if (public.client_account_deletion_info() ->> 'blocked') is not null then
    raise exception 'account: сотрудник магазина' using errcode = 'RSA01';
  end if;
  select u.phone into v_phone from public.users u where u.id = v_user and u.status = 'active';
  if v_phone is null then
    raise exception 'account: аккаунта нет' using errcode = 'RS404';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_delete:' || v_user::text, 0));
  if (select count(*) from public.otp_codes o
       where o.purpose = 'account_delete' and o.context ->> 'userId' = v_user::text
         and o.created_at > now() - interval '1 day') >= public.app_rule_int('accountDeletion.codesPerDay') then
    raise exception 'account: много кодов за сутки' using errcode = 'RS429';
  end if;
  insert into public.otp_codes (id, phone, purpose, code_hash, ip, expires_at, context)
  values (p_otp, v_phone, 'account_delete', p_hash, p_ip, now() + pg_catalog.make_interval(secs => p_ttl),
          pg_catalog.jsonb_build_object('userId', v_user));
  return v_phone;
end
$$;
--> statement-breakpoint
revoke all on function public.client_account_delete_start(uuid, text, int, inet) from public;
--> statement-breakpoint
grant execute on function public.client_account_delete_start(uuid, text, int, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- удаление
-- Код уже сверен API (попытка засчитана, как при подписи договора); функция
-- проверяет, что это код удаления этого человека, гасит его и стирает данные.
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
  delete from public.otp_codes o
   where o.phone = (select u.phone from public.users u where u.id = v_user) and o.purpose = 'login';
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
--> statement-breakpoint
-- Повтор после удаления: сессии уже нет — ответ по ключу (его знает только
-- приложение, сделавшее запрос).
create or replace function public.account_deletion_replay(p_key uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$ select exists (select 1 from public.account_deletions d where d.idempotency_key = p_key) $$;
--> statement-breakpoint
revoke all on function public.account_deletion_replay(uuid) from public;
--> statement-breakpoint
grant execute on function public.account_deletion_replay(uuid) to app_api;
