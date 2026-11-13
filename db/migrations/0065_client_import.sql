-- =============================================================================
-- Миграция 0065 «client_import» (E2.5, D-121; 08 §4.9, 12 §3.5): перенос
-- клиентов и рассрочек магазина из тетради (Excel) в кабинет.
--
--   * imports: запись загрузки kind = 'contracts' — без файла (в нём паспорта,
--     D-023): имя файла, итоги и номера строк с кодами ошибок, без значений
--     ячеек. Одна идущая загрузка — на магазин и вид (товары и клиенты друг
--     другу не мешают); зависшая дольше clientImport.staleMinutes — failed.
--   * Пишут только функции ниже (security definer), право — clients.import
--     (владелец), статус магазина — write и lookup.
--   * import_client: телефон уже у клиента магазина — он же; паспорт уже на
--     платформе — тот же link_client (паспорт + фамилия, те же лимиты и
--     журнал); новый человек — как create_client, но свой дневной лимит
--     (clientImport.clientsPerOrgDay) и журнал client.import; номер у человека
--     платформы без паспорта — ответ phone_taken (поиск человека — те же
--     лимит и журнал, D-072). Вопрос «Это вы дали паспорт?» (D-119) пишет
--     триггер org_clients_passport (0063) — другой вставки в org_clients нет.
--   * import_contract: рассрочка source = 'import', сразу «действует» (или
--     «завершён» после пересчёта), не подтверждена клиентом — сводка и рейтинг
--     её не видят (D-116, D-117). График и разнесение считает ядро (API), база
--     сверяет: платежей = сроку, сумма, номера, даты по возрастанию, товары =
--     цене, разнесение = сумме платежа. Оплаты до переноса — платежи
--     source = 'import' (взнос и одна сумма по графику), в кассу не входят.
--     Ключ строки import_ref уникален в магазине: повтор файла — 'existing'.
-- Коды ошибок: 42501 — нет права; 22023 — неверные данные; RS404 — нет
-- загрузки; RS409 — загрузка уже идёт; RSC01 — не клиент магазина; RS422 —
-- график или товары не сходятся; RS429 — лимит (link_client).
-- =============================================================================

-- ---------------------------------------------------------------- imports
alter table public.imports alter column file_id drop not null;
--> statement-breakpoint
alter table public.imports add constraint imports_file_needed
  check (kind = 'contracts' or file_id is not null);
--> statement-breakpoint
drop index public.imports_one_running;
--> statement-breakpoint
create unique index imports_one_running on public.imports (org_id, kind) where status = 'importing';
--> statement-breakpoint

-- ---------------------------------------------------------------- contracts
alter table public.contracts
  add column import_id uuid references public.imports(id),
  add column import_ref text check (import_ref is null or char_length(import_ref) between 1 and 80);
--> statement-breakpoint
alter table public.contracts add constraint contracts_import_ref_source
  check ((import_ref is null and import_id is null) or source = 'import');
--> statement-breakpoint
create unique index contracts_import_ref on public.contracts (org_id, import_ref) where import_ref is not null;
--> statement-breakpoint

-- ---------------------------------------------------------------- общие проверки
-- Право загрузки: сотрудник выбранного магазина в кабинете, роль — clients.import,
-- статус магазина — запись (write) и заведение клиентов (lookup).
create or replace function public.app_import_guard() returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('clients.import');
  perform public.app_client_guard('clients.import', 'lookup');
end
$$;
--> statement-breakpoint
revoke all on function public.app_import_guard() from public;
--> statement-breakpoint

-- Идущая загрузка этого магазина, начатая этим сотрудником.
create or replace function public.app_import_open(p_import uuid) returns public.imports
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare i public.imports;
begin
  select * into i from public.imports
   where id = p_import and org_id = public.app_org() and kind = 'contracts'
     and status = 'importing' and created_by = public.app_user();
  if i.id is null then
    raise exception 'imports: загрузки нет' using errcode = 'RS404';
  end if;
  return i;
