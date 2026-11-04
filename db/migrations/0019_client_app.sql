-- =============================================================================
-- Миграция 0019 «client_app»: приложение покупателя (E1.6, D-079; план
-- docs/superpowers/plans/2026-11-04-e1-6-client-app.md).
--
--   * org_payment_details — куда покупатель переводит деньги: СБП (телефон,
--     банк, получатель), карта (необязательно), наличные в магазине (адрес,
--     часы), подсказка к переводу. Пишет только org_payment_details_set
--     (право org.paymentDetails.edit — владелец; магазин может менять данные),
--     каждая правка — в аудит. Читают сотрудники своего магазина; покупатель —
--     только в составе своего договора (client_contract).
--   * Привязка по номеру (D-079): номер подтверждён входом; второе
--     доказательство — 4 последние цифры паспорта (без паспорта — дата
--     рождения). Подтверждение действует на сессию (sessions.identity_verified_at,
--     ставит API): номер мог сменить владельца. Неверные попытки — в аудит,
--     не больше client.identity.maxFailsDay в московские сутки.
--   * Покупатель читает только функциями ниже: явные поля, только договоры,
--     где он сторона из clientActions (сейчас — покупатель), без inn, settings,
--     паспорта, телефонов сотрудников и внутренних комментариев.
--   * «Я оплатил»: лимит частоты (payments.claimsPerContractDay,
--     payments.claimsPendingPerContract) и типы файла — из правил; чужой и
--     несуществующий договор — один код (RSP07 → API отвечает 404).
-- Коды ошибок: 42501 — не та поверхность или нет права; 22023 — неверные
-- данные; RS404 — нет договора; RSP08 — слишком часто «я оплатил»; RSI01 —
-- исчерпаны попытки подтвердить личность.
-- =============================================================================

-- ---------------------------------------------------------------- реквизиты
create table public.org_payment_details (
  org_id        uuid primary key references public.orgs (id) on delete cascade,
  sbp_phone     text check (sbp_phone ~ '^\+7\d{10}$'),
  sbp_bank      text check (pg_catalog.length(sbp_bank) between 1 and 60),
  recipient     text check (pg_catalog.length(recipient) between 1 and 80),
  card_number   text check (card_number ~ '^\d{16,19}$'),
  cash_address  text check (pg_catalog.length(cash_address) between 1 and 300),
  cash_hours    text check (pg_catalog.length(cash_hours) between 1 and 100),
  note          text check (pg_catalog.length(note) between 1 and 200),
  updated_by    uuid references public.users (id),
  updated_at    timestamptz not null default now(),
  -- СБП — тремя полями сразу: номер без банка и получателя покупателю не поможет.
  check ((sbp_phone is null) = (sbp_bank is null) and (sbp_phone is null) = (recipient is null))
);
--> statement-breakpoint
alter table public.org_payment_details enable row level security;
--> statement-breakpoint
create policy org_payment_details_business_read on public.org_payment_details for select
  using (public.app_surface() = 'business' and org_id = public.app_org());
--> statement-breakpoint
create policy org_payment_details_admin_read on public.org_payment_details for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
do $$
declare
  t text := 'org_payment_details';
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
-- Роль API реквизиты только читает: куда переводят деньги, меняет функция с правом и аудитом.
revoke insert, update, delete on public.org_payment_details from app_api;
--> statement-breakpoint
grant select on public.org_payment_details to app_api;
--> statement-breakpoint

