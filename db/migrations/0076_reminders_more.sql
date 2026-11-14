-- =============================================================================
-- Миграция 0076 «reminders_more» (14.11.2026; фаза 1 E1.7, D-134; план
-- docs/superpowers/plans/2026-11-14-e1-7-reminders.md, «Доделки»). Остаток
-- E1.7 на той же очереди notifications (D-131, D-133):
--
--  1. Праздники (holidays, 06 §4.3) на 2026–2027: федеральные нерабочие дни
--     (ст. 112 ТК РФ) и Ураза-байрам / Курбан-байрам (нерабочие в Ингушетии;
--     даты 2027 — по расчёту, ДУМ может сдвинуть на день — правит админка).
--     В праздник план не ставит напоминания о просрочке (0075) и push поручителю.
--  2. Утренняя сводка магазину (06 §3 digest.daily): ночной план кладёт push
--     каждому активному сотруднику с правом today.digest, кроме выключивших
--     («Ещё» → «Утренняя сводка»), на notifications.digestHour (через тихие часы).
--     Цифры (ждём сегодня, просрочено) считаются при отправке; нечего сказать —
--     не шлём. Магазину без действующих договоров — не планируем.
--  3. Поручителю о просрочке (06 §2 guarantor.overdue, D-120 п. 6): договор
--     действует, просрочка от contracts.guarantorNotifyDays дней, поручитель
--     подтвердил в приложении. Один push на «эпизод» — на самый старый
--     неоплаченный платёж (уникальный индекс по платежу и поручителю). Не шлём:
--     праздник, «трудности», «форс-мажор», смерть покупателя. В push —
--     только магазин и дни просрочки: без имени покупателя и сумм (экран
--     блокировки). SMS поручителю — нет (вопрос владельцу).
--  4. Очередь API: app_notice_claim / app_notice_expire, итог — app_push_done
--     (0074). В строке — только ссылки и день плана (payload.day).
--  5. План — в ночном пересчёте и в догоне плана (app_reminders_catch_up).
-- =============================================================================

-- ---------------------------------------------------------------- праздники
insert into public.holidays (day, name) values
  ('2026-01-01', 'Новогодние каникулы'), ('2026-01-02', 'Новогодние каникулы'),
  ('2026-01-03', 'Новогодние каникулы'), ('2026-01-04', 'Новогодние каникулы'),
  ('2026-01-05', 'Новогодние каникулы'), ('2026-01-06', 'Новогодние каникулы'),
  ('2026-01-07', 'Рождество Христово'), ('2026-01-08', 'Новогодние каникулы'),
  ('2026-02-23', 'День защитника Отечества'), ('2026-03-08', 'Международный женский день'),
  ('2026-03-20', 'Ураза-байрам'), ('2026-05-01', 'Праздник Весны и Труда'),
  ('2026-05-09', 'День Победы'), ('2026-05-27', 'Курбан-байрам'),
  ('2026-06-12', 'День России'), ('2026-11-04', 'День народного единства'),
  ('2027-01-01', 'Новогодние каникулы'), ('2027-01-02', 'Новогодние каникулы'),
  ('2027-01-03', 'Новогодние каникулы'), ('2027-01-04', 'Новогодние каникулы'),
  ('2027-01-05', 'Новогодние каникулы'), ('2027-01-06', 'Новогодние каникулы'),
  ('2027-01-07', 'Рождество Христово'), ('2027-01-08', 'Новогодние каникулы'),
  ('2027-02-23', 'День защитника Отечества'), ('2027-03-08', 'Международный женский день'),
  ('2027-03-09', 'Ураза-байрам'), ('2027-05-01', 'Праздник Весны и Труда'),
  ('2027-05-09', 'День Победы'), ('2027-05-16', 'Курбан-байрам'),
  ('2027-06-12', 'День России'), ('2027-11-04', 'День народного единства')
on conflict (day) do nothing;
--> statement-breakpoint

-- ---------------------------------------------------------------- индексы
-- Сводка — одна сотруднику на магазин и день. Поручителю — одна на платёж, если
-- ушла или ждёт; снятая (нет телефона, пауза, день прошёл) не мешает плану
-- следующих дней (ревью D-134, п. 1), но в тот же день — не повторяется.
create unique index notifications_digest_once on public.notifications (user_id, org_id, (payload ->> 'day'))
  where code = 'digest.daily';