end
$$;
--> statement-breakpoint
revoke all on function public.app_import_open(uuid) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- начало и конец
create or replace function public.import_begin(p_id uuid, p_file_name text, p_mapping jsonb, p_stats jsonb, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_name text := btrim(coalesce(p_file_name, ''));
begin
  perform public.app_import_guard();
  if p_id is null or char_length(v_name) not between 1 and 255
     or pg_catalog.jsonb_typeof(coalesce(p_mapping, 'null'::jsonb)) <> 'object'
     or pg_catalog.jsonb_typeof(coalesce(p_stats, 'null'::jsonb)) <> 'object' then
    raise exception 'import_begin: данные' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_import:' || v_org::text, 0));
  -- Оборванная загрузка (упал сервер, закрыли вкладку до ответа) не держит магазин.
  update public.imports set status = 'failed', finished_at = now()
   where org_id = v_org and kind = 'contracts' and status = 'importing'
     and started_at < now() - pg_catalog.make_interval(mins => public.app_rule_int('clientImport.staleMinutes'));
  if exists (select 1 from public.imports
              where org_id = v_org and kind = 'contracts' and status = 'importing') then
    raise exception 'import_begin: загрузка уже идёт' using errcode = 'RS409';
  end if;
  insert into public.imports (id, org_id, file_id, status, mapping, stats, created_by, kind, file_name, started_at)
  values (p_id, v_org, null, 'importing', p_mapping, p_stats, v_user, 'contracts', v_name, now());
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'import.start', 'import', p_id, p_ip,
          pg_catalog.jsonb_build_object('rows', coalesce((p_stats ->> 'total')::int, 0)));
end
$$;
--> statement-breakpoint
revoke all on function public.import_begin(uuid, text, jsonb, jsonb, inet) from public;
--> statement-breakpoint
grant execute on function public.import_begin(uuid, text, jsonb, jsonb, inet) to app_api;
--> statement-breakpoint

-- p_result — итоги (числа), p_errors — [{row, codes}] без значений ячеек;
-- p_failed — загрузку оборвала ошибка (итоги неполные, статус failed).
create or replace function public.import_finish(p_id uuid, p_result jsonb, p_errors jsonb, p_failed boolean, p_ip inet)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare i public.imports;
begin
  perform public.app_import_guard();
  i := public.app_import_open(p_id);
  if pg_catalog.jsonb_typeof(coalesce(p_result, 'null'::jsonb)) <> 'object'
     or pg_catalog.jsonb_typeof(coalesce(p_errors, 'null'::jsonb)) <> 'array' then
    raise exception 'import_finish: данные' using errcode = '22023';
  end if;
  update public.imports
     set status = case when coalesce(p_failed, false) then 'failed' else 'done' end, finished_at = now(),
         stats = coalesce(stats, '{}'::jsonb) || pg_catalog.jsonb_build_object('result', p_result),
         errors = p_errors
   where id = i.id;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), i.org_id, 'import.finish', 'import', i.id, p_ip,
          p_result || pg_catalog.jsonb_build_object('failed', coalesce(p_failed, false)));
