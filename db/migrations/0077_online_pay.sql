-- =============================================================================
-- Миграция 0077 «online_pay» (14.11.2026; фаза 4, п. 1, D-135; план
-- docs/superpowers/plans/2026-11-14-phase-4-1-online-payment.md). Онлайн-оплата
-- взноса через ЮKassa магазина: деньги сразу на счёт магазина (D-015).
--
--  1. org_online_pay — подключение магазина: провайдер, shopId, секретный ключ
--     шифртекстом (AES-GCM в API, контекст «onlinepay:<org>»; база ключа не
--     видит). Пишут только функции (право org.onlinePay, аудит). Выключение
--     стирает шифртекст.
--  2. online_payments — попытка оплаты покупателем: new → pending → succeeded |
--     canceled | failed. Платёж проводится один раз (замок попытки, payment_id
--     уникален); ключ платежа — новый: id попытки знает покупатель. Деньги пришли, но в график не ложатся — problem.
--  3. Покупатель: client_online_pay_start / client_online_pay_set — только свой
--     договор (client.contracts.pay), магазин подключил и принимает платежи.
--  4. Уведомление и сверка (поверхность system, магазин в app.org_id):
--     online_pay_find, online_pay_prepare (замок договора, состояние для ядра),
--     online_pay_apply (то же разнесение, пересчёт, журнал и чек, что касса,
--     0017/0044), online_pay_cancel, online_pay_pending.
-- Подписанная цена не растёт: платёж не больше остатка (как касса), сумма у
-- провайдера = сумме попытки, иначе — не проводим.
-- =============================================================================

create table public.org_online_pay (
  org_id        uuid primary key references public.orgs(id),
  provider      text not null check (provider in ('yookassa', 'fake')),
  shop_id       text not null check (char_length(shop_id) between 1 and 64),
  secret_enc    bytea,
  receipts      boolean not null default false,
  test_mode     boolean not null default false,
  enabled       boolean not null default true,
  connected_by  uuid references public.users(id),
  connected_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (not enabled or provider = 'fake' or secret_enc is not null)
);
--> statement-breakpoint

create table public.online_payments (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references public.orgs(id),
  contract_id         uuid not null references public.contracts(id),
  person_id           uuid not null references public.persons(id),
  user_id             uuid not null references public.users(id),
  amount              bigint not null check (amount > 0),
  provider            text not null check (provider in ('yookassa', 'fake')),
  provider_payment_id text check (char_length(provider_payment_id) <= 100),
  confirmation_url    text check (char_length(confirmation_url) <= 2000),
  status              text not null default 'new'
                        check (status in ('new', 'pending', 'succeeded', 'canceled', 'failed')),
  idempotency_key     uuid not null unique,
  payment_id          uuid unique references public.payments(id),
  problem             text check (problem in ('exceeds_remaining', 'contract_closed', 'amount_mismatch', 'over_next',
                                               'test_payment', 'apply_failed')),
  error               text check (char_length(error) <= 300),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  finished_at         timestamptz,
  unique (provider, provider_payment_id),
  check (payment_id is null or (status = 'succeeded' and problem is null)),
  check (problem is null or status = 'succeeded')
);
--> statement-breakpoint
create index online_payments_contract on public.online_payments (contract_id, created_at desc);
--> statement-breakpoint
create index online_payments_org on public.online_payments (org_id, created_at desc);
--> statement-breakpoint
create index online_payments_pending on public.online_payments (created_at) where status in ('new', 'pending');
--> statement-breakpoint
create index online_payments_user on public.online_payments (user_id, created_at desc);
--> statement-breakpoint

alter table public.org_online_pay enable row level security;
--> statement-breakpoint
alter table public.online_payments enable row level security;
--> statement-breakpoint
create policy org_online_pay_business_read on public.org_online_pay for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy online_payments_business_read on public.online_payments for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy online_payments_client_read on public.online_payments for select
  using (public.app_surface() = 'client' and user_id = public.app_user()
         and exists (select 1 from public.contracts c where c.id = online_payments.contract_id));
