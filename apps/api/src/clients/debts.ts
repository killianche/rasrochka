// Долг клиента в ЭТОМ магазине (цикл 12, разбор А-3, А-5): сколько осталось по
// действующим договорам, сколько просрочено и ближайший платёж — одним запросом
// на страницу списка (без N+1). Поля — выводимые суммы договора
// (`contracts.remaining_total`, `overdue_amount`, `overdue_days`,
// `next_due_date`, `next_due_amount`), которые держит база (0017, 0035): своей
// формулы долга здесь нет. Чужие магазины не видны: RLS по текущему магазину
// (D-088 — сведений о долге из чужих магазинов в фазе 1 нет).
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";
import { uuidArray } from "./marks";

export interface ClientDebt {
  remainingKop: number;
  overdueKop: number;
  overdueDays: number;
  activeContracts: number;
  next: { date: string; amountKop: number } | null;
}

export const NO_DEBT: ClientDebt = {
  remainingKop: 0,
  overdueKop: 0,
  overdueDays: 0,
  activeContracts: 0,
  next: null,
};

interface DebtRow extends Record<string, unknown> {
  person_id: string;
  remaining: string | number;
  overdue: string | number;
  overdue_days: number | null;
  contracts: string | number;
  next_date: string | null;
  next_amount: string | number | null;
}

export async function loadDebts(
  tx: DbTx,
  personIds: readonly string[],
): Promise<Map<string, ClientDebt>> {
  const out = new Map<string, ClientDebt>();
  if (personIds.length === 0) return out;
  const { rows } = await tx.execute<DebtRow>(sql`
    select c.person_id,
           sum(c.remaining_total) as remaining,
           sum(c.overdue_amount) as overdue,
           max(c.overdue_days) as overdue_days,
           count(*) as contracts,
           min(c.next_due_date)::text as next_date,
           -- Два договора с платежом в один день — сумма обоих (ревью цикла 12).
           (select sum(c2.next_due_amount)
              from public.contracts c2
             where c2.org_id = public.app_org() and c2.status = 'active'
               and c2.person_id = c.person_id
               and c2.next_due_date = min(c.next_due_date)) as next_amount
      from public.contracts c
     where c.org_id = public.app_org()
       and c.status = 'active'
       and c.person_id = any(${uuidArray(personIds)}::uuid[])
     group by c.person_id`);
  for (const r of rows) {
    out.set(r.person_id, {
      remainingKop: Number(r.remaining),
      overdueKop: Number(r.overdue),
      overdueDays: r.overdue_days ?? 0,
      activeContracts: Number(r.contracts),
      next:
        r.next_date !== null && r.next_amount !== null
          ? { date: r.next_date, amountKop: Number(r.next_amount) }
          : null,
    });
  }
  return out;
}
