-- =============================================================================
-- Миграция 0044 «offline_payments_similar» (цикл 13: разборы «Нет сети» и
-- «Сотрудник ошибся или схитрил», D-092).
--
--  1. Приём без сети: payment_accept принимает время приёма на телефоне
--     (device_recorded_at, был с 0000) и телефон (device_id). Время — не позже
--     «сейчас + offline.acceptFutureToleranceMinutes» и не раньше «сейчас −
--     offline.acceptMaxAgeHours»: иначе RSP09 / RSP10 (часы врут или очередь
--     пролежала слишком долго — владелец вносит сам). День платежа — бизнес-день
--     времени приёма, а не отправки.
--  2. Похожий приём (D-092): тот же договор, та же сумма, тот же бизнес-день,
--     прошлый приём не отменён — второй НЕ отклоняется (настоящие деньги могли
--     прийти дважды), а помечается similar_to / similar_status = 'open'; в
--     журнале договора — payment.similar. Владелец в «Сегодня» решает:
--     «Это разные платежи» — payment_similar_resolve (similar_status =
--     'different', с причиной) или «Сторно второго» — обычное сторно с причиной
--     «дубль» (сторнированный из очереди уходит сам). Подписанная цена не растёт:
--     лишнее ложится на следующие платежи по правилам ядра, как любой платёж.
--  3. Отклонённый приём без сети (договор уже закрыт другим приёмом, больше
--     остатка, договора нет): сервер не теряет его молча — payment_rejections
--     (кто, когда, сколько, почему) и та же очередь «Проверьте» у владельца:
--     деньги у кассира, их нужно вернуть клиенту или внести иначе.
--  4. payments_frozen_guard: телефон и связь «похожий» не меняются после записи.
--
-- Столбцы contracts.pd_consent_version / client_* drizzle-kit предложил по старому
-- снимку — они есть с 0021/0023, здесь не добавляются.
-- =============================================================================

ALTER TABLE "payments" ADD COLUMN "device_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "similar_to" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "similar_status" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "similar_note" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "similar_by" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "similar_at" timestamp with time zone;--> statement-breakpoint
alter table public.payments
  add constraint payments_similar_to_fkey foreign key (similar_to) references public.payments(id),
  add constraint payments_similar_by_fkey foreign key (similar_by) references public.users(id),
  add constraint payments_similar_status_check check (similar_status in ('open', 'different')),
  add constraint payments_similar_check check (
    (similar_to is null) = (similar_status is null)
    and (similar_status is distinct from 'different' or (similar_by is not null and similar_at is not null))
    and char_length(coalesce(similar_note, '')) <= 500);
--> statement-breakpoint
create index payments_similar_open on public.payments (org_id) where similar_status = 'open';
--> statement-breakpoint
create index payments_contract_day on public.payments (contract_id, paid_on, amount);
--> statement-breakpoint

create or replace function public.payments_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if (new.org_id, new.contract_id, new.amount, new.paid_on, new.method, new.source, new.idempotency_key,
      new.kind, new.created_at, new.device_recorded_at, new.device_id, new.similar_to)
     is distinct from (old.org_id, old.contract_id, old.amount, old.paid_on, old.method, old.source,
      old.idempotency_key, old.kind, old.created_at, old.device_recorded_at, old.device_id, old.similar_to) then
    raise exception 'Платёж %: сумма, договор и дата не меняются — только сторно', old.id using errcode = 'RS412';
  end if;
  return new;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- отклонённые приёмы без сети