end
$$;
--> statement-breakpoint
revoke all on function public.import_finish(uuid, jsonb, jsonb, boolean, inet) from public;
--> statement-breakpoint
grant execute on function public.import_finish(uuid, jsonb, jsonb, boolean, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- что уже есть
-- Для проверки файла — только данные своего магазина (оракула «есть ли человек
-- на платформе» нет): клиенты магазина с этими телефонами (ФИО) и ключи уже
-- перенесённых рассрочек.
create or replace function public.import_known(p_phones text[], p_refs text[]) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_org uuid := public.app_org();
begin
  perform public.app_import_guard();
  if coalesce(pg_catalog.cardinality(p_phones), 0) > public.app_rule_int('clientImport.rowsMax')
     or coalesce(pg_catalog.cardinality(p_refs), 0) > public.app_rule_int('clientImport.rowsMax') then
    raise exception 'import_known: слишком много' using errcode = '22023';
  end if;
  return pg_catalog.jsonb_build_object(
    'clients', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'phone', oc.phone, 'lastName', p.last_name, 'firstName', p.first_name,
               'middleName', p.middle_name, 'hasPassport', p.passport_hash is not null))
        from public.org_clients oc join public.persons p on p.id = oc.person_id
       where oc.org_id = v_org and oc.phone = any (coalesce(p_phones, '{}'))), '[]'::jsonb),
    'refs', coalesce((
      select pg_catalog.jsonb_agg(c.import_ref)
        from public.contracts c
       where c.org_id = v_org and c.import_ref = any (coalesce(p_refs, '{}'))), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.import_known(text[], text[]) from public;
--> statement-breakpoint
grant execute on function public.import_known(text[], text[]) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- клиент
-- Ответ: {outcome, personId}; outcome — existing | linked | created |
-- other_name (телефон у клиента магазина с другой фамилией) | passport_other
-- (у клиента магазина другой паспорт) | phone_taken | link_mismatch | limit.
create or replace function public.import_client(
  p_import uuid, p_id uuid, p_last text, p_first text, p_middle text, p_birth date, p_phone text,
  p_passport_enc bytea, p_passport_hash bytea, p_passport_tail text, p_ip inet
) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_status text;
  v_day timestamptz := public.app_business_day_start();
  v_last text := btrim(coalesce(p_last, ''));
  v_first text := btrim(coalesce(p_first, ''));
  v_middle text := nullif(btrim(coalesce(p_middle, '')), '');
  v_person uuid;
  v_known_last text;
  v_known_first text;
  v_known_hash bytea;
begin
  perform public.app_import_guard();
  perform public.app_import_open(p_import);
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'import_client: нужен уровень изоляции READ COMMITTED' using errcode = '25000';
  end if;
  if p_id is null or char_length(v_last) not between 1 and public.app_rule_int('clients.nameMax')
     or char_length(v_first) not between 1 and public.app_rule_int('clients.nameMax')
     or (v_middle is not null and char_length(v_middle) > public.app_rule_int('clients.nameMax')) then
    raise exception 'import_client: ФИО' using errcode = '22023';
  end if;
  if p_phone is null or p_phone !~ '^\+79\d{9}$' then
    raise exception 'import_client: телефон' using errcode = '22023';
  end if;
  if p_birth is not null and (p_birth > public.app_business_today() or p_birth < date '1900-01-01') then
    raise exception 'import_client: дата рождения' using errcode = '22023';
  end if;
  if (p_passport_enc is null) <> (p_passport_hash is null)
     or (p_passport_hash is null) <> (p_passport_tail is null)
     or (p_passport_hash is not null and pg_catalog.octet_length(p_passport_hash) <> 32) then
    raise exception 'import_client: паспорт' using errcode = '22023';
  end if;

  select o.status into v_status from public.orgs o where o.id = v_org;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('client_create:' || v_org::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_phone:' || p_phone, 0));
  if p_passport_hash is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('person_passport:' || pg_catalog.encode(p_passport_hash, 'hex'), 0));
  end if;

  -- 1. Телефон уже у клиента этого магазина — это он (повтор файла, вторая рассрочка).
  -- Фамилия и имя должны совпасть: у братьев бывает один номер отца — чужая
  -- рассрочка не должна молча лечь на другого человека.
  select oc.person_id, p.last_name, p.first_name, p.passport_hash
    into v_person, v_known_last, v_known_first, v_known_hash
    from public.org_clients oc join public.persons p on p.id = oc.person_id
   where oc.org_id = v_org and oc.phone = p_phone and p.status = 'active'
   order by oc.created_at limit 1;
  if v_person is not null then
    if public.norm_name(v_known_last) <> public.norm_name(v_last)
       or public.norm_name(v_known_first) <> public.norm_name(v_first) then
      return pg_catalog.jsonb_build_object('outcome', 'other_name');
    end if;
    if p_passport_hash is not null and v_known_hash is not null and v_known_hash <> p_passport_hash then
      return pg_catalog.jsonb_build_object('outcome', 'passport_other');
    end if;
    return pg_catalog.jsonb_build_object('outcome', 'existing', 'personId', v_person);
  end if;

  if p_passport_hash is not null then
    -- 2. Паспорт уже клиента этого магазина (с другим телефоном) — он же, если фамилия та.
    select p.id, p.last_name, p.first_name into v_person, v_known_last, v_known_first
      from public.persons p join public.org_clients oc on oc.person_id = p.id and oc.org_id = v_org
     where p.passport_hash = p_passport_hash and p.status = 'active';
    if v_person is not null then
      if public.norm_name(v_known_last) <> public.norm_name(v_last)
         or public.norm_name(v_known_first) <> public.norm_name(v_first) then
        return pg_catalog.jsonb_build_object('outcome', 'link_mismatch');
      end if;
      return pg_catalog.jsonb_build_object('outcome', 'existing', 'personId', v_person);
    end if;
    -- 3. Паспорт уже на платформе — тот же путь, что «Добавить по паспорту» (D-074, D-119).
    -- Лимит проверок паспорта — до того, как смотреть, есть ли он (как create_client):
    -- иначе загрузка стала бы бесплатным перебором паспортов.
    if public.app_passport_probes_today(v_org) >= public.app_rule_int('clients.linkFailsPerOrgDay') then
      return pg_catalog.jsonb_build_object('outcome', 'limit');
    end if;
    if exists (select 1 from public.persons p where p.passport_hash = p_passport_hash) then
      v_person := public.link_client(p_phone, v_last, p_passport_hash, p_ip);
      if v_person is null then
        return pg_catalog.jsonb_build_object('outcome', 'link_mismatch');
      end if;
      return pg_catalog.jsonb_build_object('outcome', 'linked', 'personId', v_person);
    end if;
  else
    -- 4. Без паспорта номер человека платформы — поиск человека (D-072): тот же
    -- лимит и журнал, что у create_client, и лимит — до того, как смотреть номер
    -- (иначе перебор номеров без счёта); второго человека без паспорта не заводим.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup:' || v_org::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('person_lookup_user:' || v_user::text, 0));
    if (select count(*) from public.audit_log a
         where a.actor_org_id = v_org and a.action = 'person.lookup' and a.created_at >= v_day)
         >= coalesce(public.app_rule_int('personLookup.perOrgDay.' || v_status), 0)
       or (select count(*) from public.audit_log a
            where a.actor_user_id = v_user and a.action = 'person.lookup' and a.created_at >= v_day)
         >= public.app_rule_int('personLookup.perUserDay') then
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
      values (v_user, v_org, 'person.lookup_denied', 'person', p_ip,
              pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4), 'via', 'import'));
      return pg_catalog.jsonb_build_object('outcome', 'limit');
    end if;
    if exists (select 1 from public.person_phones ph join public.persons p on p.id = ph.person_id
                where ph.phone = p_phone and p.status = 'active') then
      insert into public.audit_log (actor_user_id, actor_org_id, action, entity, ip, meta)
      values (v_user, v_org, 'person.lookup', 'person', p_ip,
              pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4), 'found', true, 'via', 'import'));
      return pg_catalog.jsonb_build_object('outcome', 'phone_taken');
    end if;
  end if;

  -- 5. Новый человек — свой дневной лимит переноса.
  if (select count(*) from public.audit_log a
       where a.actor_org_id = v_org and a.action = 'client.import' and a.created_at >= v_day)
     >= coalesce(public.app_rule_int('clientImport.clientsPerOrgDay.' || v_status), 0) then
    return pg_catalog.jsonb_build_object('outcome', 'limit');
  end if;
  insert into public.persons (id, last_name, first_name, middle_name, birth_date,
                              passport_enc, passport_hash, passport_tail, created_by_org_id)
  values (p_id, v_last, v_first, v_middle, p_birth,
          p_passport_enc, p_passport_hash, p_passport_tail, v_org);
  insert into public.person_phones (person_id, phone, is_primary, added_by_org_id)
  values (p_id, p_phone, true, v_org);
  -- Вставка в org_clients — вопрос человеку о паспорте (триггер 0063).
  insert into public.org_clients (org_id, person_id, phone, created_by)
  values (v_org, p_id, p_phone, v_user);
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'client.import', 'person', p_id, p_ip,
          pg_catalog.jsonb_build_object('phoneTail', right(p_phone, 4),
                                        'passport', p_passport_hash is not null, 'importId', p_import));
  return pg_catalog.jsonb_build_object('outcome', 'created', 'personId', p_id);
