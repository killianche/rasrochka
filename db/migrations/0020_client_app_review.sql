-- =============================================================================
-- Миграция 0020 «client_app_review»: находки ревью безопасности E1.6а
-- (отдельный агент, differential-review; разбор
-- docs/reviews/2026-11-04-client-app-and-isolation.md, «Ревью E1.6а»).
--
--   п. 1 поручитель в функциях покупателя — через app_is_guarantor (только
--        после своего согласия), как в RLS 0018;
--   п. 2 перебор 4 цифр: окно — скользящие 24 часа, а не московские сутки
--        (на стыке суток было 10 попыток за минуты), и общий предел неверных
--        попыток на человека за всё время (client.identity.maxFailsPerPerson);
--        после него — только через магазин;
--   п. 3 подтверждение личности знает база: id сессии — в контексте запроса
--        (app.session_id); договоры покупателя (RLS и функции) видны только
--        подтверждённой сессии, отметку ставит сама функция проверки;
--   п. 4 правка реквизитов — в аудит целиком «было / стало»; магазин, который
--        не может принимать оплаты (заблокирован, отклонён), реквизиты
--        покупателю не показывает;
--   п. 5 маска имени — только когда по номеру один человек;
--   п. 6 «кто я» перечитывается после замка.
-- Коды: RSI01 — попытки за 24 часа кончились; RSI02 — попытки на человека
-- кончились, подтвердить может только магазин.
-- =============================================================================

create or replace function public.app_session() returns uuid language sql stable
set search_path = pg_catalog, pg_temp
as $$ select nullif(pg_catalog.current_setting('app.session_id', true), '')::uuid $$;
--> statement-breakpoint

-- Сессия этого запроса подтвердила личность покупателя (D-079).
create or replace function public.app_client_verified() returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.sessions s
                  where s.id = public.app_session() and s.user_id = public.app_user()
                    and s.app = 'client' and s.revoked_at is null
                    and s.identity_verified_at is not null)
$$;
--> statement-breakpoint
revoke all on function public.app_client_verified() from public;
--> statement-breakpoint
grant execute on function public.app_client_verified() to app_api, app_system;
--> statement-breakpoint

-- RLS: прямое чтение договоров покупателем — только подтверждённой сессии.
-- Дочерние таблицы договора (exists contracts) следуют за ней сами.
drop policy contracts_client on public.contracts;
--> statement-breakpoint
create policy contracts_client on public.contracts for select
  using (public.app_surface() = 'client' and status <> 'draft' and public.app_client_verified()
         and (person_id = public.app_person() or public.app_is_guarantor(id)));
--> statement-breakpoint

create or replace function public.app_client_contract_ids() returns setof uuid
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id from public.contracts c
   where public.app_surface() = 'client' and public.app_person() is not null
     and public.app_client_verified()
     and c.status = any (select pg_catalog.jsonb_array_elements_text(public.app_rule('client.contractStatuses')))
     and ((c.person_id = public.app_person()
           and (public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'buyer')
          or ((public.app_rules() -> 'clientActions' -> 'client.contracts.view') ? 'guarantor'
              and public.app_is_guarantor(c.id)))
$$;
--> statement-breakpoint

-- Неверные попытки: за скользящие 24 часа у пользователя и за всё время — у человека.
create or replace function public.app_identity_fails(p_person uuid) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'user', (select count(*) from public.audit_log a
              where a.actor_user_id = public.app_user() and a.action = 'client.identity_failed'
                and a.created_at > now() - interval '24 hours'),
    'person', case when p_person is null then 0 else
              (select count(*) from public.audit_log a
                where a.action = 'client.identity_failed' and a.entity_id = p_person) end)
$$;
--> statement-breakpoint
revoke all on function public.app_identity_fails(uuid) from public;
--> statement-breakpoint

create or replace function public.client_identity_state() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.persons;
  v_candidates int;
  v_fails jsonb;
  v_left int;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into p from public.persons where id = public.app_person();
  if p.id is null then
    select count(*) into v_candidates from public.app_identity_candidates();
    select * into p from public.app_identity_candidates() limit 1;
  else
    v_candidates := 1;
  end if;
  v_fails := public.app_identity_fails(p.id);
  v_left := least(public.app_rule_int('client.identity.maxFailsDay') - (v_fails ->> 'user')::int,
                  public.app_rule_int('client.identity.maxFailsPerPerson') - (v_fails ->> 'person')::int);
  return pg_catalog.jsonb_build_object(
    'linked', public.app_person() is not null,
    'found', p.id is not null,
    -- По номеру двое — маску не показываем: неясно, чья она.
    'maskedName', case when p.id is null or v_candidates <> 1 then null
                       else public.app_name_mask(p.first_name, p.last_name) end,
    'check', case when p.id is null then null
                  when (v_fails ->> 'person')::int >= public.app_rule_int('client.identity.maxFailsPerPerson') then 'store'
                  when p.passport_tail is not null then 'passport'
                  when p.birth_date is not null then 'birth_date'
                  else 'store' end,
    'attemptsLeft', greatest(v_left, 0));
