-- Только для отдельной учебной БД rasrochka-linear-pg. Записи воспроизводимы.
begin;
select pg_advisory_xact_lock(hashtextextended('rasrochka-linear:testflight-fixtures', 0));

create function pg_temp.preview_uuid(label text) returns uuid language sql immutable
as $$
  select (substring(d, 1, 12) || '5' || substring(d, 14, 3) || '8' || substring(d, 18))::uuid
  from (select md5('rasrochka-linear:testflight:' || label) as d) hash;
$$;

create temporary table preview_shops on commit drop as
select case o.name when 'Электроника Назрань' then 'electronics'
                   when 'Мебель Магас' then 'furniture' else 'big' end as shop,
       o.id as org_id, m.user_id as owner_id
  from orgs o join org_members m on m.org_id = o.id and m.role = 'owner' and m.status = 'active'
 where o.name in ('Электроника Назрань', 'Мебель Магас', 'Большой магазин');
create temporary table preview_people (
  scenario text primary key, person_id uuid not null, first_name text not null,
  last_name text not null, note text not null
) on commit drop;
insert into preview_people
select scenario, pg_temp.preview_uuid('person:' || scenario), first_name, last_name, note
from (values
  ('newcomer', 'Марьям', 'Албакова', 'Первое обращение'),
  ('first', 'Ильяс', 'Колоев', 'Первая рассрочка, первый платёж впереди'),
  ('settled', 'Амина', 'Барханоева', 'Первая рассрочка полностью оплачена'),
  ('partial', 'Муса', 'Гудантов', 'Внесена часть очередного платежа'),
  ('late', 'Хава', 'Точиева', 'Один пропущенный срок'),
  ('repeated', 'Хамзат', 'Кодзоев', 'Два пропущенных платежа подряд'),
  ('regular', 'Мадина', 'Арчакова', 'Две завершённые рассрочки, одна действующая'),
  ('multi', 'Султан', 'Евлоев', 'Четыре рассрочки в трёх магазинах')
) as f(scenario, first_name, last_name, note);

create temporary table preview_roles on commit drop as
select case c.phone when '+79380000104' then 'buyer' else 'buyer-many' end as scenario,
       c.person_id, c.phone
  from org_clients c join preview_shops s using (org_id)
 where s.shop = 'electronics' and c.phone in ('+79380000104', '+79380000101');

do $$ begin
  if (select count(*) from preview_shops) <> 3 or (select count(*) from preview_roles) <> 2 then
    raise exception 'Ожидаются магазины и два покупателя из базы Linear';
  end if;
end $$;

insert into persons (id, first_name, last_name, created_by_org_id)
select person_id, first_name, last_name, org_id
  from preview_people cross join preview_shops where shop = 'electronics'
on conflict (id) do nothing;

create temporary table preview_contracts on commit drop as
select pg_temp.preview_uuid('contract:' || n) as id,
       'Т-' || (900000 + n) as number, coalesce(p.person_id, r.person_id) as person_id,
       r.phone, s.org_id, s.owner_id, title, monthly * 100::bigint as payment,
       public.app_business_today() + due_in as first_due, paid_months, part_rub * 100::bigint as partial
  from (values
    (1, 'buyer', 'electronics', 'Смартфон Samsung Galaxy', 4500, 12, 0, 0),
    (2, 'buyer-many', 'electronics', 'Пылесос Dyson', 6500, -72, 0, 0),
    (3, 'buyer-many', 'furniture', 'Диван угловой', 9400, -41, 1, 0),
    (4, 'buyer-many', 'big', 'Стиральная машина', 7200, 9, 0, 0),
    (5, 'buyer-many', 'electronics', 'Телевизор LG', 8000, -104, 3, 0),
    (6, 'first', 'electronics', 'Микроволновая печь', 2300, 15, 0, 0),
    (7, 'settled', 'electronics', 'Наушники', 2600, -95, 3, 0),
    (8, 'partial', 'electronics', 'Планшет', 4200, 0, 0, 1200),
    (9, 'late', 'electronics', 'Робот-пылесос', 6000, -12, 0, 0),
    (10, 'repeated', 'electronics', 'Холодильник', 9500, -47, 0, 0),
    (11, 'regular', 'electronics', 'Телевизор', 5600, -167, 3, 0),
    (12, 'regular', 'electronics', 'Кофемашина', 4100, -105, 3, 0),
    (13, 'regular', 'electronics', 'Смартфон', 5200, 6, 0, 0),
    (14, 'multi', 'electronics', 'Ноутбук', 11000, -75, 1, 0),
    (15, 'multi', 'furniture', 'Комплект мебели', 8700, -38, 0, 0),
    (16, 'multi', 'big', 'Посудомоечная машина', 7600, 20, 0, 0),
    (17, 'multi', 'electronics', 'Планшет', 5000, -115, 3, 0)
  ) as f(n, scenario, shop, title, monthly, due_in, paid_months, part_rub)
  join preview_shops s using (shop)
  left join preview_people p using (scenario)
  left join preview_roles r using (scenario);

