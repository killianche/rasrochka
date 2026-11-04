-- =============================================================================
-- Миграция 0015 «contracts»: оформление договора (E1.4, D-075; 04 §12,
-- 12 §3.3; разбор docs/reviews/2026-11-04-contracts-and-weak-phone.md, Ш-1…Ш-5).
--
--   * Договор пишут только функции ниже (security definer). Роль API не
--     вставляет и не меняет строки договора, графика, товаров, подписей,
--     документов, журнала и платежей напрямую.
--   * Подписанная цена не растёт и график не меняется: с момента «на подписи»
--     условия, товары и график заморожены триггерами — для любой роли, в том
--     числе владельца схемы (Ш-1). Уменьшение долга — только списаниями
--     (waived_amount, contract_adjustments; позже).
--   * Цену и график считает ядро (API), база сверяет: арифметика договора
--     (check в 0000), сумма и число платежей, даты (Ш-2), товары на сумму цены.
--   * Золото, валюта, денежные эквиваленты — отказ по категории и по названию
--     (HAL-06, CONTRACTS.forbiddenGoods; Ш-3).
--   * Клиент с просрочкой в этом магазине — новый договор только владельцу и с
--     причиной (HAL-61, Ш-4).
--   * Номер «А-000123» — счётчик магазина в той же транзакции: откат не
--     оставляет дыры, параллельные черновики получают разные номера.
--   * Права и умолчания — из app_rules() (packages/rules: ORG_ACTIONS,
--     CONTRACTS, ORG_STATUS_RULES).
-- Коды ошибок: 42501 — нет права; 22023 — неверные данные; RS404 — нет
-- договора; RS409 — просрочка у клиента; RS412 — договор не в том состоянии;
-- RS422 — не сходятся суммы; RS429 — лимит подтверждений; RSC01 — не клиент
-- магазина; RSC02 — поручитель; RSC03 — ключ повтора чужого договора; RSC04 —
-- отменить поздно; RSC05 — товар нельзя в рассрочку; RSC06 — нет паспорта;
-- RSC07 — клиент не видел товар; RSC08 — нет телефона; RSC09 — нет подписи
-- клиента; RSC10 — поручителей больше предела; RSC11 — продавец отменяет чужой.
-- =============================================================================

-- ---------------------------------------------------------------- права роли API
revoke insert, update, delete on public.contracts, public.contract_items, public.contract_guarantors,
  public.contract_documents, public.contract_signatures, public.contract_adjustments,
  public.contract_events, public.installments, public.payment_allocations,
  public.payment_promises, public.murabaha_purchases from app_api;
--> statement-breakpoint
revoke insert, update on public.payments from app_api;
--> statement-breakpoint
revoke usage, select on sequence public.contract_events_id_seq from app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- вид платежа
-- Первый взнос — платёж, но не по графику: в paid_total договора не входит.
alter table public.payments add column kind text not null default 'regular'
  check (kind in ('regular', 'down_payment'));
--> statement-breakpoint
create unique index payments_one_down_payment on public.payments (contract_id)
  where kind = 'down_payment' and status in ('pending', 'confirmed');
--> statement-breakpoint

-- ---------------------------------------------------------------- счётчик номеров
alter table public.org_counters drop constraint org_counters_name_check;
--> statement-breakpoint
alter table public.org_counters add constraint org_counters_name_check check (name in ('sku', 'contract'));
--> statement-breakpoint

-- ---------------------------------------------------------------- заморозка (Ш-1)
-- Строку договора менял тот, кто её создал в этой транзакции (импорт, тестовые
-- данные): только так в уже подписанный договор попадают товары и график.
create or replace function public.app_contract_fresh(p_contract uuid) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select exists (select 1 from public.contracts c
                      where c.id = p_contract and c.xmin = pg_catalog.pg_current_xact_id()::xid) $$;
--> statement-breakpoint
create or replace function public.contracts_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  -- «Клиент видел товар» — отметка факта, не условие: ставится до начала договора.
  if old.status not in ('draft', 'awaiting_signature')
     and new.goods_inspected_at is distinct from old.goods_inspected_at then
    raise exception 'Договор %: отметка «клиент видел товар» после начала не меняется', old.number
      using errcode = 'RS412';
  end if;
  if old.status <> 'draft' and (
       new.org_id, new.number, new.person_id, new.created_by, new.source, new.deal_type,
       new.cost_price, new.clauses, new.tariff_id, new.tariff_snapshot,
       new.cash_price, new.down_payment, new.financed_amount, new.markup_amount, new.total_price,
       new.installments_total, new.term_months, new.payment_day, new.first_due_date)
     is distinct from (
       old.org_id, old.number, old.person_id, old.created_by, old.source, old.deal_type,
       old.cost_price, old.clauses, old.tariff_id, old.tariff_snapshot,
       old.cash_price, old.down_payment, old.financed_amount, old.markup_amount, old.total_price,
       old.installments_total, old.term_months, old.payment_day, old.first_due_date) then
    raise exception 'Договор %: условия после отправки на подпись не меняются', old.number
      using errcode = 'RS412';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'draft' and new.status in ('awaiting_signature', 'cancelled'))
    or (old.status = 'awaiting_signature' and new.status in ('active', 'cancelled'))
    or (old.status = 'active' and new.status in ('completed', 'cancelled', 'returned', 'written_off'))) then
    raise exception 'Договор %: переход % → % невозможен', old.number, old.status, new.status
      using errcode = 'RS412';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contracts_frozen_guard before update on public.contracts
  for each row execute function public.contracts_frozen_guard();
--> statement-breakpoint
create or replace function public.contracts_no_delete() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if old.status <> 'draft' then
    raise exception 'Договор %: удалить нельзя — только отменить', old.number using errcode = 'RS412';
  end if;
  return old;
end
$$;
--> statement-breakpoint
create trigger contracts_no_delete before delete on public.contracts
  for each row execute function public.contracts_no_delete();
--> statement-breakpoint

-- Товары и график: менять можно, пока договор — черновик.
create or replace function public.contract_children_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_contract uuid := case when tg_op = 'DELETE' then old.contract_id else new.contract_id end;
  v_status text;