end
$$;
--> statement-breakpoint
revoke all on function public.import_client(uuid, uuid, text, text, text, date, text, bytea, bytea, text, inet) from public;
--> statement-breakpoint
grant execute on function public.import_client(uuid, uuid, text, text, text, date, text, bytea, bytea, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- рассрочка
-- p_terms: {cashPrice, downPayment, markupAmount, termMonths, paymentDay,
--   firstDueDate, signedOn, note}; p_items: [{name, qty, unitPrice}];
-- p_schedule: [{seq, due, amount}] — посчитаны ядром; p_payment: null или
-- {amount, paidOn, allocations: [{seq, amount}]} — оплачено по графику до
-- переноса (разнесение — ядро, FIFO). Ответ: created | existing.
create or replace function public.import_contract(
  p_import uuid, p_id uuid, p_person uuid, p_ref text, p_terms jsonb, p_items jsonb,
  p_schedule jsonb, p_payment jsonb, p_ip inet
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_today date := public.app_business_today();
  v_ref text := btrim(coalesce(p_ref, ''));
  v_cash bigint := (p_terms ->> 'cashPrice')::bigint;
  v_down bigint := coalesce((p_terms ->> 'downPayment')::bigint, 0);
  v_markup bigint := (p_terms ->> 'markupAmount')::bigint;
  v_term int := (p_terms ->> 'termMonths')::int;
  v_day int := (p_terms ->> 'paymentDay')::int;
  v_first date := (p_terms ->> 'firstDueDate')::date;
  v_signed date := (p_terms ->> 'signedOn')::date;
  v_note text := nullif(btrim(coalesce(p_terms ->> 'note', '')), '');
  v_items int := coalesce(pg_catalog.jsonb_array_length(p_items), 0);
  v_grace int;
  v_number text;
  v_n int;
  v_sum bigint;
  v_seq_ok boolean;
  v_dates_ok boolean;
  v_goods bigint;
  v_paid bigint;
  v_paid_on date;
  v_paid_at timestamptz;
  v_payment uuid;
  c public.contracts;
begin
  perform public.app_import_guard();
  perform public.app_import_open(p_import);
  if p_id is null or char_length(v_ref) not between 1 and 80 then
    raise exception 'import_contract: ключ строки' using errcode = '22023';
  end if;
  if not exists (select 1 from public.org_clients oc where oc.org_id = v_org and oc.person_id = p_person) then
    raise exception 'import_contract: это не клиент магазина' using errcode = 'RSC01';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('contract_import:' || v_org::text || ':' || v_ref, 0));
  if exists (select 1 from public.contracts x where x.org_id = v_org and x.import_ref = v_ref) then
    return 'existing';
  end if;

  if v_cash is null or v_cash <= 0 or v_down < 0 or v_down >= v_cash or v_markup is null or v_markup < 0
     or v_term is null or v_term not between 1 and 60
     or v_first is null or v_signed is null or v_signed > v_today or v_signed > v_first
     or v_first < date '2000-01-01' or v_first > v_today + 400
     or v_day is null or v_day not between 1 and 28 or extract(day from v_first) <> v_day
     or (v_note is not null and char_length(v_note) > public.app_rule_int('contracts.reasonMax')) then
    raise exception 'import_contract: условия' using errcode = '22023';
  end if;
  if v_items < 1 or v_items > public.app_rule_int('contracts.itemsMax') then
    raise exception 'import_contract: товары' using errcode = '22023';
  end if;

  v_grace := coalesce((select t.grace_days from public.tariffs t
                        where t.org_id = v_org and t.is_active order by t.sort, t.id limit 1),
                      public.app_rule_int('clientImport.graceDaysDefault'));
  v_number := (public.app_rule('contracts') ->> 'numberPrefix')
              || pg_catalog.lpad(public.next_org_number(v_org, 'contract')::text,
                                 public.app_rule_int('contracts.numberDigits'), '0');
  insert into public.contracts (id, org_id, number, person_id, created_by, source, status, tariff_id,
      tariff_snapshot, cash_price, down_payment, financed_amount, markup_amount, total_price,
      installments_total, term_months, payment_day, first_due_date, signed_on, activated_at,
      remaining_total, notes, import_id, import_ref)
  values (p_id, v_org, v_number, p_person, v_user, 'import', 'active', null,
      pg_catalog.jsonb_build_object('imported', true, 'graceDays', v_grace, 'allocationOrder', 'fifo'),
      v_cash, v_down, v_cash - v_down, v_markup, v_cash + v_markup,
      v_cash + v_markup - v_down, v_term, v_day, v_first, v_signed,
      (v_signed::timestamp + interval '12 hours') at time zone public.app_business_tz(),
      v_cash + v_markup - v_down, v_note, p_import, v_ref)
  returning * into c;

  -- Товары (запрет золота и валюты — триггер contract_items_goods_guard).
  insert into public.contract_items (contract_id, name, qty, unit_price, amount)
  select c.id, btrim(e ->> 'name'), (e ->> 'qty')::int, (e ->> 'unitPrice')::bigint,
         (e ->> 'qty')::int * (e ->> 'unitPrice')::bigint
    from pg_catalog.jsonb_array_elements(p_items) e;
  if exists (select 1 from public.contract_items it where it.contract_id = c.id
              and char_length(it.name) not between 1 and public.app_rule_int('contracts.itemNameMax')) then
    raise exception 'import_contract: товар' using errcode = '22023';
  end if;
  select coalesce(sum(it.amount), 0) into v_goods from public.contract_items it where it.contract_id = c.id;
  if v_goods <> v_cash then
    raise exception 'Договор %: товары на % коп., цена % коп.', c.number, v_goods, v_cash using errcode = 'RS422';
  end if;

  -- График: как app_contract_check, но первый платёж может быть в прошлом.
  insert into public.installments (contract_id, seq, due_date, amount)
  select c.id, (e ->> 'seq')::smallint, (e ->> 'due')::date, (e ->> 'amount')::bigint
    from pg_catalog.jsonb_array_elements(p_schedule) e;
  select count(*), coalesce(sum(i.amount), 0),
         coalesce(bool_and(i.seq = r.rn), true),
         coalesce(bool_and(r.prev is null or i.due_date > r.prev), true)
    into v_n, v_sum, v_seq_ok, v_dates_ok
    from public.installments i
    join (select x.id, row_number() over (order by x.seq) as rn,
                 lag(x.due_date) over (order by x.seq) as prev
            from public.installments x where x.contract_id = c.id) r on r.id = i.id;
  if v_n <> v_term or v_sum <> c.installments_total or not v_seq_ok or not v_dates_ok
     or (select min(i.due_date) from public.installments i where i.contract_id = c.id) is distinct from v_first then
    raise exception 'Договор %: график не сходится (платежей %, сумма %)', c.number, v_n, v_sum using errcode = 'RS422';
  end if;

  -- Взнос — платёж вне графика (как «Начать договор»), в день договора.
  if v_down > 0 then
    insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status, kind,
                                 idempotency_key, confirmed_at)
    values (v_org, c.id, v_down, v_signed, 'other', 'import', 'confirmed', 'down_payment',
            gen_random_uuid(), (v_signed::timestamp + interval '12 hours') at time zone public.app_business_tz());
  end if;

  -- Оплачено по графику до переноса — одной суммой, разнесение ядра.
  if p_payment is not null and pg_catalog.jsonb_typeof(p_payment) = 'object' then
    v_paid := (p_payment ->> 'amount')::bigint;
    v_paid_on := (p_payment ->> 'paidOn')::date;
    if v_paid is null or v_paid <= 0 or v_paid > c.installments_total
       or v_paid_on is null or v_paid_on > v_today or v_paid_on < v_signed then
      raise exception 'import_contract: оплата' using errcode = '22023';
    end if;
    v_paid_at := (v_paid_on::timestamp + interval '12 hours') at time zone public.app_business_tz();
    insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status, kind,
                                 idempotency_key, confirmed_at)
    values (v_org, c.id, v_paid, v_paid_on, 'other', 'import', 'confirmed', 'regular',
            gen_random_uuid(), v_paid_at)
    returning id into v_payment;
    perform public.app_payment_allocate(c, v_payment, p_payment -> 'allocations');
    -- Разнесение = сумме платежа (как приём оплаты, 0017): в базе, а не только в API.
    if (select coalesce(sum(a.amount), 0) from public.payment_allocations a where a.payment_id = v_payment)
       <> v_paid then
      raise exception 'Договор %: разнесение не равно оплате', c.number using errcode = 'RS422';
    end if;
  end if;

  c := public.app_contract_recalc(c.id);
  -- Оплачено до переноса — в день последней оплаты, а не сегодня.
  if v_paid_at is not null then
    update public.installments set paid_at = v_paid_at
     where contract_id = c.id and paid_at is not null;
    if c.status = 'completed' then
      update public.contracts set closed_at = v_paid_at where id = c.id returning * into c;
    end if;
  end if;
  perform public.app_contract_event(c, 'contract.imported', pg_catalog.jsonb_build_object(
    'importId', p_import, 'totalKop', c.total_price, 'paidKop', c.paid_total, 'ip', host(p_ip)));
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, v_org, 'contract.import', 'contract', c.id, p_ip,
          pg_catalog.jsonb_build_object('importId', p_import, 'number', c.number));
  return 'created';
end
$$;
--> statement-breakpoint
revoke all on function public.import_contract(uuid, uuid, uuid, text, jsonb, jsonb, jsonb, jsonb, inet) from public;
--> statement-breakpoint
grant execute on function public.import_contract(uuid, uuid, uuid, text, jsonb, jsonb, jsonb, jsonb, inet) to app_api;
