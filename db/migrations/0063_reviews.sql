-- =============================================================================
-- Миграция 0063 «reviews»: отзывы в обе стороны, споры, модерация и «злостная»
-- в общей истории (E2.3, D-118; 05 §4.5 и §5, D-047, D-040, D-049, D-088).
--   * reviews, review_disputes, delinquency_disputes (0000) — пишут и читают
--     только функции ниже: политики прямой записи 0000 сняты, у роли API прав
--     на таблицы нет. Чужой договор, отзыв или спор — как несуществующий (RS404).
--   * Отзыв — только по договору этого магазина и этого человека,
--     подтверждённому клиентом (D-010); один на договор с каждой стороны.
--   * Негатив (1–2 ★ или плохая метка) уходит другим магазинам и в рейтинг
--     через reviews.othersAfterDays от notice_at; «злостная» — от
--     delinquency_set_at; пока спор открыт — не уходит (D-047).
--   * Спор решает админка (reviews.moderate): upheld — остаётся, removed —
--     отзыв скрыт / отметка снята (флаг app.delinquency_fn, журнал договора).
--   * Рейтинг версии 4: app_rating_facts — видимая «злостная», «не вернул долг»
--     и отзывы с весом свежести; app_rating_score считает отзывы тем же
--     порядком, что packages/core (rate). Сводка — плюс отзывы без текста и
--     названий магазинов, «злостная» и «долг погашен».
-- Коды отказов: RSV01 — сейчас нельзя (договор, сторона, отметки нет); RSV02 —
-- срок правки прошёл; RSV03 — телефон, почта или ссылка в тексте; RSV04 —
-- метки; RSV05 — длина причины или ответа; RSV06 — ответ уже есть; RSV07 —
-- спор уже открыт; RSV08 — отзыв скрыт; RSV09 — спор уже решён.
-- =============================================================================

-- ---------------------------------------------------------------- таблицы
alter table public.reviews
  add column notice_at timestamptz,
  add column edited_at timestamptz,
  add column reply_user_id uuid references public.users(id),
  add column hidden_reason text,
  add column hidden_by uuid references public.users(id),
  add column hidden_at timestamptz;
--> statement-breakpoint
create index reviews_person_idx on public.reviews (person_id, direction, created_at);
--> statement-breakpoint
create index reviews_org_idx on public.reviews (org_id, direction, created_at desc);
--> statement-breakpoint
-- Статус «disputed» не нужен: открытый спор — строка review_disputes.
alter table public.reviews drop constraint if exists reviews_status_check;
--> statement-breakpoint
alter table public.reviews add constraint reviews_status_check check (status in ('published', 'hidden'));
--> statement-breakpoint
alter table public.review_disputes
  add column created_at timestamptz not null default now(),
  add column due_at timestamptz not null default now() + interval '14 days',
  add column side text check (side in ('org', 'person'));
--> statement-breakpoint
alter table public.review_disputes drop constraint if exists review_disputes_status_check;
--> statement-breakpoint
-- Как у delinquency_disputes: upheld — остаётся, removed — снят.
alter table public.review_disputes add constraint review_disputes_status_check
  check (status in ('open', 'upheld', 'removed'));
--> statement-breakpoint
alter table public.review_disputes add constraint review_disputes_resolved_check
  check ((status = 'open') = (resolved_at is null));
--> statement-breakpoint
-- Один спор на отзыв (05 §5: оспорить — один раз).
create unique index review_disputes_one on public.review_disputes (review_id);
--> statement-breakpoint
alter table public.delinquency_disputes
  add column store_note text,
  add column store_noted_at timestamptz;
--> statement-breakpoint
create index delinquency_disputes_open_idx on public.delinquency_disputes (due_at) where status = 'open';
--> statement-breakpoint

-- ---------------------------------------------------------------- права
drop policy if exists reviews_business_read on public.reviews;
--> statement-breakpoint
drop policy if exists reviews_business_insert on public.reviews;
--> statement-breakpoint
drop policy if exists reviews_business_update on public.reviews;
--> statement-breakpoint
drop policy if exists reviews_client_read on public.reviews;
--> statement-breakpoint
drop policy if exists reviews_client_write on public.reviews;
--> statement-breakpoint
drop policy if exists reviews_client_update on public.reviews;
--> statement-breakpoint
drop policy if exists review_disputes_read on public.review_disputes;
--> statement-breakpoint
drop policy if exists review_disputes_open on public.review_disputes;
--> statement-breakpoint
drop policy if exists delinquency_disputes_read on public.delinquency_disputes;
--> statement-breakpoint
-- Админка читает через функции; политики чтения админки (0000) остаются как
-- второй рубеж, но прав у app_api нет вовсе.
revoke all on public.reviews from app_api;
--> statement-breakpoint
revoke all on public.review_disputes from app_api;
--> statement-breakpoint
revoke all on public.delinquency_disputes from app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- общие части
-- Негатив (D-047): звёзд не больше reviews.negativeMaxStars или плохая метка стороны.
create or replace function public.app_review_negative(p_direction text, p_stars int, p_tags text[])
returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select p_stars <= public.app_rule_int('reviews.negativeMaxStars')
      or exists (select 1 from pg_catalog.unnest(coalesce(p_tags, '{}')) x
                  where (public.app_rules() -> 'reviews' -> 'tags' -> p_direction -> 'bad') ? x)
$$;
--> statement-breakpoint
revoke all on function public.app_review_negative(text, int, text[]) from public;
--> statement-breakpoint

-- Текст без телефонов, почты и ссылок (05 §5, D-049); шаблоны — reviews.forbidden.
create or replace function public.app_review_text_ok(p_text text) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select p_text is null or not exists (
    select 1 from pg_catalog.jsonb_array_elements_text(public.app_rules() -> 'reviews' -> 'forbidden') p
     where p_text operator(pg_catalog.~*) p)