begin
  if tg_op = 'UPDATE' and new.contract_id is distinct from old.contract_id then
    raise exception '%: строку нельзя перенести в другой договор', tg_table_name using errcode = 'RS412';
  end if;
  select c.status into v_status from public.contracts c where c.id = v_contract;
  if v_status is null or v_status = 'draft' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' and public.app_contract_fresh(v_contract) then
    return new;
  end if;
  -- Оплаты по графику идут и после подписи: меняются только paid / waived / status.
  -- Вложенные if: plpgsql не обещает короткого вычисления and, а у товаров нет seq.
  if tg_table_name = 'installments' and tg_op = 'UPDATE' then
    if (new.seq, new.version, new.due_date, new.amount, new.is_active, new.created_at)
       is not distinct from (old.seq, old.version, old.due_date, old.amount, old.is_active, old.created_at) then
      return new;
    end if;
  end if;
  raise exception '%: после отправки договора на подпись не меняется', tg_table_name using errcode = 'RS412';
end
$$;
--> statement-breakpoint
create trigger installments_frozen_guard before insert or update or delete on public.installments
  for each row execute function public.contract_children_frozen_guard();
--> statement-breakpoint
create trigger contract_items_frozen_guard before insert or update or delete on public.contract_items
  for each row execute function public.contract_children_frozen_guard();
--> statement-breakpoint
create trigger contract_guarantors_frozen_guard before insert or delete on public.contract_guarantors
  for each row execute function public.contract_children_frozen_guard();
--> statement-breakpoint

-- Платёж: сумма, договор, ключ и дата не меняются; удалить нельзя (0001).
create or replace function public.payments_frozen_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if (new.org_id, new.contract_id, new.amount, new.paid_on, new.method, new.source, new.idempotency_key, new.kind, new.created_at)
     is distinct from (old.org_id, old.contract_id, old.amount, old.paid_on, old.method, old.source, old.idempotency_key, old.kind, old.created_at) then
    raise exception 'Платёж %: сумма, договор и дата не меняются — только сторно', old.id using errcode = 'RS412';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger payments_frozen_guard before update on public.payments
  for each row execute function public.payments_frozen_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- запрещённые товары (Ш-3)
create or replace function public.app_goods_forbidden(p_name text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from pg_catalog.jsonb_array_elements_text(
                   coalesce(public.app_rule('contracts.forbiddenGoods'), '[]'::jsonb)) as r(pattern)
                  where p_name ~* r.pattern)
$$;
--> statement-breakpoint
create or replace function public.contract_items_goods_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if public.app_goods_forbidden(new.name)
     or exists (select 1 from public.categories k
                 where k.id = new.category_id and not k.installments_allowed) then
    raise exception 'Товар «%» нельзя продать в рассрочку', new.name using errcode = 'RSC05';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contract_items_goods_guard before insert or update on public.contract_items
  for each row execute function public.contract_items_goods_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- график сходится (Ш-2)
-- Платежей = сроку и не меньше 3 (D-030), номера 1…n, даты по возрастанию и не
-- раньше сегодня, сумма = к оплате после взноса, товары — на цену договора.
create or replace function public.app_contract_check(p_contract uuid) returns void
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_n int;
  v_sum bigint;
  v_seq_ok boolean;
  v_dates_ok boolean;
  v_items bigint;
begin
  select * into c from public.contracts where id = p_contract;
  select count(*), coalesce(sum(i.amount), 0),
         coalesce(bool_and(i.seq = r.rn), true),
         coalesce(bool_and(r.prev is null or i.due_date > r.prev), true)
    into v_n, v_sum, v_seq_ok, v_dates_ok
    from public.installments i
    join (select x.id, row_number() over (order by x.seq) as rn,
                 lag(x.due_date) over (order by x.seq) as prev
            from public.installments x where x.contract_id = p_contract and x.is_active) r on r.id = i.id;
  -- Первый платёж — позже сегодняшнего дня: иначе клиент просрочен с первой
  -- минуты (ревью E1.4а, п. 6). Проверяется и при фиксации, и при начале.
  if c.first_due_date <= public.app_msk_today() then
    raise exception 'Договор %: первый платёж % уже наступил — поменяйте дату', c.number, c.first_due_date
      using errcode = 'RSC12';
  end if;
  if v_n <> c.term_months or v_n < 3 or v_sum <> c.installments_total or not v_seq_ok or not v_dates_ok
     or (select min(i.due_date) from public.installments i where i.contract_id = p_contract and i.is_active)
        is distinct from c.first_due_date then
    raise exception 'Договор %: график не сходится с договором (платежей %, сумма %)', c.number, v_n, v_sum
      using errcode = 'RS422';
  end if;
  select coalesce(sum(it.amount), 0) into v_items from public.contract_items it where it.contract_id = p_contract;
  if v_items <> c.cash_price then
    raise exception 'Договор %: товары на % коп., цена договора % коп.', c.number, v_items, c.cash_price
      using errcode = 'RS422';
  end if;
end
$$;
--> statement-breakpoint
-- Подписанный договор всегда с графиком, который сходится (и при записи мимо функций).
create or replace function public.contracts_schedule_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' and new.source <> 'import' then
    perform public.app_contract_check(new.id);
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger contracts_schedule_guard after update on public.contracts
  for each row execute function public.contracts_schedule_guard();
--> statement-breakpoint

-- ---------------------------------------------------------------- общие проверки
-- Сотрудник выбранного магазина в кабинете, роль разрешает действие, статус
-- магазина — возможность (ORG_ACTIONS / ORG_ACTION_NEEDS).
create or replace function public.app_contract_guard(p_action text, p_capability text)
returns text
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
  v_role text;
begin
  if public.app_surface() is distinct from 'business' or public.app_user() is null
     or public.app_org() is null then
    raise exception 'contracts: только из кабинета магазина' using errcode = '42501';
  end if;
  select o.status into v_status from public.orgs o where o.id = public.app_org();
  if v_status is null or not public.app_status_can(v_status, p_capability) then
    raise exception 'contracts: магазину сейчас нельзя' using errcode = '42501';
  end if;
  select m.role into v_role from public.org_members m
   where m.org_id = public.app_org() and m.user_id = public.app_user() and m.status = 'active';
  if v_role is null or not public.app_role_can(v_role, p_action) then
    raise exception 'contracts: роли нельзя %', p_action using errcode = '42501';
  end if;
  return v_role;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_guard(text, text) from public;
