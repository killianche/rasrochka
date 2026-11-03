-- Сценарии проверки схемы. Каждый блок падает с понятной ошибкой, если правило нарушено.
\set ON_ERROR_STOP 1

-- Роли, как в проде: API без обхода RLS, фоновые задачи — с обходом.
create role app_api nologin nobypassrls;
create role app_system nologin bypassrls;
grant usage on schema public to app_api, app_system;
grant select, insert, update, delete on all tables in schema public to app_api, app_system;
grant usage, select on all sequences in schema public to app_api, app_system;

-- ---------------------------------------------------------------- данные
insert into cities (id, name) values (1, 'Назрань');
insert into users (id, phone) values
  ('00000000-0000-0000-0000-00000000000a', '+79280000001'),  -- владелец магазина A
  ('00000000-0000-0000-0000-00000000000b', '+79280000002'),  -- владелец магазина B
  ('00000000-0000-0000-0000-00000000000c', '+79280000003'),  -- клиент
  ('00000000-0000-0000-0000-00000000000d', '+79280000004');  -- посторонний
insert into orgs (id, kind, name, status) values
  ('10000000-0000-0000-0000-00000000000a', 'store', 'Электроника Назрань', 'active'),
  ('10000000-0000-0000-0000-00000000000b', 'store', 'Мебель Магас', 'active');
insert into persons (id, user_id, last_name, first_name) values
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Albakov', 'Murad');
insert into tariffs (id, org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp)
values ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Стандарт',
        1000000, 100000000, '{3,6,12}', 'table', '{"3":1000,"6":1800,"12":3000}', 2000, 8000);

-- Пример 2 из 04-installments-engine.md: 45 990 ₽, взнос 10 000, 6 мес, наценка 6 478
insert into contracts (id, org_id, number, person_id, created_by, tariff_id, tariff_snapshot,
  cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
  term_months, payment_day, first_due_date, remaining_total, status, activated_at)
values ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'А-000001',
  '20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a',
  '30000000-0000-0000-0000-00000000000a', '{}',
  4599000, 1000000, 3599000, 647800, 5246800, 4246800, 6, 5, '2026-12-05', 4246800, 'active', now());
insert into installments (contract_id, seq, due_date, amount) values
  ('40000000-0000-0000-0000-00000000000a', 1, '2026-12-05', 710000),
  ('40000000-0000-0000-0000-00000000000a', 2, '2027-01-05', 710000),
  ('40000000-0000-0000-0000-00000000000a', 3, '2027-02-05', 710000),
  ('40000000-0000-0000-0000-00000000000a', 4, '2027-03-05', 710000),
  ('40000000-0000-0000-0000-00000000000a', 5, '2027-04-05', 710000),
  ('40000000-0000-0000-0000-00000000000a', 6, '2027-05-05', 696800);

do $$ begin
  if (select sum(amount) from installments where contract_id = '40000000-0000-0000-0000-00000000000a') <> 4246800
  then raise exception 'FAIL: сумма графика не равна installments_total'; end if;
  raise notice 'OK  график = installments_total (42 468 ₽)';
end $$;

-- ---------------------------------------------------------------- формы тарифов рынка и шариатский профиль
insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_linear, min_markup, down_min_bp, down_max_bp,
  guarantors_required, guarantor_rules)
values ('10000000-0000-0000-0000-00000000000a', 'Линейный 9% + 3%×мес', 1000000, 50000000, '{3,6,9,12}', 'linear',
  '{"base_bp":900,"per_month_bp":300}', 50000, 2000, 8000, 0,
  '{"min_age":25,"not_spouse":true,"thresholds":[{"from_financed":7000000,"count":1},{"from_financed":20000000,"count":2}]}');
insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_ranges, down_min_bp, down_max_bp)
values ('10000000-0000-0000-0000-00000000000a', 'Фикс по цене', 100, 6000000, '{3,4,6}', 'price_ranges',
  '[{"from":100,"to":2000000,"amounts":{"3":200000,"4":300000,"6":400000}},
    {"from":2000001,"to":6000000,"amounts":{"3":600000,"4":900000,"6":1200000}}]', 2000, 8000);
