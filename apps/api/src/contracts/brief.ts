// Коротко о договоре для списков (11.11.2026, просьба владельца): что купили
// и когда клиент платил в последний раз. Строки «С кого начинать», «Ждём
// сегодня» и «Рассрочки» показывают товар («Холодильник LG · 3 товара») и
// шкалу «был платёж → следующий». Один запрос на все договоры экрана.
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";

export interface ContractBrief {
  /** Первый товар договора (самый дорогой) и сколько всего штук; нет товаров — null. */
  goods: { name: string; count: number } | null;
  /** День последнего подтверждённого платежа (без первого взноса); не платил — null. */
  lastPaidOn: string | null;
  /** Перенесена из тетради (source = 'import', D-121). */
  imported: boolean;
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
    count: number | string | null;
    last_paid: string | null;
    imported: boolean;
  }>(sql`
    select c.id, c.source = 'import' as imported,
           (select i.name from public.contract_items i
             where i.contract_id = c.id order by i.amount desc, i.name limit 1) as name,
           (select sum(i.qty) from public.contract_items i where i.contract_id = c.id) as count,
           (select max(p.paid_on)::text from public.payments p
             where p.contract_id = c.id and p.status = 'confirmed'
               and p.kind <> 'down_payment') as last_paid
      from public.contracts c
     where c.id = any(${`{${ids.join(",")}}`}::uuid[])`);
  for (const r of rows) {
    out.set(String(r.id), {
      goods: r.name ? { name: r.name, count: Math.max(1, Number(r.count ?? 1)) } : null,
      lastPaidOn: r.last_paid ? String(r.last_paid).slice(0, 10) : null,
      imported: Boolean(r.imported),
    });
  }
  return out;
}

export const NO_BRIEF: ContractBrief = { goods: null, lastPaidOn: null, imported: false };
