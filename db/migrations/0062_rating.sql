-- =============================================================================
-- Миграция 0062 «rating»: рейтинг человека на платформе (E2.2, D-117; 05 §4,
-- D-010, D-040, D-047, D-088).
--   * Факты — app_rating_facts: только договоры, подтверждённые клиентом,
--     активные и закрытые за history.windowMonths (как сводка 0061), без
--     возвратов и списаний; только действующие строки графика (заменённые
--     отсрочкой не входят — D-040); опоздание — после льготных дней и только
--     если по договору позже срока пришло или не пришло не меньше
--     history.minOverdueKop (порог существенности D-047 — версия 3; целиком
--     прощённые строки не входят); строки старше rating.oldMonths
--     — «старые»; «злостная», «не вернул долг» и отзывы — 0 до E2.3.
--   * Счёт — app_rating_score: формула v2 (05 §4.2) тем же порядком действий,
--     что packages/core (rating/score.ts), в double precision; округление
--     floor(x + 0.5) = Math.round. Причины — кодами, текст — packages/texts.
--     Совпадение с ядром — разностный тест apps/api/test/rating.test.ts.
--   * Хранение — person_scores (0000; причины теперь jsonb) и история
--     person_score_history (строка — только при изменении).
--   * Пересчёт: отложенный триггер на contracts (все денежные пути кончаются
--     app_contract_recalc или сменой статуса) и ночной шаг app_overdue_nightly.
--     Сбой рейтинга не роняет платёж — предупреждение в журнал PostgreSQL.
--   * Доступ: у роли API прав на таблицы нет; магазин читал person_scores по
--     согласию напрямую (0000) — политика снята: уровень магазину — только в
--     сводке (org_history_summary, журнал просмотров D-116); покупатель —
--     client_trust().
-- =============================================================================

alter table public.person_scores alter column reasons drop default;
--> statement-breakpoint
alter table public.person_scores alter column reasons type jsonb using pg_catalog.to_jsonb(reasons);
--> statement-breakpoint
alter table public.person_scores alter column reasons set default '[]'::jsonb;
--> statement-breakpoint
drop policy person_scores_business_read on public.person_scores;
--> statement-breakpoint
revoke all on public.person_scores from app_api;
--> statement-breakpoint

create table public.person_score_history (
  id               bigint generated always as identity primary key,
  person_id        uuid not null references public.persons(id),
  score            smallint check (score between 0 and 100),
  tier             text not null check (tier in ('new','excellent','good','fair','weak','risky')),
  reasons          jsonb not null default '[]'::jsonb,
  formula_version  smallint not null,
  cause            text not null check (cause in ('event','nightly','seed')),
  created_at       timestamptz not null default now()
);
--> statement-breakpoint
create index person_score_history_person_idx on public.person_score_history (person_id, created_at desc);
--> statement-breakpoint
alter table public.person_score_history enable row level security;
--> statement-breakpoint
create policy person_score_history_client_read on public.person_score_history for select
  using (public.app_surface() = 'client' and person_id = public.app_person());
--> statement-breakpoint
create policy person_score_history_admin_read on public.person_score_history for select
  using (public.app_surface() = 'admin');
--> statement-breakpoint
-- Б-1: заблокированный магазин не читает, приостановленный не пишет (как 0061).
do $$
declare
  t text := 'person_score_history';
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
-- Прав у app_api нет: читают и пишут только функции ниже.
revoke all on public.person_score_history from app_api;
--> statement-breakpoint

-- Счёт по фактам (05 §4.2). Порядок действий — как в packages/core
-- rating/score.ts (rate): суммы по строкам слева направо, те же потолки.
-- Отзывы (reviews) — с E2.3: здесь не считаются.
create or replace function public.app_rating_score(p jsonb) returns jsonb
language plpgsql immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  m jsonb;
  v_late int;
  v_w double precision;
  v_n int := 0;
  v_on_time int := 0;
  v_wsum double precision := 0;
  v_credit double precision := 0;
  v_latesum double precision := 0;
  v_conf double precision;
  v_disc double precision;
  v_mean double precision;
  s double precision := 60;
  v_closed int := coalesce((p ->> 'closed')::int, 0);
  v_max12 int := coalesce((p ->> 'maxLate12m')::int, 0);
  v_active int := coalesce((p ->> 'activeOverdueDays')::int, 0);
  v_proc int := coalesce((p ->> 'procrastinator')::int, 0);
  v_bad int := coalesce((p ->> 'badDebts')::int, 0);
  v_reasons jsonb := '[]'::jsonb;
  v_head jsonb := '[]'::jsonb;
  v_final int;