create or replace function public.org_payment_details_set(
  p_sbp_phone text, p_sbp_bank text, p_recipient text, p_card text,
  p_cash_address text, p_cash_hours text, p_note text, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_before jsonb;
begin
  perform public.app_action_guard('org.paymentDetails.edit');
  select pg_catalog.to_jsonb(d) - 'updated_at' - 'updated_by' into v_before
    from public.org_payment_details d where d.org_id = public.app_org();
  insert into public.org_payment_details (org_id, sbp_phone, sbp_bank, recipient, card_number,
                                          cash_address, cash_hours, note, updated_by, updated_at)
  values (public.app_org(), nullif(p_sbp_phone, ''), nullif(btrim(p_sbp_bank), ''),
          nullif(btrim(p_recipient), ''), nullif(p_card, ''), nullif(btrim(p_cash_address), ''),
          nullif(btrim(p_cash_hours), ''), nullif(btrim(p_note), ''), public.app_user(), now())
  on conflict (org_id) do update set
    sbp_phone = excluded.sbp_phone, sbp_bank = excluded.sbp_bank, recipient = excluded.recipient,
    card_number = excluded.card_number, cash_address = excluded.cash_address,
    cash_hours = excluded.cash_hours, note = excluded.note,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  -- В журнал — что изменилось; номер карты — только последние 4 цифры.
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), public.app_org(), 'org.payment_details', 'org', public.app_org(), p_ip,
          pg_catalog.jsonb_build_object(
            'had', v_before is not null,
            'sbpPhoneTail', pg_catalog.right(coalesce(p_sbp_phone, ''), 4),
            'cardTail', pg_catalog.right(coalesce(p_card, ''), 4),
            'cash', p_cash_address is not null and btrim(p_cash_address) <> ''));
