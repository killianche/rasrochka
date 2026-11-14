-- =============================================================================
-- Миграция 0075 «buyer_reminders» (14.11.2026; фаза 1 E1.7, D-133; план
-- docs/superpowers/plans/2026-11-14-e1-7-reminders.md). Напоминания покупателю
-- о платежах на очереди D-131 (notifications), без второй системы:
--
--  1. План: app_reminders_plan(день) — по каждому неоплаченному платежу
--     действующего договора строка notifications на код из
--     buyerReminders.schedule (за 3 дня, день платежа, +1/+3/+7/+14/+30).
--     Одна строка на платёж, код и канал (plan_day, уникальный индекс):
--     повторный план того же дня ничего не добавляет. Не больше
--     buyerReminders.perPersonDay кодов человеку в день. Вызывает ночной
--     пересчёт (app_overdue_nightly) после пересчёта просрочки.
--  2. Очередь API: app_reminder_claim берёт созревшие группы (человек, код,
--     день, канал) целиком — одно сообщение со списком; перед этим
--     app_reminder_expire снимает то, что слать уже незачем (оплачен, договор
--     не действует, отметка, смерть, выключил, день прошёл), а
--     app_reminder_fallback ставит SMS по push, не открытому за smsAfterHours.
--  3. app_reminder_done — итог; ушло — запись contract.auto_reminded в журнал
--     договора; push не ушёл или телефон молчит — SMS сразу (каскад 06 §1).
--  4. client_reminders_opened — приложение покупателя открыто: push
--     «прочитаны», SMS по ним не нужна.
--  5. org_auto_reminded_today — «Напомнили: push/SMS» на «Сегодня» магазина.
--  6. app_push_expire (0074) больше не трогает строки напоминаний.
--  7. План дня отмечается в app_clock.reminders_day: сбой плана в ночном
--     пересчёте не теряет день — очередь API догоняет (app_reminders_catch_up).
--  8. Магазин читает напрямую только свои SMS (журнал SMS, чеки): строки push
--     покупателю («прочитал», «выключил») ему не видны (ревью E1.7, п. 8).
--
-- В строке — только ссылки (договор, платёж, магазин) и телефон для SMS;
-- суммы и имя магазина берутся при отправке, текст пишет API (packages/texts).
-- =============================================================================

alter table public.notifications add column plan_day date;
--> statement-breakpoint
alter table public.app_clock add column reminders_day date;
--> statement-breakpoint
-- Идемпотентность плана и каскада: одно напоминание кода на платёж и канал.
create unique index notifications_reminder_once on public.notifications (installment_id, code, channel)
  where plan_day is not null;
--> statement-breakpoint
create index notifications_reminder_queue on public.notifications (scheduled_for, person_id, code)
  where status = 'queued' and plan_day is not null;
--> statement-breakpoint
-- Каскад: отправленные push напоминаний, ещё не открытые.
create index notifications_reminder_unread on public.notifications (sent_at)
  where status = 'sent' and channel = 'push' and plan_day is not null;
--> statement-breakpoint
-- «Сегодня» магазина: напоминания дня по договорам.
create index notifications_reminder_org_day on public.notifications (org_id, plan_day)
  where plan_day is not null;
--> statement-breakpoint

-- ---------------------------------------------------------------- когда можно
-- Ближайший момент для напоминания: не в тихие часы (app_notify_at) и не в
-- пятницу с buyerReminders.friday.fromHour до toHour (джума, 06 §4.2).
create or replace function public.app_reminder_at(p_at timestamptz) returns timestamptz
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_at timestamptz := public.app_notify_at(p_at);
  v_local timestamp := v_at at time zone v_tz;
  v_from int := public.app_rule_int('buyerReminders.friday.fromHour');
  v_to int := public.app_rule_int('buyerReminders.friday.toHour');
  v_hour int := extract(hour from v_local)::int;
begin
  if extract(isodow from v_local) = 5 and v_hour >= v_from and v_hour < v_to then
    return (v_local::date + pg_catalog.make_interval(hours => v_to)) at time zone v_tz;
  end if;
  return v_at;
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_at(timestamptz) from public;
--> statement-breakpoint
grant execute on function public.app_reminder_at(timestamptz) to app_api;
--> statement-breakpoint