--> statement-breakpoint
-- Договор своего магазина под замком (строка FOR UPDATE).
create or replace function public.app_contract_lock(p_contract uuid) returns public.contracts
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  select * into c from public.contracts where id = p_contract and org_id = public.app_org() for update;
  if c.id is null then
    raise exception 'contracts: договора нет' using errcode = 'RS404';
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_lock(uuid) from public;
--> statement-breakpoint
-- Московская дата «сегодня» — бизнес-даты договора (04 §10).
create or replace function public.app_msk_today() returns date
language sql stable
set search_path = pg_catalog, pg_temp
as $$ select (now() at time zone 'Europe/Moscow')::date $$;
--> statement-breakpoint
-- Просрочено у человека в этом магазине (копейки): активные платежи с датой
-- раньше сегодня, оплаченные не полностью.
create or replace function public.app_person_overdue(p_org uuid, p_person uuid) returns bigint
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0)::bigint
    from public.contracts c join public.installments i on i.contract_id = c.id and i.is_active
   where c.org_id = p_org and c.person_id = p_person and c.status = 'active'
     and i.due_date < public.app_msk_today() and i.paid_amount + i.waived_amount < i.amount
$$;
--> statement-breakpoint
revoke all on function public.app_person_overdue(uuid, uuid) from public;
--> statement-breakpoint
create or replace function public.app_contract_event(c public.contracts, p_type text, p_payload jsonb)
returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.contract_events (contract_id, org_id, type, actor_user_id, payload)
  values (c.id, c.org_id, p_type, public.app_user(), coalesce(p_payload, '{}'::jsonb))
$$;
--> statement-breakpoint
revoke all on function public.app_contract_event(public.contracts, text, jsonb) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- черновик
-- Состав товаров договора для сравнения «то же или другое».
create or replace function public.app_contract_goods(p_contract uuid) returns jsonb
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(it.product_id, it.name, it.serial, it.qty, it.unit_price)
                                       order by it.name, it.serial, it.qty, it.unit_price, it.product_id), '[]'::jsonb)
    from public.contract_items it where it.contract_id = p_contract
$$;
--> statement-breakpoint
revoke all on function public.app_contract_goods(uuid) from public;
--> statement-breakpoint

-- Записать условия, товары и график черновика (общая часть создания и правки).
-- p_terms: {tariffId, tariffSnapshot, cashPrice, downPayment, markupAmount,
--   termMonths, paymentDay, firstDueDate, clauses}; p_items: [{name, serial,
--   qty, unitPrice, productId}]; p_schedule: [{seq, due, amount}] — посчитаны ядром.
create or replace function public.app_contract_write(
  p_id uuid, p_person uuid, p_terms jsonb, p_items jsonb, p_schedule jsonb,
  p_override text, p_number text
) returns public.contracts
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_user uuid := public.app_user();
  v_role text;
  v_old_goods jsonb;
  v_old_person uuid;
  v_tariff uuid := nullif(p_terms ->> 'tariffId', '')::uuid;
  v_cash bigint := (p_terms ->> 'cashPrice')::bigint;
  v_down bigint := (p_terms ->> 'downPayment')::bigint;
  v_markup bigint := (p_terms ->> 'markupAmount')::bigint;
  v_term int := (p_terms ->> 'termMonths')::int;
  v_day int := (p_terms ->> 'paymentDay')::int;
  v_first date := (p_terms ->> 'firstDueDate')::date;
  v_clauses jsonb := coalesce(p_terms -> 'clauses', '{}'::jsonb);
  v_override text := nullif(btrim(coalesce(p_override, '')), '');
  v_overdue bigint;
  v_items int := coalesce(pg_catalog.jsonb_array_length(p_items), 0);
  c public.contracts;