begin
  for m in select x.e from pg_catalog.jsonb_array_elements(coalesce(p -> 'matured', '[]'::jsonb))
                  with ordinality as x(e, n) order by x.n loop
    if pg_catalog.jsonb_typeof(m) = 'number' then
      v_late := m::int;
      v_w := 1;
    else
      v_late := (m ->> 'late')::int;
      v_w := case when coalesce((m ->> 'old')::boolean, false) then 0.5 else 1 end;
    end if;
    v_n := v_n + 1;
    if v_late = 0 then v_on_time := v_on_time + 1; end if;
    v_wsum := v_wsum + v_w;
    v_credit := v_credit + (case when v_late = 0 then 1 when v_late <= 7 then 0.75
                                 when v_late <= 30 then 0.4 else 0 end)::double precision * v_w;
    v_latesum := v_latesum + v_late::double precision * v_w;
  end loop;

  if v_n = 0 and v_closed = 0 then
    return pg_catalog.jsonb_build_object('tier', 'new', 'score', null,
             'reasons', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('code', 'noHistory')));
  end if;

  v_conf := least(1::double precision, v_n::double precision / 12);
  v_disc := case when v_wsum <> 0 then v_credit / v_wsum else 1 end;
  s := s + greatest(-30::double precision, least(20::double precision, (v_disc - 0.8) * 100 * v_conf));
  if v_n > 0 then
    v_reasons := v_reasons || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('code', 'onTime', 'onTime', v_on_time, 'total', v_n));
  end if;

  v_mean := case when v_wsum <> 0 then v_latesum / v_wsum else 0 end;
  s := s - least(10::double precision, v_mean);
  if v_max12 > 30 then
    s := s - 10;
    v_reasons := v_reasons || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('code', 'lateYear'));
  end if;

  s := s + least(12, v_closed * 4);
  if v_closed <> 0 then
    v_reasons := v_reasons || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('code', 'closed', 'n', v_closed));
  end if;

  -- Потолки: текущая просрочка и злостность важнее прошлых заслуг.
  if v_active > 0 then
    s := least(s, case when v_active > 30 then 30 when v_active > 7 then 45 else 60 end);
    v_head := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('code', 'overdueNow', 'days', v_active));
  end if;
  if v_proc > 0 then
    s := least(s, 30);
    v_head := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('code', 'malicious')) || v_head;
    if v_bad > 0 then
      s := least(s, 10);
      v_head := pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('code', 'badDebts', 'n', v_bad)) || v_head;
    end if;
  end if;

  v_final := pg_catalog.floor(greatest(0::double precision, least(100::double precision, s)) + 0.5)::int;
  return pg_catalog.jsonb_build_object(
    'tier', case when v_final >= 85 then 'excellent' when v_final >= 70 then 'good'
                 when v_final >= 55 then 'fair' when v_final >= 35 then 'weak' else 'risky' end,
    'score', v_final,
    'reasons', v_head || v_reasons);
end
$$;
--> statement-breakpoint
revoke all on function public.app_rating_score(jsonb) from public;
--> statement-breakpoint

