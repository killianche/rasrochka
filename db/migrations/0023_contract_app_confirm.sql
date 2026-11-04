-- =============================================================================
-- Миграция 0023 «contract_app_confirm» (E1.6г, 03 1.7, US-06, 08 §1.2):
-- покупатель подтверждает договор в приложении — та же подпись, что код
-- звонка (E1.4): запись contract_signatures (method in_app) с хэшем PDF
-- условий, confirmed_by_client, событие contract.client_confirmed. «Это не я» —
-- договор не подтверждается, причина — в журнал, магазин видит в «Сегодня» и в
-- карточке (D-081). Подтвердить можно только свой договор (покупатель, не
-- поручитель), на проверенном входе (D-079) и только те условия, которые
-- человек видел: хэш PDF из запроса = текущий.
-- =============================================================================

alter table public.contracts
  add column client_disputed_at timestamptz,
  add column client_dispute_reason text,
  add column client_dispute_comment text check (pg_catalog.char_length(client_dispute_comment) <= 500);
--> statement-breakpoint

-- Договор покупателя для подтверждения: свой (покупатель), на проверенном входе.
create or replace function public.app_client_own_contract(p_id uuid) returns public.contracts
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  if not public.app_client_verified() or public.app_person() is null then
    raise exception 'client: подтвердите, что это вы' using errcode = '42501';
  end if;
  if not coalesce((public.app_rules() -> 'clientActions' -> 'client.contracts.confirm') ? 'buyer', false) then
    raise exception 'client: подтверждать договор нельзя' using errcode = '42501';
  end if;
  select * into c from public.contracts x
   where x.id = p_id and x.person_id = public.app_person()
     and x.status = any (select pg_catalog.jsonb_array_elements_text(public.app_rule('client.contractStatuses')));
  if c.id is null then
    -- Чужой договор и договор поручителя — как несуществующий (не выдаём, что он есть).
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_client_own_contract(uuid) from public;
--> statement-breakpoint

-- «Подтверждаю»: та же подпись, что код звонка (contract_sign_confirm, 0015).
-- Повтор — тот же ответ (already: true), второй подписи нет.
create or replace function public.client_contract_confirm(p_id uuid, p_sha text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_sha text;
begin
  if not public.app_rule_bool('contracts.confirm.app') then
    raise exception 'contracts: подтверждение в приложении выключено' using errcode = '42501';
  end if;
  c := public.app_client_own_contract(p_id);
  select * into c from public.contracts where id = c.id for update;
  if c.confirmed_by_client then
    return pg_catalog.jsonb_build_object('already', true, 'method', c.confirmation_method);
  end if;
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подтверждении' using errcode = 'RS412';
  end if;
  if c.client_disputed_at is not null then
    raise exception 'contracts: вы сообщили «это не я»' using errcode = 'RS412';
  end if;
  v_sha := public.app_contract_doc_sha(p_id);
  if v_sha is null or p_sha is distinct from v_sha then
    -- Условия, которые человек видел, — не те, что сейчас в договоре.
    raise exception 'contracts: условия изменились' using errcode = 'RS409';
  end if;
  insert into public.contract_signatures (contract_id, signer_person_id, role, method, ip, document_sha256)
  values (p_id, c.person_id, 'client', 'in_app', p_ip, v_sha);
  update public.contracts set confirmed_by_client = true, client_confirmed_at = now(),
         confirmation_method = 'in_app', updated_at = now()
   where id = p_id;
  perform public.app_contract_event(c, 'contract.client_confirmed', pg_catalog.jsonb_build_object(
    'method', 'in_app', 'documentSha256', v_sha, 'ip', host(p_ip)));
  return pg_catalog.jsonb_build_object('already', false, 'method', 'in_app');
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract_confirm(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_contract_confirm(uuid, text, inet) to app_api;
--> statement-breakpoint

-- «Это не я» (D-081): договор не подтверждается; причина — в договор и журнал.
-- Повтор — тот же ответ. После подтверждения сказать «это не я» нельзя.
create or replace function public.client_contract_dispute(p_id uuid, p_reason text, p_comment text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  c := public.app_client_own_contract(p_id);
  select * into c from public.contracts where id = c.id for update;
  if c.client_disputed_at is not null then
    return pg_catalog.jsonb_build_object('already', true);
  end if;
  if c.status <> 'awaiting_signature' or c.confirmed_by_client then
    raise exception 'contracts: договор уже подтверждён' using errcode = 'RS412';
  end if;
  if not (public.app_rule('client.disputeReasons') ? p_reason) then
    raise exception 'contracts: причина' using errcode = '22023';
  end if;
  if v_comment is not null and pg_catalog.char_length(v_comment) > public.app_rule_int('client.disputeCommentMax') then
    raise exception 'contracts: комментарий' using errcode = '22023';
  end if;
  if p_reason = 'other' and v_comment is null then
    raise exception 'contracts: опишите причину' using errcode = '22023';
  end if;
  update public.contracts set client_disputed_at = now(), client_dispute_reason = p_reason,
         client_dispute_comment = v_comment, updated_at = now()
   where id = p_id;
  perform public.app_contract_event(c, 'contract.client_disputed', pg_catalog.jsonb_build_object(
    'reason', p_reason, 'comment', v_comment));
  return pg_catalog.jsonb_build_object('already', false);
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract_dispute(uuid, text, text) from public;
--> statement-breakpoint
grant execute on function public.client_contract_dispute(uuid, text, text) to app_api;
--> statement-breakpoint

-- Что нужно экрану раскрытия условий сверх client_contract (0020): профиль
-- магазина (для «= X % от цены» — ДУМ ЧР), пункты договора, поручители и
-- состояние подтверждения. Суммы — те же поля договора, своих формул нет.
create or replace function public.client_contract_terms(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null then
    raise exception 'client: только приложение покупателя' using errcode = '42501';
  end if;
  select * into c from public.contracts where id = p_id and id in (select public.app_client_contract_ids());
  if c.id is null then
    raise exception 'client: договора нет' using errcode = 'RS404';
  end if;
  return pg_catalog.jsonb_build_object(
    'shariaProfile', (select o.sharia_profile from public.orgs o where o.id = c.org_id),
    'clauses', (select coalesce(pg_catalog.jsonb_agg(k order by k), '[]'::jsonb)
                  from pg_catalog.jsonb_object_keys(coalesce(c.clauses, '{}'::jsonb)) k),
    'installmentsTotalKop', c.installments_total,
    'guarantors', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                     'name', p.last_name || ' ' || pg_catalog.left(p.first_name, 1) || '.',
                     'relation', g.relation, 'status', g.status) order by p.last_name), '[]'::jsonb)
                     from public.contract_guarantors g join public.persons p on p.id = g.person_id
                    where g.contract_id = c.id),
    'confirmation', pg_catalog.jsonb_build_object(
      'isBuyer', c.person_id = public.app_person(),
      'confirmed', c.confirmed_by_client,
      'method', c.confirmation_method,
      'confirmedAt', c.client_confirmed_at,
      'disputedAt', c.client_disputed_at,
      'disputeReason', c.client_dispute_reason,
      'documentSha256', public.app_contract_doc_sha(c.id)));