begin
  select m.role into v_role from public.org_members m
   where m.org_id = v_org and m.user_id = v_user and m.status = 'active';
  if not exists (select 1 from public.org_clients oc where oc.org_id = v_org and oc.person_id = p_person) then
    raise exception 'contracts: это не клиент магазина' using errcode = 'RSC01';
  end if;
  if public.app_rule_bool('contracts.passportRequired')
     and not exists (select 1 from public.persons p where p.id = p_person and p.passport_hash is not null) then
    raise exception 'contracts: у клиента нет паспорта' using errcode = 'RSC06';
  end if;
  v_overdue := public.app_person_overdue(v_org, p_person);
  if v_overdue > 0 and (not public.app_role_can(v_role, 'contracts.overrideOverdue') or v_override is null
                        or char_length(v_override) > public.app_rule_int('contracts.reasonMax')) then
    raise exception 'contracts: у клиента просрочка в этом магазине' using errcode = 'RS409';
  end if;
  if v_tariff is null or not exists (select 1 from public.tariffs t
                                      where t.id = v_tariff and t.org_id = v_org and t.is_active) then
    raise exception 'contracts: условия рассрочки не найдены' using errcode = '22023';
  end if;
  if v_items < 1 or v_items > public.app_rule_int('contracts.itemsMax') then
    raise exception 'contracts: товаров от 1 до %', public.app_rule_int('contracts.itemsMax') using errcode = '22023';
  end if;
  if v_first is null or v_first <= public.app_msk_today() or extract(day from v_first) <> v_day then
    raise exception 'contracts: дата первого платежа' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(v_clauses) <> 'object' or exists (
       select 1 from pg_catalog.jsonb_object_keys(v_clauses) k
        where not (public.app_rule('contracts') -> 'clauses' ? k)
          and k not in ('charity_pledge', 'binding_promise', 'urbun')) then
    raise exception 'contracts: неизвестный пункт договора' using errcode = '22023';
  end if;

  if p_number is not null then
    insert into public.contracts as x (id, org_id, number, person_id, created_by, tariff_id, tariff_snapshot,
        cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
        term_months, payment_day, first_due_date, remaining_total, clauses)
    values (p_id, v_org, p_number, p_person, v_user, v_tariff, p_terms -> 'tariffSnapshot',
        v_cash, v_down, v_cash - v_down, v_markup, v_cash + v_markup, v_cash + v_markup - v_down,
        v_term, v_day, v_first, v_cash + v_markup - v_down, v_clauses)
    returning * into c;
  else
    c := public.app_contract_lock(p_id);
    if c.status <> 'draft' then
      raise exception 'contracts: договор уже не черновик' using errcode = 'RS412';
    end if;
    v_old_person := c.person_id;
    v_old_goods := public.app_contract_goods(p_id);
    update public.contracts x set person_id = p_person, tariff_id = v_tariff,
        tariff_snapshot = p_terms -> 'tariffSnapshot', cash_price = v_cash, down_payment = v_down,
        financed_amount = v_cash - v_down, markup_amount = v_markup, total_price = v_cash + v_markup,
        installments_total = v_cash + v_markup - v_down, term_months = v_term, payment_day = v_day,
        first_due_date = v_first, remaining_total = v_cash + v_markup - v_down, clauses = v_clauses,
        updated_at = now()
     where x.id = p_id
    returning * into c;
    delete from public.contract_items where contract_id = p_id;
    delete from public.installments where contract_id = p_id;
    delete from public.contract_guarantors g where g.contract_id = p_id and g.person_id = p_person;
  end if;

  -- Категория — из товара каталога этого магазина (запрет золота по категории, Ш-3).
  insert into public.contract_items (contract_id, product_id, category_id, name, serial, qty, unit_price, amount)
  select c.id, nullif(e ->> 'productId', '')::uuid,
         (select pr.category_id from public.products pr
           where pr.id = nullif(e ->> 'productId', '')::uuid and pr.org_id = v_org),
         btrim(e ->> 'name'), nullif(btrim(coalesce(e ->> 'serial', '')), ''),
         (e ->> 'qty')::int, (e ->> 'unitPrice')::bigint, (e ->> 'qty')::int * (e ->> 'unitPrice')::bigint
    from pg_catalog.jsonb_array_elements(p_items) e;
  -- Другой клиент или другой состав товаров — клиент должен увидеть товар заново (ревью, п. 5).
  if p_number is null and (v_old_person is distinct from p_person
                           or v_old_goods is distinct from public.app_contract_goods(c.id)) then
    update public.contracts set goods_inspected_at = null where id = c.id;
  end if;
  if exists (select 1 from public.contract_items it where it.contract_id = c.id
              and (char_length(it.name) not between 1 and public.app_rule_int('contracts.itemNameMax')
                   or char_length(coalesce(it.serial, '')) > public.app_rule_int('contracts.serialMax')
                   or (it.product_id is not null and not exists (
                         select 1 from public.products pr where pr.id = it.product_id and pr.org_id = v_org)))) then
    raise exception 'contracts: товар' using errcode = '22023';
  end if;
  insert into public.installments (contract_id, seq, due_date, amount)
  select c.id, (e ->> 'seq')::smallint, (e ->> 'due')::date, (e ->> 'amount')::bigint
    from pg_catalog.jsonb_array_elements(p_schedule) e;
  perform public.app_contract_check(c.id);
  if v_overdue > 0 then
    perform public.app_contract_event(c, 'contract.overdue_override',
      pg_catalog.jsonb_build_object('reason', v_override, 'overdueKop', v_overdue));
  end if;
  return c;
end
$$;
--> statement-breakpoint
revoke all on function public.app_contract_write(uuid, uuid, jsonb, jsonb, jsonb, text, text) from public;
--> statement-breakpoint

-- Новый черновик. Ответ — номер договора.
create or replace function public.create_contract_draft(
  p_id uuid, p_person uuid, p_terms jsonb, p_items jsonb, p_schedule jsonb, p_override text, p_ip inet
) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_org();
  v_number text;
  c public.contracts;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  if p_id is null then
    raise exception 'create_contract_draft: id' using errcode = '22023';
  end if;
  -- Номер — в этой же транзакции: откат вернёт счётчик, дыр нет.
  v_number := (public.app_rule('contracts') ->> 'numberPrefix')
              || pg_catalog.lpad(public.next_org_number(v_org, 'contract')::text,
                                 public.app_rule_int('contracts.numberDigits'), '0');
  c := public.app_contract_write(p_id, p_person, p_terms, p_items, p_schedule, p_override, v_number);
  perform public.app_contract_event(c, 'contract.draft', pg_catalog.jsonb_build_object(
    'totalKop', c.total_price, 'termMonths', c.term_months, 'ip', host(p_ip)));
  return c.number;
end
$$;
--> statement-breakpoint
revoke all on function public.create_contract_draft(uuid, uuid, jsonb, jsonb, jsonb, text, inet) from public;
--> statement-breakpoint
grant execute on function public.create_contract_draft(uuid, uuid, jsonb, jsonb, jsonb, text, inet) to app_api;
--> statement-breakpoint