--> statement-breakpoint
-- Б-1 (как 0044): заблокированный магазин не читает, приостановленный не пишет.
do $$
declare
  t text;
  read_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_open()))';
  write_ok constant text := '(public.app_surface() <> ''business'' or (select public.app_org_writable()))';
begin
  foreach t in array array['org_online_pay', 'online_payments'] loop
    execute format('create policy %I on public.%I as restrictive for select using %s', t || '_org_open', t, read_ok);
    execute format('create policy %I on public.%I as restrictive for insert with check %s', t || '_org_insert', t, write_ok);
    execute format('create policy %I on public.%I as restrictive for update using %s with check %s',
                   t || '_org_update', t, write_ok, write_ok);
    execute format('create policy %I on public.%I as restrictive for delete using %s', t || '_org_delete', t, write_ok);
  end loop;
end
$$;
--> statement-breakpoint
revoke all on public.org_online_pay from public;
--> statement-breakpoint
revoke all on public.online_payments from public;
--> statement-breakpoint
-- Шифртекст ключа роли API не виден вовсе: читают только функции ниже (ревью D-135, п. 9).
grant select (org_id, provider, shop_id, receipts, test_mode, enabled, connected_by, connected_at, updated_at)
  on public.org_online_pay to app_api;
--> statement-breakpoint
grant select on public.online_payments to app_api;
--> statement-breakpoint
revoke insert, update, delete on public.org_online_pay from app_system;
--> statement-breakpoint
revoke insert, update, delete on public.online_payments from app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин: подключить и выключить
-- Есть ли попытки магазина, которые ещё могут оплатить (сверка их проверяет).
create or replace function public.app_online_pay_waiting(p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.online_payments o
                  where o.org_id = p_org and o.status in ('new', 'pending')
                    and o.created_at > now() - pg_catalog.make_interval(days => public.app_rule_int('onlinePay.reconcileDays')))
$$;
--> statement-breakpoint
revoke all on function public.app_online_pay_waiting(uuid) from public;
--> statement-breakpoint

create or replace function public.org_online_pay_set(
  p_provider text, p_shop_id text, p_secret bytea, p_receipts boolean, p_test boolean)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('org.onlinePay');
  if p_provider is null or p_provider not in ('yookassa', 'fake')
     or pg_catalog.length(coalesce(pg_catalog.btrim(p_shop_id), '')) = 0
     or (p_provider <> 'fake' and p_secret is null) then
    raise exception 'online pay: провайдер, магазин и ключ' using errcode = '22023';
  end if;
  insert into public.org_online_pay (org_id, provider, shop_id, secret_enc, receipts, test_mode, enabled,
                                     connected_by, connected_at, updated_at)
  values (public.app_org(), p_provider, pg_catalog.btrim(p_shop_id), p_secret, coalesce(p_receipts, false),
          coalesce(p_test, false), true, public.app_user(), now(), now())
  on conflict (org_id) do update
     set provider = excluded.provider, shop_id = excluded.shop_id, secret_enc = excluded.secret_enc,
         receipts = excluded.receipts, test_mode = excluded.test_mode, enabled = true,
         connected_by = excluded.connected_by, connected_at = now(), updated_at = now();
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, meta)
  values (public.app_user(), public.app_org(), 'org.online_pay_on', 'org', public.app_org(),
          pg_catalog.jsonb_build_object('provider', p_provider, 'shopId', pg_catalog.btrim(p_shop_id),
                                        'test', coalesce(p_test, false)));
end
$$;
--> statement-breakpoint
revoke all on function public.org_online_pay_set(text, text, bytea, boolean, boolean) from public;
--> statement-breakpoint
grant execute on function public.org_online_pay_set(text, text, bytea, boolean, boolean) to app_api;
--> statement-breakpoint

create or replace function public.org_online_pay_disable() returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('org.onlinePay');
  -- Ключ стираем: выключенный магазин не держит секрет, подключить снова — ввести ключ.
  -- Но пока есть попытки, ждущие оплаты, ключ остаётся (только для проверки статуса —
  -- покупатель мог уже быть на странице ЮKassa); сотрёт сверка (online_pay_wipe_disabled).
  update public.org_online_pay a
     set enabled = false, updated_at = now(),
         secret_enc = case when public.app_online_pay_waiting(a.org_id) then a.secret_enc end
   where a.org_id = public.app_org() and a.enabled;
  if found then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id)
    values (public.app_user(), public.app_org(), 'org.online_pay_off', 'org', public.app_org());
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.org_online_pay_disable() from public;
--> statement-breakpoint
grant execute on function public.org_online_pay_disable() to app_api;
--> statement-breakpoint

