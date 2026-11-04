-- =============================================================================
-- Миграция 0024 «review_cycle6» — находки независимого ревью кода цикла 6:
--   1. Повтор того же сторно (ответ потерялся, человек нажал «Повторить») —
--      тот же результат с replay, а не «платёж уже изменился» (п. 1).
--   2. app_business_tz() без пояса в правилах — ошибка, а не тихий NULL, из-за
--      которого «сегодня» и касса молча пустели бы (п. 7). runMigrations сразу
--      после миграций перезаписывает тело константой из BUSINESS_TIME.
--   3. «Сегодня» сервера (current_date — день сервера в США) в функциях базы →
--      app_business_today() (п. 6).
-- =============================================================================

create or replace function public.app_business_tz() returns text
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v text := public.app_rules() #>> '{businessTime,timeZone}';
begin
  if v is null then
    raise exception 'app_business_tz: в app_rules() нет businessTime.timeZone — запустите db:migrate'
      using errcode = 'P0001';
  end if;
  return v;
end
$$;
--> statement-breakpoint

do $$
declare v_def text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.payment_reverse'::regproc);
  if pg_catalog.strpos(v_def, 'if p.status <> ''confirmed'' or p.kind <> ''regular'' then') = 0 then
    raise exception '0024: в payment_reverse не нашлась проверка статуса';
  end if;
  v_def := pg_catalog.replace(v_def, 'if p.status <> ''confirmed'' or p.kind <> ''regular'' then',
    '-- Повтор того же сторно тем же сотрудником (ответ потерялся): тот же результат.
  if p.status = ''reversed'' and p.kind = ''regular'' and p.reversal_code = p_code
     and p.reversed_by is not distinct from public.app_user()
     and p.reversal_reason = coalesce(nullif(btrim(p_text), ''''), p_code) then
    return pg_catalog.jsonb_build_object(''paymentId'', p_payment, ''notificationId'', null,
      ''remainingKop'', (select x.remaining_total from public.contracts x where x.id = c.id), ''replay'', true);
  end if;
  if p.status <> ''confirmed'' or p.kind <> ''regular'' then');
  execute v_def;
end
$$;
--> statement-breakpoint

do $$
declare
  r record;
  v_def text;
begin
  for r in
    select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prosrc ~* '\mcurrent_date\M'
  loop
    v_def := pg_catalog.pg_get_functiondef(r.oid);
    v_def := pg_catalog.regexp_replace(v_def, '\mcurrent_date\M', 'public.app_business_today()', 'gi');
    execute v_def;
  end loop;
end
$$;