-- Код из расписания: можно ли SMS после push, напоминание ли о просрочке.
create or replace function public.app_reminder_flag(p_code text, p_flag text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((select (e ->> p_flag)::boolean
                     from pg_catalog.jsonb_array_elements(public.app_rule('buyerReminders.schedule')) e
                    where e ->> 'code' = p_code), false)
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_flag(text, text) from public;
--> statement-breakpoint

-- SMS-напоминания магазина: его выбор (orgs.settings.reminderSms) или умолчание.
create or replace function public.app_reminder_sms_on(p_org uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((select (o.settings ->> 'reminderSms')::boolean from public.orgs o where o.id = p_org),
                  (public.app_rule('buyerReminders.smsByDefault'))::boolean)
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_sms_on(uuid) from public;
--> statement-breakpoint

-- Почему напоминание слать уже незачем (null — слать): стоп-события 06 §4.5–4.6
-- проверяются по данным, а не отдельными отменами.
create or replace function public.app_reminder_why_not(n public.notifications) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
           when n.plan_day is distinct from public.app_business_today() then 'stale'
           when c.status <> 'active' then 'closed'
           when not i.is_active or i.paid_amount + i.waived_amount >= i.amount then 'paid'
           when p.status <> 'active' or c.delinquency_status = 'force_majeure' then 'paused'
           when c.delinquency_status = 'hardship' and public.app_reminder_flag(n.code, 'overdue') then 'paused'
           when n.code = 'payment.reminder_before' and n.user_id is not null
                and public.app_push_muted(n.user_id, n.code) then 'muted'
           when n.channel = 'sms' and not public.app_reminder_sms_on(n.org_id) then 'sms_off'
         end
    from public.installments i
    join public.contracts c on c.id = i.contract_id
    join public.persons p on p.id = c.person_id
   where i.id = n.installment_id
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_why_not(public.notifications) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- план
-- План напоминаний на бизнес-день p_day (ночной пересчёт; повтор безопасен).
-- Канал: человек с приложением (persons.user_id) — push, без приложения — SMS,
-- если код допускает SMS, у магазина SMS включены и телефон в карточке есть.
create or replace function public.app_reminders_plan(p_day date) returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tz text := public.app_business_tz();
  v_at timestamptz;
  v_limit int := public.app_rule_int('buyerReminders.perPersonDay');
  v_holiday boolean := exists (select 1 from public.holidays h where h.day = p_day);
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
            now()));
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
       and not (s.overdue and (v_holiday or c.delinquency_status = 'hardship'))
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
revoke all on function public.app_reminders_plan(date) from public;
--> statement-breakpoint
grant execute on function public.app_reminders_plan(date) to app_api;
--> statement-breakpoint

-- Догон плана: ночной пересчёт сегодня прошёл, а план дня — нет (сбой) — план
-- сейчас. Замок — один план при любом числе копий API; повтор безопасен.
create or replace function public.app_reminders_catch_up() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := public.app_business_today();
begin
  if public.app_user() is not null then
    raise exception 'app_reminders_catch_up: только фоновая очередь API' using errcode = '42501';
  end if;
  if not exists (select 1 from public.app_clock c
                  where c.recalc_day >= v_today
                    and (c.reminders_day is null or c.reminders_day < v_today)) then
    return -1;
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('rasrochka.reminders_plan')) then
    return -1;
  end if;
  return public.app_reminders_plan(v_today);
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminders_catch_up() from public;
--> statement-breakpoint