--> statement-breakpoint
create unique index notifications_guarantor_once on public.notifications (installment_id, user_id)
  where code = 'guarantor.overdue' and status not in ('cancelled', 'failed');
--> statement-breakpoint
create unique index notifications_guarantor_day on public.notifications (installment_id, user_id, (payload ->> 'day'))
  where code = 'guarantor.overdue';
--> statement-breakpoint
-- План сводки и поручителей отмечается отдельно от плана напоминаний: сбой
-- одного догоняется без другого (ревью D-134, п. 2).
alter table public.app_clock add column notices_day date;
--> statement-breakpoint
create index notifications_notice_queue on public.notifications (scheduled_for)
  where status = 'queued' and code in ('digest.daily', 'guarantor.overdue');
--> statement-breakpoint
-- Журнал отправок в админке: новые сверху.
create index notifications_journal on public.notifications (created_at desc, id desc);
--> statement-breakpoint

-- ---------------------------------------------------------------- кому
-- Сотрудник получает сводку магазина: активный, роль с today.digest, человек
-- не заблокирован и не удалён, магазин можно смотреть.
create or replace function public.app_digest_staff(p_user uuid, p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
      from public.org_members m
      join public.users u on u.id = m.user_id and u.status = 'active' and u.deleted_at is null
      join public.orgs o on o.id = m.org_id
     where m.org_id = p_org and m.user_id = p_user and m.status = 'active'
       and public.app_role_can(m.role, 'today.digest')
       and public.app_status_can(o.status, public.app_rules() -> 'orgActionNeeds' ->> 'today.digest'))
$$;
--> statement-breakpoint
revoke all on function public.app_digest_staff(uuid, uuid) from public;
--> statement-breakpoint

-- Цифры сводки на сегодня: платежи со сроком сегодня (остаток) и договоры с просрочкой.
create or replace function public.app_digest_data(p_org uuid) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'dueCount', d.n, 'dueKop', d.kop, 'overdueCount', o.n, 'overdueKop', o.kop)
    from (select count(*)::int as n,
                 coalesce(sum(i.amount - i.paid_amount - i.waived_amount), 0)::bigint as kop
            from public.installments i
            join public.contracts c on c.id = i.contract_id
           where c.org_id = p_org and c.status = 'active' and i.is_active
             and i.due_date = public.app_business_today()
             and i.paid_amount + i.waived_amount < i.amount) d,
         (select count(*)::int as n, coalesce(sum(c.overdue_amount), 0)::bigint as kop
            from public.contracts c
           where c.org_id = p_org and c.status = 'active' and c.overdue_amount > 0) o
$$;
--> statement-breakpoint
revoke all on function public.app_digest_data(uuid) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- план
-- Сводка магазину и push поручителю на бизнес-день p_day (ночной пересчёт и
-- догон; повтор безопасен — уникальные индексы).
create or replace function public.app_notices_plan(p_day date) returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_holiday boolean := exists (select 1 from public.holidays h where h.day = p_day);
  v_n int;
  v_m int := 0;