-- Подключение магазина с секретом — внутренняя: только из функций ниже.
-- p_any — и выключенного (проверить статус висящей попытки), иначе только включённого.
create or replace function public.app_online_pay_account(p_org uuid, p_any boolean default false) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
           'provider', a.provider, 'shopId', a.shop_id,
           'secret', case when a.secret_enc is null then null else pg_catalog.encode(a.secret_enc, 'base64') end,
           'receipts', a.receipts, 'testMode', a.test_mode)
    from public.org_online_pay a
   where a.org_id = p_org and (a.enabled or (p_any and a.secret_enc is not null))
$$;
--> statement-breakpoint
revoke all on function public.app_online_pay_account(uuid, boolean) from public;
--> statement-breakpoint

create or replace function public.app_online_pay_json(o public.online_payments) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', o.id, 'orgId', o.org_id, 'contractId', o.contract_id, 'amountKop', o.amount,
    'provider', o.provider, 'providerPaymentId', o.provider_payment_id,
    'confirmationUrl', o.confirmation_url, 'status', o.status, 'paymentId', o.payment_id,
    'problem', o.problem, 'createdAt', o.created_at)
$$;
--> statement-breakpoint
revoke all on function public.app_online_pay_json(public.online_payments) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- покупатель: начать оплату
-- Что нужно API для создания платежа у провайдера: подключение (секрет —
-- шифртекст), номер договора, магазин, телефон покупателя для чека.
create or replace function public.app_online_pay_extra(c public.contracts) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'account', public.app_online_pay_account(c.org_id), 'number', c.number,
    'orgName', (select o.name from public.orgs o where o.id = c.org_id),
    'phone', (select oc.phone from public.org_clients oc where oc.org_id = c.org_id and oc.person_id = c.person_id))
$$;
--> statement-breakpoint
revoke all on function public.app_online_pay_extra(public.contracts) from public;
--> statement-breakpoint

create or replace function public.client_online_pay_start(p_contract uuid, p_amount bigint, p_key uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  o public.orgs;
  x public.online_payments;
  v_account jsonb;
  v_recent int;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null
     or public.app_person() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if p_key is null or p_amount is null then
    raise exception 'online pay: сумма и ключ' using errcode = '22023';
  end if;
  -- Только свой договор покупателя (не поручителя): client.contracts.pay.
  select * into c from public.contracts
   where id = p_contract and person_id = public.app_person()
     and id in (select public.app_client_contract_ids())
     and coalesce((public.app_rules() -> 'clientActions' -> 'client.contracts.pay') ? 'buyer', false);
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  -- Повтор нажатия: та же попытка; ключ с другим договором или суммой — отказ.
  select * into x from public.online_payments where idempotency_key = p_key;
  if x.id is not null then
    if x.contract_id <> p_contract or x.amount <> p_amount or x.user_id <> public.app_user() then
      raise exception 'online pay: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    -- Повтор: то же подключение, чтобы API довёл создание у провайдера (тот же ключ).
    return public.app_online_pay_json(x) || pg_catalog.jsonb_build_object('replay', true)
           || public.app_online_pay_extra(c);
  end if;
  if p_amount < public.app_rule_int('onlinePay.minKop') then
    raise exception 'online pay: сумма меньше наименьшей' using errcode = 'RSO03';
  end if;
  if c.status <> 'active' then
    raise exception 'online pay: договор не действует' using errcode = 'RS412';
  end if;
  if p_amount > c.remaining_total then
    raise exception 'online pay: больше остатка' using errcode = 'RSP02';
  end if;
  if not public.app_rule_bool('payments.overNextAllowed') and p_amount > coalesce(c.next_due_amount, 0) then
    raise exception 'online pay: больше очередного платежа' using errcode = 'RSP03';
  end if;
  select * into o from public.orgs where id = c.org_id;
  v_account := public.app_online_pay_account(c.org_id);
  if v_account is null or not public.app_status_can(o.status, 'paymentsRecord') then
    raise exception 'online pay: магазин не принимает онлайн-оплату' using errcode = 'RSO01';
  end if;
  -- Предел попыток в час — по очереди: параллельные нажатия не обходят его (ревью D-135, п. 7).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('online_pay:' || public.app_user()::text));
  select pg_catalog.count(*) into v_recent from public.online_payments
   where user_id = public.app_user() and created_at > now() - interval '1 hour';
  if v_recent >= public.app_rule_int('onlinePay.startsPerHour') then
    raise exception 'online pay: слишком часто' using errcode = 'RSO02';
  end if;
  insert into public.online_payments (org_id, contract_id, person_id, user_id, amount, provider, idempotency_key)
  values (c.org_id, c.id, c.person_id, public.app_user(), p_amount, v_account ->> 'provider', p_key)
  on conflict (idempotency_key) do nothing
  returning * into x;
  if x.id is null then
    -- Два одновременных нажатия с одним ключом: второе — повтор первого.
    select * into x from public.online_payments where idempotency_key = p_key;
    if x.contract_id <> p_contract or x.amount <> p_amount or x.user_id <> public.app_user() then
      raise exception 'online pay: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return public.app_online_pay_json(x) || pg_catalog.jsonb_build_object('replay', true)
           || public.app_online_pay_extra(c);
  end if;
  return public.app_online_pay_json(x) || pg_catalog.jsonb_build_object('replay', false)
         || public.app_online_pay_extra(c);