-- Факты рейтинга человека (версия 3) — форма RatingFacts из packages/core.
create or replace function public.app_rating_facts(p_person uuid) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with params as (
    select public.app_business_today() as today,
           public.app_rule_int('history.windowMonths') as win,
           public.app_rule_int('history.minOverdueKop')::bigint as min_kop,
           public.app_rule_int('rating.oldMonths') as old_months
  ),
  ct as (
    select c.id, c.status, coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) as grace
      from public.contracts c, params
     where c.person_id = p_person and c.confirmed_by_client
       -- Как сводка 0061: возврат и списание не входят.
       and c.status in ('active', 'completed')
       and (c.status = 'active' or coalesce(c.closed_at, c.activated_at)
              >= pg_catalog.now() - pg_catalog.make_interval(months => params.win))
  ),
  inst as materialized (
    select ct.id as contract_id, ct.status, i.due_date, i.seq,
           i.due_date < params.today - pg_catalog.make_interval(months => params.old_months) as old,
           i.paid_amount + i.waived_amount >= i.amount as settled,
           i.amount - i.paid_amount - i.waived_amount as open_kop,
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               case when i.paid_at is null and i.paid_amount = 0 then 0
                    else greatest(0, coalesce(
                           (select max(p.paid_on) from public.payment_allocations a
                              join public.payments p on p.id = a.payment_id
                             where a.installment_id = i.id and p.status = 'confirmed'),
                           public.app_business_day(i.paid_at)) - i.due_date - ct.grace) end
             else params.today - i.due_date - ct.grace
           end as late_raw,
           -- Сколько денег пришло позже срока с льготными днями или не пришло
           -- до сих пор: опоздание — только от порога (D-047). Прощённое — не опоздание.
           coalesce((select sum(a.amount) from public.payment_allocations a
                       join public.payments p on p.id = a.payment_id
                      where a.installment_id = i.id and p.status = 'confirmed'
                        and p.paid_on - i.due_date - ct.grace > 0), 0)
           + case when i.paid_at is not null
                   and not exists (select 1 from public.payment_allocations a2 where a2.installment_id = i.id)
                   and public.app_business_day(i.paid_at) - i.due_date - ct.grace > 0
                  then i.paid_amount else 0 end
           + case when i.paid_amount + i.waived_amount < i.amount
                  then i.amount - i.paid_amount - i.waived_amount else 0 end as late_kop
      from ct join public.installments i on i.contract_id = ct.id and i.is_active, params
     where i.due_date >= params.today - pg_catalog.make_interval(months => params.win)
       and ((i.paid_amount + i.waived_amount >= i.amount and i.due_date <= params.today)
            or i.due_date + ct.grace < params.today)
       -- Целиком прощённая строка — ни минус, ни плюс (ревью E2.2, п. 3).
       and not (i.paid_amount = 0 and i.waived_amount >= i.amount)
  ),
  -- Порог — по договору, как «серьёзное опоздание» сводки 0061: мелкие
  -- опоздания одного договора вместе от порога — уже опоздания (ревью E2.2, п. 2).
  rated as (
    select inst.*,
           case when sum(inst.late_kop) over (partition by inst.contract_id) >= params.min_kop
                then greatest(inst.late_raw, 0) else 0 end as late
      from inst, params
  ),
  -- Текущая просрочка — по договору, у которого долг после льготных дней от порога.
  overdue as (
    select max(r.late_raw) as days
      from rated r
     where r.status = 'active' and not r.settled
     group by r.contract_id
    having sum(r.open_kop) >= (select params.min_kop from params)
  )
  select pg_catalog.jsonb_build_object(
    'matured', coalesce((select pg_catalog.jsonb_agg(
                                  pg_catalog.jsonb_build_object('late', r.late, 'old', r.old)
                                  order by r.due_date, r.contract_id, r.seq)
                           from rated r), '[]'::jsonb),
    'maxLate12m', coalesce((select max(r.late) from rated r where not r.old), 0),
    'closed', (select count(*) from ct where ct.status = 'completed'),
    'activeOverdueDays', coalesce((select max(o.days) from overdue o), 0),
    -- «Злостная» и «не вернул долг» в общую историю — с E2.3 (уведомление за 7 дней и спор, D-047).
    'procrastinator', 0,
    'badDebts', 0,
    'reviews', '[]'::jsonb)
$$;
--> statement-breakpoint
revoke all on function public.app_rating_facts(uuid) from public;
--> statement-breakpoint