-- SMS по напоминанию (каскад): только код с SMS, магазин их не выключил,
-- телефон в карточке магазина, день ещё тот. Повтор — ничего (уникальный индекс).
create or replace function public.app_reminder_sms(n public.notifications) returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.notifications
    (user_id, person_id, phone, org_id, contract_id, installment_id, code, channel, plan_day, scheduled_for)
  select n.user_id, n.person_id, oc.phone, n.org_id, n.contract_id, n.installment_id, n.code, 'sms',
         n.plan_day, public.app_reminder_at(now())
    from public.org_clients oc
   where oc.org_id = n.org_id and oc.person_id = n.person_id and oc.phone is not null
     and n.plan_day = public.app_business_today()
     and public.app_reminder_flag(n.code, 'sms')
     and public.app_reminder_sms_on(n.org_id)
  on conflict do nothing
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_sms(public.notifications) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- очередь
-- Снять незачем слать и исчерпавшее попытки; строки в работе не трогаем.
create or replace function public.app_reminder_expire() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_attempts int := public.app_rule_int('notifications.attempts');
  v_n int;
  v_m int;
  v_failed uuid[];
  r public.notifications;
begin
  if public.app_user() is not null then
    raise exception 'app_reminder_expire: только фоновая очередь API' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'cancelled', locked_at = null, error = public.app_reminder_why_not(n)
   where n.plan_day is not null and n.status = 'queued'
     and (n.locked_at is null or n.locked_at < v_lock)
     and public.app_reminder_why_not(n) is not null;
  get diagnostics v_n = row_count;
  with f as (
    update public.notifications n
       set status = 'failed', locked_at = null, error = coalesce(n.error, 'attempts')
     where n.plan_day is not null and n.status = 'queued' and n.attempts >= v_attempts
       and (n.locked_at is null or n.locked_at < v_lock)
    returning n.id, n.channel)
  select pg_catalog.array_agg(f.id) filter (where f.channel = 'push'), count(*)::int
    into v_failed, v_m from f;
  -- Push так и не ушёл (обработчик падал) — каскад в SMS, как при отказе провайдера.
  for r in select * from public.notifications n where n.id = any (coalesce(v_failed, '{}'))
  loop
    if public.app_reminder_why_not(r) is null then
      perform public.app_reminder_sms(r);
    end if;
  end loop;
  return v_n + v_m;
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_expire() from public;
--> statement-breakpoint
grant execute on function public.app_reminder_expire() to app_api;
--> statement-breakpoint

-- Push ушёл, но приложение не открыли за smsAfterHours — SMS (06 §1).
create or replace function public.app_reminder_fallback() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_before timestamptz := now() - pg_catalog.make_interval(
                            hours => public.app_rule_int('buyerReminders.smsAfterHours'));
  v_today date := public.app_business_today();
  v_n int := 0;
  r public.notifications;
begin
  if public.app_user() is not null then
    raise exception 'app_reminder_fallback: только фоновая очередь API' using errcode = '42501';
  end if;
  for r in
    select * from public.notifications n
     where n.status = 'sent' and n.channel = 'push' and n.plan_day = v_today
       and n.sent_at < v_before and n.read_at is null
       and public.app_reminder_flag(n.code, 'sms')
       and not exists (select 1 from public.notifications s
                        where s.installment_id = n.installment_id and s.code = n.code
                          and s.channel = 'sms' and s.plan_day is not null)
  loop
    if public.app_reminder_why_not(r) is null then
      perform public.app_reminder_sms(r);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_fallback() from public;
--> statement-breakpoint
grant execute on function public.app_reminder_fallback() to app_api;
--> statement-breakpoint

-- Забрать созревшие напоминания группами (человек, код, день, канал): строки
-- одной группы — одно сообщение. Тихие часы и джуму уже учёл scheduled_for
-- (план, каскад и повтор ставят его через app_reminder_at).
-- Для текста: магазин, остаток платежа, срок, имя продавца (D-048), «показывать
-- суммы»; для push — телефоны приложения покупателя с живой подтверждённой
-- сессией (D-079) и «молчит ли» приложение; для SMS — телефон строки.
-- p_channels — какие каналы API сейчас умеет слать (нет SMS-провайдера — SMS
-- ждут). Метка захвата — одна на шаг (statement_timestamp): итог группы
-- app_reminder_done пишет одной меткой.
create or replace function public.app_reminder_claim(p_limit int, p_channels text[])
returns table (id uuid, grp text, channel text, code text, contract_id uuid, org_id uuid,
               store text, left_kop bigint, due_date date, seller text, show_amounts boolean,
               phone text, devices jsonb, silent boolean, locked_at timestamptz)
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_attempts int := public.app_rule_int('notifications.attempts');
  v_silent timestamptz := now() - pg_catalog.make_interval(
                            hours => public.app_rule_int('buyerReminders.silentDeviceHours'));
