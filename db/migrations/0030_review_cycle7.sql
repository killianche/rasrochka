-- =============================================================================
-- Миграция 0030 «review_cycle7»: находки независимых ревью цикла 7.
--  1. Сторно платежа — только у договора в статусах PAYMENTS.reverse.contractStatuses
--     (действует, оплачен): после возврата и прощения сторно создавало долг
--     закрытому договору.
--  2. Отсрочка только отодвигает срок открытых денег: к любой дате по новому
--     графику открыто не больше, чем по прежнему (отсрочка «весь долг на завтра»
--     была ускорением в обход 04 §7).
--  3. Операция ждёт решения по «я оплатил»: иначе досрочка закрывала договор, а
--     перевод покупателя оставался непроверенным — двойная оплата.
--  4. Ключ повтора сверяет отпечаток тела (app.op_hash от API): тот же ключ с
--     другой суммой — отказ, а не старый ответ.
--  5. Прогноз (0029): платёж, срок которого прошёл, но льготные дни ещё идут, —
--     в первой неделе и текущем месяце; раньше он не попадал ни в прогноз, ни в
--     возраст долга.
--  6. Журнал операций (contract_adjustments) напрямую читают только кабинет и
--     админка: в payload — текст причины и кто сделал; покупатель видит операции
--     функцией client_contract_operations без этих полей.
-- =============================================================================