create or replace function public.update_contract_draft(
  p_id uuid, p_person uuid, p_terms jsonb, p_items jsonb, p_schedule jsonb, p_override text, p_ip inet
) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  c := public.app_contract_write(p_id, p_person, p_terms, p_items, p_schedule, p_override, null);
  perform public.app_contract_event(c, 'contract.draft_updated', pg_catalog.jsonb_build_object(
    'totalKop', c.total_price, 'termMonths', c.term_months, 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.update_contract_draft(uuid, uuid, jsonb, jsonb, jsonb, text, inet) from public;
--> statement-breakpoint
grant execute on function public.update_contract_draft(uuid, uuid, jsonb, jsonb, jsonb, text, inet) to app_api;
--> statement-breakpoint

-- Поручитель черновика (фаза 1 — запись и подпись на бумаге, D-075).
-- p_relation null — убрать поручителя.
create or replace function public.contract_set_guarantor(p_id uuid, p_person uuid, p_relation text, p_remove boolean)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_relation text := nullif(btrim(coalesce(p_relation, '')), '');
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
  insert into public.contract_guarantors (contract_id, person_id, relation, status)
  values (p_id, p_person, v_relation, 'paper')
  on conflict (contract_id, person_id) do update set relation = excluded.relation;
  perform public.app_contract_event(c, 'guarantor.added', pg_catalog.jsonb_build_object('relation', v_relation));
end
$$;
--> statement-breakpoint
revoke all on function public.contract_set_guarantor(uuid, uuid, text, boolean) from public;
--> statement-breakpoint
grant execute on function public.contract_set_guarantor(uuid, uuid, text, boolean) to app_api;
--> statement-breakpoint

-- «Клиент видел товар» (шафиитский профиль, 04 §12.5).
create or replace function public.contract_goods_inspected(p_id uuid, p_ip inet) returns timestamptz
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  c := public.app_contract_lock(p_id);
  if c.status <> 'draft' then
    raise exception 'contracts: договор уже не черновик' using errcode = 'RS412';
  end if;
  update public.contracts set goods_inspected_at = now(), updated_at = now() where id = p_id;
  perform public.app_contract_event(c, 'contract.goods_inspected', pg_catalog.jsonb_build_object('ip', host(p_ip)));
  return now();
end
$$;
--> statement-breakpoint
revoke all on function public.contract_goods_inspected(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_goods_inspected(uuid, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- подпись
-- Начало подписи: условия замораживаются, PDF договора (его сделал API по
-- данным черновика, p_expected — updated_at, который он видел) — документ,
-- который подписывают. Повтор с тем же черновиком не нужен: статус уже другой.
create or replace function public.contract_sign_start(
  p_id uuid, p_expected timestamptz, p_file uuid, p_key text, p_size bigint, p_sha text, p_ip inet
) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_profile text;
begin
  perform public.app_contract_guard('contracts.create', 'write');
  c := public.app_contract_lock(p_id);
  if c.status <> 'draft' or c.updated_at is distinct from p_expected then
    raise exception 'contracts: черновик изменился или уже на подписи' using errcode = 'RS412';
  end if;
  select o.sharia_profile into v_profile from public.orgs o where o.id = c.org_id;
  if v_profile <> 'aaoifi' and c.goods_inspected_at is null then
    raise exception 'contracts: клиент не видел товар' using errcode = 'RSC07';
  end if;
  if p_sha !~ '^[0-9a-f]{64}$' or p_size <= 0 then
    raise exception 'contracts: документ' using errcode = '22023';
  end if;
  perform public.app_contract_check(p_id);
  insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
  values (p_file, 'contracts', p_key, 'application/pdf', p_size, p_sha, 'private', public.app_user(), c.org_id);
  insert into public.contract_documents (contract_id, kind, file_id, sha256, created_by)
  values (p_id, 'contract_pdf', p_file, p_sha, public.app_user());
  update public.contracts set status = 'awaiting_signature', updated_at = now() where id = p_id;
  perform public.app_contract_event(c, 'contract.sign_started', pg_catalog.jsonb_build_object(
    'documentSha256', p_sha, 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.contract_sign_start(uuid, timestamptz, uuid, text, bigint, text, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_sign_start(uuid, timestamptz, uuid, text, bigint, text, inet) to app_api;
--> statement-breakpoint

-- Хеш подписываемого документа — последнего PDF договора.
create or replace function public.app_contract_doc_sha(p_id uuid) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$ select d.sha256 from public.contract_documents d
       where d.contract_id = p_id and d.kind = 'contract_pdf' order by d.created_at desc, d.id limit 1 $$;
--> statement-breakpoint
revoke all on function public.app_contract_doc_sha(uuid) from public;
--> statement-breakpoint

-- Подтверждение звонком (или кодом у провайдера dev): попытка в otp_codes
-- с назначением contract_confirm. Ответ — телефон клиента, который знает магазин:
-- звонить он будет с него. Лимит попыток на договор за сутки.
create or replace function public.contract_confirm_start(p_id uuid, p_otp uuid, p_code_hash text, p_ttl_sec int, p_ip inet)
returns text
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_phone text;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  if not public.app_rule_bool('contracts.confirm.call') then
    raise exception 'contracts: подтверждение звонком выключено' using errcode = '42501';
  end if;
  c := public.app_contract_lock(p_id);
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  select oc.phone into v_phone from public.org_clients oc where oc.org_id = c.org_id and oc.person_id = c.person_id;
  if v_phone is null then
    raise exception 'contracts: у клиента нет телефона' using errcode = 'RSC08';
  end if;
  if (select count(*) from public.otp_codes o
       where o.purpose = 'contract_confirm' and o.context ->> 'contractId' = p_id::text
         and o.created_at > now() - interval '1 day') >= public.app_rule_int('contracts.confirmStartsPerDay') then
    raise exception 'contracts: лимит подтверждений на сегодня' using errcode = 'RS429';
  end if;
  update public.otp_codes set consumed_at = now()
   where purpose = 'contract_confirm' and context ->> 'contractId' = p_id::text and consumed_at is null;
  insert into public.otp_codes (id, phone, purpose, code_hash, context, ip, expires_at)
  values (p_otp, v_phone, 'contract_confirm', p_code_hash,
          pg_catalog.jsonb_build_object('contractId', p_id, 'orgId', c.org_id), p_ip,
          now() + make_interval(secs => p_ttl_sec));
  perform public.app_contract_event(c, 'contract.confirm_started',
    pg_catalog.jsonb_build_object('phoneTail', right(v_phone, 4)));
  return v_phone;
end
$$;
--> statement-breakpoint
revoke all on function public.contract_confirm_start(uuid, uuid, text, int, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_confirm_start(uuid, uuid, text, int, inet) to app_api;
--> statement-breakpoint

-- Клиент подтвердил (API проверил звонок у провайдера или код): подпись
-- клиента под хешем PDF, договор идёт в общий рейтинг (confirmed_by_client).
create or replace function public.contract_sign_confirm(p_id uuid, p_otp uuid, p_ip inet) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  o public.otp_codes;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  c := public.app_contract_lock(p_id);
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  select * into o from public.otp_codes x where x.id = p_otp for update;
  if o.id is null or o.purpose <> 'contract_confirm' or o.context ->> 'contractId' <> p_id::text
     or o.consumed_at is not null or o.expires_at <= now()
     or o.phone is distinct from (select oc.phone from public.org_clients oc
                                   where oc.org_id = c.org_id and oc.person_id = c.person_id) then
    raise exception 'contracts: подтверждение не найдено или истекло' using errcode = 'RS412';
  end if;
  update public.otp_codes set consumed_at = now() where id = p_otp;
  insert into public.contract_signatures (contract_id, signer_person_id, role, method, otp_id, ip, document_sha256)
  values (p_id, c.person_id, 'client', 'otp', p_otp, p_ip, public.app_contract_doc_sha(p_id));
  update public.contracts set confirmed_by_client = true, client_confirmed_at = now(),
         confirmation_method = 'otp', updated_at = now()
   where id = p_id;
  perform public.app_contract_event(c, 'contract.client_confirmed', pg_catalog.jsonb_build_object(
    'method', 'otp', 'documentSha256', public.app_contract_doc_sha(p_id), 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.contract_sign_confirm(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_sign_confirm(uuid, uuid, inet) to app_api;
--> statement-breakpoint

-- Подписан на бумаге: фото подписанной страницы — документ signed_scan.
-- В общий рейтинг такой договор не идёт (12 §3.3).
create or replace function public.contract_sign_paper(
  p_id uuid, p_file uuid, p_key text, p_mime text, p_size bigint, p_sha text, p_ip inet
) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  if not public.app_rule_bool('contracts.confirm.paper') then
    raise exception 'contracts: подпись на бумаге выключена' using errcode = '42501';
  end if;
  c := public.app_contract_lock(p_id);
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  if p_mime not in ('image/jpeg', 'image/png', 'image/webp') or p_size <= 0 or p_sha !~ '^[0-9a-f]{64}$' then
    raise exception 'contracts: фото подписи' using errcode = '22023';
  end if;
  -- Клиент уже подтвердил этот документ (звонком или бумагой) — второй подписи нет (ревью, п. 8).
  if exists (select 1 from public.contract_signatures s
              where s.contract_id = p_id and s.role = 'client'
                and s.document_sha256 = public.app_contract_doc_sha(p_id)) then
    raise exception 'contracts: договор уже подтверждён клиентом' using errcode = 'RS412';
  end if;
  insert into public.files (id, bucket, key, mime, size_bytes, sha256, visibility, owner_user_id, org_id)
  values (p_file, 'contracts', p_key, p_mime, p_size, p_sha, 'private', public.app_user(), c.org_id);
  insert into public.contract_documents (contract_id, kind, file_id, sha256, created_by)
  values (p_id, 'signed_scan', p_file, p_sha, public.app_user());
  insert into public.contract_signatures (contract_id, signer_person_id, role, method, ip, document_sha256)
  values (p_id, c.person_id, 'client', 'paper', p_ip, public.app_contract_doc_sha(p_id));
  update public.contracts set confirmation_method = 'paper', updated_at = now() where id = p_id;
  perform public.app_contract_event(c, 'contract.signed_paper', pg_catalog.jsonb_build_object(
    'scanSha256', p_sha, 'documentSha256', public.app_contract_doc_sha(p_id), 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.contract_sign_paper(uuid, uuid, text, text, bigint, text, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_sign_paper(uuid, uuid, text, text, bigint, text, inet) to app_api;
--> statement-breakpoint

-- Первый взнос и начало договора. Повтор с тем же ключом — тот же ответ, второй
-- платёж не появляется (CLAUDE.md). Ответ — id платежа взноса (null — взноса нет).
create or replace function public.contract_activate(p_id uuid, p_method text, p_key uuid, p_ip inet)
returns uuid
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_payment uuid;
begin
  perform public.app_contract_guard('contracts.sign', 'write');
  if p_key is null then
    raise exception 'contracts: нужен ключ повтора' using errcode = '22023';
  end if;
  c := public.app_contract_lock(p_id);
  select p.id into v_payment from public.payments p where p.idempotency_key = p_key;
  if v_payment is not null then
    if not exists (select 1 from public.payments p where p.id = v_payment and p.contract_id = p_id) then
      raise exception 'contracts: ключ повтора уже использован' using errcode = 'RSC03';
    end if;
    return v_payment;
  end if;
  if c.status = 'active' and c.down_payment = 0
     and exists (select 1 from public.contract_events e where e.contract_id = p_id and e.type = 'contract.activated'
                   and e.payload ->> 'key' = p_key::text) then
    return null;
  end if;
  if c.status <> 'awaiting_signature' then
    raise exception 'contracts: договор не на подписи' using errcode = 'RS412';
  end if;
  if not exists (select 1 from public.contract_signatures s
                  where s.contract_id = p_id and s.role = 'client'
                    and s.document_sha256 = public.app_contract_doc_sha(p_id)) then
    raise exception 'contracts: клиент ещё не подтвердил договор' using errcode = 'RSC09';
  end if;
  if c.down_payment > 0 then
    perform public.app_contract_guard('payments.record', 'paymentsRecord');
    if p_method is null or not (public.app_rule('contracts.downMethods') ? p_method) then
      raise exception 'contracts: способ взноса' using errcode = '22023';
    end if;
    insert into public.payments (org_id, contract_id, amount, paid_on, method, source, status,
                                 received_by, idempotency_key, kind)
    values (c.org_id, p_id, c.down_payment, public.app_msk_today(), p_method, 'merchant', 'confirmed',
            public.app_user(), p_key, 'down_payment')
    returning id into v_payment;
  end if;
  update public.contracts set status = 'active', activated_at = now(), signed_on = public.app_msk_today(),
         risk_transferred_at = now(), next_due_date = first_due_date,
         next_due_amount = (select i.amount from public.installments i
                             where i.contract_id = p_id and i.is_active order by i.seq limit 1),
         updated_at = now()
   where id = p_id;
  perform public.app_contract_event(c, 'contract.activated', pg_catalog.jsonb_build_object(
    'key', p_key, 'downPaymentKop', c.down_payment, 'method', p_method, 'paymentId', v_payment,
    'ip', host(p_ip)));
  return v_payment;
end
$$;
--> statement-breakpoint
revoke all on function public.contract_activate(uuid, text, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.contract_activate(uuid, text, uuid, inet) to app_api;
--> statement-breakpoint

-- Отмена: черновик и «на подписи» — всегда; активный — в первые cancelHours
-- без платежей по графику; взнос тогда сторнируется. Продавец — только свой (03 §2).
create or replace function public.cancel_contract(p_id uuid, p_reason text, p_ip inet) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_role text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_role := public.app_contract_guard('contracts.cancel', 'write');
  c := public.app_contract_lock(p_id);
  if v_role <> 'owner' and c.created_by is distinct from public.app_user() then
    raise exception 'contracts: продавец отменяет только свой договор' using errcode = 'RSC11';
  end if;
  if v_reason is null or char_length(v_reason) > public.app_rule_int('contracts.reasonMax') then
    raise exception 'contracts: причина отмены' using errcode = '22023';
  end if;
  if c.status = 'active' then
    if c.activated_at < now() - make_interval(hours => public.app_rule_int('contracts.cancelHours'))
       or c.paid_total > 0 or c.waived_total > 0
       or exists (select 1 from public.payments p where p.contract_id = p_id and p.status in ('pending', 'confirmed')
                    and p.kind <> 'down_payment') then
      raise exception 'contracts: отменить уже нельзя' using errcode = 'RSC04';
    end if;
    update public.payments set status = 'reversed', reversed_at = now(), reversed_by = public.app_user(),
           reversal_reason = v_reason
     where contract_id = p_id and status = 'confirmed' and kind = 'down_payment';
    update public.installments set status = 'cancelled' where contract_id = p_id and is_active;
  elsif c.status not in ('draft', 'awaiting_signature') then
    raise exception 'contracts: отменить нельзя' using errcode = 'RS412';
  end if;
  update public.otp_codes set consumed_at = now()
   where purpose = 'contract_confirm' and context ->> 'contractId' = p_id::text and consumed_at is null;
  update public.contracts set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  perform public.app_contract_event(c, 'contract.cancelled', pg_catalog.jsonb_build_object(
    'reason', v_reason, 'from', c.status, 'ip', host(p_ip)));
end
$$;
--> statement-breakpoint
revoke all on function public.cancel_contract(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.cancel_contract(uuid, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- чтение
-- Список договоров магазина: номер, клиент, суммы, статус, просрочка. Поиск —
-- номер, ФИО (norm_name) или цифры телефона.
create or replace function public.org_contract_list(p_status text, p_q text, p_person uuid, p_limit int, p_offset int)
returns table (id uuid, number text, status text, person_id uuid, last_name text, first_name text,
               middle_name text, phone text, total_price bigint, down_payment bigint, remaining_total bigint,
               term_months smallint, next_due_date date, overdue_amount bigint, created_at timestamptz,
               total bigint)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_name text := case when v_q is null then null else public.norm_name(v_q) end;
  v_digits text := nullif(pg_catalog.regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
begin
  perform public.app_contract_guard('contracts.view', 'read');
  return query
  select c.id, c.number, c.status, c.person_id, p.last_name, p.first_name, p.middle_name, oc.phone,
         c.total_price, c.down_payment, c.remaining_total, c.term_months, c.next_due_date,
         (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0)::bigint
            from public.installments i
           where i.contract_id = c.id and i.is_active and c.status = 'active'
             and i.due_date < public.app_msk_today() and i.paid_amount + i.waived_amount < i.amount),
         c.created_at, count(*) over ()
    from public.contracts c
    join public.persons p on p.id = c.person_id
    left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
   where c.org_id = public.app_org()
     and (p_status is null or c.status = p_status)
     and (p_person is null or c.person_id = p_person)
     and (v_q is null
          or pg_catalog.strpos(public.norm_name(c.number), v_name) > 0
          or pg_catalog.strpos(public.norm_name(p.last_name || ' ' || p.first_name || ' '
                                                || coalesce(p.middle_name, '')), v_name) > 0
          or (v_digits is not null and char_length(v_digits) >= 3 and pg_catalog.strpos(oc.phone, v_digits) > 0))
   order by c.created_at desc, c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_list(text, text, uuid, int, int) from public;
--> statement-breakpoint
grant execute on function public.org_contract_list(text, text, uuid, int, int) to app_api;
--> statement-breakpoint

-- Договор целиком одним JSON: шапка, клиент (без паспорта), товары, график,
-- поручители, подписи, документы, платежи, журнал.
create or replace function public.org_contract_card(p_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v jsonb;
begin
  perform public.app_contract_guard('contracts.view', 'read');
  select * into c from public.contracts x where x.id = p_id and x.org_id = public.app_org();
  if c.id is null then
    return null;
  end if;
  select pg_catalog.jsonb_build_object(
    'contract', pg_catalog.to_jsonb(c) - 'tariff_snapshot',
    'tariffName', c.tariff_snapshot ->> 'name',
    'shariaProfile', (select o.sharia_profile from public.orgs o where o.id = c.org_id),
    'overdueKop', (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0)
                     from public.installments i
                    where i.contract_id = c.id and i.is_active and c.status = 'active'
                      and i.due_date < public.app_msk_today() and i.paid_amount + i.waived_amount < i.amount),
    'client', (select pg_catalog.jsonb_build_object('id', p.id, 'lastName', p.last_name, 'firstName', p.first_name,
                        'middleName', p.middle_name, 'phone', oc.phone, 'passportTail', p.passport_tail)
                 from public.persons p left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = p.id
                where p.id = c.person_id),
    'createdByName', (select coalesce(u.display_name, u.phone) from public.users u where u.id = c.created_by),
    'items', coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(it) order by it.name, it.id)
                         from public.contract_items it where it.contract_id = c.id), '[]'::jsonb),
    'installments', coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(i) order by i.seq)
                                from public.installments i where i.contract_id = c.id and i.is_active), '[]'::jsonb),
    'guarantors', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                               'personId', g.person_id, 'relation', g.relation, 'status', g.status,
                               'lastName', p.last_name, 'firstName', p.first_name, 'middleName', p.middle_name,
                               'phone', oc.phone) order by p.last_name)
                              from public.contract_guarantors g join public.persons p on p.id = g.person_id
                              left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = g.person_id
                             where g.contract_id = c.id), '[]'::jsonb),
    'signatures', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                               'role', s.role, 'method', s.method, 'signedAt', s.signed_at,
                               'documentSha256', s.document_sha256) order by s.signed_at)
                              from public.contract_signatures s where s.contract_id = c.id), '[]'::jsonb),
    'documents', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                              'id', d.id, 'kind', d.kind, 'sha256', d.sha256, 'createdAt', d.created_at)
                              order by d.created_at)
                             from public.contract_documents d where d.contract_id = c.id), '[]'::jsonb),
    'payments', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                             'id', p.id, 'amount', p.amount, 'paidOn', p.paid_on, 'method', p.method,
                             'status', p.status, 'kind', p.kind, 'createdAt', p.created_at)
                             order by p.created_at)
                            from public.payments p where p.contract_id = c.id), '[]'::jsonb),
    'events', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                           'id', e.id, 'type', e.type, 'createdAt', e.created_at, 'payload', e.payload - 'ip',
                           'actorName', (select coalesce(u.display_name, u.phone) from public.users u where u.id = e.actor_user_id))
                           order by e.id)
                          from public.contract_events e where e.contract_id = c.id), '[]'::jsonb)
  ) into v;
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_card(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_contract_card(uuid) to app_api;
--> statement-breakpoint

-- Данные для PDF: магазин, паспорт клиента (шифртекст — расшифровывает API) и
-- снимок тарифа. Паспорт — в договор, поэтому каждая выдача — в audit_log.
create or replace function public.org_contract_pdf_data(p_id uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v jsonb;
begin
  -- Под замком строки: PDF строится по тем же условиям, что фиксирует
  -- contract_sign_start в этой же транзакции (ревью E1.4а, п. 1).
  perform public.app_contract_guard('contracts.create', 'write');
  select * into c from public.contracts x where x.id = p_id and x.org_id = public.app_org() for update;
  if c.id is null then
    return null;
  end if;
  select pg_catalog.jsonb_build_object(
    'org', (select pg_catalog.jsonb_build_object('name', o.name, 'legalName', o.legal_name, 'inn', o.inn,
                     'address', o.address, 'phone', o.phone, 'shariaProfile', o.sharia_profile)
              from public.orgs o where o.id = c.org_id),
    'passportEnc', (select pg_catalog.encode(p.passport_enc, 'base64') from public.persons p where p.id = c.person_id),
    'birthDate', (select p.birth_date from public.persons p where p.id = c.person_id),
    'updatedAt', c.updated_at
  ) into v;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip)
  values (public.app_user(), c.org_id, 'contract.pdf_data', 'contract', c.id, p_ip);
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_pdf_data(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_contract_pdf_data(uuid, inet) to app_api;
--> statement-breakpoint

-- Выдача документа договора: ключ файла для ссылки на 5 минут; каждая выдача —
-- в журнал договора.
create or replace function public.org_contract_document(p_id uuid, p_doc uuid, p_ip inet)
returns table (file_key text, mime text, kind text)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  perform public.app_contract_guard('contracts.documents', 'read');
  select * into c from public.contracts x where x.id = p_id and x.org_id = public.app_org();
  if c.id is null then
    return;
  end if;
  return query
  select f.key, f.mime, d.kind from public.contract_documents d join public.files f on f.id = d.file_id
   where d.id = p_doc and d.contract_id = p_id and f.deleted_at is null;
  if found then
    perform public.app_contract_event(c, 'document.issued', pg_catalog.jsonb_build_object('documentId', p_doc));
    -- В PDF договора и на фото подписи — паспорт клиента: выдача видна в аудите (D-074).
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), c.org_id, 'contract.document_issued', 'contract', c.id, p_ip,
            pg_catalog.jsonb_build_object('documentId', p_doc, 'personId', c.person_id));
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.org_contract_document(uuid, uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_contract_document(uuid, uuid, inet) to app_api;
--> statement-breakpoint

-- Байты документа по подписанной ссылке на 5 минут (GET /v1/contract-documents/:id):
-- право — подпись, выданная org_contract_document (она и пишет журнал).
create or replace function public.contract_file_for_download(p_doc uuid)
returns table (key text, mime text, number text, kind text)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select f.key, f.mime, c.number, d.kind
    from public.contract_documents d
    join public.files f on f.id = d.file_id
    join public.contracts c on c.id = d.contract_id
   where d.id = p_doc and f.bucket = 'contracts' and f.deleted_at is null
$$;
--> statement-breakpoint
revoke all on function public.contract_file_for_download(uuid) from public;
--> statement-breakpoint
grant execute on function public.contract_file_for_download(uuid) to app_api;

--> statement-breakpoint

-- Файлы договоров (PDF, фото подписи) не меняются и не прячутся: подпись —
-- под SHA-256 этих байтов (ревью E1.4а, п. 4). Для любой роли.
create or replace function public.files_contract_guard() returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.bucket = 'contracts' then
      raise exception 'Файл договора % не удаляется', old.id using errcode = 'RS412';
    end if;
    return old;
  end if;
  if (old.bucket = 'contracts' or new.bucket = 'contracts')
     and (new.bucket, new.key, new.mime, new.size_bytes, new.sha256, new.org_id, new.deleted_at)
         is distinct from (old.bucket, old.key, old.mime, old.size_bytes, old.sha256, old.org_id, old.deleted_at) then
    raise exception 'Файл договора % не меняется', old.id using errcode = 'RS412';
  end if;
  return new;
end
$$;
--> statement-breakpoint
create trigger files_contract_guard before update or delete on public.files
  for each row execute function public.files_contract_guard();
--> statement-breakpoint

-- Категории, которые нельзя продавать в рассрочку (HAL-06): у товаров
-- каталога с такой категорией база отказывает в договоре.
insert into public.categories (slug, name, installments_allowed, sort) values
  ('jewelry-gold', 'Ювелирные изделия из золота', false, 900),
  ('jewelry-silver', 'Ювелирные изделия из серебра', false, 901),
  ('precious-metals', 'Драгоценные металлы и монеты', false, 902),
  ('money-equivalents', 'Сертификаты, пополнения, валюта', false, 903)
on conflict (slug) do update set installments_allowed = false;