end
$$;
--> statement-breakpoint
revoke all on function public.org_payment_details_set(text, text, text, text, text, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_payment_details_set(text, text, text, text, text, text, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- привязка (D-079)
alter table public.sessions add column identity_verified_at timestamptz;
--> statement-breakpoint

-- Люди с номером вошедшего, ещё ни к кому не привязанные.
create or replace function public.app_identity_candidates() returns setof public.persons
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select p.* from public.persons p
   where p.user_id is null and p.status = 'active'
     and exists (select 1 from public.person_phones ph join public.users u on u.phone = ph.phone
                  where ph.person_id = p.id and u.id = public.app_user())
   order by p.created_at, p.id
$$;
--> statement-breakpoint
revoke all on function public.app_identity_candidates() from public;
--> statement-breakpoint

-- «М*** А***» — первая буква имени и фамилии.
create or replace function public.app_name_mask(p_first text, p_last text) returns text
language sql immutable
set search_path = pg_catalog, pg_temp
as $$ select pg_catalog.upper(pg_catalog.left(p_first, 1)) || '*** ' || pg_catalog.upper(pg_catalog.left(p_last, 1)) || '***' $$;
--> statement-breakpoint

-- Что показать на первом входе: человек уже привязан или кого нашли по
-- номеру (только маска имени) и чем подтвердить.
create or replace function public.client_identity_state() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.persons;
  v_fails int;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into p from public.persons where id = public.app_person();
  if p.id is null then
    select * into p from public.app_identity_candidates() limit 1;
  end if;
  select count(*) into v_fails from public.audit_log a
   where a.actor_user_id = public.app_user() and a.action = 'client.identity_failed'
     and a.created_at >= (public.app_msk_today()::timestamp at time zone 'Europe/Moscow');
  return pg_catalog.jsonb_build_object(
    'linked', public.app_person() is not null,
    'found', p.id is not null,
    'maskedName', case when p.id is null then null else public.app_name_mask(p.first_name, p.last_name) end,
    'check', case when p.id is null then null
                  when p.passport_tail is not null then 'passport'
                  when p.birth_date is not null then 'birth_date'
                  else 'store' end,
    'attemptsLeft', greatest(public.app_rule_int('client.identity.maxFailsDay') - v_fails, 0));
end
$$;
--> statement-breakpoint
revoke all on function public.client_identity_state() from public;
--> statement-breakpoint
grant execute on function public.client_identity_state() to app_api;
--> statement-breakpoint

-- Подтвердить: 4 цифры паспорта или дата рождения. Совпало — человек
-- привязан (если ещё не был); API отмечает сессию. Не совпало — попытка в аудит.
create or replace function public.client_identity_verify(p_tail text, p_birth date, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_person();
  v_match uuid;
  v_fails int;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  -- Попытки одного человека — по очереди: два запроса сразу не обойдут лимит.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('identity:' || public.app_user()::text));
  select count(*) into v_fails from public.audit_log a
   where a.actor_user_id = public.app_user() and a.action = 'client.identity_failed'
     and a.created_at >= (public.app_msk_today()::timestamp at time zone 'Europe/Moscow');
  if v_fails >= public.app_rule_int('client.identity.maxFailsDay') then
    raise exception 'client: попытки на сегодня закончились' using errcode = 'RSI01';
  end if;
  select p.id into v_match
    from public.persons p
   where (p.id = v_person or (v_person is null and p.id in (select id from public.app_identity_candidates())))
     and ((p.passport_tail is not null and p.passport_tail = p_tail)
          or (p.passport_tail is null and p.birth_date is not null and p.birth_date = p_birth))
   order by p.created_at limit 1;
  if v_match is null then
    insert into public.audit_log (actor_user_id, action, entity, ip, meta)
    values (public.app_user(), 'client.identity_failed', 'person', p_ip,
            pg_catalog.jsonb_build_object('linked', v_person is not null));
    return pg_catalog.jsonb_build_object('ok', false,
      'attemptsLeft', greatest(public.app_rule_int('client.identity.maxFailsDay') - v_fails - 1, 0));
  end if;
  if v_person is null then
    update public.persons set user_id = public.app_user() where id = v_match and user_id is null;
  end if;
  insert into public.audit_log (actor_user_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), case when v_person is null then 'client.identity_linked' else 'client.identity_verified' end,
          'person', v_match, p_ip, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true, 'attemptsLeft', null);
end
$$;
--> statement-breakpoint
revoke all on function public.client_identity_verify(text, date, inet) from public;
--> statement-breakpoint
grant execute on function public.client_identity_verify(text, date, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- чтение покупателя
-- Договоры, которые покупатель видит: сторона по правилам clientActions и
-- статус из client.contractStatuses.
create or replace function public.app_client_contract_ids() returns setof uuid
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id from public.contracts c
   where public.app_surface() = 'client' and public.app_person() is not null
     and c.status = any (select pg_catalog.jsonb_array_elements_text(public.app_rule('client.contractStatuses')))
     and ((c.person_id = public.app_person()
              and (public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'buyer')
          or ((public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'guarantor'
              and exists (select 1 from public.contract_guarantors g
                           where g.contract_id = c.id and g.person_id = public.app_person())))
$$;
--> statement-breakpoint
revoke all on function public.app_client_contract_ids() from public;
--> statement-breakpoint

-- Сколько «я оплатил» ждёт магазина по договору.
create or replace function public.app_client_pending_kop(p_contract uuid) returns bigint
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(sum(p.amount), 0)::bigint from public.payments p
   where p.contract_id = p_contract and p.source = 'client_report' and p.status = 'pending'
$$;
--> statement-breakpoint
revoke all on function public.app_client_pending_kop(uuid) from public;
--> statement-breakpoint

create or replace function public.app_client_contract_row(c public.contracts) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', c.id, 'number', c.number, 'status', c.status,
    'store', (select pg_catalog.jsonb_build_object('id', o.id, 'name', o.name) from public.orgs o where o.id = c.org_id),
    'title', (select i.name from public.contract_items i where i.contract_id = c.id order by i.amount desc, i.name limit 1),
    'itemsCount', (select count(*) from public.contract_items i where i.contract_id = c.id),
    'installmentsTotalKop', c.installments_total,
    'paidKop', c.paid_total + c.waived_total,
    'remainingKop', c.remaining_total,
    'installmentsCount', (select count(*) from public.installments i where i.contract_id = c.id and i.is_active),
    'installmentsPaid', (select count(*) from public.installments i where i.contract_id = c.id and i.is_active
                          and i.paid_amount + i.waived_amount >= i.amount),
    'nextDueDate', c.next_due_date,
    'nextDueKop', c.next_due_amount,
    'overdueKop', c.overdue_amount,
    'overdueDays', c.overdue_days,
    'pendingKop', public.app_client_pending_kop(c.id),
    'activatedAt', c.activated_at,
    'closedAt', c.closed_at)
$$;
--> statement-breakpoint
revoke all on function public.app_client_contract_row(public.contracts) from public;
--> statement-breakpoint

-- «Рассрочки»: сводка и договоры. Суммы — выводимые поля договора
-- (app_contract_recalc, 0017), второй формулы остатка и просрочки нет.
create or replace function public.client_contracts() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rows jsonb;
  v_next jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(public.app_client_contract_row(c)
                    order by (c.status in ('active', 'awaiting_signature')) desc, c.next_due_date nulls last,
                             c.activated_at desc nulls last, c.number), '[]'::jsonb)
    into v_rows
    from public.contracts c where c.id in (select public.app_client_contract_ids());
  select pg_catalog.jsonb_build_object('contractId', c.id, 'number', c.number, 'date', c.next_due_date,
           'amountKop', c.next_due_amount,
           'store', (select o.name from public.orgs o where o.id = c.org_id))
    into v_next
    from public.contracts c
   where c.id in (select public.app_client_contract_ids()) and c.status = 'active' and c.next_due_date is not null
   order by c.next_due_date, c.number limit 1;
  return pg_catalog.jsonb_build_object(
    'summary', (select pg_catalog.jsonb_build_object(
        'remainingKop', coalesce(sum(c.remaining_total) filter (where c.status = 'active'), 0),
        'overdueKop', coalesce(sum(c.overdue_amount) filter (where c.status = 'active'), 0),
        'overdueDays', coalesce(max(c.overdue_days) filter (where c.status = 'active'), 0),
        'pendingKop', coalesce(sum(public.app_client_pending_kop(c.id)), 0),
        'next', v_next)
      from public.contracts c where c.id in (select public.app_client_contract_ids())),
    'contracts', v_rows);
end
$$;
--> statement-breakpoint
revoke all on function public.client_contracts() from public;
--> statement-breakpoint
grant execute on function public.client_contracts() to app_api;
--> statement-breakpoint

-- Договор целиком для покупателя. Чужой и несуществующий — одна ошибка RS404.
create or replace function public.client_contract(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  o public.orgs;
  d public.org_payment_details;
  v_last text;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into c from public.contracts where id = p_id and id in (select public.app_client_contract_ids());
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  select * into o from public.orgs where id = c.org_id;
  select * into d from public.org_payment_details where org_id = c.org_id;
  select p.last_name into v_last from public.persons p where p.id = c.person_id;
  return public.app_client_contract_row(c) || pg_catalog.jsonb_build_object(
    'dealType', c.deal_type,
    'buyerLastName', v_last,
    'prices', pg_catalog.jsonb_build_object(
      'cashPriceKop', c.cash_price, 'downPaymentKop', c.down_payment, 'markupKop', c.markup_amount,
      'totalPriceKop', c.total_price, 'termMonths', c.term_months),
    'store', pg_catalog.jsonb_build_object(
      'id', o.id, 'name', o.name, 'address', o.address, 'phone', o.phone,
      'payment', case when d.org_id is null then null else pg_catalog.jsonb_build_object(
        'sbpPhone', d.sbp_phone, 'sbpBank', d.sbp_bank, 'recipient', d.recipient,
        'cardNumber', d.card_number, 'cashAddress', coalesce(d.cash_address, o.address),
        'cashHours', d.cash_hours, 'note', d.note) end),
    'items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'name', i.name, 'qty', i.qty, 'amountKop', i.amount) order by i.amount desc, i.name), '[]'::jsonb)
                from public.contract_items i where i.contract_id = c.id),
    'schedule', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                   'seq', i.seq, 'dueDate', i.due_date, 'amountKop', i.amount,
                   'paidKop', i.paid_amount, 'waivedKop', i.waived_amount, 'status', i.status) order by i.seq), '[]'::jsonb)
                   from public.installments i where i.contract_id = c.id and i.is_active),
    -- Платежи: внутренние комментарий и текст сторно сотрудника покупателю не
    -- показываем — только код причины; «не нашли оплату» — текст для покупателя.
    'payments', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                   'id', p.id, 'amountKop', p.amount, 'paidOn', p.paid_on, 'method', p.method,
                   'source', p.source, 'status', p.status, 'kind', p.kind,
                   'reversalCode', p.reversal_code,
                   'rejectReason', case when p.source = 'client_report' then p.reject_reason end,
                   'hasScreenshot', p.evidence_file_id is not null,
                   'createdAt', p.created_at, 'confirmedAt', p.confirmed_at, 'reversedAt', p.reversed_at)
                   order by p.created_at desc, p.id), '[]'::jsonb)
                   from public.payments p where p.contract_id = c.id),
    'documents', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                    'id', x.id, 'kind', x.kind, 'createdAt', x.created_at) order by x.created_at desc), '[]'::jsonb)
                    from public.contract_documents x where x.contract_id = c.id and x.kind = 'contract_pdf'));
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_contract(uuid) to app_api;
--> statement-breakpoint