create table public.payment_rejections (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references public.orgs(id),
  contract_id        uuid references public.contracts(id),
  amount             bigint not null check (amount > 0),
  method             text not null,
  idempotency_key    uuid not null unique,
  received_by        uuid not null references public.users(id),
  device_id          uuid,
  device_recorded_at timestamptz not null,
  code               text not null check (char_length(code) <= 60),
  created_at         timestamptz not null default now(),
  resolved_at        timestamptz,
  resolved_by        uuid references public.users(id),
  resolved_note      text check (char_length(coalesce(resolved_note, '')) <= 500),
  check ((resolved_at is null) = (resolved_by is null))
);
--> statement-breakpoint
create index payment_rejections_open on public.payment_rejections (org_id) where resolved_at is null;
--> statement-breakpoint
alter table public.payment_rejections enable row level security;
--> statement-breakpoint
create policy payment_rejections_business_read on public.payment_rejections for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0025, 0041).
do $$
declare
  t text := 'payment_rejections';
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
revoke all on public.payment_rejections from public;
--> statement-breakpoint
grant select on public.payment_rejections to app_api;
--> statement-breakpoint
revoke insert, update, delete on public.payment_rejections from app_system;
--> statement-breakpoint

-- ---------------------------------------------------------------- приём: время телефона и похожий приём
drop function public.payment_accept(uuid, bigint, text, uuid, jsonb, text, text);
--> statement-breakpoint
create function public.payment_accept(
  p_contract uuid, p_amount bigint, p_method text, p_key uuid, p_allocations jsonb,
  p_comment text, p_receipt text, p_device_at timestamptz default null, p_device uuid default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  p public.payments;
  v_id uuid;
  v_note uuid;
  v_day date;
  v_similar uuid;
begin
  perform public.app_action_guard('payments.accept');
  if p_key is null then
    raise exception 'payments: нужен ключ повтора' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_method is null
     or not (public.app_rule('payments.methods') ? p_method)
     or pg_catalog.length(coalesce(p_comment, '')) > public.app_rule_int('payments.commentMax') then
    raise exception 'payments: сумма, способ или комментарий' using errcode = '22023';
  end if;
  -- Замок договора — до проверки ключа: параллельное двойное нажатие ждёт здесь.
  c := public.app_contract_lock(p_contract);
  select * into p from public.payments where idempotency_key = p_key;
  if p.id is not null then
    if p.contract_id <> p_contract or p.amount <> p_amount or p.method <> p_method
       or p.kind <> 'regular' or p.source <> 'merchant' then
      raise exception 'payments: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return pg_catalog.jsonb_build_object('paymentId', p.id, 'notificationId', null, 'replay', true,
                                         'similar', p.similar_status is not distinct from 'open');
  end if;
  -- Приём без сети: время телефона — в окне правил (часы и срок очереди).
  if p_device_at is not null then
    if p_device_at > now() + pg_catalog.make_interval(
         mins => public.app_rule_int('offline.acceptFutureToleranceMinutes')) then
      raise exception 'payments: время приёма в будущем' using errcode = 'RSP09';
    end if;
    if p_device_at < now() - pg_catalog.make_interval(hours => public.app_rule_int('offline.acceptMaxAgeHours')) then
      raise exception 'payments: принят слишком давно' using errcode = 'RSP10';
    end if;
    if not (public.app_rule('offline.methods') ? p_method) then
      raise exception 'payments: без сети — только наличные' using errcode = '22023';
    end if;
  end if;
  if c.status <> 'active' then
    raise exception 'payments: договор не действует' using errcode = 'RS412';
  end if;
  if p_amount > c.remaining_total then
    raise exception 'payments: больше остатка' using errcode = 'RSP02';
  end if;
  if not public.app_rule_bool('payments.overNextAllowed') and p_amount > coalesce(c.next_due_amount, 0) then
    raise exception 'payments: больше очередного платежа' using errcode = 'RSP03';
  end if;
  v_day := public.app_business_day(coalesce(p_device_at, now()));
  -- D-092: такой же приём в этот день уже есть и не отменён — не отклоняем, помечаем.
  select q.id into v_similar from public.payments q
   where q.contract_id = p_contract and q.amount = p_amount and q.paid_on = v_day
     and q.kind = 'regular' and q.status = 'confirmed'
   order by q.created_at, q.id limit 1;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               received_by, idempotency_key, kind, comment, confirmed_at,
                               device_recorded_at, device_id, similar_to, similar_status)
  values (c.org_id, p_contract, p_amount, v_day, p_method, 'merchant', 'confirmed',
          public.app_user(), p_key, 'regular', nullif(p_comment, ''), now(),
          p_device_at, p_device, v_similar, case when v_similar is null then null else 'open' end)
  returning id into v_id;
  perform public.app_payment_allocate(c, v_id, p_allocations);
  c := public.app_contract_recalc(p_contract);
  perform public.app_contract_event(c, 'payment.accepted', pg_catalog.jsonb_build_object(
    'paymentId', v_id, 'amountKop', p_amount, 'method', p_method, 'allocations', p_allocations,
    'remainingKop', c.remaining_total, 'deviceAt', p_device_at));
  if v_similar is not null then
    perform public.app_contract_event(c, 'payment.similar', pg_catalog.jsonb_build_object(
      'paymentId', v_id, 'similarTo', v_similar, 'amountKop', p_amount));
  end if;
  v_note := public.app_payment_receipt(c, v_id, p_receipt);
  return pg_catalog.jsonb_build_object('paymentId', v_id, 'notificationId', v_note, 'replay', false,
                                       'similar', v_similar is not null);
