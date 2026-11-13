-- =============================================================================
-- Миграция 0064 «guarantors» (E2.4, D-120; 05 §6, 08 §1.2 «Я поручитель»):
-- поручитель соглашается сам в своём приложении.
--   * contract_set_guarantor: при contracts.guarantorConfirm = 'app' поручитель —
--     только человек со входом в приложение (persons.user_id, D-079), иначе
--     RSC14; новая запись — 'invited' (кто и когда пригласил). Старые 'paper'
--     фазы 1 остаются как есть.
--   * Поручитель видит приглашение, только когда договор «на подписи» (условия
--     и PDF заморожены, 0015): client_guarantees / client_guarantee — узкий
--     показ: магазин, покупатель (имя и буква фамилии), кем приходится,
--     товары без серийных номеров, суммы, срок, график; после согласия — ещё
--     остаток, просрочка и ближайший платёж. Ни телефона, ни паспорта, ни
--     заметок магазина, ни других рассрочек покупателя.
--   * client_guarantee_answer: «Я поручитель» — подпись поручителя
--     (contract_signatures, guarantor / in_app) под SHA-256 PDF, который он
--     видел (другой — RS409), версия текста согласия и IP — в записи;
--     «Не согласен» — 'declined' (пока договор на подписи, можно передумать);
--     после согласия отказаться нельзя (RS412). Сотрудник магазина не
--     отвечает за поручителя (как RSH09 в 0063): аудит
--     person.guarantor_self_answer и ответ 'self' — API отдаёт 403.
--   * Триггер contracts_guarantor_gate: зафиксировать условия — только если
--     поручителей не меньше guarantorsRequired снимка тарифа (RSC15); начать
--     договор — только если все поручители согласились (или старые 'paper',
--     RSC16). Мимо функций не обойти.
--   * RLS: поручитель больше не читает договор напрямую (contracts_client —
--     только покупатель; дочерние таблицы следуют за ней): всё — функциями.
--   * Просрочка от contracts.guarantorNotifyDays — пометка alert для плашки
--     поручителю (push E1.7 — потом, по той же выборке).
--   * Поручитель удалил аккаунт (persons.user_id → null), пока ждёт его ответ, —
--     приглашение 'declined' с событием в журнал договора: ответить уже некому,
--     магазин видит отказ сразу (ревью E2.4).
-- Коды: RSC14 — у поручителя нет приложения; RSC15 — поручителей меньше, чем
-- нужно по тарифу; RSC16 — поручитель ещё не согласился; RSG01 — согласие уже
-- дано, отказаться нельзя.
-- =============================================================================

