// «Отчёты» магазина (docs/08 §«Отчёты»; 11.11.2026, просьба владельца о
// «расширенной и качественной аналитике»). Один ответ на экран: портфель,
// поступления против графика по месяцам, доля платежей вовремя, сотрудники за
// текущий месяц и возраст долга (тот же расчёт, что у прогноза, —
// public.org_collections). Всё — по договорам своего магазина (RLS).
import { reportsResponseSchema } from "@rasrochka/contracts";
import { addDays, businessToday, COLLECTIONS } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { paidDaySql } from "../clients/marks";
import { errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

type Json = Record<string, unknown>;

const errors = {
  401: errorResponseSchema,
  403: errorResponseSchema,
} as const;

const num = (v: unknown) => Number(v ?? 0);

/** Первое число месяца на shift месяцев раньше («2026-11-11», 5 → «2026-06-01»). */
export function monthStart(day: string, shift = 0): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7)) - 1 - shift;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-01`;
}

export const reportRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/reports",
      {
        config: { action: "reports.view" },
        schema: {
          operationId: "getReports",
          tags: ["payments"],
          summary:
            "Отчёты: портфель, поступления против графика по месяцам, платежи вовремя, сотрудники за месяц, возраст долга",
          security: BEARER,
          response: { 200: reportsResponseSchema, ...errors },
        },
      },
      async (request) => {
        const today = businessToday();
        const first = monthStart(today, COLLECTIONS.reportMonths - 1);
        const thisMonth = monthStart(today);
        const onTimeFrom = addDays(today, -COLLECTIONS.reportOnTimeDays);
        return request.withRls(async (tx) => {
          const { rows: p } = await tx.execute<Json>(sql`
            select count(*) filter (where c.status = 'active') as active,
                   count(distinct c.person_id) filter (where c.status = 'active') as clients,
                   coalesce(sum(c.remaining_total) filter (where c.status = 'active'), 0) as remaining,
                   count(*) filter (where c.status = 'completed') as completed
              from public.contracts c
             where c.org_id = public.app_org()`);
          // Возраст долга и просрочка — как у прогноза (одно правило COLLECTIONS.agingBuckets).
          const { rows: col } = await tx.execute<{ j: Json }>(
            sql`select public.org_collections() as j`,
          );
          const j = col[0]?.j ?? {};
          const aging = ((j.aging as Json[]) ?? []).map((a) => ({
            fromDays: num(a.fromDays),
            toDays: a.toDays === null || a.toDays === undefined ? null : num(a.toDays),
            contracts: num(a.contracts),
            amountKop: num(a.amountKop),
          }));
          const { rows: months } = await tx.execute<Json>(sql`
            with m as (
              select g::date as m, (g + interval '1 month')::date as n
                from generate_series(${first}::date, ${thisMonth}::date, interval '1 month') g),
            sched as (
              select i.due_date, i.amount - i.waived_amount as amount,
                     least(i.paid_amount, i.amount - i.waived_amount) as paid
                from public.installments i join public.contracts c on c.id = i.contract_id
               where c.org_id = public.app_org() and i.is_active
                  and c.status not in ('draft', 'awaiting_signature', 'cancelled')
                 and i.due_date >= ${first}::date and i.status <> 'cancelled')
            select to_char(m.m, 'YYYY-MM') as month,
                   (select coalesce(sum(p.amount), 0) from public.payments p
                     where p.org_id = public.app_org() and p.status = 'confirmed'
                       and p.source <> 'import'
                       and p.paid_on >= m.m and p.paid_on < m.n) as collected,
                   (select coalesce(sum(s.amount), 0) from sched s
                     where s.due_date >= m.m and s.due_date < m.n) as scheduled,
                   (select coalesce(sum(s.paid), 0) from sched s
                     where s.due_date >= m.m and s.due_date < m.n) as scheduled_paid,
                   (select count(*) from public.contracts c
                     where c.org_id = public.app_org() and c.activated_at is not null and c.source <> 'import'
                  and c.status <> 'cancelled'
                       and coalesce(c.signed_on, public.app_business_day(c.activated_at)) >= m.m
                       and coalesce(c.signed_on, public.app_business_day(c.activated_at)) < m.n)
                     as new_contracts,
                   (select coalesce(sum(c.total_price), 0) from public.contracts c
                     where c.org_id = public.app_org() and c.activated_at is not null and c.source <> 'import'
                  and c.status <> 'cancelled'
                       and coalesce(c.signed_on, public.app_business_day(c.activated_at)) >= m.m
                       and coalesce(c.signed_on, public.app_business_day(c.activated_at)) < m.n)
                     as new_kop
              from m order by m.m`);
          // Текущий месяц на сегодня (5а): «Собрали по графику» — сроки с 1-го по вчера;
          // «Пришло» — те же деньги, что collected текущего месяца, платежи и взносы отдельно.
          const { rows: mtd } = await tx.execute<Json>(sql`
            select
              (select coalesce(sum(i.amount - i.waived_amount), 0)
                 from public.installments i join public.contracts c on c.id = i.contract_id
                where c.org_id = public.app_org() and i.is_active
                  and c.status not in ('draft', 'awaiting_signature', 'cancelled') and i.status <> 'cancelled'
                  and i.due_date >= ${thisMonth}::date and i.due_date < ${today}::date) as scheduled,
              (select coalesce(sum(least(i.paid_amount, i.amount - i.waived_amount)), 0)
                 from public.installments i join public.contracts c on c.id = i.contract_id
                where c.org_id = public.app_org() and i.is_active
                  and c.status not in ('draft', 'awaiting_signature', 'cancelled') and i.status <> 'cancelled'
                  and i.due_date >= ${thisMonth}::date and i.due_date < ${today}::date) as paid,
              (select coalesce(sum(p.amount) filter (where p.kind <> 'down_payment'), 0)
                 from public.payments p
                where p.org_id = public.app_org() and p.status = 'confirmed' and p.source <> 'import'
                  and p.paid_on >= ${thisMonth}::date and p.paid_on <= ${today}::date) as payments,
              (select coalesce(sum(p.amount) filter (where p.kind = 'down_payment'), 0)
                 from public.payments p
                where p.org_id = public.app_org() and p.status = 'confirmed' and p.source <> 'import'
                  and p.paid_on >= ${thisMonth}::date and p.paid_on <= ${today}::date) as down`);
          const md = mtd[0] ?? {};
          // Этап 8 «Сейфа»: «Собрали по графику» людьми — те же платежи, что в scheduled/paid.
          const { rows: mtdPeople } = await tx.execute<Json>(sql`
            select c.person_id as id, min(i.due_date)::text as first_due,
                   sum(i.amount - i.waived_amount) as due,
                   sum(least(i.paid_amount, i.amount - i.waived_amount)) as paid
              from public.installments i
              join public.contracts c on c.id = i.contract_id
             where c.org_id = public.app_org() and i.is_active
               and c.status not in ('draft', 'awaiting_signature', 'cancelled') and i.status <> 'cancelled'
               and i.due_date >= ${thisMonth}::date and i.due_date < ${today}::date
               and i.amount > i.waived_amount
             group by c.person_id
             order by min(i.due_date), c.person_id`);
          const nextMonth = monthStart(today, -1);
          // Закрыто и выдано с 1-го; ждём с сегодня до конца месяца (у идущих договоров).
          const { rows: more } = await tx.execute<Json>(sql`
            with late as (
              select distinct c.person_id from public.contracts c
               where c.org_id = public.app_org() and c.status = 'active' and c.overdue_amount > 0),
            wait as (
              select c.person_id, i.amount - i.paid_amount - i.waived_amount as open
                from public.installments i join public.contracts c on c.id = i.contract_id
               where c.org_id = public.app_org() and c.status = 'active' and i.is_active
                 -- Со сроком с сегодня до конца месяца и прошедшие, но ещё в льготных
                 -- днях (не просрочка) — иначе они выпали бы и отсюда, и из просрочки
                 -- (ревью ed7eecb; как org_forecast_rows, 0042).
                 and (i.due_date >= ${today}::date
                      or i.due_date + coalesce((c.tariff_snapshot ->> 'graceDays')::int, 0)
                           >= ${today}::date)
                 and i.due_date < ${nextMonth}::date
                 and i.paid_amount + i.waived_amount < i.amount)
            select
              (select count(*) from public.contracts c
                where c.org_id = public.app_org() and c.status = 'completed' and c.closed_at is not null
                  and public.app_business_day(c.closed_at) >= ${thisMonth}::date) as closed,
              (select coalesce(sum(c.financed_amount), 0) from public.contracts c
                where c.org_id = public.app_org() and c.activated_at is not null and c.source <> 'import'
                  and c.status <> 'cancelled'
                  and coalesce(c.signed_on, public.app_business_day(c.activated_at)) >= ${thisMonth}::date)
                as new_financed,
              (select coalesce(sum(w.open), 0) from wait w) as wait,
              (select coalesce(sum(w.open), 0) from wait w where w.person_id in (select person_id from late))
                as wait_late,
              (select count(distinct w.person_id) from wait w where w.person_id in (select person_id from late))
                as wait_late_people`);
          const mo = more[0] ?? {};
          const { rows: latePeople } = await tx.execute<Json>(sql`
            select c.person_id as id, sum(c.overdue_amount) as overdue, max(c.overdue_days) as days
              from public.contracts c
             where c.org_id = public.app_org() and c.status = 'active' and c.overdue_amount > 0
             group by c.person_id
             order by max(c.overdue_days) desc, sum(c.overdue_amount) desc, c.person_id`);
          // Имена — через функцию базы (0082): роль API persons напрямую не читает.
          const ids = [...new Set([...mtdPeople, ...latePeople].map((r) => String(r.id)))];
          const { rows: nm } = await tx.execute<{
            j: Record<string, { firstName: string; lastName: string }>;
          }>(sql`select public.org_report_names(${`{${ids.join(",")}}`}::uuid[]) as j`);
          const names = nm[0]?.j ?? {};
          const nameOf = (id: unknown) => names[String(id)] ?? { firstName: "", lastName: "" };
          // Договоры не в работе (черновик, ждёт подписи, отменён) — не в плане и не в «вовремя»
          // (ревью 5415f6e): отмена черновика не гасит его график.
          // Вовремя — оплачен полностью не позже срока (день оплаты — как у букв клиента).
          const { rows: ot } = await tx.execute<Json>(sql`
            with d as (
              select i.paid_amount + i.waived_amount >= i.amount as settled,
                     i.due_date, ${paidDaySql("i")} as paid_day
                from public.installments i join public.contracts c on c.id = i.contract_id
               where c.org_id = public.app_org() and i.is_active
                  and c.status not in ('draft', 'awaiting_signature', 'cancelled') and i.status <> 'cancelled'
                 and i.due_date > ${onTimeFrom}::date and i.due_date < ${today}::date
                 -- Целиком списанный магазином платёж — не про клиента.
                 and i.waived_amount < i.amount)
            select count(*) as due,
                   count(*) filter (where settled and paid_day <= due_date) as on_time,
                   count(*) filter (where settled and (paid_day is null or paid_day > due_date)) as late,
                   count(*) filter (where not settled) as unpaid
              from d`);
          const { rows: staff } = await tx.execute<Json>(sql`
            with acc as (
              select p.received_by as uid, sum(p.amount) as amount, count(*) as n
                from public.payments p
               where p.org_id = public.app_org() and p.status = 'confirmed'
                 and p.received_by is not null and p.paid_on >= ${thisMonth}::date
               group by 1),
            sold as (
              select c.created_by as uid, count(*) as n, sum(c.total_price) as amount
                from public.contracts c
               where c.org_id = public.app_org() and c.activated_at is not null and c.source <> 'import'
                  and c.status <> 'cancelled'
                 and c.created_by is not null
                 and coalesce(c.signed_on, public.app_business_day(c.activated_at)) >= ${thisMonth}::date
               group by 1)
            select coalesce(acc.uid, sold.uid) as uid, u.display_name,
                   coalesce(acc.amount, 0) as accepted, coalesce(acc.n, 0) as payments,
                   coalesce(sold.n, 0) as contracts, coalesce(sold.amount, 0) as contracts_kop
              from acc full join sold on sold.uid = acc.uid
              left join public.users u on u.id = coalesce(acc.uid, sold.uid)
             order by coalesce(acc.amount, 0) + coalesce(sold.amount, 0) desc`);
          const row = p[0] ?? {};
          const o = ot[0] ?? {};
          return {
            date: today,
            portfolio: {
              activeContracts: num(row.active),
              clients: num(row.clients),
              remainingKop: num(row.remaining),
              overdueKop: num(j.overdueKop),
              overdueContracts: aging.reduce((s, a) => s + a.contracts, 0),
              completedContracts: num(row.completed),
            },
            months: months.map((m) => ({
              month: String(m.month),
              collectedKop: num(m.collected),
              scheduledKop: num(m.scheduled),
              scheduledPaidKop: num(m.scheduled_paid),
              newContracts: num(m.new_contracts),
              newKop: num(m.new_kop),
            })),
            monthToDate: {
              scheduledKop: num(md.scheduled),
              paidKop: num(md.paid),
              paymentsKop: num(md.payments),
              downPaymentsKop: num(md.down),
              people: mtdPeople.map((r) => ({
                personId: String(r.id),
                ...nameOf(r.id),
                firstDue: String(r.first_due).slice(0, 10),
                dueKop: num(r.due),
                paidKop: num(r.paid),
              })),
              closedContracts: num(mo.closed),
              newFinancedKop: num(mo.new_financed),
            },
            restOfMonth: {
              until: addDays(nextMonth, -1),
              waitKop: num(mo.wait),
              fromLateKop: num(mo.wait_late),
              fromLatePeople: num(mo.wait_late_people),
            },
            overduePeople: latePeople.map((r) => ({
              personId: String(r.id),
              ...nameOf(r.id),
              overdueKop: num(r.overdue),
              overdueDays: num(r.days),
            })),
            onTime: {
              days: COLLECTIONS.reportOnTimeDays,
              due: num(o.due),
              onTime: num(o.on_time),
              late: num(o.late),
              unpaid: num(o.unpaid),
            },
            staff: staff.map((s) => ({
              userId: String(s.uid),
              name: s.display_name === null ? null : String(s.display_name),
              acceptedKop: num(s.accepted),
              payments: num(s.payments),
              contracts: num(s.contracts),
              contractsKop: num(s.contracts_kop),
            })),
            aging,
          };
        });
      },
    );
  });
};