begin
  if public.app_user() is not null then
    raise exception 'app_reminder_claim: только фоновая очередь API' using errcode = '42501';
  end if;
  perform public.app_reminders_catch_up();
  perform public.app_reminder_expire();
  perform public.app_reminder_fallback();
  return query
  with ready as (
    select x.id, x.person_id, x.code, x.plan_day, x.channel
      from public.notifications x
     where x.plan_day is not null and x.status = 'queued' and x.channel = any (p_channels)
       and x.scheduled_for <= now() and x.attempts < v_attempts
       and (x.locked_at is null or x.locked_at < v_lock)
  ),
  groups as (
    select distinct r.person_id, r.code, r.plan_day, r.channel from ready r
     order by r.plan_day, r.person_id, r.code, r.channel
     limit least(greatest(coalesce(p_limit, 1), 1), 50)
  ),
  picked as (
    select x.id from public.notifications x
      join groups g on g.person_id = x.person_id and g.code = x.code
                   and g.plan_day = x.plan_day and g.channel = x.channel
     where x.id in (select r.id from ready r)
       -- Условия ещё раз в скане с блокировкой: после чужого захвата строку
       -- перепроверяют по ним, а не по снимку ready (ревью E1.7, п. 1).
       and x.status = 'queued' and x.scheduled_for <= now() and x.attempts < v_attempts
       and (x.locked_at is null or x.locked_at < v_lock)
     for update of x skip locked
  )
  update public.notifications n
     set locked_at = pg_catalog.statement_timestamp(), attempts = n.attempts + 1
    from picked
   where n.id = picked.id
  returning n.id,
    n.person_id::text || '|' || n.code || '|' || n.plan_day::text || '|' || n.channel
      || case when n.channel = 'sms' then '|' || coalesce(n.phone, '') else '' end,
    n.channel, n.code, n.contract_id, n.org_id,
    (select o.name from public.orgs o where o.id = n.org_id),
    (select i.amount - i.paid_amount - i.waived_amount from public.installments i
      where i.id = n.installment_id),
    (select i.due_date from public.installments i where i.id = n.installment_id),
    (select nullif(pg_catalog.btrim(u.display_name), '') from public.contracts c
       join public.users u on u.id = c.created_by where c.id = n.contract_id),
    n.user_id is null or not public.app_push_muted(n.user_id, 'notifications.amounts'),
    case when n.channel = 'sms' then n.phone end,
    case when n.channel = 'push' then
      (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'id', d.id, 'provider', d.push_provider, 'token', d.push_token) order by d.id), '[]'::jsonb)
         from public.devices d
        where d.user_id = n.user_id and d.app = 'client' and d.push_token is not null
          and d.push_provider is not null
          and exists (select 1 from public.sessions s
                       where s.device_id = d.id and s.user_id = d.user_id and s.app = 'client'
                         and s.revoked_at is null and s.expires_at > now()
                         and s.identity_verified_at is not null))
    else '[]'::jsonb end,
    n.channel = 'push' and not exists (
      select 1 from public.devices d
       where d.user_id = n.user_id and d.app = 'client' and d.last_seen_at > v_silent)
      and not exists (
      select 1 from public.sessions s
       where s.user_id = n.user_id and s.app = 'client' and s.revoked_at is null
         and s.last_used_at > v_silent),
    n.locked_at;
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_claim(int, text[]) from public;
--> statement-breakpoint
grant execute on function public.app_reminder_claim(int, text[]) to app_api;
--> statement-breakpoint