end
$$;
--> statement-breakpoint
revoke all on function public.client_online_pay_start(uuid, bigint, uuid) from public;
--> statement-breakpoint
grant execute on function public.client_online_pay_start(uuid, bigint, uuid) to app_api;
--> statement-breakpoint

-- Ответ провайдера на создание: id и ссылка оплаты или ошибка. Только своя новая попытка.
create or replace function public.client_online_pay_set(
  p_attempt uuid, p_provider_id text, p_url text, p_error text)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if p_provider_id is not null then
    update public.online_payments
       set status = 'pending', provider_payment_id = p_provider_id, confirmation_url = p_url,
           error = null, updated_at = now()
     where id = p_attempt and user_id = public.app_user() and status in ('new', 'failed');
  else
    update public.online_payments
       set status = 'failed', error = pg_catalog.left(coalesce(p_error, 'provider'), 300),
           updated_at = now(), finished_at = now()
     where id = p_attempt and user_id = public.app_user() and status = 'new';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.client_online_pay_set(uuid, text, text, text) from public;
--> statement-breakpoint
grant execute on function public.client_online_pay_set(uuid, text, text, text) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- уведомление и сверка (system)
create or replace function public.app_online_pay_system() returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_surface() is distinct from 'system' or public.app_user() is not null then
    raise exception 'online pay: только служебная задача' using errcode = '42501';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_online_pay_system() from public;
--> statement-breakpoint

-- Попытка по id или по id провайдера — с подключением магазина (секрет — шифртекст).
create or replace function public.online_pay_find(p_attempt uuid, p_provider text, p_provider_id text)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare x public.online_payments;
begin
  perform public.app_online_pay_system();
  if p_attempt is not null then
    select * into x from public.online_payments where id = p_attempt;
  else
    select * into x from public.online_payments where provider = p_provider and provider_payment_id = p_provider_id;
  end if;
  if x.id is null then return null; end if;
  -- Выключенный магазин: ключа нет — проверить у провайдера нечем (account = null).
  return public.app_online_pay_json(x) || pg_catalog.jsonb_build_object(
    'account', public.app_online_pay_account(x.org_id, true));
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_find(uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.online_pay_find(uuid, text, text) to app_api;
--> statement-breakpoint

-- Замок договора и попытки, состояние договора для ядра (как contractState кассы).
create or replace function public.online_pay_prepare(p_attempt uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  x public.online_payments;
  c public.contracts;
begin
  perform public.app_online_pay_system();
  select * into x from public.online_payments where id = p_attempt and org_id = public.app_org();
  if x.id is null then
    raise exception 'online pay: попытки нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(x.contract_id);
  select * into x from public.online_payments where id = p_attempt for update;
  return pg_catalog.jsonb_build_object(
    'attempt', public.app_online_pay_json(x),
    'contract', (
      select pg_catalog.jsonb_build_object(
        'id', c.id, 'number', c.number, 'status', c.status, 'remaining_total', c.remaining_total,
        'org_name', o.name,
        'allocation_order', coalesce(c.tariff_snapshot ->> 'allocationOrder', 'fifo'),
        'installments', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                    'seq', i.seq, 'due', i.due_date, 'amount', i.amount - i.waived_amount,
                                    'paid', i.paid_amount) order by i.due_date, i.seq)
                                    from public.installments i where i.contract_id = c.id and i.is_active), '[]'::jsonb))
        from public.orgs o where o.id = c.org_id));
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_prepare(uuid) from public;
--> statement-breakpoint
grant execute on function public.online_pay_prepare(uuid) to app_api;
--> statement-breakpoint