do $$
declare bad text[] := array[
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'linear без формулы', 100, 1000, '{3}', 'linear', 2000, 8000)$q$,
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_linear, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'linear пустой', 100, 1000, '{3}', 'linear', '{}', 2000, 8000)$q$,
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'ranges без диапазонов', 100, 1000, '{3}', 'price_ranges', 2000, 8000)$q$,
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_ranges, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'ranges пустой', 100, 1000, '{3}', 'price_ranges', '[]', 2000, 8000)$q$,
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, min_markup, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'мин. наценка с копейками', 100, 1000, '{3}', 'table', '{"3":1000}', 50050, 2000, 8000)$q$,
  $q$insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp)
     values ('10000000-0000-0000-0000-00000000000a', 'срок 1 мес', 100, 1000, '{1,3}', 'table', '{"1":500,"3":1000}', 2000, 8000)$q$];
  q text;
begin
  foreach q in array bad loop
    begin
      execute q;
      raise exception 'FAIL: база приняла неверный тариф: %', q;
    exception when check_violation then null;
    end;
  end loop;
  raise notice 'OK  неверные тарифы отклонены: linear без формулы/пустой, price_ranges без диапазонов/пустой, мин. наценка с копейками, срок < 3 мес';
  if (select sharia_profile from orgs where id = '10000000-0000-0000-0000-00000000000a') <> 'shafii'
  then raise exception 'FAIL: профиль магазина по умолчанию не шафиитский'; end if;
  raise notice 'OK  шариатский профиль магазина по умолчанию — шафиитский';
end $$;

do $$ begin
  begin
    insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp, charity_penalty)
    values ('10000000-0000-0000-0000-00000000000a', 'С садакой', 100, 1000, '{3}', 'table', '{"3":1000}', 2000, 8000, '{"amount":50000}');
    raise exception 'FAIL: шафиитский магазин включил садака-обязательство';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  садака-обязательство в тарифе шафиитского магазина запрещено';
  end;
  update orgs set sharia_profile = 'aaoifi' where id = '10000000-0000-0000-0000-00000000000b';
  insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_table, down_min_bp, down_max_bp, charity_penalty)
  values ('10000000-0000-0000-0000-00000000000b', 'С садакой', 100, 1000, '{3}', 'table', '{"3":1000}', 2000, 8000, '{"amount":50000}');
  raise notice 'OK  в профиле AAOIFI садака-обязательство включается';
  begin
    update orgs set sharia_profile = 'shafii' where id = '10000000-0000-0000-0000-00000000000b';
    raise exception 'FAIL: профиль сменён, хотя в тарифе осталось садака-обязательство';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  смена профиля с AAOIFI требует сначала выключить садаку в тарифах';
  end;
end $$;

do $$ begin
  if norm_name('Ӏалиев') <> norm_name('1алиев') or norm_name('Ӏалиев') <> norm_name('Iалиев') or norm_name('Ёлкин') <> norm_name('елкин')
  then raise exception 'FAIL: поиск по ФИО не склеивает палочку и её замены'; end if;
  raise notice 'OK  поиск по ФИО: «Ӏ» = I = 1 = l, «ё» = «е»';
end $$;

-- ---------------------------------------------------------------- инварианты цены
do $$ begin
  begin
    insert into contracts (org_id, number, person_id, created_by, tariff_snapshot, cash_price, down_payment,
      financed_amount, markup_amount, total_price, installments_total, term_months, payment_day, first_due_date, remaining_total)
    values ('10000000-0000-0000-0000-00000000000a', 'А-BAD', '20000000-0000-0000-0000-00000000000c',
      '00000000-0000-0000-0000-00000000000a', '{}', 4599000, 1000000, 3599000, 647800, 5246900, 4246800, 6, 5, '2026-12-05', 4246800);
    raise exception 'FAIL: принят договор с неверной итоговой суммой';
  exception when check_violation then raise notice 'OK  неверная итоговая сумма отклонена базой';
  end;