begin
  if public.app_user() is not null then
    raise exception 'app_notices_plan: только ночной пересчёт' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'app_notices_plan: нет дня' using errcode = '22023';
  end if;
  insert into public.notifications (user_id, org_id, code, channel, payload, scheduled_for)
  select m.user_id, m.org_id, 'digest.daily', 'push', pg_catalog.jsonb_build_object('day', p_day),
         public.app_notify_at(greatest(
           (p_day + pg_catalog.make_interval(hours => public.app_rule_int('notifications.digestHour')))
             at time zone v_tz,
           now()))
    from public.org_members m
   where m.status = 'active'
     and public.app_digest_staff(m.user_id, m.org_id)
     and not public.app_push_muted(m.user_id, 'digest.daily')
     and exists (select 1 from public.contracts c where c.org_id = m.org_id and c.status = 'active')
  on conflict do nothing;
  get diagnostics v_n = row_count;
  if not v_holiday then
    insert into public.notifications
      (user_id, person_id, org_id, contract_id, installment_id, code, channel, payload, scheduled_for)
    select u.id, g.person_id, c.org_id, c.id, i.id, 'guarantor.overdue', 'push',
           pg_catalog.jsonb_build_object('day', p_day),
           public.app_reminder_at(greatest(
             (p_day + pg_catalog.make_interval(hours => public.app_rule_int('buyerReminders.sendHour')))
               at time zone v_tz,
             now()))
      from public.contracts c
      join public.persons b on b.id = c.person_id and b.status = 'active'
      join public.contract_guarantors g on g.contract_id = c.id and g.status = 'confirmed'
                                        and g.person_id <> c.person_id
      join public.persons gp on gp.id = g.person_id and gp.status = 'active'
      join public.users u on u.id = gp.user_id and u.status = 'active' and u.deleted_at is null
      cross join lateral (
        select x.id from public.installments x
         where x.contract_id = c.id and x.is_active and x.due_date < p_day
           and x.paid_amount + x.waived_amount < x.amount
         order by x.due_date, x.seq
         limit 1) i
     where c.status = 'active' and c.overdue_amount > 0
       and c.overdue_days >= public.app_rule_int('contracts.guarantorNotifyDays')
       and c.delinquency_status not in ('hardship', 'force_majeure')
    on conflict do nothing;
    get diagnostics v_m = row_count;
  end if;
  update public.app_clock set notices_day = greatest(notices_day, p_day)
   where p_day = public.app_business_today();
  return v_n + v_m;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notices_plan(date) from public;
--> statement-breakpoint
grant execute on function public.app_notices_plan(date) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- очередь
-- Почему слать уже незачем (null — слать): день прошёл, выключил, нет права;
-- поручителю — просрочка закрыта, договор не действует, пауза, праздник.
create or replace function public.app_notice_why_not(n public.notifications) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when (n.payload ->> 'day')::date is distinct from public.app_business_today() then 'stale'
    when n.code = 'digest.daily' then
      case when public.app_push_muted(n.user_id, n.code) then 'muted'
           when not public.app_digest_staff(n.user_id, n.org_id) then 'no_right' end
    when n.code = 'guarantor.overdue' then coalesce((
      select case
               when c.status <> 'active' then 'closed'
               when c.overdue_amount <= 0
                    or c.overdue_days < public.app_rule_int('contracts.guarantorNotifyDays') then 'paid'
               when b.status <> 'active' or c.delinquency_status in ('hardship', 'force_majeure')
                 then 'paused'
               when exists (select 1 from public.holidays h where h.day = public.app_business_today())
                 then 'holiday'
               when not exists (select 1 from public.contract_guarantors g
                                  join public.persons gp on gp.id = g.person_id
                                  join public.users u on u.id = gp.user_id
                                 where g.contract_id = c.id and g.status = 'confirmed'
                                   and gp.user_id = n.user_id and gp.status = 'active'
                                   and u.status = 'active' and u.deleted_at is null)
                 then 'no_right'
             end
        from public.contracts c
        join public.persons b on b.id = c.person_id
       where c.id = n.contract_id), case when n.contract_id is null then 'closed' end)
    else 'unknown_code'
  end
$$;
--> statement-breakpoint
revoke all on function public.app_notice_why_not(public.notifications) from public;
--> statement-breakpoint

-- Снять незачем слать; строки в работе не трогаем. Исчерпанные попытки снимает
-- app_push_expire (0075: все push без plan_day).
create or replace function public.app_notice_expire() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_n int;
begin
  if public.app_user() is not null then
    raise exception 'app_notice_expire: только фоновая очередь API' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'cancelled', locked_at = null, error = public.app_notice_why_not(n)
   where n.code in ('digest.daily', 'guarantor.overdue') and n.status = 'queued'
     and (n.locked_at is null or n.locked_at < v_lock)
     and public.app_notice_why_not(n) is not null;
  get diagnostics v_n = row_count;
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notice_expire() from public;
--> statement-breakpoint
grant execute on function public.app_notice_expire() to app_api;
--> statement-breakpoint