$$;
--> statement-breakpoint
revoke all on function public.app_review_text_ok(text) from public;
--> statement-breakpoint

-- Проверка формы отзыва: звёзды, метки своей стороны (без повторов, до
-- reviews.tagsMax), текст до reviews.bodyMax без запрещённого.
create or replace function public.app_review_check(p_direction text, p_stars int, p_tags text[], p_body text)
returns void
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v_side jsonb := public.app_rules() -> 'reviews' -> 'tags' -> p_direction;
begin
  if p_stars is null or p_stars < public.app_rule_int('reviews.stars.min')
     or p_stars > public.app_rule_int('reviews.stars.max') then
    raise exception 'reviews: звёзды' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(coalesce(p_tags, '{}')) > public.app_rule_int('reviews.tagsMax')
     or (select count(distinct x) from pg_catalog.unnest(coalesce(p_tags, '{}')) x)
          <> pg_catalog.cardinality(coalesce(p_tags, '{}'))
     or exists (select 1 from pg_catalog.unnest(coalesce(p_tags, '{}')) x
                 where not ((v_side -> 'good') ? x or (v_side -> 'bad') ? x)) then
    raise exception 'reviews: метки' using errcode = 'RSV04';
  end if;
  if pg_catalog.char_length(coalesce(p_body, '')) > public.app_rule_int('reviews.bodyMax') then
    raise exception 'reviews: длина текста' using errcode = 'RSV05';
  end if;
  if not public.app_review_text_ok(p_body) then
    raise exception 'reviews: телефон, почта или ссылка' using errcode = 'RSV03';
  end if;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_check(text, int, text[], text) from public;
--> statement-breakpoint

-- Причина спора, ответ, обоснование, решение: длина от min до max.
create or replace function public.app_review_reason(p_text text, p_min int) returns text
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v text := nullif(pg_catalog.btrim(coalesce(p_text, '')), '');
begin
  if pg_catalog.char_length(coalesce(v, '')) < p_min
     or pg_catalog.char_length(coalesce(v, '')) > greatest(public.app_rule_int('reviews.reason.max'),
                                                           public.app_rule_int('reviews.bodyMax')) then
    raise exception 'reviews: длина' using errcode = 'RSV05';
  end if;
  return v;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_reason(text, int) from public;
--> statement-breakpoint

-- Отзыв магазина о человеке, который видят другие магазины и рейтинг (D-047):
-- опубликован, договор подтверждён клиентом, за history.windowMonths, магазин
-- не заблокирован, нет открытого спора; негатив — через reviews.othersAfterDays.
create or replace function public.app_reviews_visible(p_person uuid) returns setof public.reviews
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select r.* from public.reviews r
    join public.contracts c on c.id = r.contract_id
    join public.orgs o on o.id = r.org_id
   where r.person_id = p_person and r.direction = 'org_to_person' and r.status = 'published'
     and c.confirmed_by_client and o.status <> 'blocked'
     and r.created_at >= pg_catalog.now() - pg_catalog.make_interval(months => public.app_rule_int('history.windowMonths'))
     and (r.notice_at is null
          or r.notice_at <= pg_catalog.now() - pg_catalog.make_interval(days => public.app_rule_int('reviews.othersAfterDays')))
     and not exists (select 1 from public.review_disputes d where d.review_id = r.id and d.status = 'open')
$$;
--> statement-breakpoint
revoke all on function public.app_reviews_visible(uuid) from public;
--> statement-breakpoint

-- «Злостная», которую видят другие магазины и рейтинг (D-047): договор
-- подтверждён клиентом, отметка старше reviews.othersAfterDays и моложе
-- history.windowMonths, открытого спора нет.
create or replace function public.app_malicious_visible(p_person uuid)
returns table (contract_id uuid, status text)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id, c.status from public.contracts c
   where c.person_id = p_person and c.confirmed_by_client
     and c.delinquency_status = 'procrastinator'
     and c.status in ('active', 'completed', 'written_off')
     and c.delinquency_set_at <= pg_catalog.now() - pg_catalog.make_interval(days => public.app_rule_int('reviews.othersAfterDays'))
     and c.delinquency_set_at >= pg_catalog.now() - pg_catalog.make_interval(months => public.app_rule_int('history.windowMonths'))
     and not exists (select 1 from public.delinquency_disputes d where d.contract_id = c.id and d.status = 'open')
$$;
--> statement-breakpoint
revoke all on function public.app_malicious_visible(uuid) from public;
--> statement-breakpoint

-- Отзыв в JSON. p_author — смотрит автор (срок правки); имя другой стороны и
-- название магазина добавляет вызывающая функция.
create or replace function public.app_review_json(r public.reviews, p_author boolean) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id,
    'contractId', r.contract_id,
    'direction', r.direction,
    'stars', r.stars,
    'tags', pg_catalog.to_jsonb(r.tags),
    'body', r.body,
    'createdAt', r.created_at,
    'editableUntil', case when p_author and r.status = 'published'
                            and r.created_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.editDays')) > pg_catalog.now()
                            and not exists (select 1 from public.review_disputes d where d.review_id = r.id)
                          then r.created_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.editDays')) end,
    'othersFrom', case when r.direction = 'org_to_person' and r.notice_at is not null
                       then r.notice_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.othersAfterDays')) end,
    'hidden', r.status = 'hidden',
    'reply', case when r.reply_body is null then null
                  else pg_catalog.jsonb_build_object('body', r.reply_body, 'at', r.reply_at) end,
    'dispute', (select pg_catalog.jsonb_build_object('id', d.id, 'status', d.status, 'side', d.side,
                                                     'createdAt', d.created_at, 'dueAt', d.due_at)
                  from public.review_disputes d where d.review_id = r.id),
    -- «Долг погашен» (D-047): негатив о человеке по договору, который оплачен.
    'debtPaid', r.direction = 'org_to_person'
                and public.app_review_negative(r.direction, r.stars, r.tags)
                and exists (select 1 from public.contracts c where c.id = r.contract_id and c.status = 'completed'))