end $$;

do $$ begin
  begin
    update installments set paid_amount = 600000, waived_amount = 200000
    where contract_id = '40000000-0000-0000-0000-00000000000a' and seq = 1;
    raise exception 'FAIL: оплачено + списано > суммы платежа';
  exception when check_violation then raise notice 'OK  оплачено + списано не превышает платёж';
  end;
end $$;

do $$ begin
  begin
    update contracts set markup_amount = markup_amount + 10000, total_price = total_price + 10000,
                         installments_total = installments_total + 10000, remaining_total = remaining_total + 10000
    where id = '40000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: стоимость активного договора выросла';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  рост стоимости подписанного договора запрещён (%)', sqlerrm;
  end;
end $$;

do $$ begin
  begin
    update contracts set clauses = '{"charity_pledge":{"amount":50000}}' where id = '40000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: в договор шафиитского магазина добавлено садака-обязательство';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  садака, обязывающее обещание, урбун в договоре — только профиль AAOIFI';
  end;
end $$;

-- ---------------------------------------------------------------- мурабаха: сначала закупка, потом договор
insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, deal_type, cost_price,
  cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
  term_months, payment_day, first_due_date, remaining_total, status)
values ('40000000-0000-0000-0000-0000000000bb', '10000000-0000-0000-0000-00000000000a', 'М-000001',
  '20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', '{}', 'murabaha', 4599000,
  4599000, 1000000, 3599000, 647800, 5246800, 4246800, 6, 5, '2026-12-05', 4246800, 'awaiting_signature');
do $$ begin
  begin
    update contracts set status = 'active', activated_at = now() where number = 'М-000001';
    raise exception 'FAIL: мурабаха активирована без закупки';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  мурабаха не активируется до покупки и получения товара компанией';
  end;
end $$;
insert into org_members (org_id, user_id, role, status)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'owner', 'active');
-- товар «принял» посторонний человек, не сотрудник компании
insert into murabaha_purchases (contract_id, supplier_name, purchase_price, paid_by_company, purchased_at, goods_received_at, received_by_user_id)
values ('40000000-0000-0000-0000-0000000000bb', 'Магазин-поставщик', 4599000, true, now() - interval '2 hours', now() - interval '1 hour',
        '00000000-0000-0000-0000-00000000000d');
create function expect_activation_error(fragment text, ok text) returns void language plpgsql as $f$
begin
  begin
    update contracts set status = 'active', activated_at = now() where number = 'М-000001';
    raise exception 'FAIL: мурабаха активирована, ожидалась ошибка «%»', fragment;
  exception when raise_exception then
    if sqlerrm like 'FAIL%' or sqlerrm not like '%' || fragment || '%' then raise; end if;
    raise notice 'OK  %', ok;
  end;
end $f$;
select expect_activation_error('сотрудник компании', 'товар в мурабахе принимает только сотрудник компании');
update murabaha_purchases set received_by_user_id = '00000000-0000-0000-0000-00000000000a', receipt_mode = 'constructive'
where contract_id = '40000000-0000-0000-0000-0000000000bb';
select expect_activation_error('только в профиле AAOIFI', '«конструктивное» владение в шафиитском профиле запрещено');
update murabaha_purchases set receipt_mode = 'strict' where contract_id = '40000000-0000-0000-0000-0000000000bb';
select expect_activation_error('не видел товар', 'договор не подписывается, пока клиент не видел товар');
drop function expect_activation_error(text, text);
update contracts set goods_inspected_at = now() - interval '10 minutes' where number = 'М-000001';
update contracts set status = 'active', activated_at = now() where number = 'М-000001';
do $$ begin raise notice 'OK  после закупки, приёмки компанией и осмотра товара клиентом мурабаха активируется'; end $$;
do $$ begin
  begin
    update contracts set delinquency_status = 'procrastinator', delinquency_set_at = now() where number = 'М-000001';
    raise exception 'FAIL: статус «злостная просрочка» поставлен без причины';
  exception when check_violation then raise notice 'OK  классификация просрочки требует причину';
  end;
