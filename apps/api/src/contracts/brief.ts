// Коротко о договоре для списков (11.11.2026, просьба владельца): что купили
// и когда клиент платил в последний раз. Строки «С кого начинать», «Ждём
// сегодня» и «Рассрочки» показывают товар («Холодильник LG · 3 товара») и
// шкалу «был платёж → следующий». Один запрос на все договоры экрана.
import { sql } from "drizzle-orm";
import { paidDaySql } from "../clients/marks";
import type { DbTx } from "../db/client";

export interface ContractBrief {
  /**
   * Первый товар договора (самый дорогой), сколько всего штук и раздел каталога
   * этого товара (корень дерева: phones, furniture…; без раздела — null); нет товаров — null.
   */
  goods: { name: string; count: number; section: string | null } | null;
  /** День последнего подтверждённого платежа (без первого взноса); не платил — null. */
  lastPaidOn: string | null;
  /** Сколько принесли в день lastPaidOn (все подтверждённые платежи дня, без взноса). */
  lastPaidKop: number | null;
  /** Перенесена из тетради (source = 'import', D-121). */
  imported: boolean;
  /** Платежей в действующем графике и сколько ещё не закрыто. */
  paymentsTotal: number;
  paymentsLeft: number;
  /** Из незакрытых — просроченные: срок и льготные дни прошли (красные отрезки строки). */
  paymentsLate: number;
  /** «Вовремя N из M»: M — наступившие платежи, N — закрытые без опоздания (как historyOf). */
  onTime: { kept: number; due: number };
  /** Обычный платёж графика — самая частая сумма строки (последняя бывает меньше). */
  monthlyKop: number;
  /** Неоплачено по платежам со сроком сегодня и раньше («Получить сейчас»). */
  dueNowKop: number;
  /** Из них — по платежам со сроком сегодня. */
  todayKop: number;
  /** Первый неоплаченный платёж со сроком после сегодня. */
  after: { date: string; kop: number } | null;
}