-- Итог отправки группы: sent — ушло (в журнал договора — contract.auto_reminded);
-- retry — через минуту (после notifications.attempts — failed); failed /
-- cancelled — окончательно. Push не ушёл окончательно или p_sms_now (телефон
-- молчит) — SMS по каждой строке (каскад). Мёртвые токены стираются. Итог
-- пишется только строкам с этой меткой захвата.
create or replace function public.app_reminder_done(
  p_ids uuid[], p_locked timestamptz, p_result text, p_provider_id text, p_error text,
  p_dead uuid[], p_sms_now boolean)
returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_ids uuid[];
  v_attempts int := public.app_rule_int('notifications.attempts');
  r public.notifications;
  c public.contracts;
begin
  if public.app_user() is not null then
    raise exception 'app_reminder_done: только фоновая очередь API' using errcode = '42501';
  end if;
  if p_result is null or p_result not in ('sent', 'retry', 'failed', 'cancelled') then
    raise exception 'app_reminder_done: итог %', p_result using errcode = '22023';
  end if;
  select pg_catalog.array_agg(n.id) into v_ids from public.notifications n
   where n.id = any (p_ids) and n.plan_day is not null and n.status = 'queued'
     and n.locked_at = p_locked;
  if v_ids is null then
    return;
  end if;
  update public.notifications n
     set status = case when p_result = 'sent' then 'sent'
                       when p_result = 'retry' and n.attempts < v_attempts then 'queued'
                       when p_result = 'retry' then 'failed'
                       else p_result end,
         sent_at = case when p_result = 'sent' then now() end,
         provider_message_id = pg_catalog.left(p_provider_id, 200),
         error = pg_catalog.left(p_error, 300),
         locked_at = null,
         scheduled_for = case when p_result = 'retry'
                                then public.app_reminder_at(now() + interval '1 minute')
                              else n.scheduled_for end
   where n.id = any (v_ids);
  if p_dead is not null and pg_catalog.cardinality(p_dead) > 0 then
    update public.devices d set push_token = null, push_provider = null
     where d.id = any (p_dead) and d.app = 'client'
       and d.user_id in (select n.user_id from public.notifications n where n.id = any (v_ids));
  end if;
  -- Журнал и каскад — после итога: их сбой не откатывает «отправлено»
  -- (иначе строку забрали бы снова и сообщение ушло бы ещё раз; ревью E1.7, п. 2).
  begin
    -- Журнал договора: одна запись на договор группы.
    if p_result = 'sent' then
      for c in
        select x.* from public.contracts x
         where x.id in (select n.contract_id from public.notifications n where n.id = any (v_ids))
         order by x.id
      loop
        perform public.app_contract_event(c, 'contract.auto_reminded', pg_catalog.jsonb_build_object(
          'code', (select n.code from public.notifications n where n.id = v_ids[1]),
          'channel', (select n.channel from public.notifications n where n.id = v_ids[1])));
      end loop;
    end if;
    -- Каскад в SMS: push окончательно не ушёл или приложение давно молчит.
    for r in
      select * from public.notifications n
       where n.id = any (v_ids) and n.channel = 'push'
         and ((n.status in ('failed', 'cancelled')) or (n.status = 'sent' and p_sms_now))
    loop
      if public.app_reminder_why_not(r) is null then
        perform public.app_reminder_sms(r);
      end if;
    end loop;
  exception when others then
    raise warning 'app_reminder_done: журнал или SMS: %', sqlerrm;
  end;
end
$$;
--> statement-breakpoint
revoke all on function public.app_reminder_done(uuid[], timestamptz, text, text, text, uuid[], boolean) from public;
--> statement-breakpoint
grant execute on function public.app_reminder_done(uuid[], timestamptz, text, text, text, uuid[], boolean) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- покупатель
-- Приложение покупателя открыто (запуск, возврат, касание push; вход с
-- подтверждённой личностью, D-079): напоминания
-- последних двух дней прочитаны — SMS по ним не нужна; телефон на связи.
create or replace function public.client_reminders_opened() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n int;
begin
  if public.app_surface() is distinct from 'client' or public.app_user() is null
     or not public.app_client_verified() then
    raise exception 'client_reminders_opened: только приложение покупателя' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'read', read_at = now()
   where n.user_id = public.app_user() and n.channel = 'push' and n.plan_day is not null
     and n.status = 'sent' and n.plan_day >= public.app_business_today() - 1;
  get diagnostics v_n = row_count;
  update public.devices d set last_seen_at = now()
   where d.user_id = public.app_user() and d.app = 'client'
     and d.id = (select s.device_id from public.sessions s
                  where s.id = public.app_session() and s.user_id = public.app_user());
  return v_n;
