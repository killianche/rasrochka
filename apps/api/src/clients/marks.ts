// Буква клиента и «Не оформлять» для списка людей — одним запросом фактов
// (цикл 10, D-090, D-091). Факты — только по договорам ЭТОГО магазина (D-088:
// сведений о долге из чужих магазинов в фазе 1 нет); правило — packages/core
// (clientLetter). Отметку «Не оформлять» читает только кабинет своего магазина
// (RLS 0041); в ответы покупателю и админке она не попадает.
//
// Факты рейтинга (05 §4.2) из графика: наступившие активные платежи
// (заменённые отсрочкой — is_active = false — не входят: инзар не наказывается)
// за 36 мес.; опоздание — дни после льготных (tariff_snapshot.graceDays);
// прощённое — не опоздание; старше 12 мес. — «старые».
import { clientLetter, type MaturedPayment } from "@rasrochka/core";
import type { ClientLetter, ClientStopReason } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";

/**
 * День, когда строка графика оплачена (цикл 10): последний подтверждённый
 * платёж, разнесённый на неё, — по дню платежа (`payments.paid_on`, как в
 * кассе); нет разнесения — день записи оплаты в график. Одно место для букв,
 * истории клиента и точек договора (apps/api/src/contracts/visual-rows.ts).
 */
export const paidDaySql = (i: string) =>
  sql.raw(`coalesce((select max(p.paid_on) from public.payment_allocations a
                       join public.payments p on p.id = a.payment_id
                      where a.installment_id = ${i}.id and p.status = 'confirmed'),
                    public.app_business_day(${i}.paid_at))`);

export interface ClientStop {
  reason: ClientStopReason;
  comment: string | null;
  setAt: string;
  setByName: string | null;
}

export interface ClientMark {
  letter: ClientLetter;
  reasons: string[];
  /** Только кабинет своего магазина; покупателю — никогда. */
  stop: ClientStop | null;
}

