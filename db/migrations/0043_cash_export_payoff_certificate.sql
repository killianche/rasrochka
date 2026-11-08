-- =============================================================================
-- Миграция 0043 «cash_export_payoff_certificate» (цикл 11, этап 3, Д-8).
--
--  1. org_cash_export_log(from, to, ip) — «Выгрузить за месяц» для бухгалтера:
--     право cash.export (роль и статус магазина — app_action_guard) и запись в
--     журнал. Строки файла API читает под RLS магазина теми же условиями, что
--     «Касса» (apps/api/src/routes/payments.ts, cashDay) — своей математики нет;
--     имена покупателей — org_cash_export_buyers (только ФИО своих договоров).
--  2. Справка «Долга нет»: вид документа payoff_certificate и код проверки
--     verify_code — только у справки и уникален. Одна справка на договор.
--     payoff_certificate_data(contract) — данные для PDF; payoff_certificate_issue
--     — запись файла и документа. Магазин — с правом contracts.payoffCertificate;
--     покупатель — только по своему договору как покупатель (не поручитель).
--     Только закрытый договор (правило payoffCertificate.contractStatuses): по
--     незакрытому — отказ RSC13. Действует справка, выданная после последнего
--     закрытия: сторно вернуло долг — справка недействительна; закрыли снова —
--     выдаётся новая (ревью этапа 3). Уже действует — вернуть её; каждая выдача
--     ссылки — в журнал.
--     payoff_certificate_check(code) — открытая проверка подлинности: магазин,
--     номер договора, даты закрытия и выдачи; без имени, сумм и телефона;
--     недействительная справка — revoked.
-- =============================================================================

alter table public.contract_documents drop constraint contract_documents_kind_check;
--> statement-breakpoint
alter table public.contract_documents add constraint contract_documents_kind_check
  check (kind in ('contract_pdf', 'schedule_pdf', 'return_act', 'signed_scan', 'pledge_agreement',
                  'passport', 'income', 'other', 'payoff_certificate'));
--> statement-breakpoint
alter table public.contract_documents add column verify_code text;
--> statement-breakpoint
-- Код — у справки и только у неё; Crockford base32 без дефисов, длина — из правил.
alter table public.contract_documents add constraint contract_documents_verify_code_check
  check ((kind = 'payoff_certificate') = (verify_code is not null)
         and (verify_code is null or verify_code ~ '^[0-9A-HJKMNP-TV-Z]+$'));
--> statement-breakpoint
create unique index contract_documents_verify_code_key on public.contract_documents (verify_code)
  where verify_code is not null;
--> statement-breakpoint
create index contract_documents_payoff on public.contract_documents (contract_id, created_at)
  where kind = 'payoff_certificate';
--> statement-breakpoint
create or replace function public.org_cash_export_log(p_from date, p_to date, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('cash.export');
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'cash: период' using errcode = '22023';
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), public.app_org(), 'cash.export', 'org', public.app_org(), p_ip,
          pg_catalog.jsonb_build_object('from', p_from, 'to', p_to));
end
$$;
--> statement-breakpoint
revoke all on function public.org_cash_export_log(date, date, inet) from public;
--> statement-breakpoint
grant execute on function public.org_cash_export_log(date, date, inet) to app_api;
--> statement-breakpoint
-- Имена покупателей для строк выгрузки: роль API не читает имена из persons
-- напрямую (только через функции). Только договоры своего магазина и только
-- ФИО — без паспорта, телефона и адреса.
create or replace function public.org_cash_export_buyers(p_contracts uuid[])
returns table (contract_id uuid, buyer text)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('cash.export');
  return query
    select c.id, pg_catalog.concat_ws(' ', pe.last_name, pe.first_name, pe.middle_name)
      from public.contracts c join public.persons pe on pe.id = c.person_id
     where c.id = any(p_contracts) and c.org_id = public.app_org();
end
$$;
--> statement-breakpoint
revoke all on function public.org_cash_export_buyers(uuid[]) from public;
--> statement-breakpoint
grant execute on function public.org_cash_export_buyers(uuid[]) to app_api;
--> statement-breakpoint
-- Чей договор и можно ли по нему справку: магазин — право и свой магазин,
-- покупатель — свой договор. Чужой — как несуществующий (RS404, 404).
create or replace function public.app_payoff_contract(p_contract uuid) returns public.contracts
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  if public.app_surface() = 'client' and public.app_user() is not null then
    -- Справку о своём долге получает покупатель, а не поручитель (ревью этапа 3).
    select * into c from public.contracts x
     where x.id = p_contract and x.id in (select public.app_client_contract_ids())
       and x.person_id = public.app_person();
  else
    perform public.app_action_guard('contracts.payoffCertificate');
    select * into c from public.contracts x where x.id = p_contract and x.org_id = public.app_org();
  end if;
  if c.id is null then
    raise exception 'payoff: договор не найден' using errcode = 'RS404';
  end if;
  if not (public.app_rule('payoffCertificate.contractStatuses') ? c.status) then
    raise exception 'payoff: договор не закрыт' using errcode = 'RSC13';
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_payoff_contract(uuid) from public;
--> statement-breakpoint
-- Действующая справка договора: выдана после последнего закрытия (closed_at).
create or replace function public.app_payoff_current(c public.contracts) returns public.contract_documents
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select x.* from public.contract_documents x
   where x.contract_id = c.id and x.kind = 'payoff_certificate' and x.created_at >= c.closed_at
   order by x.created_at desc limit 1;