end
$$;
--> statement-breakpoint
revoke all on function public.client_reminders_opened() from public;
--> statement-breakpoint
grant execute on function public.client_reminders_opened() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- Напоминания, ушедшие сегодня по договорам магазина: {contractId: push|sms}.
create or replace function public.org_auto_reminded_today() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_action_guard('today.view');
  return (select coalesce(pg_catalog.jsonb_object_agg(x.contract_id, x.channel), '{}'::jsonb)
            from (select n.contract_id,
                         case when pg_catalog.bool_or(n.channel = 'sms') then 'sms' else 'push' end as channel
                    from public.notifications n
                   where n.org_id = public.app_org() and n.plan_day = public.app_business_today()
                     and n.status in ('sent', 'delivered', 'read') and n.contract_id is not null
                   group by n.contract_id) x);
end
$$;
--> statement-breakpoint
revoke all on function public.org_auto_reminded_today() from public;
--> statement-breakpoint
grant execute on function public.org_auto_reminded_today() to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- push о заявке
-- Как 0074, но строки напоминаний (plan_day) — своя очередь: их исчерпанные
-- попытки снимает app_reminder_expire.
create or replace function public.app_push_expire() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
#variable_conflict use_column
declare
  v_stale timestamptz := now() - pg_catalog.make_interval(
                           hours => public.app_rule_int('notifications.staleHours'));
  v_lock timestamptz := now() - pg_catalog.make_interval(
                          secs => public.app_rule_int('notifications.lockSec'));
  v_attempts int := public.app_rule_int('notifications.attempts');
  v_n int;
  v_m int;
begin
  if public.app_user() is not null then
    raise exception 'app_push_expire: только фоновая очередь API' using errcode = '42501';
  end if;
  update public.notifications n
     set status = 'cancelled', locked_at = null,
         error = case when n.created_at < v_stale then 'stale'
                      when public.app_push_muted(n.user_id, n.code) then 'muted'
                      when not public.app_push_request_staff(n.user_id, n.org_id) then 'no_right'
                      else 'handled' end
   where n.channel = 'push' and n.status = 'queued' and n.code = 'application.new'
     and n.scheduled_for <= now()
     and (n.locked_at is null or n.locked_at < v_lock)
     and (n.created_at < v_stale
          or public.app_push_muted(n.user_id, n.code)
          or not public.app_push_request_staff(n.user_id, n.org_id)
          or not exists (select 1 from public.product_requests r
                          where r.id = (n.payload ->> 'requestId')::uuid and r.org_id = n.org_id
                            and r.status = 'new' and r.cancelled_at is null));
  get diagnostics v_n = row_count;
  update public.notifications n
     set status = 'failed', locked_at = null, error = coalesce(n.error, 'attempts')
   where n.channel = 'push' and n.status = 'queued' and n.attempts >= v_attempts
     and n.plan_day is null
     and (n.locked_at is null or n.locked_at < v_lock);
  get diagnostics v_m = row_count;
  return v_n + v_m;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- ночной пересчёт
-- Как 0062, плюс план напоминаний покупателю на сегодня (после пересчёта
-- просрочки — по свежим статусам). Сбой плана не откатывает пересчёт.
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
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- RLS
-- Магазин напрямую читает только свои SMS (чеки, напоминания — он за них
-- платит); push покупателю и push сотрудникам — нет: «прочитал» и «выключил»
-- покупателя магазину не видны. «Напомнили» — org_auto_reminded_today.
drop policy notifications_business_read on public.notifications;
--> statement-breakpoint
create policy notifications_business_read on public.notifications for select
  using (public.app_surface() = 'business' and org_id = public.app_org() and channel = 'sms');
