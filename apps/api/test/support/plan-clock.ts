// Часы плана напоминаний и сводки (0078, app_plan_now). В работе это now();
// тест на одноразовой базе ставит «сейчас» на час сегодняшнего бизнес-дня —
// план не зависит от того, в какое время суток запущены тесты.
import type pg from "pg";

/** «Сейчас» для плана — сегодня (бизнес-пояс) в hh:mm; без аргумента — снова now(). */
export async function setPlanTime(pool: pg.Pool, hhmm?: string): Promise<void> {
  if (hhmm !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    throw new Error(`setPlanTime: время «${hhmm}» не hh:mm`);
  }
  const body =
    hhmm === undefined
      ? "select now()"
      : `select (public.app_business_today() + time '${hhmm}') at time zone public.app_business_tz()`;
  await pool.query(
    `create or replace function public.app_plan_now() returns timestamptz
       language sql stable set search_path = pg_catalog, pg_temp
       as $$ ${body} $$`,
  );
}
