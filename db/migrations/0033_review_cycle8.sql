-- =============================================================================
-- Миграция 0033 «review_cycle8»: находки независимых ревью цикла 8 (E1.10).
--  Р8-1. Заменить отметку просрочки — только тому, кто вправе снять текущую:
--        продавец заменял «злостную» владельца на «трудности».
--  Р8-2. Снять отметку можно и на закрытом договоре: «злостная» оставалась у
--        человека, который всё оплатил.
--  Р8-5. В журнал договора — длина причины, а не текст; ночное стирание
--        объяснения стирает и пояснение отказа магазина.
--  Р8-6. Роль фоновых задач (app_system) не читает и не пишет заявления.
--  Р8-8. Сбой стирания не откатывает ночной пересчёт просрочки.
-- =============================================================================

revoke select, insert, update, delete on public.hardship_requests from app_system;
--> statement-breakpoint
create or replace function public.contract_delinquency_set(p_contract uuid, p_key uuid, p_status text, p_reason text)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_mark text;
  v_len int;
begin
  perform public.app_action_guard('contracts.view');
  if p_key is null or p_status is null
     or not (p_status = 'none' or public.app_rule('delinquency.marks') ? p_status) then
    raise exception 'delinquency: вид отметки' using errcode = '22023';
  end if;
  c := public.app_contract_lock(p_contract);
  -- Повтор (второе нажатие, обрыв связи): тот же ответ, без второй записи.
  if exists (select 1 from public.contract_events e
              where e.contract_id = c.id and e.type in ('contract.delinquency_set', 'contract.delinquency_cleared')
                and e.payload ->> 'key' = p_key::text) then
    return pg_catalog.jsonb_build_object('status', c.delinquency_status, 'setAt', c.delinquency_set_at, 'replay', true);
  end if;
  -- Снять — тем, кто может поставить текущую отметку; поставить — по виду.
  v_mark := case when p_status = 'none' then c.delinquency_status else p_status end;
  if v_mark = 'none' then
    raise exception 'delinquency: отметки нет' using errcode = 'RSD04';
  end if;
  perform public.app_action_guard(public.app_rule('delinquency.action') ->> v_mark);
  -- Заменить текущую отметку — тому, кто вправе её снять (ревью цикла 8, Р8-1):
  -- иначе продавец снимал «злостную» владельца, поставив «трудности».
  if p_status <> 'none' and c.delinquency_status <> 'none' then
    perform public.app_action_guard(public.app_rule('delinquency.action') ->> c.delinquency_status);
  end if;
  -- Ставить — только на действующем договоре; снять можно и на закрытом (Р8-2):
  -- иначе «злостная» оставалась у человека, который всё оплатил.
  if c.status <> 'active' and p_status <> 'none' then
    raise exception 'delinquency: договор не действует' using errcode = 'RS412';
  end if;
  if p_status = c.delinquency_status then
    raise exception 'delinquency: такая отметка уже стоит' using errcode = 'RSD04';
  end if;
  v_len := pg_catalog.char_length(coalesce(v_reason, ''));
  if v_len < public.app_rule_int('delinquency.reason.min') or v_len > public.app_rule_int('delinquency.reason.max') then
    raise exception 'delinquency: нужна причина' using errcode = 'RSD01';
  end if;
  if p_status <> 'none' then
    if c.overdue_days < public.app_rule_int('delinquency.minOverdueDays.' || p_status) then
      raise exception 'delinquency: рано' using errcode = 'RSD02';
    end if;
    if public.app_rule('delinquency.blockedByOpenHardship') ? p_status
       and exists (select 1 from public.hardship_requests h where h.contract_id = c.id and h.status = 'open') then
      raise exception 'delinquency: покупатель просит отсрочку' using errcode = 'RSD03';
    end if;
  end if;
  perform pg_catalog.set_config('app.delinquency_fn', 'on', true);
  update public.contracts
     set delinquency_status = p_status,
         delinquency_reason = case when p_status = 'none' then null else v_reason end,
         delinquency_set_at = case when p_status = 'none' then null else now() end,
         updated_at = now()
   where id = c.id;
  perform pg_catalog.set_config('app.delinquency_fn', '', true);
  perform public.app_contract_event(c,
    case when p_status = 'none' then 'contract.delinquency_cleared' else 'contract.delinquency_set' end,
    -- Текст причины — только в договоре (его видит свой магазин); в неизменяемый
    -- журнал — длина: продавец может написать про здоровье или семью (Р8-5).
    pg_catalog.jsonb_build_object('key', p_key, 'status', p_status, 'previous', c.delinquency_status,
                                  'reasonLength', pg_catalog.char_length(v_reason), 'overdueDays', c.overdue_days));
  perform public.app_hardship_audit(c, 'contract.delinquency', c.id, pg_catalog.jsonb_build_object(
    'status', p_status, 'previous', c.delinquency_status));
  select * into c from public.contracts where id = c.id;
  return pg_catalog.jsonb_build_object('status', c.delinquency_status, 'setAt', c.delinquency_set_at, 'replay', false);
end
$$;
--> statement-breakpoint
create or replace function public.app_hardship_erase() returns int
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_n int;
begin
  perform pg_catalog.set_config('app.hardship_fn', 'on', true);
  -- Пояснение отказа — тоже (Р8-5): магазин мог написать подробности.
  update public.hardship_requests set message = null, decision_note = null, message_erased_at = now()
   where status <> 'open' and (message is not null or decision_note is not null)
     and decided_at < now() - pg_catalog.make_interval(days => public.app_rule_int('hardship.messageKeepDays'));
  get diagnostics v_n = row_count;
  perform pg_catalog.set_config('app.hardship_fn', '', true);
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
  insert into public.app_clock (id, recalc_day, recalc_at) values (true, v_today, now())
  on conflict (id) do update set recalc_day = excluded.recalc_day, recalc_at = excluded.recalc_at;
  return v_n;
end
$$;