end
$$;
--> statement-breakpoint
revoke all on function public.payment_accept(uuid, bigint, text, uuid, jsonb, text, text, timestamptz, uuid) from public;
--> statement-breakpoint
grant execute on function public.payment_accept(uuid, bigint, text, uuid, jsonb, text, text, timestamptz, uuid) to app_api;
--> statement-breakpoint

-- «Это разные платежи» (D-092): владелец проверил — два настоящих приёма.
create or replace function public.payment_similar_resolve(p_payment uuid, p_note text)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.payments;
  c public.contracts;
begin
  perform public.app_action_guard('payments.reviewSimilar');
  if pg_catalog.length(coalesce(pg_catalog.btrim(p_note), '')) = 0 or pg_catalog.length(p_note) > 500 then
    raise exception 'payments: нужна причина' using errcode = 'RSP06';
  end if;
  select * into p from public.payments where id = p_payment and org_id = public.app_org();
  if p.id is null then
    raise exception 'payments: нет платежа' using errcode = 'P0002';
  end if;
  c := public.app_contract_lock(p.contract_id);
  select * into p from public.payments where id = p_payment;
  if p.similar_status is distinct from 'open' or p.status <> 'confirmed' then
    return; -- уже решено (повтор нажатия) или сторнирован
  end if;
  update public.payments
     set similar_status = 'different', similar_note = pg_catalog.btrim(p_note),
         similar_by = public.app_user(), similar_at = now()
   where id = p_payment;
  perform public.app_contract_event(c, 'payment.similar_resolved', pg_catalog.jsonb_build_object(
    'paymentId', p_payment, 'decision', 'different', 'note', pg_catalog.btrim(p_note)));