$$;
--> statement-breakpoint
revoke all on function public.app_review_json(public.reviews, boolean) from public;
--> statement-breakpoint

-- «Имя Ф.» — у магазина и в админке; полного имени и фото нет (D-049).
create or replace function public.app_review_person_name(p_person uuid) returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select p.first_name || ' ' || pg_catalog.left(p.last_name, 1) || '.' from public.persons p where p.id = p_person
$$;
--> statement-breakpoint
revoke all on function public.app_review_person_name(uuid) from public;
--> statement-breakpoint

-- Пересчёт рейтинга после отзыва, спора или решения. Сбой рейтинга не роняет
-- действие — предупреждение в журнал PostgreSQL (как триггер 0062).
create or replace function public.app_review_rerate(p_person uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public.app_rating_recompute(p_person, 'event');
exception when others then
  raise warning 'app_review_rerate: человек %: %', p_person, sqlerrm;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_rerate(uuid) from public;
--> statement-breakpoint

-- Сохранить отзыв стороны: новый — вставка, свой — правка в срок reviews.editDays
-- (не скрытый и без спора). notice_at — когда отзыв стал негативным (D-047).
create or replace function public.app_review_store(
  c public.contracts, p_direction text, p_stars int, p_tags text[], p_body text, p_ip inet)
returns public.reviews
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.reviews;
  v_body text := nullif(pg_catalog.btrim(coalesce(p_body, '')), '');
  v_tags text[] := coalesce(p_tags, '{}');
  v_neg boolean;
begin
  perform public.app_review_check(p_direction, p_stars, v_tags, v_body);
  v_neg := public.app_review_negative(p_direction, p_stars, v_tags);
  select * into r from public.reviews x where x.contract_id = c.id and x.direction = p_direction for update;
  if r.id is null then
    insert into public.reviews (contract_id, direction, org_id, person_id, author_user_id, stars, tags, body, notice_at)
    values (c.id, p_direction, c.org_id, c.person_id, public.app_user(), p_stars, v_tags, v_body,
            case when v_neg then pg_catalog.now() end)
    returning * into r;
    insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
    values (public.app_user(), case when p_direction = 'org_to_person' then c.org_id end,
            'review.create', 'review', r.id, p_ip,
            pg_catalog.jsonb_build_object('contractId', c.id, 'stars', p_stars, 'direction', p_direction));
    return r;
  end if;
  if r.status = 'hidden' then
    raise exception 'reviews: скрыт модератором' using errcode = 'RSV08';
  end if;
  if exists (select 1 from public.review_disputes d where d.review_id = r.id) then
    raise exception 'reviews: по отзыву спор' using errcode = 'RSV07';
  end if;
  if r.created_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.editDays')) <= pg_catalog.now() then
    raise exception 'reviews: срок правки прошёл' using errcode = 'RSV02';
  end if;
  update public.reviews x
     set stars = p_stars, tags = v_tags, body = v_body, edited_at = pg_catalog.now(), updated_at = pg_catalog.now(),
         -- Стал негативным — 7 дней заново; остался — прежний срок; перестал — без срока.
         notice_at = case when not v_neg then null
                          when public.app_review_negative(r.direction, r.stars, r.tags) then r.notice_at
                          else pg_catalog.now() end
   where x.id = r.id
  returning * into r;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), case when p_direction = 'org_to_person' then c.org_id end,
          'review.edit', 'review', r.id, p_ip,
          pg_catalog.jsonb_build_object('contractId', c.id, 'stars', p_stars, 'direction', p_direction));
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_store(public.contracts, text, int, text[], text, inet) from public;
--> statement-breakpoint

-- Ответ другой стороны — один раз (05 §5).
create or replace function public.app_review_answer(r public.reviews, p_body text, p_org uuid, p_ip inet)
returns public.reviews
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_body text := public.app_review_reason(p_body, public.app_rule_int('reviews.replyMin'));
begin
  if r.status = 'hidden' then
    raise exception 'reviews: скрыт модератором' using errcode = 'RSV08';
  end if;
  if r.reply_body is not null then
    raise exception 'reviews: ответ уже есть' using errcode = 'RSV06';
  end if;
  if not public.app_review_text_ok(v_body) then
    raise exception 'reviews: телефон, почта или ссылка' using errcode = 'RSV03';
  end if;
  update public.reviews x
     set reply_body = v_body, reply_at = pg_catalog.now(), reply_user_id = public.app_user(), updated_at = pg_catalog.now()
   where x.id = r.id
  returning * into r;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), p_org, 'review.reply', 'review', r.id, p_ip, '{}'::jsonb);
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_answer(public.reviews, text, uuid, inet) from public;
--> statement-breakpoint

-- Спор другой стороны — один на отзыв, решение за reviews.disputeDays.
create or replace function public.app_review_open_dispute(r public.reviews, p_side text, p_reason text, p_org uuid, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := public.app_review_reason(p_reason, public.app_rule_int('reviews.reason.min'));
  d public.review_disputes;
begin
  if r.status = 'hidden' then
    raise exception 'reviews: скрыт модератором' using errcode = 'RSV08';
  end if;
  if exists (select 1 from public.review_disputes x where x.review_id = r.id) then
    raise exception 'reviews: спор уже есть' using errcode = 'RSV07';
  end if;
  insert into public.review_disputes (review_id, opened_by_user_id, reason, side, due_at)
  values (r.id, public.app_user(), v_reason, p_side,
          pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('reviews.disputeDays')))
  returning * into d;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), p_org, 'review.dispute', 'review', r.id, p_ip,
          pg_catalog.jsonb_build_object('disputeId', d.id, 'side', p_side));
  if r.direction = 'org_to_person' then
    perform public.app_review_rerate(r.person_id);
  end if;
  return pg_catalog.jsonb_build_object('id', d.id, 'status', d.status, 'dueAt', d.due_at);
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_open_dispute(public.reviews, text, text, uuid, inet) from public;
--> statement-breakpoint