$$;
--> statement-breakpoint
revoke all on function public.app_payoff_current(public.contracts) from public;
--> statement-breakpoint
-- Данные справки: уже выданная (documentId, код) или всё для нового PDF.
-- Сумма по договору — total_price (взнос + платежи); оплачено — платежи и взнос.
create or replace function public.payoff_certificate_data(p_contract uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts := public.app_payoff_contract(p_contract);
  d public.contract_documents := public.app_payoff_current(c);
begin
  return pg_catalog.jsonb_build_object(
    'documentId', d.id,
    'verifyCode', d.verify_code,
    'number', c.number,
    'signedOn', coalesce(c.signed_on, public.app_business_day(c.activated_at)),
    'closedOn', public.app_business_day(c.closed_at),
    'totalKop', c.total_price,
    'paidKop', c.paid_total + c.down_payment,
    'waivedKop', c.waived_total,
    'lastPaidOn', (select max(p.paid_on) from public.payments p
                    where p.contract_id = c.id and p.status = 'confirmed'),
    'seller', (select pg_catalog.jsonb_build_object('name', coalesce(o.legal_name, o.name),
                        'inn', o.inn, 'address', o.address, 'phone', o.phone)
                 from public.orgs o where o.id = c.org_id),
    'buyer', (select pg_catalog.jsonb_build_object('lastName', pe.last_name,
                       'firstName', pe.first_name, 'middleName', pe.middle_name)
                from public.persons pe where pe.id = c.person_id),
    'items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                       'name', i.name, 'qty', i.qty, 'amountKop', i.amount) order by i.name), '[]'::jsonb)
                from public.contract_items i where i.contract_id = c.id));
end
$$;
--> statement-breakpoint
revoke all on function public.payoff_certificate_data(uuid) from public;
--> statement-breakpoint
grant execute on function public.payoff_certificate_data(uuid) to app_api;
--> statement-breakpoint
-- Записать справку: файл PDF от API и код проверки. Уже есть — вернуть её
-- (двое нажали одновременно — второй получает первую, а не ошибку): created =
-- false, и API свой файл не пишет.
create or replace function public.payoff_certificate_issue(p_contract uuid, p_sheet jsonb, p_code text,
                                                           p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts := public.app_payoff_contract(p_contract);
  v_file uuid := (p_sheet ->> 'fileId')::uuid;
  v_sha text := p_sheet ->> 'sha256';
  v_size bigint := (p_sheet ->> 'size')::bigint;
  v_client boolean := public.app_surface() = 'client';
  v_doc uuid;
  v_code text;
begin
  if v_file is null or v_sha !~ '^[0-9a-f]{64}$' or v_size is null or v_size <= 0
     or p_code is null or pg_catalog.length(p_code) <> public.app_rule_int('payoffCertificate.codeLength') then
    raise exception 'payoff: справка' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payoff:' || c.id::text, 0));
  select x.id, x.verify_code into v_doc, v_code from public.app_payoff_current(c) x;
  if v_doc is not null then
    return pg_catalog.jsonb_build_object('id', v_doc, 'verifyCode', v_code, 'created', false);
  end if;
  insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
  values (v_file, 'contracts', p_sheet ->> 'key', 'application/pdf', v_size, v_sha, 'private',
          public.app_user(), c.org_id);
  insert into public.contract_documents (contract_id, kind, file_id, sha256, created_by, verify_code)
  values (c.id, 'payoff_certificate', v_file, v_sha, public.app_user(), p_code)
  returning id into v_doc;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), case when v_client then null else c.org_id end,
          case when v_client then 'contract.payoff_certificate_client' else 'contract.payoff_certificate' end,
          'contract', c.id, p_ip, pg_catalog.jsonb_build_object('docId', v_doc));
  perform public.app_contract_event(c, 'contract.payoff_certificate',
    pg_catalog.jsonb_build_object('docId', v_doc, 'byClient', v_client));
  return pg_catalog.jsonb_build_object('id', v_doc, 'verifyCode', p_code, 'created', true);
end
$$;
--> statement-breakpoint
revoke all on function public.payoff_certificate_issue(uuid, jsonb, text, inet) from public;
--> statement-breakpoint
grant execute on function public.payoff_certificate_issue(uuid, jsonb, text, inet) to app_api;
--> statement-breakpoint
-- Каждая выдача ссылки на уже выданную справку — в журнал (в ней ФИО и суммы).
create or replace function public.payoff_certificate_link_log(p_contract uuid, p_doc uuid, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts := public.app_payoff_contract(p_contract);
begin
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), case when public.app_surface() = 'client' then null else c.org_id end,
          'contract.payoff_certificate_link', 'contract', c.id, p_ip,
          pg_catalog.jsonb_build_object('docId', p_doc));
end
$$;
--> statement-breakpoint
revoke all on function public.payoff_certificate_link_log(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.payoff_certificate_link_log(uuid, uuid, inet) to app_api;
--> statement-breakpoint
-- Открытая проверка по коду (без входа): только то, что подтверждает подлинность.
-- Договор снова с долгом или закрыт заново позже справки — revoked, без дат.
create or replace function public.payoff_certificate_check(p_code text) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
           when public.app_rule('payoffCertificate.contractStatuses') ? c.status
                and d.created_at >= c.closed_at
           then pg_catalog.jsonb_build_object(
                  'store', o.name, 'number', c.number,
                  'closedOn', public.app_business_day(c.closed_at),
                  'issuedOn', public.app_business_day(d.created_at))
           else pg_catalog.jsonb_build_object('revoked', true)
         end
    from public.contract_documents d
    join public.contracts c on c.id = d.contract_id
    join public.orgs o on o.id = c.org_id
   where d.kind = 'payoff_certificate' and d.verify_code = p_code;
$$;
--> statement-breakpoint
revoke all on function public.payoff_certificate_check(text) from public;
--> statement-breakpoint
grant execute on function public.payoff_certificate_check(text) to app_api;