alter table public.contract_guarantors
  add column invited_at timestamptz,
  add column invited_by uuid references public.users(id),
  add column decided_at timestamptz,
  add column consent_version text check (pg_catalog.char_length(consent_version) <= 20),
  add column answer_ip inet,
  add column document_sha256 text check (document_sha256 ~ '^[0-9a-f]{64}$'),
  add constraint contract_guarantors_confirmed_check
    check ((status = 'confirmed') = (confirmed_at is not null and consent_version is not null
                                     and document_sha256 is not null)
           or status = 'paper');
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- Как 0015, плюс: при 'app' поручитель — только со входом в приложение
-- (проверка после «свой клиент», чтобы чужой человек отвечал как раньше).
create or replace function public.contract_set_guarantor(p_id uuid, p_person uuid, p_relation text, p_remove boolean)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_relation text := nullif(btrim(coalesce(p_relation, '')), '');
  v_app boolean := (public.app_rule('contracts.guarantorConfirm') #>> '{}') = 'app';
  v_status text;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  c := public.app_contract_lock(p_id);
  if c.status <> 'draft' then
    raise exception 'contracts: договор уже не черновик' using errcode = 'RS412';
  end if;
  if p_remove then
    delete from public.contract_guarantors g where g.contract_id = p_id and g.person_id = p_person;
    perform public.app_contract_event(c, 'guarantor.removed', '{}'::jsonb);
    return;
  end if;
  if p_person = c.person_id
     or not exists (select 1 from public.org_clients oc where oc.org_id = c.org_id and oc.person_id = p_person)
     or char_length(coalesce(v_relation, '')) > public.app_rule_int('contracts.relationMax') then
    raise exception 'contracts: поручитель' using errcode = 'RSC02';
  end if;
  if (select count(*) from public.contract_guarantors g where g.contract_id = p_id and g.person_id <> p_person)
     >= public.app_rule_int('contracts.guarantorsMax') then
    raise exception 'contracts: поручителей не больше %', public.app_rule_int('contracts.guarantorsMax')
      using errcode = 'RSC10';
  end if;
  if v_app and not exists (select 1 from public.persons p where p.id = p_person and p.user_id is not null) then
    raise exception 'contracts: у поручителя нет приложения' using errcode = 'RSC14';
  end if;
  v_status := case when v_app then 'invited' else 'paper' end;
  insert into public.contract_guarantors (contract_id, person_id, relation, status, invited_at, invited_by)
  values (p_id, p_person, v_relation, v_status, now(), public.app_user())
  on conflict (contract_id, person_id) do update set relation = excluded.relation;
  perform public.app_contract_event(c, 'guarantor.added',
    pg_catalog.jsonb_build_object('relation', v_relation, 'status', v_status));
end
$$;
--> statement-breakpoint
revoke all on function public.contract_set_guarantor(uuid, uuid, text, boolean) from public;
--> statement-breakpoint
grant execute on function public.contract_set_guarantor(uuid, uuid, text, boolean) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- переходы договора
create or replace function public.app_contracts_guarantor_gate() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if old.status = 'draft' and new.status = 'awaiting_signature' then
    if (select count(*) from public.contract_guarantors g where g.contract_id = new.id)
       < coalesce((new.tariff_snapshot ->> 'guarantorsRequired')::int, 0) then
      raise exception 'contracts: поручителей меньше, чем нужно по тарифу' using errcode = 'RSC15';
    end if;
  elsif old.status = 'awaiting_signature' and new.status = 'active' then
    if exists (select 1 from public.contract_guarantors g
                where g.contract_id = new.id and g.status not in ('confirmed', 'paper')) then
      raise exception 'contracts: поручитель ещё не согласился' using errcode = 'RSC16';
    end if;
  end if;
  return new;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contracts_guarantor_gate() from public;
--> statement-breakpoint
create trigger contracts_guarantor_gate before update of status on public.contracts
  for each row when (old.status is distinct from new.status)
  execute function public.app_contracts_guarantor_gate();
--> statement-breakpoint

-- ---------------------------------------------------------------- RLS
-- Поручитель читает только функциями ниже (D-120): прямое чтение договора и
-- всего, что к нему привязано (график, платежи, документы), — только покупателю.
drop policy contracts_client on public.contracts;
--> statement-breakpoint
create policy contracts_client on public.contracts for select
  using (public.app_surface() = 'client' and status <> 'draft' and public.app_client_verified()
         and person_id = public.app_person());
--> statement-breakpoint

-- ---------------------------------------------------------------- поручитель
-- Какие приглашения видит поручитель: согласился — в любом статусе договора,
-- кроме черновика; ждёт или отказался — только пока договор на подписи.
create or replace function public.app_guarantee_visible(g public.contract_guarantors, c public.contracts)
returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select c.status <> 'draft'
     and (g.status = 'confirmed' or (g.status in ('invited', 'declined') and c.status = 'awaiting_signature'))
$$;
--> statement-breakpoint
revoke all on function public.app_guarantee_visible(public.contract_guarantors, public.contracts) from public;
--> statement-breakpoint

-- Строка «Я поручитель»: только этот договор, явные поля.
create or replace function public.app_guarantee_row(g public.contract_guarantors, c public.contracts)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'contractId', c.id,
    'number', c.number,
    'store', (select o.name from public.orgs o where o.id = c.org_id),
    'buyer', (select p.first_name || ' ' || pg_catalog.left(p.last_name, 1) || '.'
                from public.persons p where p.id = c.person_id),
    'relation', g.relation,
    'status', g.status,
    'contractStatus', c.status,
    'installmentsTotalKop', c.installments_total,
    'remainingKop', case when g.status = 'confirmed' then c.remaining_total end,
    'overdueKop', case when g.status = 'confirmed' and c.status = 'active' then c.overdue_amount else 0 end,
    'overdueDays', case when g.status = 'confirmed' and c.status = 'active' and c.overdue_amount > 0
                        then c.overdue_days else 0 end,
    'alert', g.status = 'confirmed' and c.status = 'active' and c.overdue_amount > 0
             and c.overdue_days >= public.app_rule_int('contracts.guarantorNotifyDays'))