-- ---------------------------------------------------------------- магазин
-- Можно ли магазину писать о человеке по договору (05 §5).
create or replace function public.app_review_org_can(c public.contracts) returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select c.confirmed_by_client
     and ((public.app_rules() -> 'reviews' -> 'orgContractStatuses') ? c.status
          or (c.status = 'active' and c.overdue_days >= public.app_rule_int('reviews.orgAfterOverdueDays')))
$$;
--> statement-breakpoint
revoke all on function public.app_review_org_can(public.contracts) from public;
--> statement-breakpoint

-- Отзывы магазина о своём клиенте — по каждому договору этого магазина.
create or replace function public.org_reviews_of(p_person uuid) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_org uuid;
begin
  perform public.app_action_guard('reviews.view');
  v_org := public.app_org();
  if p_person is null or not exists (select 1 from public.org_clients oc
                                      where oc.org_id = v_org and oc.person_id = p_person) then
    raise exception 'reviews: клиента нет' using errcode = 'RS404';
  end if;
  return pg_catalog.jsonb_build_object('contracts', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'contractId', c.id, 'number', c.number, 'status', c.status,
             'confirmed', c.confirmed_by_client,
             'canWrite', public.app_review_org_can(c)
                         and (r.id is null or (r.status = 'published'
                              and r.created_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.editDays')) > pg_catalog.now()
                              and not exists (select 1 from public.review_disputes d where d.review_id = r.id))),
             'review', case when r.id is null then null else public.app_review_json(r, true) end)
           order by c.created_at desc)
      from public.contracts c
      left join public.reviews r on r.contract_id = c.id and r.direction = 'org_to_person'
     where c.org_id = v_org and c.person_id = p_person
       and c.status in ('active', 'completed', 'written_off', 'returned')), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.org_reviews_of(uuid) from public;
--> statement-breakpoint
grant execute on function public.org_reviews_of(uuid) to app_api;
--> statement-breakpoint

create or replace function public.org_review_save(p_contract uuid, p_stars int, p_tags text[], p_body text, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.contracts;
  r public.reviews;
begin
  perform public.app_action_guard('reviews.write');
  c := public.app_contract_lock(p_contract);
  if not public.app_review_org_can(c) then
    raise exception 'reviews: по этому договору сейчас нельзя' using errcode = 'RSV01';
  end if;
  r := public.app_review_store(c, 'org_to_person', p_stars, p_tags, p_body, p_ip);
  perform public.app_review_rerate(c.person_id);
  return public.app_review_json(r, true);
end
$$;
--> statement-breakpoint
revoke all on function public.org_review_save(uuid, int, text[], text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_review_save(uuid, int, text[], text, inet) to app_api;
--> statement-breakpoint

-- Отзывы покупателей о магазине и открытые споры по его отметкам «злостная».
create or replace function public.org_reviews_about() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_org uuid;
begin
  perform public.app_action_guard('reviews.view');
  v_org := public.app_org();
  return pg_catalog.jsonb_build_object(
    'count', (select count(*) from public.reviews r
               where r.org_id = v_org and r.direction = 'person_to_org' and r.status = 'published'),
    'average', (select pg_catalog.round(avg(r.stars)::numeric, 1) from public.reviews r
                 where r.org_id = v_org and r.direction = 'person_to_org' and r.status = 'published'),
    'reviews', coalesce((
      select pg_catalog.jsonb_agg(public.app_review_json(r, false) || pg_catalog.jsonb_build_object(
               'author', public.app_review_person_name(r.person_id), 'number', c.number)
             order by r.created_at desc)
        from (select * from public.reviews x
               where x.org_id = v_org and x.direction = 'person_to_org'
               order by x.created_at desc limit 200) r
        join public.contracts c on c.id = r.contract_id), '[]'::jsonb),
    'disputes', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', d.id, 'contractId', c.id, 'number', c.number,
               'client', public.app_review_person_name(c.person_id),
               'reason', d.reason, 'createdAt', d.created_at, 'dueAt', d.due_at,
               'storeNote', d.store_note)
             order by d.due_at)
        from public.delinquency_disputes d join public.contracts c on c.id = d.contract_id
       where c.org_id = v_org and d.status = 'open'), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.org_reviews_about() from public;
--> statement-breakpoint
grant execute on function public.org_reviews_about() to app_api;
--> statement-breakpoint

-- Отзыв покупателя о своём магазине — чужой, свой (магазина) или несуществующий одинаково RS404.
create or replace function public.app_review_of_org(p_review uuid) returns public.reviews
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare r public.reviews;
begin
  select * into r from public.reviews x
   where x.id = p_review and x.org_id = public.app_org() and x.direction = 'person_to_org' for update;
  if r.id is null then
    raise exception 'reviews: отзыва нет' using errcode = 'RS404';
  end if;
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_of_org(uuid) from public;
--> statement-breakpoint