end
$$;
--> statement-breakpoint

create or replace function public.client_identity_verify(p_tail text, p_birth date, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid;
  v_match uuid;
  v_target uuid;
  v_fails jsonb;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null or public.app_session() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  -- Попытки одного пользователя — по очереди; «кто я» — после замка (п. 6).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('identity:' || public.app_user()::text));
  v_person := public.app_person();
  v_target := coalesce(v_person, (select id from public.app_identity_candidates() limit 1));
  v_fails := public.app_identity_fails(v_target);
  if (v_fails ->> 'person')::int >= public.app_rule_int('client.identity.maxFailsPerPerson') then
    raise exception 'client: попытки на человека кончились' using errcode = 'RSI02';
  end if;
  if (v_fails ->> 'user')::int >= public.app_rule_int('client.identity.maxFailsDay') then
    raise exception 'client: попытки за 24 часа кончились' using errcode = 'RSI01';
  end if;
  select p.id into v_match
    from public.persons p
   where (p.id = v_person or (v_person is null and p.id in (select id from public.app_identity_candidates())))
     and ((p.passport_tail is not null and p.passport_tail = p_tail)
          or (p.passport_tail is null and p.birth_date is not null and p.birth_date = p_birth))
   order by p.created_at limit 1;
  if v_match is null then
    -- Попытка — на каждого, кого она проверяла: при двух кандидатах предел у обоих.
    insert into public.audit_log (actor_user_id, action, entity, entity_id, ip, meta)
    select public.app_user(), 'client.identity_failed', 'person', x.id, p_ip,
           pg_catalog.jsonb_build_object('linked', v_person is not null)
      from (select v_person as id where v_person is not null
            union all select c.id from public.app_identity_candidates() c where v_person is null) x;
    if not found then
      insert into public.audit_log (actor_user_id, action, entity, ip, meta)
      values (public.app_user(), 'client.identity_failed', 'person', p_ip, '{"found": false}'::jsonb);
    end if;
    return pg_catalog.jsonb_build_object('ok', false,
      'attemptsLeft', greatest(least(
        public.app_rule_int('client.identity.maxFailsDay') - (v_fails ->> 'user')::int - 1,
        public.app_rule_int('client.identity.maxFailsPerPerson') - (v_fails ->> 'person')::int - 1), 0));
  end if;
  if v_person is null then
    update public.persons set user_id = public.app_user() where id = v_match and user_id is null;
  end if;
  -- Отметка этой сессии — здесь же, в одной транзакции с проверкой.
  update public.sessions set identity_verified_at = now()
   where id = public.app_session() and user_id = public.app_user() and revoked_at is null;
  insert into public.audit_log (actor_user_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), case when v_person is null then 'client.identity_linked' else 'client.identity_verified' end,
          'person', v_match, p_ip, '{}'::jsonb);
  return pg_catalog.jsonb_build_object('ok', true, 'attemptsLeft', null);
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- реквизиты (п. 4)
create or replace function public.org_payment_details_set(
  p_sbp_phone text, p_sbp_bank text, p_recipient text, p_card text,
  p_cash_address text, p_cash_hours text, p_note text, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  perform public.app_action_guard('org.paymentDetails.edit');
  select pg_catalog.to_jsonb(d) - 'updated_at' - 'updated_by' - 'org_id' into v_before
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
  select pg_catalog.to_jsonb(d) - 'updated_at' - 'updated_by' - 'org_id' into v_after
    from public.org_payment_details d where d.org_id = public.app_org();
  -- Целиком «было / стало»: подменили реквизиты — по журналу видно, куда и с
  -- какого времени уходили деньги покупателей. Это реквизиты магазина, не покупателя.
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), public.app_org(), 'org.payment_details', 'org', public.app_org(), p_ip,
          pg_catalog.jsonb_build_object('before', v_before, 'after', v_after,
            'cardTail', pg_catalog.right(coalesce(p_card, ''), 4)));
end
$$;
--> statement-breakpoint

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
  -- Магазин, который не может принимать оплаты (заблокирован, отклонён), — без реквизитов.
  if public.app_status_can(o.status, 'paymentsRecord') then
    select * into d from public.org_payment_details where org_id = c.org_id;
  end if;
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