end
$$;
--> statement-breakpoint
revoke all on function public.payment_similar_resolve(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.payment_similar_resolve(uuid, text) to app_api;
--> statement-breakpoint

-- Отклонённый приём без сети — записать (не молча). Повтор того же ключа — та же запись.
create or replace function public.payment_rejection_record(
  p_contract uuid, p_amount bigint, p_method text, p_key uuid, p_device_at timestamptz,
  p_device uuid, p_code text)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_contract uuid;
begin
  perform public.app_action_guard('payments.accept');
  if p_key is null or p_amount is null or p_amount <= 0 or p_device_at is null then
    raise exception 'payments: ключ, сумма и время приёма' using errcode = '22023';
  end if;
  select id into v_id from public.payment_rejections where idempotency_key = p_key;
  if v_id is not null then
    return v_id;
  end if;
  -- Договор — только свой; чужой или удалённый — запись без договора.
  select id into v_contract from public.contracts where id = p_contract and org_id = public.app_org();
  insert into public.payment_rejections (org_id, contract_id, amount, method, idempotency_key,
                                         received_by, device_id, device_recorded_at, code)
  values (public.app_org(), v_contract, p_amount, pg_catalog.left(coalesce(p_method, ''), 30), p_key,
          public.app_user(), p_device, p_device_at, pg_catalog.left(p_code, 60))
  returning id into v_id;
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.payment_rejection_record(uuid, bigint, text, uuid, timestamptz, uuid, text) from public;
--> statement-breakpoint
grant execute on function public.payment_rejection_record(uuid, bigint, text, uuid, timestamptz, uuid, text) to app_api;
--> statement-breakpoint

-- «Разобрался» по отклонённому приёму: деньги вернули клиенту или внесли иначе.
create or replace function public.payment_rejection_resolve(p_id uuid, p_note text)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('payments.reviewSimilar');
  if pg_catalog.length(coalesce(pg_catalog.btrim(p_note), '')) = 0 or pg_catalog.length(p_note) > 500 then
    raise exception 'payments: нужна причина' using errcode = 'RSP06';
  end if;
  update public.payment_rejections
     set resolved_at = now(), resolved_by = public.app_user(), resolved_note = pg_catalog.btrim(p_note)
   where id = p_id and org_id = public.app_org() and resolved_at is null;
end
$$;
--> statement-breakpoint
revoke all on function public.payment_rejection_resolve(uuid, text) from public;
--> statement-breakpoint
grant execute on function public.payment_rejection_resolve(uuid, text) to app_api;
--> statement-breakpoint

-- «Проверьте» в «Сегодня» владельца: имена клиентов — только своего магазина
-- (persons закрыта от роли API, как в org_forecast_rows), до 50 строк каждого вида.
create or replace function public.org_today_checks() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid;
  v_similar jsonb;
  v_rejected jsonb;
begin
  perform public.app_action_guard('payments.reviewSimilar');
  v_org := public.app_org();
  select coalesce(pg_catalog.jsonb_agg(x order by x.created desc), '[]'::jsonb) into v_similar from (
    select p.id, p.contract_id as "contractId", c.number, pe.last_name as "lastName",
           pe.first_name as "firstName", p.amount, p.created_at as created,
           u1.display_name as by1, coalesce(q.device_recorded_at, q.confirmed_at) as at1,
           q.device_recorded_at is not null as off1,
           u2.display_name as by2, coalesce(p.device_recorded_at, p.confirmed_at) as at2,
           p.device_recorded_at is not null as off2
      from public.payments p
      join public.payments q on q.id = p.similar_to
      join public.contracts c on c.id = p.contract_id
      join public.persons pe on pe.id = c.person_id
      left join public.users u1 on u1.id = q.received_by
      left join public.users u2 on u2.id = p.received_by
     where p.org_id = v_org and p.similar_status = 'open' and p.status = 'confirmed'
     order by p.created_at desc limit 50) x;
  select coalesce(pg_catalog.jsonb_agg(x order by x.created desc), '[]'::jsonb) into v_rejected from (
    select r.id, r.contract_id as "contractId", c.number, pe.last_name as "lastName",
           pe.first_name as "firstName", r.amount, r.code, r.created_at as created,
           u.display_name as by2, r.device_recorded_at as at2
      from public.payment_rejections r
      left join public.contracts c on c.id = r.contract_id and c.org_id = v_org
      left join public.persons pe on pe.id = c.person_id
      left join public.users u on u.id = r.received_by
     where r.org_id = v_org and r.resolved_at is null
     order by r.created_at desc limit 50) x;
  return pg_catalog.jsonb_build_object('similar', v_similar, 'rejected', v_rejected);
end
$$;
--> statement-breakpoint
revoke all on function public.org_today_checks() from public;
--> statement-breakpoint
grant execute on function public.org_today_checks() to app_api;