insert into org_clients (org_id, person_id, phone, note, created_by)
select distinct on (org_id, person_id) org_id, person_id, phone, note, owner_id
from (
  select s.org_id, p.person_id, null::text as phone, p.note, s.owner_id
    from preview_people p cross join preview_shops s where s.shop = 'electronics'
  union all
  select c.org_id, c.person_id, c.phone, p.note, c.owner_id
    from preview_contracts c left join preview_people p using (person_id)
) accounts
on conflict (org_id, person_id) do nothing;

-- Учебное согласие видно в «Электронике» у подготовленных карточек. У новых
-- карточек нет сессий, номеров для входа и учётных записей покупателей.
insert into lookup_grants (org_id, person_id, requested_by, method, status, approved_at, decided_at, auto, directory_pinned_at)
select s.org_id, r.person_id, s.owner_id, 'connection', 'approved', now(), now(), true, now()
  from preview_shops s cross join (
    select person_id from preview_roles union all
    select person_id from preview_people
  ) r where s.shop = 'electronics'
  and not exists (select 1 from lookup_grants g
    where g.org_id = s.org_id and g.person_id = r.person_id and g.method = 'connection');

create temporary table preview_inserted on commit drop as
with created as (
  insert into contracts (id, org_id, person_id, created_by, number, source, status, tariff_snapshot,
    cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
    term_months, payment_day, first_due_date, remaining_total, created_at, signed_on, activated_at,
    confirmed_by_client, client_confirmed_at, confirmation_method)
  select id, org_id, person_id, owner_id, number, 'import', 'active', '{"graceDays":0}',
    payment * 3, 0, payment * 3, 0, payment * 3, payment * 3,
    3, least(28, extract(day from first_due)), first_due, payment * 3,
    first_due - 30, first_due - 30, first_due - 30, true, first_due - 30, 'paper'
    from preview_contracts
  on conflict (id) do nothing returning id
)
select c.* from preview_contracts c join created using (id);

insert into contract_items (contract_id, name, unit_price, amount)
select id, title, payment * 3, payment * 3 from preview_inserted;

create temporary table preview_schedule on commit drop as
select pg_temp.preview_uuid('installment:' || i.id || ':' || seq) as id,
       i.id as contract_id, seq, (first_due + make_interval(months => seq - 1))::date as due_date,
       payment, case when seq <= paid_months then payment when seq = 1 then partial else 0 end as paid
  from preview_inserted i cross join generate_series(1, 3) seq;
insert into installments (id, contract_id, seq, due_date, amount, paid_amount, paid_at)
select id, contract_id, seq, due_date, payment, paid,
       case when paid = payment then least(due_date, public.app_business_today()) end
from preview_schedule;

insert into payments (id, org_id, contract_id, amount, paid_on, method, source, status, received_by,
                      idempotency_key, kind, confirmed_at, created_at)
select pg_temp.preview_uuid('payment:' || s.id), c.org_id, s.contract_id, s.paid,
       least(s.due_date, public.app_business_today()), 'cash', 'import', 'confirmed', c.owner_id,
       pg_temp.preview_uuid('idempotency:' || s.id), 'regular',
       least(s.due_date, public.app_business_today()), least(s.due_date, public.app_business_today())
  from preview_schedule s join preview_inserted c on c.id = s.contract_id where s.paid > 0;
insert into payment_allocations (payment_id, installment_id, amount)
select pg_temp.preview_uuid('payment:' || id), id, paid
  from preview_schedule where paid > 0;

do $$ declare sample record; begin
  for sample in select id from preview_inserted loop
    perform public.app_contract_recalc(sample.id);
  end loop;
end $$;
commit;