create or replace function public.org_review_reply(p_review uuid, p_body text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare r public.reviews;
begin
  perform public.app_action_guard('reviews.write');
  r := public.app_review_of_org(p_review);
  r := public.app_review_answer(r, p_body, public.app_org(), p_ip);
  return public.app_review_json(r, false)
         || pg_catalog.jsonb_build_object('author', public.app_review_person_name(r.person_id),
                                          'number', (select c.number from public.contracts c where c.id = r.contract_id));
end
$$;
--> statement-breakpoint
revoke all on function public.org_review_reply(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_review_reply(uuid, text, inet) to app_api;
--> statement-breakpoint

create or replace function public.org_review_dispute(p_review uuid, p_reason text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare r public.reviews;
begin
  perform public.app_action_guard('reviews.dispute');
  r := public.app_review_of_org(p_review);
  return public.app_review_open_dispute(r, 'org', p_reason, public.app_org(), p_ip);
end
$$;
--> statement-breakpoint
revoke all on function public.org_review_dispute(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_review_dispute(uuid, text, inet) to app_api;
--> statement-breakpoint

-- Обоснование магазина в споре по «злостной» (D-047: доказывает магазин).
-- Можно дополнить, пока спор открыт; видит админка.
create or replace function public.org_delinquency_note(p_dispute uuid, p_note text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.delinquency_disputes;
  v_note text := public.app_review_reason(p_note, public.app_rule_int('reviews.reason.min'));
begin
  perform public.app_action_guard('reviews.dispute');
  select x.* into d from public.delinquency_disputes x join public.contracts c on c.id = x.contract_id
   where x.id = p_dispute and c.org_id = public.app_org() and x.status = 'open'
     for update of x;
  if d.id is null then
    raise exception 'reviews: спора нет' using errcode = 'RS404';
  end if;
  update public.delinquency_disputes x set store_note = v_note, store_noted_at = pg_catalog.now()
   where x.id = d.id;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), public.app_org(), 'delinquency.dispute_note', 'contract', d.contract_id, p_ip,
          pg_catalog.jsonb_build_object('disputeId', d.id));
  return pg_catalog.jsonb_build_object('id', d.id, 'storeNote', v_note);
end
$$;
--> statement-breakpoint
revoke all on function public.org_delinquency_note(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.org_delinquency_note(uuid, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- покупатель
-- Отзывы обо мне (с названием магазина), мои отзывы по моим договорам,
-- отметки «злостная» со спором; fresh — свежий негатив и отметки без спора,
-- которые ещё не ушли другим (плашка на «Главной», D-047).
create or replace function public.client_reviews() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  v_after interval := pg_catalog.make_interval(days => public.app_rule_int('reviews.othersAfterDays'));
  v_about jsonb;
  v_marks jsonb;
begin
  select coalesce(pg_catalog.jsonb_agg(public.app_review_json(r, false)
                    || pg_catalog.jsonb_build_object('store', o.name) order by r.created_at desc), '[]'::jsonb)
    into v_about
    from public.reviews r join public.orgs o on o.id = r.org_id
   where r.person_id = v_person and r.direction = 'org_to_person';
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'contractId', c.id, 'store', o.name, 'setAt', c.delinquency_set_at,
           'othersFrom', c.delinquency_set_at + v_after,
           'contractStatus', c.status,
           'canDispute', d.id is null,
           'dispute', case when d.id is null then null else pg_catalog.jsonb_build_object(
                        'id', d.id, 'status', d.status, 'createdAt', d.created_at, 'dueAt', d.due_at) end)
           order by c.delinquency_set_at desc), '[]'::jsonb)
    into v_marks
    from public.contracts c join public.orgs o on o.id = c.org_id
    left join lateral (select x.* from public.delinquency_disputes x
                        where x.contract_id = c.id and x.created_at >= c.delinquency_set_at
                        order by x.created_at desc limit 1) d on true
   where c.person_id = v_person and c.delinquency_status = 'procrastinator'
     and c.status in ('active', 'completed', 'written_off');
  return pg_catalog.jsonb_build_object(
    'aboutMe', v_about,
    'marks', v_marks,
    'mine', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'contractId', c.id, 'store', o.name, 'status', c.status,
               'canWrite', r.id is null or (r.status = 'published'
                            and r.created_at + pg_catalog.make_interval(days => public.app_rule_int('reviews.editDays')) > pg_catalog.now()
                            and not exists (select 1 from public.review_disputes d where d.review_id = r.id)),
               'review', case when r.id is null then null else public.app_review_json(r, true) end)
             order by c.created_at desc)
        from public.contracts c join public.orgs o on o.id = c.org_id
        left join public.reviews r on r.contract_id = c.id and r.direction = 'person_to_org'
       where c.person_id = v_person and c.confirmed_by_client
         and (public.app_rules() -> 'reviews' -> 'personContractStatuses') ? c.status), '[]'::jsonb),
    'fresh', (select count(*) from public.reviews r
               where r.person_id = v_person and r.direction = 'org_to_person' and r.status = 'published'
                 and r.notice_at > pg_catalog.now() - v_after
                 and not exists (select 1 from public.review_disputes d where d.review_id = r.id))
             + (select count(*) from pg_catalog.jsonb_array_elements(v_marks) m
                 where (m ->> 'canDispute')::boolean and m ->> 'contractStatus' <> 'completed'
                   and (m ->> 'othersFrom')::timestamptz > pg_catalog.now()));
end
$$;
--> statement-breakpoint
revoke all on function public.client_reviews() from public;
--> statement-breakpoint
grant execute on function public.client_reviews() to app_api;
--> statement-breakpoint