-- Забрать созревшие сводки и push поручителям (фоновая очередь API). data —
-- цифры сводки или магазин и дни просрочки (без имени покупателя и сумм);
-- devices — телефоны своего приложения: сводка — приложение магазина с живой
-- сессией, поручитель — приложение покупателя с подтверждённой (D-079).
-- Итог — app_push_done с меткой захвата.
create or replace function public.app_notice_claim(p_limit int)
returns table (id uuid, user_id uuid, org_id uuid, code text, contract_id uuid, data jsonb,
               devices jsonb, locked_at timestamptz)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_attempts int := public.app_rule_int('notifications.attempts');
begin
  if public.app_user() is not null then
    raise exception 'app_notice_claim: только фоновая очередь API' using errcode = '42501';
  end if;
  perform public.app_notice_expire();
  return query
  with picked as (
    select x.id from public.notifications x
     where x.code in ('digest.daily', 'guarantor.overdue') and x.channel = 'push'
       and x.status = 'queued' and x.scheduled_for <= now() and x.attempts < v_attempts
       and (x.locked_at is null or x.locked_at < v_lock)
     order by x.scheduled_for, x.id
     limit least(greatest(coalesce(p_limit, 1), 1), 50)
     for update skip locked
  )
  update public.notifications n
     set locked_at = pg_catalog.clock_timestamp(), attempts = n.attempts + 1
    from picked
   where n.id = picked.id
  returning n.id, n.user_id, n.org_id, n.code, n.contract_id,
    case when n.code = 'digest.daily' then public.app_digest_data(n.org_id)
         else (select pg_catalog.jsonb_build_object('store', o.name, 'days', c.overdue_days)
                 from public.contracts c join public.orgs o on o.id = c.org_id
                where c.id = n.contract_id) end,
    (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'id', d.id, 'provider', d.push_provider, 'token', d.push_token) order by d.id), '[]'::jsonb)
       from public.devices d
      where d.user_id = n.user_id
        and d.app = case when n.code = 'digest.daily' then 'business' else 'client' end
        and d.push_token is not null and d.push_provider is not null
        and exists (select 1 from public.sessions s
                     where s.device_id = d.id and s.user_id = d.user_id and s.app = d.app
                       and s.revoked_at is null and s.expires_at > now()
                       and (d.app = 'business' or s.identity_verified_at is not null))),
    n.locked_at;
end
$$;
--> statement-breakpoint
revoke all on function public.app_notice_claim(int) from public;
--> statement-breakpoint
grant execute on function public.app_notice_claim(int) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- когда планировать
-- Как 0075, плюс сводка и поручители — со своей отметкой дня (notices_day):
-- сбой одного плана не теряет и не повторяет другой.
create or replace function public.app_reminders_catch_up() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
  v_n int := -1;
  v_reminders boolean;
  v_notices boolean;
begin
  if public.app_user() is not null then
    raise exception 'app_reminders_catch_up: только фоновая очередь API' using errcode = '42501';
  end if;
  select c.recalc_day >= v_today and (c.reminders_day is null or c.reminders_day < v_today),
         c.recalc_day >= v_today and (c.notices_day is null or c.notices_day < v_today)
    into v_reminders, v_notices
    from public.app_clock c;
  if not coalesce(v_reminders, false) and not coalesce(v_notices, false) then
    return -1;
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('rasrochka.reminders_plan')) then
    return -1;
  end if;
  if v_reminders then
    v_n := public.app_reminders_plan(v_today);
  end if;
  if v_notices then
    begin
      perform public.app_notices_plan(v_today);
    exception when others then
      raise warning 'app_reminders_catch_up: сводка и поручители: %', sqlerrm;
    end;
  end if;
  return v_n;
end
$$;
--> statement-breakpoint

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
  -- Напоминания покупателю на сегодня (E1.7, D-133).
  begin
    perform public.app_reminders_plan(v_today);
  exception when others then
    raise warning 'app_overdue_nightly: план напоминаний: %', sqlerrm;
  end;
  -- Сводка магазину и поручители (E1.7, D-134).
  begin
    perform public.app_notices_plan(v_today);
  exception when others then
    raise warning 'app_overdue_nightly: сводка и поручители: %', sqlerrm;
  end;
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