-- Пересчёт одного человека: строка person_scores; история — только если
-- изменились балл, уровень, причины или версия. Умерший / объединённый —
-- рейтинга нет (05 §4.2).
create or replace function public.app_rating_recompute(p_person uuid, p_cause text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
  r jsonb;
  v_facts jsonb;
  o public.person_scores;
  v_version smallint := public.app_rule_int('rating.formulaVersion');
begin
  select p.status into v_status from public.persons p where p.id = p_person;
  if v_status is distinct from 'active' then
    delete from public.person_scores where person_id = p_person;
    return null;
  end if;
  -- Платёж и ночной пересчёт одного человека — по очереди. Ночь держит замок
  -- на сессию и отпускает после каждого человека (app_rating_nightly): замки
  -- до конца одной большой транзакции исчерпали бы общую таблицу блокировок.
  if pg_catalog.current_setting('app.rating_nightly', true) is distinct from 'on' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rating:' || p_person::text, 0));
  end if;
  v_facts := public.app_rating_facts(p_person);
  r := public.app_rating_score(v_facts);
  select * into o from public.person_scores where person_id = p_person;
  insert into public.person_scores (person_id, score, tier, reasons, facts, formula_version, computed_at)
  values (p_person, (r ->> 'score')::smallint, r ->> 'tier', r -> 'reasons', v_facts, v_version, pg_catalog.now())
  on conflict (person_id) do update set
    score = excluded.score, tier = excluded.tier, reasons = excluded.reasons, facts = excluded.facts,
    formula_version = excluded.formula_version, computed_at = excluded.computed_at;
  if o.person_id is null
     or o.score is distinct from (r ->> 'score')::smallint
     or o.tier is distinct from r ->> 'tier'
     or o.reasons is distinct from r -> 'reasons'
     or o.formula_version is distinct from v_version then
    insert into public.person_score_history (person_id, score, tier, reasons, formula_version, cause)
    values (p_person, (r ->> 'score')::smallint, r ->> 'tier', r -> 'reasons', v_version, p_cause);
  end if;
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_rating_recompute(uuid, text) from public;
--> statement-breakpoint

-- Событие по договору → пересчёт на коммите (все строки графика и платежи уже
-- на месте). Ночной пересчёт считает сам — его транзакция триггер глушит.
create or replace function public.app_rating_on_contract() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if pg_catalog.current_setting('app.rating_nightly', true) = 'on' then
    return null;
  end if;
  begin
    perform public.app_rating_recompute(new.person_id, 'event');
    if old.person_id is distinct from new.person_id then
      perform public.app_rating_recompute(old.person_id, 'event');
    end if;
  exception when others then
    raise warning 'app_rating_on_contract: человек %: %', new.person_id, sqlerrm;
  end;
  return null;
end
$$;
--> statement-breakpoint
revoke all on function public.app_rating_on_contract() from public;
--> statement-breakpoint
create constraint trigger contracts_rating after update on public.contracts
  deferrable initially deferred
  for each row
  when (old.status is distinct from new.status
        or old.paid_total is distinct from new.paid_total
        or old.waived_total is distinct from new.waived_total
        or old.overdue_amount is distinct from new.overdue_amount
        or old.overdue_days is distinct from new.overdue_days
        or old.next_due_date is distinct from new.next_due_date
        or old.installments_total is distinct from new.installments_total
        or old.confirmed_by_client is distinct from new.confirmed_by_client
        or old.closed_at is distinct from new.closed_at
        or old.person_id is distinct from new.person_id)
  execute function public.app_rating_on_contract();
--> statement-breakpoint

-- Ночью (05 §4.3): все, у кого есть рейтинг или подтверждённый договор, —
-- переходы через порог дней, давность, окно 36 мес. История старше окна стирается.
create or replace function public.app_rating_nightly() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_n int := 0;
begin
  perform pg_catalog.set_config('app.rating_nightly', 'on', true);
  for v_id in
    select c.person_id from public.contracts c where c.confirmed_by_client
    union
    select s.person_id from public.person_scores s
    order by 1
  loop
    perform pg_catalog.pg_advisory_lock(pg_catalog.hashtextextended('rating:' || v_id::text, 0));
    begin
      perform public.app_rating_recompute(v_id, 'nightly');
      v_n := v_n + 1;
    exception
      when query_canceled then
        -- Замок на сессию не уходит с откатом: отпустить и прервать ночь.
        perform pg_catalog.pg_advisory_unlock(pg_catalog.hashtextextended('rating:' || v_id::text, 0));
        raise;
      when others then
        raise warning 'app_rating_nightly: человек %: %', v_id, sqlerrm;
    end;
    perform pg_catalog.pg_advisory_unlock(pg_catalog.hashtextextended('rating:' || v_id::text, 0));
  end loop;
  delete from public.person_score_history
   where created_at < pg_catalog.now()
                      - pg_catalog.make_interval(months => public.app_rule_int('history.windowMonths'));
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_rating_nightly() from public;
--> statement-breakpoint

-- Ночной пересчёт (0033) + рейтинг после просрочки. Сбой рейтинга не
-- откатывает пересчёт просрочки.
create or replace function public.app_overdue_nightly() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_n int := 0;
  v_today date := public.app_business_today();
begin
  for v_id in select c.id from public.contracts c where c.status = 'active' order by c.id loop
    -- Сбой одного договора (например, разнесение не сходится) не роняет
    -- остальные: предупреждение в журнал PostgreSQL (ревью E1.5а, п. 8).
    begin
      perform public.app_contract_recalc(v_id);
      v_n := v_n + 1;
    exception when others then
      raise warning 'app_overdue_nightly: договор %: %', v_id, sqlerrm;
    end;
  end loop;
  -- Объяснения покупателей после срока хранения (E1.10, D-085).
  -- Сбой стирания не откатывает пересчёт просрочки (Р8-8).
  begin
    perform public.app_hardship_erase();
  exception when others then
    raise warning 'app_overdue_nightly: стирание объяснений: %', sqlerrm;
  end;
  -- Рейтинг (E2.2, D-117).
  begin
    perform public.app_rating_nightly();
  exception when others then
    raise warning 'app_overdue_nightly: рейтинг: %', sqlerrm;
  end;
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
--> statement-breakpoint

-- Сводка (05 §3) — как в 0061, плюс уровень рейтинга (E2.2): при действующем согласии. Просмотр — запись history_views
-- на сотрудника на history.viewHours (повтор в этот срок — та же запись, без
-- новой строки журнала); новая запись — в аудит (person.history_view).
create or replace function public.org_history_summary(p_person uuid, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_org uuid := public.app_history_guard();
  v_user uuid := public.app_user();
  g public.lookup_grants;
  v public.history_views;
  v_today date := public.app_business_today();
  v_window int := public.app_rule_int('history.windowMonths');
  v_serious int := public.app_rule_int('history.seriousLateDays');
  v_min bigint := public.app_rule_int('history.minOverdueKop');
  v_facts jsonb;
begin
  perform public.app_history_client(v_org, p_person);
  select * into g from public.lookup_grants x
   where x.org_id = v_org and x.person_id = p_person and public.app_history_valid(x)
   order by x.approved_at desc limit 1;
  if g.id is null then
    raise exception 'history: нет согласия клиента' using errcode = 'RSH03';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('history_view:' || v_org::text || ':' || p_person::text || ':' || v_user::text, 0));
  select * into v from public.history_views x
   where x.org_id = v_org and x.person_id = p_person and x.viewed_by = v_user
     and x.expires_at > pg_catalog.now()
   order by x.created_at desc limit 1;
  if v.id is null then
    insert into public.history_views (org_id, person_id, grant_id, viewed_by, expires_at)
    values (v_org, p_person, g.id, v_user,
            pg_catalog.now() + pg_catalog.make_interval(hours => public.app_rule_int('history.viewHours')))
    returning * into v;
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (v_user, v_org, 'person.history_view', 'person', p_person, p_ip,
            pg_catalog.jsonb_build_object('grantId', g.id, 'viewId', v.id));
  end if;

  with ct as (
    select c.id, c.status, c.total_price, c.activated_at,
           coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) as grace
      from public.contracts c
     where c.person_id = p_person and c.confirmed_by_client
       -- Как остальные счётчики: возврат и списание в сводку не идут.
       and c.status in ('active', 'completed')
       and (c.status = 'active' or coalesce(c.closed_at, c.activated_at)
              >= pg_catalog.now() - pg_catalog.make_interval(months => v_window))
  ),
  inst as materialized (
    select i.contract_id, ct.status,
           i.paid_amount + i.waived_amount >= i.amount as settled,
           i.amount - i.paid_amount - i.waived_amount as open_amount,
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               case when i.paid_at is null and i.paid_amount = 0 then 0
                    else greatest(0, coalesce(
                           (select max(p.paid_on) from public.payment_allocations a
                              join public.payments p on p.id = a.payment_id
                             where a.installment_id = i.id and p.status = 'confirmed'),
                           public.app_business_day(i.paid_at)) - i.due_date - ct.grace) end
             else v_today - i.due_date - ct.grace
           end as late,
           -- Сколько денег пришло позже history.seriousLateDays (или не пришло до сих пор):
           -- порог существенности — тот же, что у просрочки (D-047).
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               coalesce(
                 (select sum(a.amount) from public.payment_allocations a
                    join public.payments p on p.id = a.payment_id
                   where a.installment_id = i.id and p.status = 'confirmed'
                     and p.paid_on - i.due_date - ct.grace > v_serious),
                 case when not exists (select 1 from public.payment_allocations a2
                                        where a2.installment_id = i.id)
                           and public.app_business_day(i.paid_at) - i.due_date - ct.grace > v_serious
                      then i.paid_amount else 0 end)
             when v_today - i.due_date - ct.grace > v_serious
               then i.amount - i.paid_amount - i.waived_amount
             else 0
           end as serious_kop
      from ct join public.installments i on i.contract_id = ct.id and i.is_active
     where i.due_date <= v_today
       and i.due_date >= v_today - pg_catalog.make_interval(months => v_window)
  )
  select pg_catalog.jsonb_build_object(
    'closed', (select count(*) from ct where ct.status = 'completed'),
    'closedKop', (select coalesce(sum(ct.total_price), 0) from ct where ct.status = 'completed'),
    'active', (select count(*) from ct where ct.status = 'active'),
    -- Нагрузка: обычный платёж каждого активного договора (самая крупная строка графика).
    'monthlyLoadKop', (select coalesce(sum((select max(i.amount) from public.installments i
                                              where i.contract_id = ct.id and i.is_active)), 0)
                         from ct where ct.status = 'active'),
    'fresh', (select count(*) from ct
               where ct.activated_at >= pg_catalog.now()
                       - pg_catalog.make_interval(days => public.app_rule_int('history.newDays'))),
    'overdueNow', exists (select 1 from inst
                           where inst.status = 'active' and not inst.settled and inst.late > 0
                           group by inst.contract_id
                          having sum(inst.open_amount) >= v_min),
    'seriousLate', exists (select 1 from inst group by inst.contract_id
                           having sum(inst.serious_kop) >= v_min))
    into v_facts;

  return v_facts || pg_catalog.jsonb_build_object(
    -- Рейтинг (E2.2, D-117): магазину — только уровень, без баллов и причин.
    'ratingTier', coalesce(
      (select s.tier from public.person_scores s where s.person_id = p_person),
      public.app_rating_score(public.app_rating_facts(p_person)) ->> 'tier'),
    'watermark', pg_catalog.jsonb_build_object(
      'store', (select o.name from public.orgs o where o.id = v_org),
      'staff', (select coalesce(u.display_name, '') from public.users u where u.id = v.viewed_by),
      'at', v.created_at),
    'viewUntil', v.expires_at,
    'consentUntil', g.valid_until,
    'byContract', g.valid_until <= pg_catalog.now());