-- PDF договора покупателю: документ его договора (только contract_pdf);
-- выдача — в аудит, как у кабинета.
create or replace function public.client_document(p_contract uuid, p_doc uuid, p_ip inet) returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_id uuid;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select x.id into v_id from public.contract_documents x
   where x.id = p_doc and x.contract_id = p_contract and x.kind = 'contract_pdf'
     and p_contract in (select public.app_client_contract_ids());
  if v_id is not null then
    insert into public.audit_log (actor_user_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), 'contract.document_client', 'contract', p_contract, p_ip,
            pg_catalog.jsonb_build_object('docId', p_doc));
  end if;
  return v_id;
end
$$;
--> statement-breakpoint
revoke all on function public.client_document(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.client_document(uuid, uuid, inet) to app_api;
--> statement-breakpoint

-- «Платежи»: строки графика всех действующих договоров и история платежей.
create or replace function public.client_payments() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  return pg_catalog.jsonb_build_object(
    'due', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'contractId', c.id, 'number', c.number,
              'store', (select o.name from public.orgs o where o.id = c.org_id),
              'seq', i.seq, 'dueDate', i.due_date, 'amountKop', i.amount - i.paid_amount - i.waived_amount,
              'status', i.status) order by i.due_date, c.number, i.seq), '[]'::jsonb)
              from public.installments i join public.contracts c on c.id = i.contract_id
             where c.id in (select public.app_client_contract_ids()) and c.status = 'active'
               and i.is_active and i.paid_amount + i.waived_amount < i.amount
               -- в окне «ближайших дней» — и всегда ближайший платёж договора,
               -- даже если до него дольше (иначе лента пустая в начале месяца)
               and (i.due_date <= public.app_msk_today() + public.app_rule_int('client.upcomingDays')
                    or i.seq = (select min(j.seq) from public.installments j
                                 where j.contract_id = i.contract_id and j.is_active
                                   and j.paid_amount + j.waived_amount < j.amount))),
    'history', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                  'id', p.id, 'contractId', c.id, 'number', c.number,
                  'store', (select o.name from public.orgs o where o.id = c.org_id),
                  'amountKop', p.amount, 'paidOn', p.paid_on, 'method', p.method, 'source', p.source,
                  'status', p.status, 'kind', p.kind, 'reversalCode', p.reversal_code,
                  'rejectReason', case when p.source = 'client_report' then p.reject_reason end,
                  'createdAt', p.created_at) order by p.created_at desc, p.id), '[]'::jsonb)
                  from public.payments p join public.contracts c on c.id = p.contract_id
                 where c.id in (select public.app_client_contract_ids())));