$$;
--> statement-breakpoint
revoke all on function public.app_guarantee_row(public.contract_guarantors, public.contracts) from public;
--> statement-breakpoint

create or replace function public.client_guarantees() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_person uuid := public.app_history_buyer();
begin
  return (select coalesce(pg_catalog.jsonb_agg(public.app_guarantee_row(g, c)
                            order by (g.status = 'invited') desc, c.created_at desc), '[]'::jsonb)
            from public.contract_guarantors g join public.contracts c on c.id = g.contract_id
           where g.person_id = v_person and public.app_guarantee_visible(g, c));
end
$$;
--> statement-breakpoint
revoke all on function public.client_guarantees() from public;
--> statement-breakpoint
grant execute on function public.client_guarantees() to app_api;
--> statement-breakpoint

-- Окно «Вы поручитель»: строка + условия. Чужое, черновик и старая запись
-- 'paper' — как несуществующее (RS404).
create or replace function public.client_guarantee(p_contract uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  g public.contract_guarantors;
  c public.contracts;
begin
  select * into g from public.contract_guarantors x where x.contract_id = p_contract and x.person_id = v_person;
  select * into c from public.contracts x where x.id = p_contract;
  if g.contract_id is null or c.id is null or not public.app_guarantee_visible(g, c) then
    raise exception 'guarantees: приглашения нет' using errcode = 'RS404';
  end if;
  return public.app_guarantee_row(g, c) || pg_catalog.jsonb_build_object(
    'totalPriceKop', c.total_price,
    'downKop', c.down_payment,
    'termMonths', c.term_months,
    'liability', g.liability,
    'limitKop', g.limit_amount,
    'items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name', it.name, 'qty', it.qty)
                                order by it.name, it.id), '[]'::jsonb)
                from public.contract_items it where it.contract_id = c.id),
    'schedule', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                   'dueDate', i.due_date, 'amountKop', i.amount) order by i.seq), '[]'::jsonb)
                   from public.installments i where i.contract_id = c.id and i.is_active),
    'nextDueDate', case when g.status = 'confirmed' then c.next_due_date end,
    'nextDueKop', case when g.status = 'confirmed' then c.next_due_amount end,
    -- Хэш PDF, под которым он подпишется: только пока можно ответить.
    'documentSha256', case when g.status <> 'confirmed' and c.status = 'awaiting_signature'
                           then public.app_contract_doc_sha(c.id) end);
end
$$;
--> statement-breakpoint
revoke all on function public.client_guarantee(uuid) from public;
--> statement-breakpoint
grant execute on function public.client_guarantee(uuid) to app_api;
--> statement-breakpoint

-- «Я поручитель» / «Не согласен». Договор блокируется первым — тот же порядок,
-- что у contract_activate: начать договор и ответить одновременно нельзя.
create or replace function public.client_guarantee_answer(
  p_contract uuid, p_allow boolean, p_sha text, p_version text, p_ip inet
) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  c public.contracts;
  g public.contract_guarantors;
  v_answer text := case when p_allow then 'confirmed' else 'declined' end;
  v_sha text;
