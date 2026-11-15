// Коротко о договоре для списков (11.11.2026, просьба владельца): что купили
// и когда клиент платил в последний раз. Строки «С кого начинать», «Ждём
// сегодня» и «Рассрочки» показывают товар («Холодильник LG · 3 товара») и
// шкалу «был платёж → следующий». Один запрос на все договоры экрана.
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";

export interface ContractBrief {
  /**
   * Первый товар договора (самый дорогой), сколько всего штук и раздел каталога
   * этого товара (корень дерева: phones, furniture…; без раздела — null); нет товаров — null.
   */
  goods: { name: string; count: number; section: string | null } | null;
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
    section: string | null;
    count: number | string | null;
    last_paid: string | null;
    imported: boolean;
  }>(sql`
    select c.id, c.source = 'import' as imported, top.name,
           -- Раздел того же товара — корень дерева каталога любой глубины (цвет
           -- карточки в стопке). Товар и раздел — одной строкой (ревью 374fe65).
           (with recursive up(id, parent_id, slug) as (
              select k.id, k.parent_id, k.slug from public.categories k where k.id = top.category_id
              union all
              select k.id, k.parent_id, k.slug from public.categories k join up on k.id = up.parent_id
            ) select up.slug from up where up.parent_id is null limit 1) as section,
           (select sum(i.qty) from public.contract_items i where i.contract_id = c.id) as count,
           (select max(p.paid_on)::text from public.payments p
             where p.contract_id = c.id and p.status = 'confirmed'
               and p.kind <> 'down_payment') as last_paid
      from public.contracts c
      left join lateral (
        select i.name, i.category_id from public.contract_items i
         where i.contract_id = c.id order by i.amount desc, i.name, i.id limit 1) top on true
     where c.id = any(${`{${ids.join(",")}}`}::uuid[])`);
  for (const r of rows) {
    out.set(String(r.id), {
      goods: r.name
        ? { name: r.name, count: Math.max(1, Number(r.count ?? 1)), section: r.section ?? null }
        : null,
      lastPaidOn: r.last_paid ? String(r.last_paid).slice(0, 10) : null,
      imported: Boolean(r.imported),
    });
  }
  return out;
}

export const NO_BRIEF: ContractBrief = { goods: null, lastPaidOn: null, imported: false };