export async function loadContractBriefs(
  tx: DbTx,
  contractIds: readonly string[],
): Promise<Map<string, ContractBrief>> {
  const ids = [...new Set(contractIds)];
  const out = new Map<string, ContractBrief>();
  if (ids.length === 0) return out;
  const { rows } = await tx.execute<{
    id: string;
    name: string | null;
    section: string | null;
    count: number | string | null;
    last_paid: string | null;
    last_paid_kop: string | number | null;
    imported: boolean;
    total_n: number | string | null;
    left_n: number | string | null;
    late_n: number | string | null;
    due_n: number | string | null;
    kept_n: number | string | null;
    monthly_kop: number | string | null;
    due_now_kop: number | string | null;
    today_kop: number | string | null;
    after_date: string | null;
    after_kop: number | string | null;
  }>(sql`
    with today as (select public.app_business_today() as d)
    select c.id, c.source = 'import' as imported, top.name,
           -- Раздел того же товара — корень дерева каталога любой глубины (цвет
           -- карточки в стопке). Товар и раздел — одной строкой (ревью 374fe65).
           (with recursive up(id, parent_id, slug) as (
              select k.id, k.parent_id, k.slug from public.categories k where k.id = top.category_id
              union all
              select k.id, k.parent_id, k.slug from public.categories k join up on k.id = up.parent_id
            ) select up.slug from up where up.parent_id is null limit 1) as section,
           (select sum(i.qty) from public.contract_items i where i.contract_id = c.id) as count,
           sch.total_n, sch.left_n, sch.late_n, sch.due_n, sch.kept_n,
           mo.amount as monthly_kop, sch.due_now_kop, sch.today_kop, nx.d::text as after_date, nx.open as after_kop,
           lp.d::text as last_paid, lp.kop as last_paid_kop
      from public.contracts c
      -- Последняя оплата — день и сколько в тот день принесли (5б «Сейфа»).
      left join lateral (
        select p.paid_on as d, sum(p.amount) as kop from public.payments p
         where p.contract_id = c.id and p.status = 'confirmed' and p.kind <> 'down_payment'
         group by p.paid_on order by p.paid_on desc limit 1) lp on true
      left join lateral (
        select i.name, i.category_id from public.contract_items i
         where i.contract_id = c.id order by i.amount desc, i.name, i.id limit 1) top on true
      -- Платежи графика (этап 5 «Сейфа»): «осталось 1 платёж» и «вовремя N из M».
      -- Наступивший и опоздание — те же правила, что у точек истории (historyOf).
      left join lateral (
        select count(*) as total_n,
               count(*) filter (where not s.settled) as left_n,
               count(*) filter (where s.matured) as due_n,
               count(*) filter (where s.matured and not s.settled) as late_n,
               count(*) filter (where s.matured and s.settled and s.late <= 0) as kept_n,
               -- Этап 6: «получить сейчас» и сегодняшняя часть.
               sum(s.open) filter (where s.due_date <= (select d from today)) as due_now_kop,
               sum(s.open) filter (where s.due_date = (select d from today)) as today_kop
          from (select i.paid_amount + i.waived_amount >= i.amount as settled,
                       i.amount, i.due_date,
                       greatest(i.amount - i.paid_amount - i.waived_amount, 0) as open,
                       (i.paid_amount + i.waived_amount >= i.amount and i.due_date <= (select d from today))
                         or i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0)
                              < (select d from today) as matured,
                       case when i.paid_at is null and i.paid_amount = 0 then 0
                            else ${paidDaySql("i")} - i.due_date
                                 - coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) end as late
                  from public.installments i
                 where i.contract_id = c.id and i.is_active) s) sch on true
      -- «Платит в месяц» — как monthlyKop ядра (packages/core visual/payments.ts): самая
      -- частая сумма строки графика, при равенстве — та, что раньше (ревью bbaf856).
      left join lateral (
        select i.amount from public.installments i
         where i.contract_id = c.id and i.is_active
         group by i.amount order by count(*) desc, min(i.seq) limit 1) mo on true
      left join lateral (
        select i.due_date as d, i.amount - i.paid_amount - i.waived_amount as open
          from public.installments i
         where i.contract_id = c.id and i.is_active and i.due_date > (select d from today)
           and i.paid_amount + i.waived_amount < i.amount
         order by i.due_date, i.seq limit 1) nx on true
     where c.id = any(${`{${ids.join(",")}}`}::uuid[])`);
  for (const r of rows) {
    out.set(String(r.id), {
      goods: r.name
        ? { name: r.name, count: Math.max(1, Number(r.count ?? 1)), section: r.section ?? null }
        : null,
      lastPaidOn: r.last_paid ? String(r.last_paid).slice(0, 10) : null,
      lastPaidKop: r.last_paid ? Number(r.last_paid_kop ?? 0) : null,
      imported: Boolean(r.imported),
      paymentsTotal: Number(r.total_n ?? 0),
      paymentsLeft: Number(r.left_n ?? 0),
      paymentsLate: Number(r.late_n ?? 0),
      onTime: { kept: Number(r.kept_n ?? 0), due: Number(r.due_n ?? 0) },
      monthlyKop: Number(r.monthly_kop ?? 0),
      dueNowKop: Number(r.due_now_kop ?? 0),
      todayKop: Number(r.today_kop ?? 0),
      after: r.after_date
        ? { date: String(r.after_date).slice(0, 10), kop: Number(r.after_kop ?? 0) }
        : null,
    });
  }
  return out;
}

export const NO_BRIEF: ContractBrief = {
  goods: null,
  lastPaidOn: null,
  lastPaidKop: null,
  imported: false,
  paymentsTotal: 0,
  paymentsLeft: 0,
  paymentsLate: 0,
  onTime: { kept: 0, due: 0 },
  monthlyKop: 0,
  dueNowKop: 0,
  todayKop: 0,
  after: null,
};