end
$$;
--> statement-breakpoint
revoke all on function public.client_payments() from public;
--> statement-breakpoint
grant execute on function public.client_payments() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- «я оплатил»: лимит и правила
create or replace function public.payment_claim(
  p_contract uuid, p_amount bigint, p_method text, p_key uuid, p_paid_on date,
  p_file uuid, p_file_key text, p_mime text, p_size bigint, p_sha text, p_comment text)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  p public.payments;
  v_id uuid;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'payments: только из приложения покупателя' using errcode = '42501';
  end if;
  -- Сторона договора — по правилам clientActions (сейчас — покупатель).
  select ct.* into c from public.contracts ct
   where ct.id = p_contract and ct.id in (select public.app_client_contract_ids())
     and ((public.app_rules() -> 'clientActions' -> 'client.paymentClaim.create') ? 'buyer'
          and ct.person_id = public.app_person())
   for update of ct;
  if c.id is null then
    raise exception 'payments: не ваш договор' using errcode = 'RSP07';
  end if;
  if p_key is null or p_amount is null or p_amount <= 0
     or not (public.app_rule('payments.claimMethods') ? p_method)
     or p_paid_on is null or p_paid_on > public.app_msk_today()
     or p_paid_on < public.app_msk_today() - public.app_rule_int('payments.claimMaxAgeDays')
     or pg_catalog.length(coalesce(p_comment, '')) > public.app_rule_int('payments.commentMax') then
    raise exception 'payments: сумма, способ или дата' using errcode = '22023';
  end if;
  select * into p from public.payments where idempotency_key = p_key;
  if p.id is not null then
    if p.contract_id <> p_contract or p.amount <> p_amount or p.source <> 'client_report' then
      raise exception 'payments: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return p.id;
  end if;
  if c.status <> 'active' then
    raise exception 'payments: договор не действует' using errcode = 'RS412';
  end if;
  -- Лимит частоты (был без лимита с E1.5): за московские сутки и «на проверке».
  if (select count(*) from public.payments x
       where x.contract_id = p_contract and x.source = 'client_report'
         and x.created_at >= (public.app_msk_today()::timestamp at time zone 'Europe/Moscow'))
       >= public.app_rule_int('payments.claimsPerContractDay')
     or (select count(*) from public.payments x
          where x.contract_id = p_contract and x.source = 'client_report' and x.status = 'pending')
       >= public.app_rule_int('payments.claimsPendingPerContract') then
    raise exception 'payments: слишком часто' using errcode = 'RSP08';
  end if;
  if p_paid_on < coalesce(public.app_msk_day(c.activated_at), p_paid_on) then
    raise exception 'payments: оплата раньше начала договора' using errcode = '22023';
  end if;
  if p_amount > c.remaining_total then
    raise exception 'payments: больше остатка' using errcode = 'RSP02';
  end if;
  if p_file is not null then
    if not (public.app_rule('payments.claimFileTypes') ? p_mime) or p_size <= 0
       or p_size > public.app_rule_int('payments.claimFileMaxBytes') or p_sha !~ '^[0-9a-f]{64}$' then
      raise exception 'payments: скриншот' using errcode = '22023';
    end if;
    insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
    values (p_file, 'payments', p_file_key, p_mime, p_size, p_sha, 'private', public.app_user(), c.org_id);
  end if;
  insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                               reported_by_user_id, evidence_file_id, idempotency_key, kind, comment)
  values (c.org_id, p_contract, p_amount, p_paid_on, p_method, 'client_report', 'pending',
          public.app_user(), p_file, p_key, 'regular', nullif(p_comment, ''))
  returning id into v_id;
  perform public.app_contract_event(c, 'payment.claimed',
    pg_catalog.jsonb_build_object('paymentId', v_id, 'amountKop', p_amount, 'method', p_method));
  return v_id;
end
$$;