end
$$;
--> statement-breakpoint
revoke all on function public.client_contract_terms(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_contract_terms(uuid) to app_api;
--> statement-breakpoint

-- Строка договора на «Рассрочках»: ждёт ли он подтверждения этого человека —
-- такие договоры идут первыми (D-081).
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
    'closedAt', c.closed_at,
    'awaitsMe', c.status = 'awaiting_signature' and not c.confirmed_by_client
                and c.client_disputed_at is null and c.person_id = public.app_person()
                and public.app_rule_bool('contracts.confirm.app'))
$$;
--> statement-breakpoint
-- «Ждёт вашего подтверждения» — первым на «Рассрочках».
do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.client_contracts'::regproc);
  if pg_catalog.strpos(v_def, 'order by (c.status in (''active'', ''awaiting_signature'')) desc,') = 0 then
    raise exception '0023: в client_contracts не нашёлся порядок договоров';
  end if;
  v_def := pg_catalog.replace(v_def, 'order by (c.status in (''active'', ''awaiting_signature'')) desc,',
    'order by (c.status = ''awaiting_signature'' and not c.confirmed_by_client and c.client_disputed_at is null) desc,
                             (c.status in (''active'', ''awaiting_signature'')) desc,');
  execute v_def;
end
$$;
--> statement-breakpoint
-- «Сегодня» → «Клиент не подтвердил» (D-081): имена клиентов роль API напрямую
-- не читает (D-074) — функцией с той же проверкой права, что org_today.
create or replace function public.org_today_disputes() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('today.view');
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'contractId', c.id, 'number', c.number,
             'client', pg_catalog.jsonb_build_object('lastName', pe.last_name, 'firstName', pe.first_name,
                                                      'phone', oc.phone),
             'reason', c.client_dispute_reason, 'comment', c.client_dispute_comment,
             'at', c.client_disputed_at) order by c.client_disputed_at desc)
      from public.contracts c
      join public.persons pe on pe.id = c.person_id
      left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
     where c.org_id = public.app_org() and c.status = 'awaiting_signature'
       and c.client_disputed_at is not null and not c.confirmed_by_client), '[]'::jsonb);
end
$$;
--> statement-breakpoint
revoke all on function public.org_today_disputes() from public;
--> statement-breakpoint
grant execute on function public.org_today_disputes() to app_api;
