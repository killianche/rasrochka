// Строки графика для картинок (цикл 10): день оплаты, дни опоздания после
// льготных и «перенесён» (версия строки > 1 — новый график после отсрочки).
// Одним запросом на договор; под RLS того, кто спрашивает (кабинет своего
// магазина или покупатель своего договора). Классифицирует точки ядро
// (packages/core/src/visual/payments.ts) — здесь только факты.
import { sql } from "drizzle-orm";
import { paidDaySql } from "../clients/marks";
import type { DbTx } from "../db/client";

export interface RowFacts {
  paidOn: string | null;
  lateDays: number | null;
  moved: boolean;
}

export async function scheduleFacts(tx: DbTx, contractId: string): Promise<Map<number, RowFacts>> {
  const { rows } = await tx.execute<{
    seq: number;
    paid_on: string | null;
    late: number | null;
    moved: boolean;
  }>(sql`
    with c as (
      select coalesce((tariff_snapshot ->> 'graceDays')::int, 0) as grace
        from public.contracts where id = ${contractId}::uuid
    )
    select i.seq,
           case when i.paid_amount > 0 then (${paidDaySql("i")})::text end as paid_on,
           case
             when i.paid_amount + i.waived_amount >= i.amount then
               case when i.paid_at is null and i.paid_amount = 0 then 0
                    else greatest(0, ${paidDaySql("i")} - i.due_date - c.grace) end
             when i.due_date + c.grace < public.app_business_today() then
               public.app_business_today() - i.due_date - c.grace
             else null
           end as late,
           i.version > 1 as moved
      from public.installments i, c
     where i.contract_id = ${contractId}::uuid and i.is_active`);
  return new Map(
    rows.map((r) => [
      Number(r.seq),
      {
        paidOn: r.paid_on === null ? null : String(r.paid_on).slice(0, 10),
        lateDays: r.late === null ? null : Number(r.late),
        moved: Boolean(r.moved),
      },
    ]),
  );
}

export const NO_FACTS: RowFacts = { paidOn: null, lateDays: null, moved: false };
