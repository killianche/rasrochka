-- =============================================================================
-- Миграция 0079 «no_holidays» (15.11.2026; D-141). Праздники убраны владельцем
-- целиком и ничем не заменены:
--
--  1. app_reminders_plan / app_notices_plan — тела 0078 без проверки
--     праздника: напоминания о просрочке и push поручителю больше не
--     пропускаются по датам. «Трудности» и «форс-мажор» действуют как раньше;
--     тихие часы и джума (app_reminder_at) не тронуты.
--  2. app_notice_why_not — тело 0076 без причины снятия «праздник».
--  3. Таблица праздников и её политики RLS удалены (вместе с датами 2026–2027).
-- =============================================================================

-- ---------------------------------------------------------------- напоминания
-- План напоминаний на бизнес-день p_day (тело 0078 без праздников).
create or replace function public.app_reminders_plan(p_day date) returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_now timestamptz := public.app_plan_now();
  v_at timestamptz;
  v_limit int := public.app_rule_int('buyerReminders.perPersonDay');
  v_n int;
begin
  if public.app_user() is not null then
    raise exception 'app_reminders_plan: только ночной пересчёт' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'app_reminders_plan: нет дня' using errcode = '22023';
  end if;
  v_at := public.app_reminder_at(greatest(
            (p_day + pg_catalog.make_interval(hours => public.app_rule_int('buyerReminders.sendHour')))
              at time zone v_tz,
            v_now));
  -- Время ушло за день плана (план после начала тихих часов): напоминание дня
  -- p_day завтра было бы «вчерашним» и снялось бы как stale — не ставим.
  if public.app_business_day(v_at) <> p_day then
    update public.app_clock set reminders_day = greatest(reminders_day, p_day)
     where p_day = public.app_business_today();
    return 0;
  end if;
  with s as (
    select x.e ->> 'code' as code, (x.e ->> 'offsetDays')::int as off,
           (x.e ->> 'sms')::boolean as sms, (x.e ->> 'overdue')::boolean as overdue, x.ord
      from pg_catalog.jsonb_array_elements(public.app_rule('buyerReminders.schedule'))
           with ordinality as x(e, ord)
  ),
  cand as (
    select s.code, s.ord, i.id as installment_id, c.id as contract_id, c.org_id, c.person_id,
           u.id as user_id, oc.phone,
           case when u.id is not null then 'push'
                when s.sms and oc.phone is not null and public.app_reminder_sms_on(c.org_id) then 'sms'
           end as channel
      from s
      join public.installments i on i.due_date = p_day - s.off
      join public.contracts c on c.id = i.contract_id
      join public.persons p on p.id = c.person_id
      left join public.users u on u.id = p.user_id and u.status = 'active' and u.deleted_at is null
      left join public.org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
     where i.is_active and i.paid_amount + i.waived_amount < i.amount
       and c.status = 'active' and p.status = 'active'
       and c.delinquency_status <> 'force_majeure'
       and not (s.overdue and c.delinquency_status = 'hardship')
       and not (s.code = 'payment.reminder_before' and u.id is not null
                and public.app_push_muted(u.id, s.code))
  ),
  -- Коды человека на день: уже запланированные и новые, по важности.
  codes as (
    select k.person_id, k.code,
           pg_catalog.dense_rank() over (partition by k.person_id order by k.ord, k.code) as rk
      from (select distinct x.person_id, x.code, x.ord from cand x where x.channel is not null
            union
            select distinct n.person_id, n.code, s.ord
              from public.notifications n join s on s.code = n.code
             where n.plan_day = p_day and n.person_id in (select person_id from cand)) k
  )
  insert into public.notifications
    (user_id, person_id, phone, org_id, contract_id, installment_id, code, channel, plan_day, scheduled_for)
  select x.user_id, x.person_id, x.phone, x.org_id, x.contract_id, x.installment_id, x.code, x.channel,
         p_day, v_at
    from cand x
    join codes k on k.person_id = x.person_id and k.code = x.code
   where x.channel is not null and k.rk <= v_limit
     -- Уже есть по другому каналу (поставил приложение между планами) — не дублируем.
     and not exists (select 1 from public.notifications n
                      where n.installment_id = x.installment_id and n.code = x.code
                        and n.plan_day is not null)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  update public.app_clock set reminders_day = greatest(reminders_day, p_day)
   where p_day = public.app_business_today();
  return v_n;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- сводка и поручители
-- Сводка магазину и push поручителю на бизнес-день p_day (тело 0078 без праздников).
create or replace function public.app_notices_plan(p_day date) returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_now timestamptz := public.app_plan_now();
  v_digest_at timestamptz;
  v_guarantor_at timestamptz;
  v_n int := 0;
  v_m int := 0;
begin
  if public.app_user() is not null then
    raise exception 'app_notices_plan: только ночной пересчёт' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'app_notices_plan: нет дня' using errcode = '22023';
  end if;
  v_digest_at := public.app_notify_at(greatest(
    (p_day + pg_catalog.make_interval(hours => public.app_rule_int('notifications.digestHour')))
      at time zone v_tz,
    v_now));
  v_guarantor_at := public.app_reminder_at(greatest(
    (p_day + pg_catalog.make_interval(hours => public.app_rule_int('buyerReminders.sendHour')))
      at time zone v_tz,
    v_now));
  -- Утренняя сводка дня p_day — только в день p_day: план после начала тихих
  -- часов перенёс бы её на завтрашнее утро, где она «вчерашняя» (stale), —
  -- не ставим; завтрашнюю поставит завтрашний ночной план.
  if public.app_business_day(v_digest_at) = p_day then
    insert into public.notifications (user_id, org_id, code, channel, payload, scheduled_for)
    select m.user_id, m.org_id, 'digest.daily', 'push', pg_catalog.jsonb_build_object('day', p_day),
           v_digest_at
      from public.org_members m
     where m.status = 'active'
       and public.app_digest_staff(m.user_id, m.org_id)
       and not public.app_push_muted(m.user_id, 'digest.daily')
       and exists (select 1 from public.contracts c where c.org_id = m.org_id and c.status = 'active')
    on conflict do nothing;
    get diagnostics v_n = row_count;
  end if;
  -- Поручителю — так же: снятая наутро строка ещё ждала бы в очереди и заняла
  -- бы место (notifications_guarantor_once) push следующего дня.
  if public.app_business_day(v_guarantor_at) = p_day then
    insert into public.notifications
      (user_id, person_id, org_id, contract_id, installment_id, code, channel, payload, scheduled_for)
    select u.id, g.person_id, c.org_id, c.id, i.id, 'guarantor.overdue', 'push',
           pg_catalog.jsonb_build_object('day', p_day),
           v_guarantor_at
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

-- ---------------------------------------------------------------- очередь
-- Почему слать уже незачем (null — слать): день прошёл, выключил, нет права;
-- поручителю — просрочка закрыта, договор не действует, пауза (тело 0076 без праздников).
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

-- ---------------------------------------------------------------- таблица
drop policy if exists holidays_read on public.holidays;
--> statement-breakpoint
drop policy if exists holidays_admin on public.holidays;
--> statement-breakpoint
drop table if exists public.holidays;