-- payment_reverse уже правилась на месте (0024: повтор сторно, бизнес-день) — здесь
-- тоже точечная вставка в действующий текст, а не переписывание из 0017.
do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.payment_reverse'::regproc);
  if pg_catalog.strpos(v_def, 'select * into p from public.payments where id = p_payment for update;') = 0 then
    raise exception '0030: в payment_reverse не нашлось место после замка договора';
  end if;
  v_def := pg_catalog.replace(v_def, 'select * into p from public.payments where id = p_payment for update;',
    'select * into p from public.payments where id = p_payment for update;
  -- Закрытый возвратом, прощением или отменой договор (ревью цикла 7): платёж уже
  -- учтён в «к возврату» и в списании, сторно вернуло бы долг. Статусы — правило.
  if not (public.app_rule(''payments.reverse.contractStatuses'') ? c.status) then
    raise exception ''payments: договор закрыт операцией'' using errcode = ''RSP13'';
  end if;');
  execute v_def;
end
$$;
--> statement-breakpoint
create or replace function public.contract_restructure(
  p_contract uuid, p_key uuid, p_expected bigint, p_rows jsonb,
  p_reason_code text, p_reason_text text, p_sheet jsonb, p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_replay jsonb;
  v_reason text;
  v_before jsonb;
  v_version smallint;
  v_last date;
  v_today date := public.app_business_today();
  v_doc uuid;
  v_fresh int;
begin
  perform public.app_operation_guard('restructure');
  v_reason := public.app_operation_reason('restructure', p_reason_code, p_reason_text);
  perform public.app_contract_lock(p_contract);
  v_replay := public.app_operation_replay(p_key, p_contract, 'restructure');
  if v_replay is not null then return v_replay; end if;
  c := public.app_operation_start(p_contract, p_expected);
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array' then
    raise exception 'operations: нет графика' using errcode = 'RSO02';
  end if;
  create temporary table if not exists pg_temp.op_rows (
    seq int, due date, amount bigint, paid bigint, waived bigint) on commit drop;
  truncate pg_temp.op_rows;
  insert into pg_temp.op_rows
  select (r ->> 'seq')::int, (r ->> 'due')::date, (r ->> 'amount')::bigint,
         coalesce((r ->> 'paid')::bigint, 0), coalesce((r ->> 'waived')::bigint, 0)
    from pg_catalog.jsonb_array_elements(p_rows) as r;
  if exists (select 1 from pg_temp.op_rows where seq is null or seq <= 0 or due is null or amount is null
                or amount <= 0 or paid < 0 or waived < 0 or paid + waived > amount)
     or (select count(distinct seq) from pg_temp.op_rows) <> (select count(*) from pg_temp.op_rows)
     or (select coalesce(sum(amount), 0) from pg_temp.op_rows) <> c.installments_total then
    raise exception 'operations: новый график не сходится с подписанной суммой' using errcode = 'RSO02';
  end if;
  -- Оплаченное и списанное — на месте; открытые прежние строки — без изменений или перенесены.
  if exists (
    select 1 from public.installments i
      left join pg_temp.op_rows r on r.seq = i.seq
     where i.contract_id = c.id and i.is_active
       and ((i.paid_amount + i.waived_amount > 0
             and (r.seq is null or r.due <> i.due_date or r.paid <> i.paid_amount or r.waived <> i.waived_amount
                  or (r.amount <> i.amount and r.amount <> i.paid_amount + i.waived_amount)))
         or (i.paid_amount + i.waived_amount = 0 and r.seq is not null
             and (r.due <> i.due_date or r.amount <> i.amount or r.paid <> 0 or r.waived <> 0)))) then
    raise exception 'operations: оплаченные строки графика меняться не могут' using errcode = 'RSO02';
  end if;
  -- Срок открытых денег только отодвигается (ревью цикла 7): к любой дате по новому
  -- графику открыто не больше, чем по прежнему — иначе отсрочка стала бы ускорением.
  if exists (
    select 1 from (select r.due as d from pg_temp.op_rows r
                   union select i.due_date from public.installments i
                          where i.contract_id = c.id and i.is_active) dd
     where (select coalesce(sum(r.amount - r.paid - r.waived), 0) from pg_temp.op_rows r where r.due <= dd.d)
         > (select coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0) from public.installments i
             where i.contract_id = c.id and i.is_active and i.due_date <= dd.d)) then
    raise exception 'operations: отсрочка не может приблизить платежи' using errcode = 'RSO03';
  end if;
  select max(i.due_date) into v_last from public.installments i where i.contract_id = c.id and i.is_active;
  select count(*) into v_fresh from pg_temp.op_rows r
   where not exists (select 1 from public.installments i where i.contract_id = c.id and i.is_active and i.seq = r.seq);
  if v_fresh = 0
     or exists (select 1 from pg_temp.op_rows r
                 where not exists (select 1 from public.installments i
                                    where i.contract_id = c.id and i.is_active and i.seq = r.seq)
                   and (r.paid <> 0 or r.waived <> 0 or extract(day from r.due) > 28 or r.due <= v_today
                        or r.due > v_last + pg_catalog.make_interval(
                                     months => public.app_rule_int('operations.restructure.extendMonthsMax'))))
     or (select min(r.due) from pg_temp.op_rows r
          where not exists (select 1 from public.installments i
                             where i.contract_id = c.id and i.is_active and i.seq = r.seq))
        > v_today + public.app_rule_int('operations.restructure.firstDueMaxDays')
     or v_fresh > public.app_rule_int('operations.restructure.paymentsMax') then
    raise exception 'operations: даты или число новых платежей вне правил' using errcode = 'RSO03';
  end if;
  v_before := public.app_schedule_json(c.id);
  select coalesce(max(i.version), 0) + 1 into v_version from public.installments i where i.contract_id = c.id;
  update public.installments set is_active = false where contract_id = c.id and is_active;
  insert into public.installments (contract_id, seq, version, due_date, amount, paid_amount, waived_amount, paid_at)
  select c.id, r.seq, v_version, r.due, r.amount, r.paid, r.waived,
         (select o.paid_at from public.installments o
           where o.contract_id = c.id and o.version = v_version - 1 and o.seq = r.seq)
    from pg_temp.op_rows r;
  -- Разнесения оплаченных строк — на те же строки новой версии.
  update public.payment_allocations a set installment_id = n.id
    from public.installments o
    join public.installments n on n.contract_id = o.contract_id and n.seq = o.seq and n.version = v_version
   where a.installment_id = o.id and o.contract_id = c.id and o.version = v_version - 1;
  perform public.app_contract_recalc(c.id);
  v_doc := public.app_operation_sheet(c, p_sheet);
  return public.app_operation_record(c, 'restructure', 'restructure', 0, p_reason_code, v_reason, p_key,
    null, v_doc, v_before, pg_catalog.jsonb_build_object('payments', v_fresh, 'version', v_version),
    'contract.restructure', p_notice);
end
$$;
--> statement-breakpoint
create or replace function public.app_operation_start(p_contract uuid, p_expected bigint) returns public.contracts
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare c public.contracts;
begin
  c := public.app_contract_lock(p_contract);
  if c.status <> 'active' then
    raise exception 'operations: договор не действует' using errcode = 'RS412';
  end if;
  -- «Я оплатил» ждёт проверки (ревью цикла 7): закрытие договора мимо неё — двойная оплата.
  if exists (select 1 from public.payments p where p.contract_id = c.id and p.status = 'pending') then
    raise exception 'operations: ждёт проверки «я оплатил»' using errcode = 'RSO06';
  end if;
  if p_expected is distinct from c.remaining_total then
    raise exception 'operations: договор изменился' using errcode = 'RSO01';
  end if;
  return c;
end
$$;
--> statement-breakpoint
create or replace function public.app_operation_record(
  c public.contracts, p_kind text, p_op text, p_amount bigint, p_reason_code text, p_reason text,
  p_key uuid, p_payment uuid, p_doc uuid, p_before jsonb, p_extra jsonb, p_notice_code text, p_notice text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  a_id uuid := pg_catalog.gen_random_uuid();
  v_after public.contracts;
  v_note uuid;
  v_result jsonb;
begin
  select * into v_after from public.contracts where id = c.id;
  v_note := public.app_operation_notice(v_after, p_notice_code, p_notice);
  v_result := pg_catalog.jsonb_build_object(
    'adjustmentId', a_id, 'kind', p_op, 'amountKop', p_amount, 'paymentId', p_payment,
    'documentId', p_doc, 'notificationId', v_note, 'replay', false,
    'remainingBeforeKop', c.remaining_total, 'remainingKop', v_after.remaining_total,
    'status', v_after.status) || coalesce(p_extra, '{}'::jsonb);
  insert into public.contract_adjustments (id, contract_id, kind, amount, reason, reason_code, payload,
                                           created_by, idempotency_key, payment_id, document_id)
  values (a_id, c.id, p_kind, p_amount, p_reason, p_reason_code,
          pg_catalog.jsonb_build_object('op', p_op, 'hash', nullif(pg_catalog.current_setting('app.op_hash', true), ''),
                                        'before', p_before,
                                        'after', public.app_schedule_json(c.id), 'result', v_result),
          public.app_user(), p_key, p_payment, p_doc);
  perform public.app_contract_event(v_after, 'contract.' || p_op, pg_catalog.jsonb_build_object(
    'adjustmentId', a_id, 'amountKop', p_amount, 'reasonCode', p_reason_code, 'reason', p_reason,
    'remainingBeforeKop', c.remaining_total, 'remainingKop', v_after.remaining_total,
    'paymentId', p_payment) || coalesce(p_extra, '{}'::jsonb));
  return v_result;
end
$$;
--> statement-breakpoint
create or replace function public.app_operation_replay(p_key uuid, p_contract uuid, p_kind text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare a public.contract_adjustments;
begin
  if p_key is null then
    raise exception 'operations: нужен ключ повтора' using errcode = '22023';
  end if;
  select * into a from public.contract_adjustments where idempotency_key = p_key;
  if a.id is null then return null; end if;
  -- Тот же ключ с другим телом (отпечаток от API, app.op_hash) — отказ, а не старый ответ.
  if a.contract_id <> p_contract or a.payload ->> 'op' is distinct from p_kind
     or (a.payload ->> 'hash' is not null
         and a.payload ->> 'hash' is distinct from nullif(pg_catalog.current_setting('app.op_hash', true), '')) then
    raise exception 'operations: ключ повтора уже использован' using errcode = 'RSC03';
  end if;
  return (a.payload -> 'result') || pg_catalog.jsonb_build_object('replay', true);
end
$$;
--> statement-breakpoint
create or replace function public.org_collections() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
  v_weeks int := public.app_rule_int('collections.forecastWeeks');
  v_months int := public.app_rule_int('collections.forecastMonths');
  v_bounds int[] := array(select pg_catalog.jsonb_array_elements_text(public.app_rule('collections.agingBuckets'))::int);
begin
  perform public.app_action_guard('today.forecast');
  return pg_catalog.jsonb_build_object(
    'date', v_today,
    'weeks', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'from', w.d, 'to', w.d + 6,
               'amountKop', coalesce(f.amount, 0), 'payments', coalesce(f.n, 0)) order by w.d), '[]'::jsonb)
        from (select v_today + 7 * k as d from pg_catalog.generate_series(0, v_weeks - 1) k) w
        left join lateral (
          select sum(i.amount - i.paid_amount - i.waived_amount) as amount, count(*) as n
            from public.installments i join public.contracts c on c.id = i.contract_id
           where c.org_id = public.app_org() and c.status = 'active' and i.is_active
             and i.paid_amount + i.waived_amount < i.amount
             and (i.due_date between w.d and w.d + 6
                  -- Срок прошёл, льготные дни идут: ещё не просрочка — ждём на этой неделе.
                  or (w.d = v_today and i.due_date < v_today
                      and i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) >= v_today))) f on true),
    'months', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'month', pg_catalog.to_char(m.d, 'YYYY-MM'),
               'amountKop', coalesce(f.amount, 0), 'payments', coalesce(f.n, 0)) order by m.d), '[]'::jsonb)
        from (select (pg_catalog.date_trunc('month', v_today) + pg_catalog.make_interval(months => k))::date as d
                from pg_catalog.generate_series(0, v_months - 1) k) m
        left join lateral (
          select sum(i.amount - i.paid_amount - i.waived_amount) as amount, count(*) as n
            from public.installments i join public.contracts c on c.id = i.contract_id
           where c.org_id = public.app_org() and c.status = 'active' and i.is_active
             and i.paid_amount + i.waived_amount < i.amount
             and ((i.due_date >= greatest(m.d, v_today) and i.due_date < (m.d + interval '1 month')::date)
                  or (m.d = pg_catalog.date_trunc('month', v_today)::date and i.due_date < v_today
                      and i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) >= v_today))) f on true),
    'aging', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'fromDays', b.lo, 'toDays', b.hi,
               'contracts', coalesce(f.n, 0), 'amountKop', coalesce(f.amount, 0)) order by b.lo), '[]'::jsonb)
        from (select coalesce(v_bounds[k - 1], 0) + 1 as lo, v_bounds[k] as hi
                from pg_catalog.generate_series(1, pg_catalog.array_length(v_bounds, 1) + 1) k) b
        left join lateral (
          select count(*) as n, sum(c.overdue_amount) as amount
            from public.contracts c
           where c.org_id = public.app_org() and c.status = 'active' and c.overdue_amount > 0
             and c.overdue_days >= b.lo and (b.hi is null or c.overdue_days <= b.hi)) f on true),
    'overdueKop', (select coalesce(sum(c.overdue_amount), 0) from public.contracts c
                    where c.org_id = public.app_org() and c.status = 'active'));
end
$$;
--> statement-breakpoint
drop policy contract_adjustments_read on public.contract_adjustments;
--> statement-breakpoint
create policy contract_adjustments_read on public.contract_adjustments for select
  using (public.app_surface() in ('business', 'admin')
         and exists (select 1 from public.contracts c where c.id = contract_adjustments.contract_id));