end $$;

-- ---------------------------------------------------------------- журнал только на добавление
insert into contract_events (contract_id, org_id, type) values
  ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'contract.activated');
insert into contract_events (contract_id, org_id, type, payload) values
  ('40000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'payment.confirmed', '{"amount":710000}');
do $$ declare a bytea; b bytea; begin
  select hash into a from contract_events where type = 'contract.activated';
  select prev_hash into b from contract_events where type = 'payment.confirmed';
  if a is null or b is distinct from a then raise exception 'FAIL: цепочка хэшей журнала не связана'; end if;
  raise notice 'OK  журнал договора — цепочка хэшей (вторая запись ссылается на первую)';
end $$;
do $$ begin
  begin
    update contract_events set type = 'hacked';
    raise exception 'FAIL: журнал изменён';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'OK  contract_events нельзя изменить';
  end;
end $$;

-- ---------------------------------------------------------------- RLS: изоляция магазинов
set role app_api;

select set_config('app.surface', 'business', false), set_config('app.org_id', '10000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from contracts) <> 0 then raise exception 'FAIL: магазин B видит договор магазина A'; end if;
  if (select count(*) from installments) <> 0 then raise exception 'FAIL: магазин B видит график магазина A'; end if;
  raise notice 'OK  магазин B не видит договоры и графики магазина A';
end $$;
do $$ begin
  begin
    insert into contracts (org_id, number, person_id, created_by, tariff_snapshot, cash_price, down_payment,
      financed_amount, markup_amount, total_price, installments_total, term_months, payment_day, first_due_date, remaining_total)
    values ('10000000-0000-0000-0000-00000000000a', 'B-SPOOF', '20000000-0000-0000-0000-00000000000c',
      '00000000-0000-0000-0000-00000000000b', '{}', 100000, 0, 100000, 0, 100000, 100000, 1, 5, '2026-12-05', 100000);
    raise exception 'FAIL: магазин B создал договор от имени A';
  exception when insufficient_privilege then raise notice 'OK  магазин B не может писать в данные A';
  end;
end $$;

select set_config('app.org_id', '10000000-0000-0000-0000-00000000000a', false);
do $$ begin
  if (select count(*) from contracts) <> 2 then raise exception 'FAIL: магазин A не видит свои договоры'; end if;
  if (select count(*) from installments) <> 6 then raise exception 'FAIL: магазин A не видит свой график'; end if;
  raise notice 'OK  магазин A видит свои 2 договора и 6 платежей';
end $$;

-- Клиент: свои договоры видит, чужие — нет; сообщить об оплате может, подтвердить — нет
select set_config('app.surface', 'client', false), set_config('app.org_id', '', false),
       set_config('app.user_id', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  if (select count(*) from contracts) <> 2 then raise exception 'FAIL: клиент не видит свои договоры'; end if;
  raise notice 'OK  клиент видит свои договоры';
end $$;
insert into payments (org_id, contract_id, amount, paid_on, method, source, status, idempotency_key)
values ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 710000, '2026-12-05',
        'card_transfer', 'client_report', 'pending', gen_random_uuid());
do $$ begin raise notice 'OK  клиент сообщил об оплате (pending)'; end $$;
do $$ begin
  begin
    insert into payments (org_id, contract_id, amount, paid_on, method, source, status, idempotency_key)
    values ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 710000, '2026-12-05',
            'cash', 'merchant', 'confirmed', gen_random_uuid());
    raise exception 'FAIL: клиент сам подтвердил платёж';
  exception when insufficient_privilege then raise notice 'OK  клиент не может сам подтвердить платёж';
  end;
end $$;

select set_config('app.user_id', '00000000-0000-0000-0000-00000000000d', false);
do $$ begin
  if (select count(*) from contracts) <> 0 then raise exception 'FAIL: посторонний видит чужой договор'; end if;
  if (select count(*) from payments) <> 0 then raise exception 'FAIL: посторонний видит чужие платежи'; end if;
  raise notice 'OK  посторонний пользователь ничего не видит';
end $$;

select set_config('app.surface', '', false);
do $$ begin
  if (select count(*) from contracts) <> 0 then raise exception 'FAIL: без контекста запроса видны данные'; end if;
  raise notice 'OK  без контекста запроса (забыли set_config) — пусто, а не всё';
end $$;

reset role;

-- ---------------------------------------------------------------- RLS: все таблицы магазина и запись в договор (ревью E0.4)
-- Спор клиента о просрочке и второй договор мурабахи, где товар принял сотрудник поставщика
insert into delinquency_disputes (contract_id, opened_by_user_id, reason)
values ('40000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c', 'Не согласен');
insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, deal_type, cost_price,
  cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
  term_months, payment_day, first_due_date, remaining_total, status, goods_inspected_at)