interface FactsRow extends Record<string, unknown> {
  person_id: string;
  /** [опоздание, старый] по каждому наступившему платежу. */
  matured: [number, boolean][] | null;
  max_late_12m: number | null;
  active_overdue: number | null;
  closed: number | string;
  procrastinator: number | string;
  bad_debts: number | string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Литерал массива uuid для параметра `…::uuid[]`: только настоящие uuid (ревью цикла 10, п. 5). */
export function uuidArray(ids: readonly string[]): string {
  return `{${ids.filter((id) => UUID.test(id)).join(",")}}`;
}

/** Факты по людям в магазине — один запрос на весь список. */
async function loadFacts(tx: DbTx, orgId: string | null, personIds: readonly string[]) {
  const { rows } = await tx.execute<FactsRow>(sql`
    with today as (select public.app_business_today() as d),
    ct as (
      select c.id, c.person_id, c.status, c.delinquency_status,
             coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) as grace
        from public.contracts c
       where c.org_id = coalesce(${orgId}::uuid, public.app_org())
         and c.person_id = any(${uuidArray(personIds)}::uuid[])
         and c.status in ('active', 'completed', 'returned', 'written_off')
    ),
    -- materialized: опоздание (с подзапросом дня оплаты под RLS) считается и
    -- планируется один раз, а не в каждом агрегате ниже (Н-6).
    inst as materialized (
      select ct.person_id, ct.status as contract_status,
             i.due_date < (select d from today) - interval '12 months' as old,
             case
               when i.paid_amount + i.waived_amount >= i.amount then
                 case when i.paid_at is null and i.paid_amount = 0 then 0
                      else greatest(0, ${paidDaySql("i")} - i.due_date - ct.grace) end
               else (select d from today) - i.due_date - ct.grace
             end as late,
             i.paid_amount + i.waived_amount >= i.amount as settled
        from ct join public.installments i on i.contract_id = ct.id and i.is_active
       where i.due_date >= (select d from today) - interval '36 months'
         and ((i.paid_amount + i.waived_amount >= i.amount and i.due_date <= (select d from today))
              or i.due_date + ct.grace < (select d from today))
    )
    ,
    agg_inst as (
      select inst.person_id,
             pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(greatest(inst.late, 0), inst.old)) as matured,
             max(inst.late) filter (where not inst.old) as max_late_12m,
             max(inst.late) filter (where not inst.settled and inst.contract_status = 'active') as active_overdue
        from inst group by inst.person_id
    ),
    agg_ct as (
      select ct.person_id,
             count(*) filter (where ct.status = 'completed') as closed,
             count(*) filter (where ct.delinquency_status = 'procrastinator') as procrastinator,
             count(*) filter (where ct.status = 'written_off' and ct.delinquency_status = 'procrastinator') as bad_debts
        from ct group by ct.person_id
    )
    select p.person_id, ai.matured, ai.max_late_12m, ai.active_overdue,
           coalesce(ac.closed, 0) as closed, coalesce(ac.procrastinator, 0) as procrastinator,
           coalesce(ac.bad_debts, 0) as bad_debts
      from (select distinct unnest(${uuidArray(personIds)}::uuid[]) as person_id) p
      left join agg_inst ai on ai.person_id = p.person_id
      left join agg_ct ac on ac.person_id = p.person_id`);
  return rows;
}

interface StopRow extends Record<string, unknown> {
  person_id: string;
  reason: ClientStopReason;
  comment: string | null;
  set_at: Date | string;
  set_by_name: string | null;
}

/**
 * Метки людей магазина: буква с причинами и «Не оформлять». `withStop: false` —
 * для ответов, где отметки быть не должно (их и так не прочитать вне кабинета).
 */
export async function loadMarks(
  tx: DbTx,
  /** null — магазин сессии (public.app_org()). */
  orgId: string | null,
  personIds: readonly string[],
  { withStop = true }: { withStop?: boolean } = {},
): Promise<Map<string, ClientMark>> {
  const ids = [...new Set(personIds)];
  const out = new Map<string, ClientMark>();
  if (ids.length === 0) return out;
  const facts = await loadFacts(tx, orgId, ids);
  const stops = new Map<string, ClientStop>();
  if (withStop) {
    const { rows } = await tx.execute<StopRow>(sql`
      select s.person_id, s.reason, s.comment, s.set_at, u.display_name as set_by_name
        from public.org_client_stops s left join public.users u on u.id = s.set_by
       where s.org_id = coalesce(${orgId}::uuid, public.app_org()) and s.person_id = any(${uuidArray(ids)}::uuid[])`);
    for (const r of rows) {
      stops.set(r.person_id, {
        reason: r.reason,
        comment: r.comment,
        setAt: new Date(r.set_at).toISOString(),
        setByName: r.set_by_name,
      });
    }
  }
  for (const r of facts) {
    const matured: MaturedPayment[] = (r.matured ?? []).map(([late, old]) =>
      old ? { late, old: true } : late,
    );
    const { letter, reasons } = clientLetter({
      matured,
      maxLate12m: Math.max(0, r.max_late_12m ?? 0),
      closed: Number(r.closed),
      activeOverdueDays: Math.max(0, r.active_overdue ?? 0),
      procrastinator: Number(r.procrastinator),
      badDebts: Number(r.bad_debts),
      reviews: [],
    });
    out.set(r.person_id, { letter, reasons, stop: stops.get(r.person_id) ?? null });
  }
  return out;
}

/** Метка человека без фактов (на всякий случай: запрос не вернул строку). */
export const NO_MARK: ClientMark = { letter: "N", reasons: [], stop: null };

/** Метка одного человека в магазине сессии. */
export async function markOf(tx: DbTx, personId: string): Promise<ClientMark> {
  return (await loadMarks(tx, null, [personId])).get(personId) ?? NO_MARK;
}

export interface HistoryItem {
  dueDate: string;
  lateDays: number;
  settled: boolean;
}

/**
 * История платежей человека в магазине сессии для точек в карточке клиента
 * (цикл 10): те же наступившие активные платежи, что в фактах буквы, последние
 * HISTORY_MAX по дате, от старых к новым.
 */
export async function historyOf(tx: DbTx, personId: string): Promise<HistoryItem[]> {
  const { rows } = await tx.execute<{ due: string; late: number; settled: boolean }>(sql`
    with today as (select public.app_business_today() as d)
    select i.due_date::text as due,
           case when i.paid_amount + i.waived_amount >= i.amount then
                  case when i.paid_at is null and i.paid_amount = 0 then 0
                       else greatest(0, ${paidDaySql("i")} - i.due_date
                                        - coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0)) end
                else (select d from today) - i.due_date - coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0)
           end as late,
           i.paid_amount + i.waived_amount >= i.amount as settled
      from public.contracts c
      join public.installments i on i.contract_id = c.id and i.is_active
     where c.org_id = public.app_org() and c.person_id = ${personId}::uuid
       and c.status in ('active', 'completed', 'returned', 'written_off')
       and i.due_date >= (select d from today) - interval '36 months'
       and ((i.paid_amount + i.waived_amount >= i.amount and i.due_date <= (select d from today))
            or i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0) < (select d from today))
     order by i.due_date desc, i.seq desc
     limit ${HISTORY_MAX}`);
  return rows
    .map((r) => ({
      dueDate: String(r.due).slice(0, 10),
      lateDays: Math.max(0, Number(r.late)),
      settled: Boolean(r.settled),
    }))
    .reverse();
}

/** Точек истории в карточке клиента — не больше. */
export const HISTORY_MAX = 24;
