-- =============================================================================
-- Миграция 0040 «balance_guard_scale»: независимое ревью диффа цикла 9.
--  * Сверка графика на коммите (contract_balance_guard, Р-15) помечала
--    проверенные договоры дописыванием в одну строку app.balance_checked и
--    искала по ней перед каждым событием: на ночном пересчёте (одна транзакция
--    по всем договорам) — квадратично от числа договоров. Теперь метка — строка
--    временной таблицы сеанса (ключ: договор + время оператора), она пустеет на
--    коммите (on commit delete rows — после отложенных триггеров). Смысл тот же:
--    один раз на договор за оператор, set constraints … immediate посреди
--    транзакции — новая сверка.
-- =============================================================================

create or replace function public.contract_balance_guard() returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
begin
  -- Ветки отдельно: plpgsql разбирает поле записи, даже если ветка не нужна.
  if tg_table_name = 'contracts' then
    v_id := new.id;
  else
    v_id := new.contract_id;
  end if;
  if pg_catalog.to_regclass('pg_temp.app_balance_checked') is null then
    create temporary table app_balance_checked (
      contract_id uuid not null,
      at timestamptz not null,
      primary key (contract_id, at)
    ) on commit delete rows;
  end if;
  insert into pg_temp.app_balance_checked (contract_id, at)
  values (v_id, pg_catalog.statement_timestamp())
  on conflict do nothing;
  if not found then
    return null;
  end if;
  perform public.app_contract_balance_check(v_id);
  return null;
end
$$;