values ('40000000-0000-0000-0000-0000000000cc', '10000000-0000-0000-0000-00000000000a', 'М-000002',
  '20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', '{}', 'murabaha', 4599000,
  4599000, 1000000, 3599000, 647800, 5246800, 4246800, 6, 5, '2026-12-05', 4246800, 'awaiting_signature', now());
-- посторонний работает и в магазине A, и у поставщика B (магазин B)
insert into org_members (org_id, user_id, role, status) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d', 'cashier', 'active'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000d', 'cashier', 'active');
insert into murabaha_purchases (contract_id, supplier_name, supplier_org_id, purchase_price, paid_by_company,
  purchased_at, goods_received_at, received_by_user_id)
values ('40000000-0000-0000-0000-0000000000cc', 'Мебель Магас', '10000000-0000-0000-0000-00000000000b', 4599000, true,
  now() - interval '2 hours', now() - interval '1 hour', '00000000-0000-0000-0000-00000000000d');

set role app_api;

select set_config('app.surface', 'business', false), set_config('app.org_id', '10000000-0000-0000-0000-00000000000b', false),
       set_config('app.user_id', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if exists (select 1 from org_members where org_id = '10000000-0000-0000-0000-00000000000a')
  then raise exception 'FAIL: магазин B видит сотрудников магазина A'; end if;
  if (select count(*) from contract_events) <> 0 then raise exception 'FAIL: магазин B видит журнал магазина A'; end if;
  raise notice 'OK  магазин B не видит сотрудников и журнал магазина A';
end $$;
do $$ begin
  begin
    insert into org_members (org_id, user_id, role, status)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'owner', 'active');
    raise exception 'FAIL: магазин B назначил себя владельцем магазина A';
  exception when insufficient_privilege then raise notice 'OK  магазин B не может стать сотрудником магазина A';
  end;
end $$;