begin
  if p_allow is null or (p_allow and (p_version is null or pg_catalog.char_length(p_version) > 20)) then
    raise exception 'guarantees: неверный ответ' using errcode = '22023';
  end if;
  -- Сначала — есть ли приглашение (без замка): чужой договор не блокируем.
  if not exists (select 1 from public.contract_guarantors x
                  where x.contract_id = p_contract and x.person_id = v_person) then
    raise exception 'guarantees: приглашения нет' using errcode = 'RS404';
  end if;
  select * into c from public.contracts x where x.id = p_contract for update;
  select * into g from public.contract_guarantors x
   where x.contract_id = p_contract and x.person_id = v_person for update;
  if g.contract_id is null or c.id is null or not public.app_guarantee_visible(g, c) then
    raise exception 'guarantees: приглашения нет' using errcode = 'RS404';
  end if;
  if g.status = v_answer then
    return pg_catalog.jsonb_build_object('contractId', c.id, 'status', g.status);
  end if;
  if g.status = 'confirmed' then
    raise exception 'guarantees: уже согласился' using errcode = 'RSG01';
  end if;
  if c.status <> 'awaiting_signature' then
    raise exception 'guarantees: договор уже не ждёт ответа' using errcode = 'RS412';
  end if;
  -- Сотрудник магазина отвечает за поручителя (сам вписал номер и вошёл с ним
  -- в приложение) — нельзя; запись в аудит остаётся (как RSH09, 0063).
  if exists (select 1 from public.org_members m
              where m.org_id = c.org_id and m.user_id = public.app_user() and m.status <> 'disabled') then
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), null, 'person.guarantor_self_answer', 'person', v_person, p_ip,
            pg_catalog.jsonb_build_object('contractId', c.id, 'orgId', c.org_id));
    return pg_catalog.jsonb_build_object('contractId', c.id, 'status', 'self');
  end if;
  if p_allow then
    v_sha := public.app_contract_doc_sha(c.id);
    if v_sha is null or p_sha is distinct from v_sha then
      raise exception 'guarantees: условия изменились' using errcode = 'RS409';
    end if;
    update public.contract_guarantors
       set status = 'confirmed', confirmed_at = now(), decided_at = now(), consent_version = p_version,
           answer_ip = p_ip, document_sha256 = v_sha
     where contract_id = c.id and person_id = v_person;
    insert into public.contract_signatures (contract_id, signer_person_id, role, method, ip, document_sha256)
    values (c.id, v_person, 'guarantor', 'in_app', p_ip, v_sha);
  else
    update public.contract_guarantors set status = 'declined', decided_at = now(), answer_ip = p_ip
     where contract_id = c.id and person_id = v_person;
  end if;
  perform public.app_contract_event(c,
    case when p_allow then 'guarantor.confirmed' else 'guarantor.declined' end, pg_catalog.jsonb_build_object(
    'personId', v_person, 'documentSha256', v_sha, 'consentVersion', case when p_allow then p_version end,
    'ip', host(p_ip)));
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null,
          case when p_allow then 'person.guarantor_confirmed' else 'person.guarantor_declined' end,
          'person', v_person, p_ip,
          pg_catalog.jsonb_build_object('contractId', c.id, 'orgId', c.org_id,
                                        'consentVersion', case when p_allow then p_version end));
  return pg_catalog.jsonb_build_object('contractId', c.id, 'status', v_answer);
end
$$;
--> statement-breakpoint
revoke all on function public.client_guarantee_answer(uuid, boolean, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_guarantee_answer(uuid, boolean, text, text, inet) to app_api;
--> statement-breakpoint

-- Поручитель удалил аккаунт (0036/0039): ждущие ответа приглашения — отказ.
create or replace function public.app_persons_guarantor_logout() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  for c in
    select x.* from public.contracts x join public.contract_guarantors g on g.contract_id = x.id
     where g.person_id = new.id and g.status = 'invited' order by x.id for update of x
  loop
    update public.contract_guarantors set status = 'declined', decided_at = pg_catalog.now()
     where contract_id = c.id and person_id = new.id;
    perform public.app_contract_event(c, 'guarantor.declined', pg_catalog.jsonb_build_object(
      'personId', new.id, 'reason', 'account_deleted'));
  end loop;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_persons_guarantor_logout() from public;
--> statement-breakpoint
create trigger persons_guarantor_logout after update of user_id on public.persons
  for each row when (old.user_id is not null and new.user_id is null)
  execute function public.app_persons_guarantor_logout();