-- Провести: деньги у магазина подтверждены провайдером (сумма — от провайдера).
create or replace function public.online_pay_apply(
  p_attempt uuid, p_amount bigint, p_allocations jsonb, p_receipt text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  x public.online_payments;
  c public.contracts;
  v_problem text;
  v_id uuid;
  v_note uuid;
  v_phone text;
begin
  perform public.app_online_pay_system();
  select * into x from public.online_payments where id = p_attempt and org_id = public.app_org();
  if x.id is null then
    raise exception 'online pay: попытки нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(x.contract_id);
  select * into x from public.online_payments where id = p_attempt for update;
  if x.status = 'succeeded' then
    return pg_catalog.jsonb_build_object('paymentId', x.payment_id, 'notificationId', null,
                                         'replay', true, 'problem', x.problem);
  end if;
  -- Проводим только созданную у провайдера и ждущую оплаты (ревью D-135, п. 5).
  if x.status <> 'pending' or x.provider_payment_id is null then
    raise exception 'online pay: попытка не ждёт оплаты' using errcode = 'RS412';
  end if;
  if p_amount is distinct from x.amount then
    v_problem := 'amount_mismatch';
  elsif c.status <> 'active' then
    v_problem := 'contract_closed';
  elsif x.amount > c.remaining_total then
    v_problem := 'exceeds_remaining';
  elsif not public.app_rule_bool('payments.overNextAllowed') and x.amount > coalesce(c.next_due_amount, 0) then
    v_problem := 'over_next';
  end if;
  if v_problem is not null then
    -- Деньги у магазина, в график не ложатся: владелец возвращает их в ЮKassa.
    update public.online_payments
       set status = 'succeeded', problem = v_problem, updated_at = now(), finished_at = now()
     where id = x.id;
    perform public.app_contract_event(c, 'payment.online_problem', pg_catalog.jsonb_build_object(
      'onlinePaymentId', x.id, 'amountKop', x.amount, 'providerAmountKop', p_amount, 'problem', v_problem));
    return pg_catalog.jsonb_build_object('paymentId', null, 'notificationId', null, 'replay', false,
                                         'problem', v_problem);
  end if;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               received_by, idempotency_key, kind, confirmed_at)
  values (c.org_id, c.id, x.amount, public.app_business_day(now()), 'online', 'online', 'confirmed',
          null, gen_random_uuid(), 'regular', now())
  returning id into v_id;
  perform public.app_payment_allocate(c, v_id, p_allocations);
  c := public.app_contract_recalc(c.id);
  perform public.app_contract_event(c, 'payment.accepted', pg_catalog.jsonb_build_object(
    'paymentId', v_id, 'amountKop', x.amount, 'method', 'online', 'allocations', p_allocations,
    'remainingKop', c.remaining_total, 'online', true, 'provider', x.provider,
    'providerPaymentId', x.provider_payment_id));
  update public.online_payments
     set status = 'succeeded', payment_id = v_id, updated_at = now(), finished_at = now()
   where id = x.id;
  v_note := public.app_payment_receipt(c, v_id, p_receipt);
  -- Чек отправляет API (как у кассы): номер — из очереди, служебной задаче таблица не видна.
  select n.phone into v_phone from public.notifications n where n.id = v_note;
  return pg_catalog.jsonb_build_object('paymentId', v_id, 'notificationId', v_note, 'replay', false,
                                       'problem', null, 'receiptPhone', v_phone);
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_apply(uuid, bigint, jsonb, text) from public;
--> statement-breakpoint
grant execute on function public.online_pay_apply(uuid, bigint, jsonb, text) to app_api;
--> statement-breakpoint