end
$$;
--> statement-breakpoint
revoke all on function public.org_history_summary(uuid, inet) from public;
--> statement-breakpoint
grant execute on function public.org_history_summary(uuid, inet) to app_api;
--> statement-breakpoint

-- «Мой рейтинг» (E2.2): свой человек на подтверждённом входе. Строки ещё нет
-- (не было событий) — счёт на лету, без записи; история — новые сверху.
create or replace function public.client_trust() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  s public.person_scores;
  r jsonb;
begin
  select * into s from public.person_scores where person_id = v_person;
  if s.person_id is null then
    r := public.app_rating_score(public.app_rating_facts(v_person));
    return r || pg_catalog.jsonb_build_object(
      'formulaVersion', public.app_rule_int('rating.formulaVersion'),
      'computedAt', pg_catalog.now(),
      'history', '[]'::jsonb);
  end if;
  return pg_catalog.jsonb_build_object(
    'tier', s.tier,
    'score', s.score,
    'reasons', s.reasons,
    'formulaVersion', s.formula_version,
    'computedAt', s.computed_at,
    'history', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('at', h.created_at, 'tier', h.tier, 'score', h.score)
                                  order by h.created_at desc, h.id desc)
        from (select x.* from public.person_score_history x
               where x.person_id = v_person
               order by x.created_at desc, x.id desc
               limit public.app_rule_int('rating.historyMax')) h), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.client_trust() from public;
--> statement-breakpoint
grant execute on function public.client_trust() to app_api;