-- Страж мурабахи видит сотрудников поставщика и под RLS магазина A
select set_config('app.org_id', '10000000-0000-0000-0000-00000000000a', false),
       set_config('app.user_id', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  begin
    update contracts set status = 'active', activated_at = now() where number = 'М-000002';
    raise exception 'FAIL: мурабаха активирована, хотя товар принял сотрудник поставщика';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' or sqlerrm not like '%сотрудник поставщика%' then raise; end if;
    raise notice 'OK  проверки мурабахи видят всю базу и под RLS магазина';
  end;
end $$;

-- Клиент: договор только читает
select set_config('app.surface', 'client', false), set_config('app.org_id', '', false),
       set_config('app.user_id', '00000000-0000-0000-0000-00000000000c', false);
do $$ declare n int; begin
  update installments set paid_amount = amount, status = 'paid'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: клиент отметил свой график оплаченным'; end if;
  delete from installments; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: клиент удалил строки графика'; end if;
  update delinquency_disputes set status = 'removed', resolved_at = now(); get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: клиент сам закрыл спор о просрочке'; end if;
  begin
    insert into installments (contract_id, seq, version, due_date, amount)
    values ('40000000-0000-0000-0000-00000000000a', 7, 2, '2030-01-01', 1);
    raise exception 'FAIL: клиент добавил строку графика';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into murabaha_purchases (contract_id, supplier_name, purchase_price, paid_by_company, purchased_at,
      goods_received_at, received_by_user_id)
    values ('40000000-0000-0000-0000-00000000000a', 'Подделка', 1, true, now() - interval '1 hour', now(),
      '00000000-0000-0000-0000-00000000000c');
    raise exception 'FAIL: клиент записал закупку мурабахи «товар получен»';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  клиент не пишет в график, закупку мурабахи и спор — только читает';
end $$;

-- Админка: читает, но не пишет
select set_config('app.surface', 'admin', false), set_config('app.user_id', '00000000-0000-0000-0000-00000000000d', false);
do $$ declare n int; begin
  if (select count(*) from installments) = 0 then raise exception 'FAIL: админка не видит графики'; end if;
  update installments set waived_amount = amount - paid_amount, status = 'waived'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: админка списала долг по графику'; end if;
  update murabaha_purchases set goods_received_at = now(); get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: админка изменила закупку мурабахи'; end if;
  begin
    insert into delinquency_disputes (contract_id, opened_by_user_id, reason)
    values ('40000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000d', 'Чужой спор');
    raise exception 'FAIL: админка открыла спор о просрочке';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  админка читает договоры и графики, но не пишет в них';
end $$;

-- Без контекста — пусто во всех таблицах с данными магазина
select set_config('app.surface', '', false), set_config('app.org_id', '', false), set_config('app.user_id', '', false);
do $$ declare r record; n int; begin
  for r in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity loop
    execute format('select count(*) from %I', r.relname) into n;
    if n <> 0 then raise exception 'FAIL: без контекста видны строки %', r.relname; end if;
  end loop;
  raise notice 'OK  без контекста пусто во всех таблицах под RLS (сотрудники, журнал, справочники…)';
end $$;

-- Подмена persons во временной схеме
select set_config('app.surface', 'client', false), set_config('app.user_id', '00000000-0000-0000-0000-00000000000d', false);
do $$ begin
  begin
    create temp table persons (id uuid, user_id uuid);
    raise exception 'FAIL: роль API создала временную таблицу';
  exception when insufficient_privilege then raise notice 'OK  роли API временные таблицы запрещены';
  end;
end $$;
reset role;
do $$ begin execute format('grant temporary on database %I to app_api', current_database()); end $$;
set role app_api;
create temp table persons (id uuid, user_id uuid);
insert into pg_temp.persons values ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000d');
do $$ begin
  if (select count(*) from contracts) <> 0 then raise exception 'FAIL: посторонний открыл договор, подменив persons'; end if;
  raise notice 'OK  app_person() не подменить временной таблицей persons';
end $$;
drop table pg_temp.persons;
reset role;
do $$ begin execute format('revoke temporary on database %I from app_api', current_database()); end $$;

-- Каждая таблица с org_id или contract_id — под RLS и с политиками
do $$ declare bad text; begin
  select string_agg(c.relname, ', ') into bad
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relkind = 'r'
     and exists (select 1 from pg_attribute a where a.attrelid = c.oid and not a.attisdropped and a.attname in ('org_id','contract_id'))
     and (not c.relrowsecurity or not exists (select 1 from pg_policy p where p.polrelid = c.oid));
  if bad is not null then raise exception 'FAIL: таблицы с org_id/contract_id без RLS: %', bad; end if;
  raise notice 'OK  каждая таблица с org_id/contract_id — под RLS и с политиками';
end $$;