create or replace function public.client_review_save(p_contract uuid, p_stars int, p_tags text[], p_body text, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  c public.contracts;
  r public.reviews;
begin
  select * into c from public.contracts x where x.id = p_contract and x.person_id = v_person for update;
  if c.id is null then
    raise exception 'reviews: договора нет' using errcode = 'RS404';
  end if;
  if not c.confirmed_by_client
     or not (public.app_rules() -> 'reviews' -> 'personContractStatuses') ? c.status then
    raise exception 'reviews: по этому договору сейчас нельзя' using errcode = 'RSV01';
  end if;
  r := public.app_review_store(c, 'person_to_org', p_stars, p_tags, p_body, p_ip);
  return public.app_review_json(r, true);
end
$$;
--> statement-breakpoint
revoke all on function public.client_review_save(uuid, int, text[], text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_review_save(uuid, int, text[], text, inet) to app_api;
--> statement-breakpoint

-- Отзыв магазина обо мне — чужой и мой собственный одинаково RS404.
create or replace function public.app_review_of_person(p_review uuid) returns public.reviews
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare r public.reviews;
begin
  select * into r from public.reviews x
   where x.id = p_review and x.person_id = public.app_history_buyer() and x.direction = 'org_to_person'
     for update;
  if r.id is null then
    raise exception 'reviews: отзыва нет' using errcode = 'RS404';
  end if;
  return r;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_of_person(uuid) from public;
--> statement-breakpoint

create or replace function public.client_review_reply(p_review uuid, p_body text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare r public.reviews := public.app_review_of_person(p_review);
begin
  r := public.app_review_answer(r, p_body, null, p_ip);
  return public.app_review_json(r, false)
         || pg_catalog.jsonb_build_object('store', (select o.name from public.orgs o where o.id = r.org_id));
end
$$;
--> statement-breakpoint
revoke all on function public.client_review_reply(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_review_reply(uuid, text, inet) to app_api;
--> statement-breakpoint

create or replace function public.client_review_dispute(p_review uuid, p_reason text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public.app_review_open_dispute(public.app_review_of_person(p_review), 'person', p_reason, null, p_ip);
end
$$;
--> statement-breakpoint
revoke all on function public.client_review_dispute(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_review_dispute(uuid, text, inet) to app_api;
--> statement-breakpoint

-- «Оспорить» отметку «злостная» (D-047): свой договор, один спор на отметку.
create or replace function public.client_delinquency_dispute(p_contract uuid, p_reason text, p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_person uuid := public.app_history_buyer();
  c public.contracts;
  d public.delinquency_disputes;
  v_reason text;
begin
  select * into c from public.contracts x where x.id = p_contract and x.person_id = v_person for update;
  if c.id is null then
    raise exception 'reviews: договора нет' using errcode = 'RS404';
  end if;
  if c.delinquency_status is distinct from 'procrastinator' then
    raise exception 'reviews: отметки нет' using errcode = 'RSV01';
  end if;
  v_reason := public.app_review_reason(p_reason, public.app_rule_int('reviews.reason.min'));
  if exists (select 1 from public.delinquency_disputes x
              where x.contract_id = c.id and x.created_at >= c.delinquency_set_at) then
    raise exception 'reviews: спор уже есть' using errcode = 'RSV07';
  end if;
  insert into public.delinquency_disputes (contract_id, opened_by_user_id, reason, due_at)
  values (c.id, public.app_user(), v_reason,
          pg_catalog.now() + pg_catalog.make_interval(days => public.app_rule_int('reviews.disputeDays')))
  returning * into d;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (public.app_user(), null, 'delinquency.dispute', 'contract', c.id, p_ip,
          pg_catalog.jsonb_build_object('disputeId', d.id));
  perform public.app_review_rerate(c.person_id);
  return pg_catalog.jsonb_build_object('id', d.id, 'status', d.status, 'dueAt', d.due_at);
end
$$;
--> statement-breakpoint
revoke all on function public.client_delinquency_dispute(uuid, text, inet) from public;
--> statement-breakpoint
grant execute on function public.client_delinquency_dispute(uuid, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- админка
-- Админ с правом решать (reviews.moderate) — после второго шага (app_admin_guard).
create or replace function public.app_review_moderator() returns uuid
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_user uuid := public.app_admin_guard();
begin
  if not exists (select 1 from public.users u where u.id = v_user
                    and public.app_platform_role_can(u.platform_role, 'reviews.moderate')) then
    raise exception 'admin: решает модератор' using errcode = '42501';
  end if;
  return v_user;
end
$$;
--> statement-breakpoint
revoke all on function public.app_review_moderator() from public;
--> statement-breakpoint

-- Очередь: открытые споры (отзыв и «злостная») с фактами договора и новые
-- отзывы с текстом за reviews.adminRecentDays. Просмотр — в аудит.
create or replace function public.admin_reviews(p_ip inet) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_user uuid := public.app_admin_guard();
begin
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, 'admin.reviews_view', 'review', null, p_ip, '{}'::jsonb);
  return pg_catalog.jsonb_build_object(
    'disputes', coalesce((
      select pg_catalog.jsonb_agg(x.j order by x.due) from (
        select d.due_at as due, pg_catalog.jsonb_build_object(
                 'id', d.id, 'kind', 'review', 'side', d.side, 'reason', d.reason,
                 'createdAt', d.created_at, 'dueAt', d.due_at,
                 'store', o.name, 'orgId', o.id, 'personId', r.person_id,
                 'client', public.app_review_person_name(r.person_id),
                 'number', c.number, 'contractStatus', c.status,
                 'paidKop', c.paid_total, 'totalKop', c.installments_total, 'overdueDays', c.overdue_days,
                 'review', public.app_review_json(r, false), 'storeNote', null, 'mark', null) as j
          from public.review_disputes d join public.reviews r on r.id = d.review_id
          join public.contracts c on c.id = r.contract_id join public.orgs o on o.id = r.org_id
         where d.status = 'open'
        union all
        select d.due_at, pg_catalog.jsonb_build_object(
                 'id', d.id, 'kind', 'mark', 'side', 'person', 'reason', d.reason,
                 'createdAt', d.created_at, 'dueAt', d.due_at,
                 'store', o.name, 'orgId', o.id, 'personId', c.person_id,
                 'client', public.app_review_person_name(c.person_id),
                 'number', c.number, 'contractStatus', c.status,
                 'paidKop', c.paid_total, 'totalKop', c.installments_total, 'overdueDays', c.overdue_days,
                 'review', null, 'storeNote', d.store_note,
                 'mark', pg_catalog.jsonb_build_object('reason', c.delinquency_reason, 'setAt', c.delinquency_set_at))
          from public.delinquency_disputes d join public.contracts c on c.id = d.contract_id
          join public.orgs o on o.id = c.org_id
         where d.status = 'open') x), '[]'::jsonb),
    'recent', coalesce((
      select pg_catalog.jsonb_agg(public.app_review_json(r, false) || pg_catalog.jsonb_build_object(
               'store', o.name, 'orgId', o.id, 'personId', r.person_id,
               'client', public.app_review_person_name(r.person_id), 'hiddenReason', r.hidden_reason)
             order by r.created_at desc)
        from (select * from public.reviews x
               where (x.body is not null or x.reply_body is not null)
                 and x.created_at >= pg_catalog.now() - pg_catalog.make_interval(days => public.app_rule_int('reviews.adminRecentDays'))
               order by x.created_at desc limit 100) r
        join public.orgs o on o.id = r.org_id), '[]'::jsonb));
end
$$;
--> statement-breakpoint
revoke all on function public.admin_reviews(inet) from public;
--> statement-breakpoint
grant execute on function public.admin_reviews(inet) to app_api;
--> statement-breakpoint

create or replace function public.app_review_hide_row(r public.reviews, p_user uuid, p_reason text) returns void
language sql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
  update public.reviews x
     set status = 'hidden', hidden_reason = p_reason, hidden_by = p_user, hidden_at = pg_catalog.now(),
         updated_at = pg_catalog.now()
   where x.id = r.id
$$;
--> statement-breakpoint
revoke all on function public.app_review_hide_row(public.reviews, uuid, text) from public;
--> statement-breakpoint

create or replace function public.admin_review_decide(p_dispute uuid, p_decision text, p_note text, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_review_moderator();
  d public.review_disputes;
  r public.reviews;
  v_note text := public.app_review_reason(p_note, public.app_rule_int('reviews.reason.min'));
begin
  if p_decision is null or p_decision not in ('upheld', 'removed') then
    raise exception 'reviews: решение' using errcode = '22023';
  end if;
  select * into d from public.review_disputes x where x.id = p_dispute for update;
  if d.id is null then
    raise exception 'reviews: спора нет' using errcode = 'RS404';
  end if;
  if d.status <> 'open' then
    raise exception 'reviews: спор уже решён' using errcode = 'RSV09';
  end if;
  update public.review_disputes x
     set status = p_decision, resolved_by = v_user, resolved_at = pg_catalog.now(), resolution_note = v_note
   where x.id = d.id;
  select * into r from public.reviews x where x.id = d.review_id for update;
  if p_decision = 'removed' then
    perform public.app_review_hide_row(r, v_user, 'dispute');
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, 'review.decide', 'review', r.id, p_ip,
          pg_catalog.jsonb_build_object('disputeId', d.id, 'decision', p_decision));
  if r.direction = 'org_to_person' then
    perform public.app_review_rerate(r.person_id);
  end if;
  return pg_catalog.jsonb_build_object('id', d.id, 'status', p_decision);
end
$$;
--> statement-breakpoint
revoke all on function public.admin_review_decide(uuid, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.admin_review_decide(uuid, text, text, inet) to app_api;
--> statement-breakpoint

-- Скрыть (с причиной) или вернуть отзыв — пост-модерация (D-118).
create or replace function public.admin_review_hide(p_review uuid, p_hidden boolean, p_reason text, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_review_moderator();
  r public.reviews;
  v_reason text := public.app_review_reason(p_reason, public.app_rule_int('reviews.reason.min'));
begin
  if p_hidden is null then
    raise exception 'reviews: решение' using errcode = '22023';
  end if;
  select * into r from public.reviews x where x.id = p_review for update;
  if r.id is null then
    raise exception 'reviews: отзыва нет' using errcode = 'RS404';
  end if;
  if p_hidden then
    perform public.app_review_hide_row(r, v_user, v_reason);
  else
    update public.reviews x
       set status = 'published', hidden_reason = null, hidden_by = null, hidden_at = null, updated_at = pg_catalog.now()
     where x.id = r.id;
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, case when p_hidden then 'review.hide' else 'review.unhide' end, 'review', r.id, p_ip,
          '{}'::jsonb);
  if r.direction = 'org_to_person' then
    perform public.app_review_rerate(r.person_id);
  end if;
  return pg_catalog.jsonb_build_object('id', r.id, 'hidden', p_hidden);
end
$$;
--> statement-breakpoint
revoke all on function public.admin_review_hide(uuid, boolean, text, inet) from public;
--> statement-breakpoint
grant execute on function public.admin_review_hide(uuid, boolean, text, inet) to app_api;
--> statement-breakpoint

-- Спор по «злостной»: «Оставить» — отметка остаётся; «Снять» — отметка снята
-- тем же флагом, что contract_delinquency_set (страж 0031), в журнал договора.
create or replace function public.admin_delinquency_decide(p_dispute uuid, p_decision text, p_note text, p_ip inet)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := public.app_review_moderator();
  d public.delinquency_disputes;
  c public.contracts;
  v_note text := public.app_review_reason(p_note, public.app_rule_int('reviews.reason.min'));
begin
  if p_decision is null or p_decision not in ('upheld', 'removed') then
    raise exception 'reviews: решение' using errcode = '22023';
  end if;
  select * into d from public.delinquency_disputes x where x.id = p_dispute for update;
  if d.id is null then
    raise exception 'reviews: спора нет' using errcode = 'RS404';
  end if;
  if d.status <> 'open' then
    raise exception 'reviews: спор уже решён' using errcode = 'RSV09';
  end if;
  select * into c from public.contracts x where x.id = d.contract_id for update;
  update public.delinquency_disputes x
     set status = p_decision, resolved_by = v_user, resolved_at = pg_catalog.now(), resolution_note = v_note
   where x.id = d.id;
  if p_decision = 'removed' and c.delinquency_status = 'procrastinator' then
    perform pg_catalog.set_config('app.delinquency_fn', 'on', true);
    update public.contracts
       set delinquency_status = 'none', delinquency_reason = null, delinquency_set_at = null, updated_at = pg_catalog.now()
     where id = c.id;
    perform pg_catalog.set_config('app.delinquency_fn', '', true);
    perform public.app_contract_event(c, 'contract.delinquency_cleared',
      pg_catalog.jsonb_build_object('by', 'dispute', 'disputeId', d.id, 'from', 'procrastinator'));
  end if;
  insert into public.audit_log (actor_user_id, actor_org_id, action, entity, entity_id, ip, meta)
  values (v_user, null, 'delinquency.decide', 'contract', c.id, p_ip,
          pg_catalog.jsonb_build_object('disputeId', d.id, 'decision', p_decision));
  perform public.app_review_rerate(c.person_id);
  return pg_catalog.jsonb_build_object('id', d.id, 'status', p_decision);
end
$$;
--> statement-breakpoint
revoke all on function public.admin_delinquency_decide(uuid, text, text, inet) from public;
--> statement-breakpoint
grant execute on function public.admin_delinquency_decide(uuid, text, text, inet) to app_api;
--> statement-breakpoint

-- ---------------------------------------------------------------- рейтинг версии 4
-- Счёт (05 §4.2) — как 0062, плюс отзывы магазинов тем же порядком, что
-- packages/core rating/score.ts (rate).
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
  v_rn int := 0;
  v_rw double precision := 0;
  v_rs double precision := 0;
  v_avg double precision;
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

  -- Отзывы магазинов (E2.3): средняя оценка по весу (доверие × свежесть) —
  -- суммы слева направо, как reduce в ядре.
  for m in select x.e from pg_catalog.jsonb_array_elements(coalesce(p -> 'reviews', '[]'::jsonb))
                  with ordinality as x(e, n) order by x.n loop
    v_rn := v_rn + 1;
    v_rw := v_rw + (m ->> 'weight')::double precision;
    v_rs := v_rs + (m ->> 'stars')::int::double precision * (m ->> 'weight')::double precision;
  end loop;
  if v_rw > 0 then
    v_avg := v_rs / v_rw;
    s := s + (v_avg - 3.5) * 6 * least(1::double precision, v_rn::double precision / 3);
    v_reasons := v_reasons || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('code', 'reviews', 'avg', v_avg, 'count', v_rn));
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
    -- «Злостная», видимая другим (7 дней, без открытого спора, D-047), на
    -- действующем или списанном договоре; оплаченный — «долг погашен», в
    -- рейтинг не входит (05 §4.1 п. 3). «Не вернул долг» — списанный при
    -- «злостной» (D-040).
    'procrastinator', (select count(*) from public.app_malicious_visible(p_person) mv
                        where mv.status in ('active', 'written_off')),
    'badDebts', (select count(*) from public.app_malicious_visible(p_person) mv
                  where mv.status = 'written_off'),
    -- Отзывы магазинов, видимые другим; вес — свежесть: 0,5 ^ (возраст / reviews.halfLifeMonths).
    'reviews', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                  'stars', rv.stars,
                                  'weight', pg_catalog.power(0.5::double precision,
                                    extract(epoch from pg_catalog.now() - rv.created_at)::double precision
                                    / (public.app_rule_int('reviews.halfLifeMonths')::double precision * 30.4375 * 86400)))
                                  order by rv.created_at, rv.id)
                           from public.app_reviews_visible(p_person) rv), '[]'::jsonb))
$$;
--> statement-breakpoint
revoke all on function public.app_rating_facts(uuid) from public;
--> statement-breakpoint

-- Смена отметки просрочки — тоже событие рейтинга (снятие «злостной» сразу
-- возвращает уровень; появление уходит в рейтинг через 7 дней — ночью).
drop trigger contracts_rating on public.contracts;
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
        or old.person_id is distinct from new.person_id
        or old.delinquency_status is distinct from new.delinquency_status
        or old.delinquency_set_at is distinct from new.delinquency_set_at)
  execute function public.app_rating_on_contract();
--> statement-breakpoint

-- Сводка (05 §3) — как 0062, плюс отзывы и «злостная» (E2.3, D-118).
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
    -- E2.3 (D-118): отзывы магазинов, видимые другим, — число, средняя оценка и
    -- метки, без текста и названий магазинов; «долг погашен» — негатив по
    -- оплаченному договору. «Злостная» — видимая другим; на оплаченном
    -- договоре — «долг погашен» тем же размером (D-047).
    'reviews', (select pg_catalog.jsonb_build_object(
                  'count', count(*),
                  'average', pg_catalog.round(avg(rv.stars)::numeric, 1),
                  'tags', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tag', tg.tag, 'n', tg.n)
                                                                order by tg.n desc, tg.tag)
                                      from (select x.tag, count(*) as n
                                              from public.app_reviews_visible(p_person) r2,
                                                   pg_catalog.unnest(r2.tags) as x(tag)
                                             group by x.tag) tg), '[]'::jsonb),
                  'debtPaid', count(*) filter (where public.app_review_negative(rv.direction, rv.stars, rv.tags)
                                                 and exists (select 1 from public.contracts c2
                                                              where c2.id = rv.contract_id and c2.status = 'completed')))
                  from public.app_reviews_visible(p_person) rv),
    'malicious', (select count(*) from public.app_malicious_visible(p_person) mv
                   where mv.status in ('active', 'written_off')),
    'maliciousRepaid', (select count(*) from public.app_malicious_visible(p_person) mv
                         where mv.status = 'completed'),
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