-- Провайдер отменил (покупатель ушёл, банк отказал) — окончательно.
create or replace function public.online_pay_cancel(p_attempt uuid, p_reason text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_online_pay_system();
  update public.online_payments
     set status = 'canceled', error = pg_catalog.left(coalesce(p_reason, 'canceled'), 300),
         updated_at = now(), finished_at = now()
   where id = p_attempt and status in ('new', 'pending', 'failed');
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_cancel(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.online_pay_cancel(uuid, text) to app_api;
--> statement-breakpoint

-- Сверка: висящие попытки старше p_after и не старше p_days дней.
create or replace function public.online_pay_pending(p_after interval, p_days int, p_limit int)
returns setof uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_online_pay_system();
  return query
    select o.id from public.online_payments o
     where o.status = 'pending' and o.provider_payment_id is not null
       and o.created_at < now() - p_after and o.created_at > now() - pg_catalog.make_interval(days => p_days)
     order by o.created_at limit p_limit;
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_pending(interval, int, int) from public;
--> statement-breakpoint
grant execute on function public.online_pay_pending(interval, int, int) to app_api;
--> statement-breakpoint

-- Покупателю: показывать ли «Оплатить» — свой действующий договор, магазин
-- подключил и принимает платежи. Подробностей подключения покупатель не видит.
create or replace function public.client_online_pay_available(p_contract uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1 from public.contracts c join public.orgs o on o.id = c.org_id
      join public.org_online_pay a on a.org_id = c.org_id and a.enabled
     where c.id = p_contract and c.status = 'active' and c.person_id = public.app_person()
       and public.app_surface() = 'client'
       and c.id in (select public.app_client_contract_ids())
       and coalesce((public.app_rules() -> 'clientActions' -> 'client.contracts.pay') ? 'buyer', false)
       and public.app_status_can(o.status, 'paymentsRecord'))
$$;
--> statement-breakpoint
revoke all on function public.client_online_pay_available(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_online_pay_available(uuid) to app_api;
--> statement-breakpoint

-- Деньги у провайдера подтверждены, а провести нельзя (тестовый платёж на
-- проде, сбой разнесения): не висеть «ждёт оплаты», а показать владельцу.
create or replace function public.online_pay_flag(p_attempt uuid, p_problem text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  x public.online_payments;
  c public.contracts;
begin
  perform public.app_online_pay_system();
  select * into x from public.online_payments where id = p_attempt and org_id = public.app_org();
  if x.id is null then
    raise exception 'online pay: попытки нет' using errcode = 'RS404';
  end if;
  c := public.app_contract_lock(x.contract_id);
  update public.online_payments
     set status = 'succeeded', problem = p_problem, updated_at = now(), finished_at = now()
   where id = p_attempt and status in ('new', 'pending', 'failed') and payment_id is null
  returning * into x;
  if found then
    perform public.app_contract_event(c, 'payment.online_problem', pg_catalog.jsonb_build_object(
      'onlinePaymentId', x.id, 'amountKop', x.amount, 'problem', p_problem));
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_flag(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.online_pay_flag(uuid, text) to app_api;
--> statement-breakpoint

-- Сверка: выключенным магазинам, у которых больше нет ждущих попыток, стереть ключ.
create or replace function public.online_pay_wipe_disabled() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_n int;
begin
  perform public.app_online_pay_system();
  update public.org_online_pay a set secret_enc = null, updated_at = now()
   where not a.enabled and a.secret_enc is not null and not public.app_online_pay_waiting(a.org_id);
  get diagnostics v_n = row_count;
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.online_pay_wipe_disabled() from public;
--> statement-breakpoint
grant execute on function public.online_pay_wipe_disabled() to app_api;
