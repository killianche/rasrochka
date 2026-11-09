// Платежи и касса (E1.5, D-076; docs/12 §3.4). Пишут только функции базы 0017
// (security definer). Разнесение считает ядро (allocate, replayPayments) по
// порядку из снимка условий договора; база сверяет суммы. Чек клиенту — SMS
// после записи (notify/sms.ts), текст — packages/texts.
//
//   GET  /v1/org/contracts/:id/payments       платежи договора с разнесением
//   POST /v1/org/contracts/:id/payments       принять (Idempotency-Key)
//   POST /v1/org/payments/:paymentId/reverse  сторно с причиной
//   POST /v1/org/payments/:paymentId/claim    «я оплатил»: подтвердить / не нашёл
//   GET  /v1/org/payments/:paymentId/evidence скриншот перевода
//   GET  /v1/org/today                        «Сегодня»
//   GET  /v1/org/cash?date=                   касса за день по сотрудникам
//   GET  /v1/org/cash/export?month=           выгрузка для бухгалтера (Excel за месяц)
//   GET  /v1/org/members                      сотрудники (фильтр «кто оформил»)
//   POST /v1/me/contracts/:id/payment-claims  покупатель: «я оплатил»

import { createHash, randomUUID } from "node:crypto";
import {
  cashExportQuerySchema,
  cashQuerySchema,
  cashResponseSchema,
  collectionsResponseSchema,
  contractIdParamsSchema,
  downloadFileSchema,
  forecastQuerySchema,
  forecastRowsResponseSchema,
  orgMembersResponseSchema,
  type PaymentDto,
  paymentAcceptBodySchema,
  paymentCheckBodySchema,
  paymentClaimBodySchema,
  paymentClaimDecideBodySchema,
  paymentClaimResponseSchema,
  paymentIdParamsSchema,
  paymentListResponseSchema,
  paymentRejectionParamsSchema,
  paymentResultSchema,
  paymentReverseBodySchema,
  todayResponseSchema,
} from "@rasrochka/contracts";
import {
  type AllocationOrder,
  allocate,
  CoreError,
  dueNowOf,
  formatRub,
  type InstallmentRow,
  replayPayments,
} from "@rasrochka/core";
import {
  addDays,
  businessToday,
  CASH,
  COLLECTIONS,
  type ContractStatus,
  canOrg,
  collectionOrder,
  findForbiddenWords,
  OFFLINE,
  ORG_ACTION_NEEDS,
  orgCan,
  PAYMENTS,
  type ReverseReason,
  unusualPaymentTimes,
} from "@rasrochka/rules";
import { formatDate, formatTime, t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { RequestAuth } from "../auth/service";
import { type CashExport, cashExportWorkbook } from "../cash/workbook";
import { loadMarks, NO_MARK } from "../clients/marks";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { clientContractNotFound, requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import type { SmsSender } from "../notify/sms";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  412: errorResponseSchema,
  422: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const P = t.api.payments;
const notFound = () => new ApiError(404, "payment.not_found", P.notFound);
const contractNotFound = () => new ApiError(404, "contract.not_found", t.api.contracts.notFound);

/** Отказы функций 0017 — в ответы API. */
const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "payment.not_allowed", P.notAllowed),
  "22023": () => new ApiError(400, "payment.invalid", t.api.request.invalid),
  RS404: notFound,
  // payment_similar_resolve: платежа нет у этого магазина (чужой id).
  P0002: notFound,
  RS412: () => new ApiError(412, "payment.wrong_state", P.wrongState),
  RSC03: () => new ApiError(409, "payment.key_reused", P.keyReused),
  RSP01: () => new ApiError(409, "payment.allocation_mismatch", P.allocationMismatch),
  RSP02: () => new ApiError(422, "payment.exceeds_remaining", P.exceeds),
  RSP03: () => new ApiError(422, "payment.over_next", P.overNext),
  RSP04: () => new ApiError(403, "payment.reverse_not_own", P.reverseNotOwn),
  RSP05: () => new ApiError(403, "payment.reverse_too_late", P.reverseTooLate),
  RSP06: () => new ApiError(400, "payment.reason_required", P.reasonRequired),
  // Чужой договор — как несуществующий: 404, без подтверждения, что он есть.
  RSP07: clientContractNotFound,
  RSP08: () => new ApiError(429, "payment.claim_too_often", P.claimTooOften),
  RSP13: () => new ApiError(409, "payment.contract_closed", P.contractClosed),
  RSP09: () => new ApiError(422, "payment.device_time_future", P.deviceTimeFuture),
  RSP10: () =>
    new ApiError(422, "payment.device_time_old", P.deviceTimeOld(OFFLINE.acceptMaxAgeHours / 24)),
};

/**
 * Отказы приёма без сети, которые записываются владельцу (D-092): деньги у
 * кассира, сервер их не принял — договор закрыт другим приёмом, больше
 * остатка, договора нет, пролежал слишком долго. Сеть и 5xx сюда не входят:
 * телефон повторит.
 */
const OFFLINE_REJECT_STATES = new Set([
  "RS412",
  "RSP02",
  "RSP03",
  "RSP09",
  "RSP10",
  "RS404",
  "contract.not_found",
]);

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

/** Ключ повтора из заголовка (не в схеме: сгенерированный клиент проверял бы Headers как объект). */
function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new ApiError(400, "payment.idempotency_required", t.api.contracts.idempotencyRequired);
  }
  return key;
}

type Json = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const big = (v: unknown) => BigInt(String(v ?? 0));
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/**
 * Условия кассы — одни на «Кассу» дня, итог «Сегодня» и выгрузку за месяц
 * (цикл 11): принят в дни периода — даже если потом сторнирован; сторно — в
 * день сторно. Бизнес-день — по местному дню магазина (app_business_day).
 */
const acceptedIn = (from: string, to: string) =>
  sql`p.status in ('confirmed', 'reversed') and public.app_business_day(p.confirmed_at) between ${from}::date and ${to}::date`;
const reversedIn = (from: string, to: string) =>
  sql`p.status = 'reversed' and public.app_business_day(p.reversed_at) between ${from}::date and ${to}::date`;

/**
 * Касса за бизнес-день — одна на «Кассу» и итог «Сегодня» (разбор цикла 9,
 * угол 1): принято — все платежи, принятые в этот день, даже если их потом
 * сторнировали (вчерашняя касса задним числом не меняется); сторно — в день
 * сторно; итог дня = принято − сторно. `own` — только платежи этого сотрудника.
 */
async function cashDay(tx: DbTx, date: string, own: string | null) {
  const mine = sql`(${own}::uuid is null or p.received_by = ${own}::uuid)`;
  const accepted = sql`${acceptedIn(date, date)} and ${mine}`;
  const { rows: staffRows } = await tx.execute<Json>(sql`
    select p.received_by, u.display_name, m.role, sum(p.amount) as amount, count(*) as n
      from public.payments p
      left join public.users u on u.id = p.received_by
      left join public.org_members m on m.org_id = p.org_id and m.user_id = p.received_by
     where ${accepted} and p.received_by is not null
     group by p.received_by, u.display_name, m.role order by sum(p.amount) desc`);
  const { rows: methods } = await tx.execute<Json>(sql`
    select p.method, sum(p.amount) as amount, count(*) as n from public.payments p
     where ${accepted} group by p.method order by sum(p.amount) desc`);
  const { rows: reversed } = await tx.execute<Json>(sql`
    select coalesce(sum(p.amount), 0) as amount, count(*) as n from public.payments p
     where ${reversedIn(date, date)} and ${mine}`);
  const totalKop = methods.reduce((sum, m) => sum + num(m.amount), 0);
  const reversedKop = num(reversed[0]?.amount);
  return {
    totalKop,
    count: methods.reduce((sum, m) => sum + num(m.n), 0),
    reversedKop,
    reversedCount: num(reversed[0]?.n),
    netKop: totalKop - reversedKop,
    byMethod: methods.map((m) => ({
      method: String(m.method),
      amountKop: num(m.amount),
      count: num(m.n),
    })),
    byStaff: staffRows.map((r) => ({
      userId: String(r.received_by),
      name: str(r.display_name),
      role: str(r.role),
      amountKop: num(r.amount),
      count: num(r.n),
    })),
  };
}
/** Сторно за день списком (разбор цикла 13, Б-3) — те же условия reversedIn, что итог. */
async function cashReversals(tx: DbTx, date: string, own: string | null) {
  const { rows } = await tx.execute<Json>(sql`
    select p.id, p.contract_id, c.number, p.amount, p.reversal_code, p.reversal_reason,
           ub.display_name as by_name, ur.display_name as received_name, p.reversed_at
      from public.payments p
      join public.contracts c on c.id = p.contract_id
      left join public.users ub on ub.id = p.reversed_by
      left join public.users ur on ur.id = p.received_by
     where ${reversedIn(date, date)} and (${own}::uuid is null or p.received_by = ${own}::uuid)
     order by p.reversed_at desc limit 100`);
  return rows.map((r) => ({
    paymentId: String(r.id),
    contractId: String(r.contract_id),
    number: String(r.number),
    amountKop: num(r.amount),
    reasonCode: str(r.reversal_code),
    reason: str(r.reversal_reason),
    byName: str(r.by_name),
    receivedByName: str(r.received_name),
    at: iso(r.reversed_at),
  }));
}

/** Месяц «YYYY-MM» → первый и последний день, но не дальше сегодняшнего. */
function exportPeriod(month: string, today: string): { from: string; to: string } | null {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const [ty, tm] = today.split("-").map(Number) as [number, number];
  const back = (ty - y) * 12 + (tm - m);
  if (back < 0 || back > CASH.exportMonthsBack) return null;
  const from = `${month}-01`;
  const last = addDays(`${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}-01`, -1);
  return { from, to: last < today ? last : today };
}

/**
 * Выгрузка за период (цикл 11, Д-8): итоги дня — та же cashDay, строки — те же
 * условия (acceptedIn, reversedIn). Только свой магазин (RLS и org_id), без
 * паспортов: из persons — только имя.
 */
async function cashExport(tx: DbTx, from: string, to: string): Promise<CashExport> {
  const E = t.cash.export;
  const days: CashExport["days"] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const c = await cashDay(tx, d, null);
    days.push({
      day: d,
      acceptedKop: BigInt(c.totalKop),
      acceptedCount: c.count,
      reversedKop: BigInt(c.reversedKop),
      reversedCount: c.reversedCount,
    });
  }
  const mineOrg = sql`p.org_id = public.app_org()`;
  const { rows: pays } = await tx.execute<Json>(sql`
    select public.app_business_day(p.confirmed_at) as day, p.confirmed_at, c.id as contract_id,
           c.number, p.amount, p.method, p.kind, p.status, u.display_name as received_by
      from public.payments p
      join public.contracts c on c.id = p.contract_id
      left join public.users u on u.id = p.received_by
     where ${acceptedIn(from, to)} and ${mineOrg}
     order by p.confirmed_at, c.number`);
  const { rows: revs } = await tx.execute<Json>(sql`
    select public.app_business_day(p.reversed_at) as day,
           public.app_business_day(p.confirmed_at) as accepted_day, c.id as contract_id, c.number,
           p.amount, p.reversal_code, p.reversal_reason, u.display_name as reversed_by
      from public.payments p
      join public.contracts c on c.id = p.contract_id
      left join public.users u on u.id = p.reversed_by
     where ${reversedIn(from, to)} and ${mineOrg}
     order by p.reversed_at, c.number`);
  const { rows: adjs } = await tx.execute<Json>(sql`
    select public.app_business_day(a.created_at) as day, c.id as contract_id, c.number,
           a.kind, a.amount, a.reason
      from public.contract_adjustments a
      join public.contracts c on c.id = a.contract_id
     where c.org_id = public.app_org() and a.amount > 0
       and public.app_business_day(a.created_at) between ${from}::date and ${to}::date
     order by a.created_at, c.number`);
  const { rows: deals } = await tx.execute<Json>(sql`
    select coalesce(c.signed_on, public.app_business_day(c.activated_at)) as signed_on,
           c.id as contract_id, c.number, c.cash_price, c.down_payment, c.markup_amount, c.total_price,
           c.term_months, c.remaining_total, c.status,
           (select string_agg(case when i.qty > 1 then i.name || ' × ' || i.qty else i.name end, '; '
                              order by i.name)
              from public.contract_items i where i.contract_id = c.id) as goods
      from public.contracts c
     where c.org_id = public.app_org() and c.activated_at is not null
       and public.app_business_day(c.activated_at) between ${from}::date and ${to}::date
     order by c.activated_at, c.number`);
  const ids = [...new Set([...pays, ...revs, ...adjs, ...deals].map((r) => String(r.contract_id)))];
  const { rows: names } = await tx.execute<{ contract_id: string; buyer: string }>(
    sql`select * from public.org_cash_export_buyers(${`{${ids.join(",")}}`}::uuid[])`,
  );
  const buyers = new Map(names.map((n) => [String(n.contract_id), String(n.buyer)]));
  const buyerOf = (r: Json) => buyers.get(String(r.contract_id)) ?? "";
  const reverseReasons = t.payments.reverse.reasons as Record<string, string>;
  return {
    days,
    payments: pays.map((r) => ({
      day: day(r.day),
      time: formatTime(String(r.confirmed_at)),
      contract: String(r.number),
      buyer: buyerOf(r),
      amountKop: big(r.amount),
      method: t.payments.method[r.method as keyof typeof t.payments.method] ?? String(r.method),
      kind: t.payments.kind[r.kind as keyof typeof t.payments.kind] ?? String(r.kind),
      receivedBy: str(r.received_by) ?? "",
      reversed: r.status === "reversed",
    })),
    reversals: revs.map((r) => ({
      day: day(r.day),
      acceptedDay: day(r.accepted_day),
      contract: String(r.number),
      buyer: buyerOf(r),
      amountKop: big(r.amount),
      reason:
        r.reversal_code === "other" || r.reversal_code === null
          ? (str(r.reversal_reason) ?? "")
          : (reverseReasons[String(r.reversal_code)] ?? String(r.reversal_code)),
      by: str(r.reversed_by) ?? "",
    })),
    adjustments: adjs.map((r) => ({
      day: day(r.day),
      contract: String(r.number),
      buyer: buyerOf(r),
      kind: E.adjustmentKind[String(r.kind)] ?? String(r.kind),
      amountKop: big(r.amount),
      reason: str(r.reason) ?? "",
    })),
    contracts: deals.map((r) => ({
      signedOn: day(r.signed_on),
      number: String(r.number),
      buyer: buyerOf(r),
      goods: str(r.goods) ?? "",
      priceKop: big(r.cash_price),
      downKop: big(r.down_payment),
      markupKop: big(r.markup_amount),
      totalKop: big(r.total_price),
      termMonths: num(r.term_months),
      remainingKop: big(r.remaining_total),
      status: t.contracts.status[r.status as ContractStatus] ?? String(r.status),
    })),
  };
}

const iso = (v: unknown) => new Date(String(v)).toISOString();
const day = (v: unknown) => String(v).slice(0, 10);

/** Может ли этот сотрудник сделать сторно платежа (PAYMENTS.reverse). */
function canReverse(auth: RequestAuth, p: Json): boolean {
  if (p.status !== "confirmed" || p.kind !== "regular" || auth.role === null) return false;
  if (!PAYMENTS.reverse.contractStatuses.includes(p.contract_status as ContractStatus))
    return false;
  const { anyRoles, ownRoles, ownDays } = PAYMENTS.reverse;
  if (anyRoles.includes(auth.role)) return true;
  return (
    ownRoles.includes(auth.role) &&
    p.received_by === auth.userId &&
    p.confirmed_day !== null &&
    day(p.confirmed_day) >= addDays(businessToday(), -ownDays)
  );
}

const PAYMENT_SELECT = sql`
  select p.id, p.contract_id, p.amount, p.paid_on, p.method, p.source, p.status, p.kind,
         p.created_at, p.received_by, u.display_name as received_by_name, p.comment,
         p.reject_reason, p.reversed_at, p.reversal_code, p.reversal_reason,
         p.device_recorded_at, p.similar_to, p.similar_status,
         p.evidence_file_id is not null as has_evidence, public.app_business_day(p.confirmed_at) as confirmed_day,
         (select c.status from public.contracts c where c.id = p.contract_id) as contract_status,
         coalesce((select jsonb_agg(jsonb_build_object('seq', i.seq, 'amountKop', a.amount) order by i.seq)
                     from public.payment_allocations a join public.installments i on i.id = a.installment_id
                    where a.payment_id = p.id), '[]'::jsonb) as allocations
    from public.payments p left join public.users u on u.id = p.received_by`;

function toPayment(auth: RequestAuth, r: Json): PaymentDto {
  return {
    id: String(r.id),
    contractId: String(r.contract_id),
    amountKop: num(r.amount),
    paidOn: day(r.paid_on),
    method: String(r.method),
    source: r.source as PaymentDto["source"],
    status: r.status as PaymentDto["status"],
    kind: r.kind as PaymentDto["kind"],
    createdAt: iso(r.created_at),
    receivedById: str(r.received_by),
    receivedByName: str(r.received_by_name),
    comment: str(r.comment),
    rejectReason: str(r.reject_reason),
    reversedAt: r.reversed_at ? iso(r.reversed_at) : null,
    reversalCode: (r.reversal_code as ReverseReason | null) ?? null,
    reversalReason: str(r.reversal_reason),
    hasEvidence: Boolean(r.has_evidence),
    allocations: (r.allocations as { seq: number; amountKop: number }[]).map((a) => ({
      seq: num(a.seq),
      amountKop: num(a.amountKop),
    })),
    canReverse: canReverse(auth, r),
    deviceAt: r.device_recorded_at ? iso(r.device_recorded_at) : null,
    similarTo: str(r.similar_to),
    similarStatus: (r.similar_status as PaymentDto["similarStatus"]) ?? null,
  };
}

async function loadPayment(tx: DbTx, auth: RequestAuth, id: string): Promise<PaymentDto> {
  const { rows } = await tx.execute<Json>(sql`${PAYMENT_SELECT} where p.id = ${id}::uuid`);
  const row = rows[0];
  if (row === undefined) throw notFound();
  return toPayment(auth, row);
}

/** Договор своего магазина для расчёта: остаток, порядок разнесения, график. */
interface ContractState {
  id: string;
  number: string;
  status: string;
  remaining: bigint;
  orgName: string;
  order: AllocationOrder;
  rows: InstallmentRow[];
}

async function contractState(tx: DbTx, contractId: string): Promise<ContractState> {
  const { rows } = await tx.execute<Json>(sql`
    select c.id, c.number, c.status, c.remaining_total, o.name as org_name,
           coalesce(c.tariff_snapshot ->> 'allocationOrder', 'fifo') as allocation_order,
           coalesce((select jsonb_agg(jsonb_build_object('seq', i.seq, 'due', i.due_date,
                                       'amount', i.amount - i.waived_amount, 'paid', i.paid_amount)
                                     order by i.due_date, i.seq)
                       from public.installments i where i.contract_id = c.id and i.is_active), '[]'::jsonb)
             as installments
      from public.contracts c join public.orgs o on o.id = c.org_id
     where c.id = ${contractId}::uuid`);
  const c = rows[0];
  if (c === undefined) throw new ApiError(404, "contract.not_found", t.api.contracts.notFound);
  return {
    id: String(c.id),
    number: String(c.number),
    status: String(c.status),
    remaining: big(c.remaining_total),
    orgName: String(c.org_name),
    order: c.allocation_order === "from_end" ? "from_end" : "fifo",
    rows: (c.installments as Json[]).map((i) => ({
      seq: num(i.seq),
      due: day(i.due),
      amount: big(i.amount),
      paid: big(i.paid),
    })),
  };
}

/**
 * Замок договора в этой транзакции — до чтения графика: параллельные операции
 * одного договора идут по очереди, разнесение и чек — по свежим данным.
 */
/** «Проверьте» (D-092): открытые похожие приёмы и непринятые приёмы без сети (функция базы). */
async function loadChecks(tx: DbTx) {
  const { rows } = await tx.execute<{ j: { similar: Json[]; rejected: Json[] } }>(
    sql`select public.org_today_checks() as j`,
  );
  const j = rows[0]?.j ?? { similar: [], rejected: [] };
  const client = (r: Json) =>
    r.lastName ? { lastName: String(r.lastName), firstName: String(r.firstName) } : null;
  const common = (r: Json) => ({
    id: String(r.id),
    contractId: str(r.contractId),
    number: str(r.number),
    client: client(r),
    amountKop: num(r.amount),
  });
  return [
    ...j.rejected.map((r) => ({
      kind: "rejected" as const,
      ...common(r),
      first: null,
      second: { by: str(r.by2), at: iso(r.at2), offline: true },
      code: str(r.code),
    })),
    ...j.similar.map((r) => ({
      kind: "similar" as const,
      ...common(r),
      first: { by: str(r.by1), at: iso(r.at1), offline: Boolean(r.off1) },
      second: { by: str(r.by2), at: iso(r.at2), offline: Boolean(r.off2) },
      code: null,
    })),
  ];
}

async function lockContract(tx: DbTx, contractId: string | null, paymentId: string | null) {
  const { rows } = await tx.execute<{ id: string }>(
    sql`select public.payment_lock(${contractId}::uuid, ${paymentId}::uuid) as id`,
  );
  return String(rows[0]?.id);
}

/** Разнести сумму ядром; больше остатка — отказ языком ядра. */
function allocationsFor(state: ContractState, amount: bigint) {
  try {
    return allocate(state.rows, amount, state.order).allocations.map((a) => ({
      seq: a.seq,
      amount: Number(a.amount),
    }));
  } catch (error) {
    if (error instanceof CoreError) {
      throw new ApiError(422, "payment.exceeds_remaining", P.exceeds, [
        { field: "body.amountKop", code: error.code, message: error.message },
      ]);
    }
    throw error;
  }
}

function receiptText(state: ContractState, amount: bigint): string {
  const left = state.remaining - amount;
  return left === 0n
    ? t.payments.receipt.smsPaidOff(formatRub(amount), state.orgName, state.number)
    : t.payments.receipt.sms(formatRub(amount), state.orgName, state.number, formatRub(left));
}

export interface PaymentRoutesOptions {
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  sms: SmsSender | null;
}

export const paymentRoutes: FastifyPluginAsyncZod<PaymentRoutesOptions> = async (
  app,
  { authenticate, storage, sms },
) => {
  /** Отправить чек из очереди и отметить итог; сбой отправки платёж не отменяет. */
  const sendReceipt = async (request: FastifyRequest, notificationId: string | null) => {
    if (notificationId === null || sms === null) return false;
    const { rows } = await request.withRls((tx) =>
      tx.execute<Json>(sql`select n.phone, n.payload ->> 'text' as text from public.notifications n
                            where n.id = ${notificationId}::uuid`),
    );
    const n = rows[0];
    if (n === undefined) return false;
    const result = await sms
      .send(String(n.phone), String(n.text))
      .catch((e: unknown) => ({ ok: false, providerId: undefined, error: String(e) }));
    await request
      .withRls((tx) =>
        tx.execute(sql`select public.payment_receipt_sent(${notificationId}::uuid, ${result.ok},
                        ${result.providerId ?? null}, ${result.error ?? null})`),
      )
      .catch((e: unknown) => request.log.warn({ err: e }, "чек: не отмечен"));
    return result.ok;
  };

  /** Что стало с чеком этого платежа: по записи уведомления (payment_receipt_sent). */
  const receiptOf = async (request: FastifyRequest, paymentId: string) => {
    // Первое уведомление платежа — чек приёма; SMS о сторно пишется позже с тем же кодом.
    const { rows } = await request.withRls((tx) =>
      tx.execute<{ status: string }>(sql`select n.status from public.notifications n
         where n.code = 'payment.receipt' and n.payload ->> 'paymentId' = ${paymentId}
         order by n.created_at, n.id limit 1`),
    );
    const status = rows[0]?.status;
    if (status === undefined) return "noPhone" as const;
    if (status === "sent" || status === "delivered") return "sent" as const;
    // Первый запрос ещё отправляет SMS — не «не ушёл», а «отправляется».
    return status === "queued" ? ("sending" as const) : ("failed" as const);
  };

  /** Результат операции с платежом: сам платёж, остаток, чек. */
  const resultOf = async (
    request: FastifyRequest,
    paymentId: string,
    out: { notificationId: string | null; replay: boolean },
  ) => {
    const auth = authOf(request);
    // Повтор с тем же ключом (обрыв связи): чек уже ушёл с первым запросом —
    // отвечаем, что с ним стало, а не «нет телефона» (разбор цикла 6, В-9).
    const receipt: "sent" | "sending" | "failed" | "noPhone" = out.replay
      ? await receiptOf(request, paymentId)
      : out.notificationId === null
        ? "noPhone"
        : (await sendReceipt(request, out.notificationId))
          ? "sent"
          : "failed";
    return request.withRls(async (tx) => {
      const payment = await loadPayment(tx, auth, paymentId);
      const { rows } = await tx.execute<Json>(
        sql`select remaining_total, status from public.contracts where id = ${payment.contractId}::uuid`,
      );
      const c = rows[0] ?? {};
      return {
        payment,
        remainingKop: num(c.remaining_total),
        completed: c.status === "completed",
        receiptSent: receipt === "sent",
        receipt,
        replay: out.replay,
      };
    });
  };

  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/contracts/:id/payments",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "listContractPayments",
          tags: ["payments"],
          summary: "Платежи договора с разнесением; canReverse — можно ли этому сотруднику сторно",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: paymentListResponseSchema, ...errors },
        },
      },
      async (request) => {
        const auth = authOf(request);
        const rows = await request.withRls(async (tx) => {
          // Договор не свой (RLS) — 404, а не пустой список: так же, как карточка договора.
          const { rows: own } = await tx.execute(
            sql`select 1 from public.contracts where id = ${request.params.id}::uuid`,
          );
          if (own.length === 0) throw contractNotFound();
          const { rows } = await tx.execute<Json>(sql`${PAYMENT_SELECT}
            where p.contract_id = ${request.params.id}::uuid order by p.created_at desc, p.id`);
          return rows;
        });
        return { items: rows.map((r) => toPayment(auth, r)) };
      },
    );

    org.post(
      "/org/contracts/:id/payments",
      {
        config: { action: "payments.accept" },
        schema: {
          operationId: "acceptPayment",
          tags: ["payments"],
          summary:
            "Принять платёж: сумма не больше остатка, разнесение — по условиям договора; чек клиенту SMS",
          description:
            "Обязателен заголовок Idempotency-Key (UUID, один на нажатие «Принять»). Повтор с тем же ключом, суммой и способом — тот же платёж (replay: true); с другими — 409 payment.key_reused.",
          security: BEARER,
          params: contractIdParamsSchema,
          body: paymentAcceptBodySchema,
          response: { 200: paymentResultSchema, ...errors },
        },
      },
      async (request) => {
        staffOf(authOf(request));
        const key = idempotencyKey(request);
        const amount = BigInt(request.body.amountKop);
        const deviceAt = request.body.deviceAt ?? null;
        const deviceId = request.body.deviceId ?? null;
        // Две разные оплаты одного договора одновременно: вторая считала
        // разнесение до первой — база откажет (RSP01), считаем ещё раз.
        for (let attempt = 0; ; attempt += 1) {
          try {
            const out = await request.withRls(async (tx) => {
              await lockContract(tx, request.params.id, null);
              const state = await contractState(tx, request.params.id);
              // Необычная сумма (цикл 13, разбор Б): без подтверждения — 409.
              // Повтор с тем же ключом не проверяем: график уже другой.
              if (request.body.confirmUnusual !== true && state.status === "active") {
                const { rows: seen } = await tx.execute(
                  sql`select 1 from public.payments where idempotency_key = ${key}::uuid`,
                );
                const due = dueNowOf(state.rows, businessToday());
                const times = unusualPaymentTimes(Number(amount), Number(due));
                if (seen.length === 0 && times !== null) {
                  throw new ApiError(
                    409,
                    "payment.unusual_amount",
                    P.unusualAmount(times, formatRub(due)),
                  );
                }
              }
              const allocations =
                state.status === "active" && amount <= state.remaining
                  ? allocationsFor(state, amount)
                  : [];
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.payment_accept(${state.id}::uuid, ${amount}, ${request.body.method},
                      ${key}::uuid, ${JSON.stringify(allocations)}::jsonb,
                      ${request.body.comment ?? null}, ${receiptText(state, amount)},
                      ${deviceAt}::timestamptz, ${deviceId}::uuid) as r`,
              );
              return rows[0]?.r ?? {};
            });
            return await resultOf(request, String(out.paymentId), {
              notificationId: str(out.notificationId),
              replay: Boolean(out.replay),
            });
          } catch (error) {
            if (attempt === 0 && sqlState(error) === "RSP01") continue;
            // Приём без сети не принят по делу — записать владельцу, не терять молча (D-092).
            const state = sqlState(error) ?? (error instanceof ApiError ? error.code : "");
            if (deviceAt !== null && OFFLINE_REJECT_STATES.has(state ?? "")) {
              await request
                .withRls((tx) =>
                  tx.execute(sql`select public.payment_rejection_record(${request.params.id}::uuid,
                    ${amount}, ${request.body.method}, ${key}::uuid, ${deviceAt}::timestamptz,
                    ${deviceId}::uuid, ${state}) as id`),
                )
                .catch(() => undefined);
            }
            rethrow(error);
          }
        }
      },
    );

    org.post(
      "/org/payments/:paymentId/reverse",
      {
        config: { action: "payments.reverse" },
        schema: {
          operationId: "reversePayment",
          tags: ["payments"],
          summary:
            "Сторно с причиной: платёж остаётся в журнале, остальные платежи разносятся заново; клиенту SMS",
          security: BEARER,
          params: paymentIdParamsSchema,
          body: paymentReverseBodySchema,
          response: { 200: paymentResultSchema, ...errors },
        },
      },
      async (request) => {
        const auth = authOf(request);
        staffOf(auth);
        const { paymentId } = request.params;
        const { reason, text } = request.body;
        if (PAYMENTS.reverse.textRequiredFor.includes(reason) && !text) {
          throw new ApiError(400, "payment.reason_required", P.reasonRequired, [
            { field: "body.text", code: "required", message: P.reasonRequired },
          ]);
        }
        const out = await request
          .withRls(async (tx) => {
            await lockContract(tx, null, paymentId);
            const { rows } = await tx.execute<Json>(
              sql`select contract_id, amount, paid_on from public.payments where id = ${paymentId}::uuid`,
            );
            const target = rows[0];
            if (target === undefined) throw notFound();
            const state = await contractState(tx, String(target.contract_id));
            const { rows: others } = await tx.execute<Json>(
              sql`select id, amount from public.payments
                   where contract_id = ${state.id}::uuid and status = 'confirmed' and kind = 'regular'
                     and id <> ${paymentId}::uuid
                   order by created_at, id`,
            );
            const replay = replayPayments(
              state.rows,
              others.map((p) => ({ id: String(p.id), amount: big(p.amount) })),
              state.order,
            );
            const allocations = Object.fromEntries(
              replay.payments.map((p) => [
                p.id,
                p.allocations.map((a) => ({ seq: a.seq, amount: Number(a.amount) })),
              ]),
            );
            // В SMS клиенту — название причины; свой текст — только для «другое»
            // и без запрещённых слов (ревью E1.5а, п. 7).
            const label =
              reason === "other" && text && findForbiddenWords(text).length === 0
                ? text.slice(0, 100)
                : t.payments.reverse.reasons[reason];
            const notice = t.payments.receipt.reversedSms(
              formatRub(big(target.amount)),
              formatDate(day(target.paid_on)),
              state.orgName,
              label,
            );
            const res = await tx.execute<{ r: Json }>(
              sql`select public.payment_reverse(${paymentId}::uuid, ${reason}, ${text ?? null},
                    ${JSON.stringify(allocations)}::jsonb, ${notice}) as r`,
            );
            return res.rows[0]?.r ?? {};
          })
          .catch(rethrow);
        // Повтор того же сторно (ответ потерялся) — база вернула replay (0024).
        return resultOf(request, paymentId, {
          notificationId: str(out.notificationId),
          replay: Boolean(out.replay),
        });
      },
    );

    org.post(
      "/org/payments/:paymentId/similar",
      {
        config: { action: "payments.reviewSimilar" },
        schema: {
          operationId: "resolveSimilarPayment",
          tags: ["payments"],
          summary:
            "«Это разные платежи» (D-092): похожий приём — настоящий, с причиной; «Сторно второго» — обычное сторно",
          security: BEARER,
          params: paymentIdParamsSchema,
          body: paymentCheckBodySchema,
          response: { 204: z.null(), ...errors },
        },
      },
      async (request, reply) => {
        staffOf(authOf(request));
        await request
          .withRls((tx) =>
            tx.execute(sql`select public.payment_similar_resolve(${request.params.paymentId}::uuid,
                             ${request.body.note})`),
          )
          .catch(rethrow);
        return reply.code(204).send(null);
      },
    );

    org.post(
      "/org/payment-rejections/:id/resolve",
      {
        config: { action: "payments.reviewSimilar" },
        schema: {
          operationId: "resolvePaymentRejection",
          tags: ["payments"],
          summary:
            "«Разобрался» (D-092): приём без сети, который сервер не принял, — деньги вернули клиенту или внесли иначе",
          security: BEARER,
          params: paymentRejectionParamsSchema,
          body: paymentCheckBodySchema,
          response: { 204: z.null(), ...errors },
        },
      },
      async (request, reply) => {
        staffOf(authOf(request));
        await request
          .withRls(async (tx) => {
            // Функция базы чужое не трогает, но молчит; чужой или неизвестный id — 404.
            const { rows } = await tx.execute<{ found: boolean }>(
              sql`select exists (select 1 from public.payment_rejections
                                  where id = ${request.params.id}::uuid) as found`,
            );
            if (!rows[0]?.found) throw notFound();
            await tx.execute(sql`select public.payment_rejection_resolve(${request.params.id}::uuid,
                                   ${request.body.note})`);
          })
          .catch(rethrow);
        return reply.code(204).send(null);
      },
    );

    org.post(
      "/org/payments/:paymentId/claim",
      {
        config: { action: "payments.confirmClaim" },
        schema: {
          operationId: "decidePaymentClaim",
          tags: ["payments"],
          summary:
            "«Клиент сообщил об оплате»: подтвердить (разнесение, чек) или «не нашёл» с причиной",
          security: BEARER,
          params: paymentIdParamsSchema,
          body: paymentClaimDecideBodySchema,
          response: { 200: paymentResultSchema, ...errors },
        },
      },
      async (request) => {
        staffOf(authOf(request));
        const { paymentId } = request.params;
        const confirm = request.body.decision === "confirm";
        if (!confirm && !request.body.reason) {
          throw new ApiError(400, "payment.reason_required", P.reasonRequired, [
            { field: "body.reason", code: "required", message: P.reasonRequired },
          ]);
        }
        const out = await request
          .withRls(async (tx) => {
            await lockContract(tx, null, paymentId);
            const { rows } = await tx.execute<Json>(
              sql`select contract_id, amount, status from public.payments where id = ${paymentId}::uuid`,
            );
            const target = rows[0];
            if (target === undefined) throw notFound();
            const state = await contractState(tx, String(target.contract_id));
            const amount = big(target.amount);
            const pending = target.status === "pending";
            const allocations =
              confirm && pending && state.status === "active" && amount <= state.remaining
                ? allocationsFor(state, amount)
                : [];
            const res = await tx.execute<{ r: Json }>(
              sql`select public.payment_claim_decide(${paymentId}::uuid, ${confirm},
                    ${request.body.reason ?? null}, ${JSON.stringify(allocations)}::jsonb,
                    ${confirm ? receiptText(state, amount) : null}) as r`,
            );
            return res.rows[0]?.r ?? {};
          })
          .catch(rethrow);
        return resultOf(request, paymentId, {
          notificationId: str(out.notificationId),
          replay: Boolean(out.replay),
        });
      },
    );

    org.get(
      "/org/payments/:paymentId/evidence",
      {
        config: { action: "payments.confirmClaim" },
        schema: {
          operationId: "getPaymentEvidence",
          tags: ["payments"],
          summary: "Скриншот перевода, который прислал покупатель",
          security: BEARER,
          params: paymentIdParamsSchema,
          response: {
            200: z.any().meta({ description: "Картинка (JPEG, PNG или WebP)" }),
            ...errors,
          },
        },
      },
      async (request, reply) => {
        const { rows } = await request.withRls((tx) =>
          tx.execute<Json>(sql`select f.key, f.mime from public.payments p
                                 join public.files f on f.id = p.evidence_file_id
                                where p.id = ${request.params.paymentId}::uuid`),
        );
        const file = rows[0];
        if (file === undefined) throw notFound();
        const bytes = await storage.get(String(file.key));
        if (bytes === null) throw notFound();
        return reply
          .header("content-type", String(file.mime))
          .header("cache-control", "no-store, private")
          .header("x-content-type-options", "nosniff")
          .send(bytes);
      },
    );

    org.get(
      "/org/members",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "listOrgMembers",
          tags: ["orgs"],
          summary: "Сотрудники магазина: имя и роль — для фильтра «кто оформил» и кассы",
          security: BEARER,
          response: { 200: orgMembersResponseSchema, ...errors },
        },
      },
      async (request) => {
        staffOf(authOf(request));
        const { rows } = await request.withRls((tx) =>
          tx.execute<Json>(sql`select m.user_id, u.display_name, m.role from public.org_members m
                                 left join public.users u on u.id = m.user_id
                                where m.status = 'active' and m.org_id = public.app_org()
                                order by m.role, u.display_name`),
        );
        return {
          items: rows.map((r) => ({
            userId: String(r.user_id),
            name: str(r.display_name),
            role: r.role as "owner" | "manager" | "cashier" | "viewer",
          })),
        };
      },
    );

    org.get(
      "/org/today",
      {
        config: { action: "today.view" },
        schema: {
          operationId: "getToday",
          tags: ["payments"],
          summary: "«Сегодня»: сообщили об оплате, просрочка, ждём сегодня, итог дня",
          security: BEARER,
          response: { 200: todayResponseSchema, ...errors },
        },
      },
      async (request) => {
        const auth = authOf(request);
        const staff = staffOf(auth);
        const today = businessToday();
        const allStaff = CASH.allStaffRoles.includes(staff.role);
        return request.withRls(async (tx) => {
          const { rows } = await tx.execute<{ j: Json }>(sql`select public.org_today() as j`);
          const j = rows[0]?.j ?? {};
          // Итог дня — та же касса, что на странице «Касса» (принято − сторно).
          const dayCash = await cashDay(tx, today, allStaff ? null : staff.userId);
          type Client = {
            personId: string;
            lastName: string;
            firstName: string;
            phone: string | null;
          };
          const contracts = (j.contracts as Json[]) ?? [];
          const claimRows = (j.claims as Json[]) ?? [];
          // Буква клиента (цикл 10) — один запрос фактов на всех людей экрана.
          const people = await loadMarks(tx, null, [
            ...contracts.map((c) => String((c.client as Client).personId)),
            ...claimRows.map((c) => String((c.client as Client).personId)),
          ]);
          const withMark = (c: Client) => ({ ...c, mark: people.get(c.personId) ?? NO_MARK });
          const row = (c: Json) => ({
            contractId: String(c.contractId),
            number: String(c.number),
            client: withMark(c.client as Client),
            dueKop: num(c.overdueKop) > 0 ? num(c.overdueKop) : num(c.nextDueKop),
            dueDate: c.nextDueDate ? day(c.nextDueDate) : null,
            overdueKop: num(c.overdueKop),
            overdueDays: num(c.overdueDays),
            remainingKop: num(c.remainingKop),
            hardshipOpen: false,
            remindedToday: 0,
          });
          // «Просит отсрочку» (E1.10) — только факт открытого заявления, без объяснения.
          const { rows: hardshipRows } = await tx.execute<{ ids: string[] | null }>(
            sql`select public.org_hardship_open_contracts() as ids`,
          );
          const asking = new Set((hardshipRows[0]?.ids ?? []).map(String));
          // «Напоминали сегодня» (E1.11) — по журналу договора.
          const { rows: remindRows } = await tx.execute<{ j: Record<string, number> | null }>(
            sql`select public.org_reminded_today() as j`,
          );
          const reminded = remindRows[0]?.j ?? {};
          const marks = (c: Json) => ({
            hardshipOpen: asking.has(String(c.contractId)),
            remindedToday: Number(reminded[String(c.contractId)] ?? 0),
          });
          // Первые шаги (В-1): по одной строке на вопрос, под RLS магазина.
          const { rows: setupRows } = await tx.execute<Json>(sql`
            select exists (select 1 from public.tariffs where is_active) as tariffs,
                   exists (select 1 from public.org_payment_details
                            where sbp_phone is not null or card_number is not null) as payment_details,
                   exists (select 1 from public.products where archived_at is null) as products,
                   exists (select 1 from public.org_clients) as clients,
                   exists (select 1 from public.contracts where status <> 'draft') as contracts,
                   (select count(*) from public.org_members where org_id = public.app_org()) > 1 as staff`);
          const setup = setupRows[0] ?? {};
          // «Клиент не подтвердил» (D-081): «Это не я» на договоре, который ждёт подтверждения.
          const { rows: disputeRows } = await tx.execute<{ j: Json[] }>(
            sql`select public.org_today_disputes() as j`,
          );
          const disputes = disputeRows[0]?.j ?? [];
          // «Проверьте» (D-092): похожие приёмы и приёмы без сети, которые сервер не принял.
          // Магазину «только чтение» (приостановлен, отклонён) решать нечего — и
          // функция базы откажет: без проверки статуса «Сегодня» падало с 500.
          const reviewable =
            canOrg(staff.role, "payments.reviewSimilar") &&
            orgCan(auth.orgStatus ?? null, ORG_ACTION_NEEDS["payments.reviewSimilar"]);
          const checks = reviewable ? await loadChecks(tx) : [];
          // Мини-график (цикл 10): пришло по дням — подтверждённые, без сторно; своя касса — свои.
          const own = allStaff ? null : staff.userId;
          const { rows: dayRows } = await tx.execute<{ d: string; amount: string | number }>(sql`
            select g.d::text as d,
                   coalesce((select sum(p.amount) from public.payments p
                              where p.status = 'confirmed'
                                and public.app_business_day(p.confirmed_at) = g.d
                                and (${own}::uuid is null or p.received_by = ${own}::uuid)), 0) as amount
              from generate_series(${today}::date - (2 * ${COLLECTIONS.sparkDays} - 1), ${today}::date, interval '1 day') g(d)
             order by g.d`);
          // Первые sparkDays — прошлый период (пунктир, цикл 11), остальные — текущий.
          const sparkDays = dayRows.map((r) => ({
            date: String(r.d).slice(0, 10),
            amountKop: num(r.amount),
          }));
          return {
            checks,
            days: sparkDays.slice(COLLECTIONS.sparkDays),
            previousDays: sparkDays.slice(0, COLLECTIONS.sparkDays),
            disputes: disputes.map((d) => ({
              contractId: String(d.contractId),
              number: String(d.number),
              client: d.client as { lastName: string; firstName: string; phone: string | null },
              reason: String(d.reason),
              comment: str(d.comment),
              at: iso(d.at),
            })),
            setup: {
              tariffs: Boolean(setup.tariffs),
              paymentDetails: Boolean(setup.payment_details),
              products: Boolean(setup.products),
              clients: Boolean(setup.clients),
              contracts: Boolean(setup.contracts),
              staff: Boolean(setup.staff),
            },
            date: today,
            claims: claimRows.map((c) => ({
              paymentId: String(c.paymentId),
              contractId: String(c.contractId),
              number: String(c.number),
              client: withMark(c.client as Client),
              amountKop: num(c.amountKop),
              method: String(c.method),
              paidOn: day(c.paidOn),
              comment: str(c.comment),
              hasEvidence: Boolean(c.hasEvidence),
              createdAt: iso(c.createdAt),
            })),
            // «С кого начинать» (E1.9б): порядок — правило COLLECTIONS.priority (сумма × дни).
            overdue: collectionOrder(
              contracts
                .filter((c) => num(c.overdueKop) > 0)
                .map((c) => ({ ...row(c), ...marks(c) })),
            ),
            dueToday: contracts
              .filter((c) => num(c.overdueKop) === 0)
              .map((c) => ({ ...row(c), ...marks(c) })),
            total: {
              amountKop: dayCash.netKop,
              acceptedKop: dayCash.totalKop,
              count: dayCash.count,
              reversedKop: dayCash.reversedKop,
              reversedCount: dayCash.reversedCount,
              // Кто сколько принял сегодня (E1.9б) — тем, кто видит кассу всех (CASH.allStaffRoles).
              byStaff: allStaff
                ? dayCash.byStaff.map((b) => ({
                    name: b.name,
                    amountKop: b.amountKop,
                    count: b.count,
                  }))
                : [],
            },
          };
        });
      },
    );

    org.get(
      "/org/collections",
      {
        config: { action: "today.forecast" },
        schema: {
          operationId: "getCollections",
          tags: ["payments"],
          summary:
            "Прогноз поступлений по графикам (недели, месяцы) и возраст долга — по правилам COLLECTIONS",
          security: BEARER,
          response: { 200: collectionsResponseSchema, ...errors },
        },
      },
      async (request) => {
        staffOf(authOf(request));
        return request.withRls(async (tx) => {
          const { rows } = await tx.execute<{ j: Json }>(sql`select public.org_collections() as j`);
          const j = rows[0]?.j ?? {};
          return {
            date: day(j.date),
            weeks: ((j.weeks as Json[]) ?? []).map((w) => ({
              from: day(w.from),
              to: day(w.to),
              amountKop: num(w.amountKop),
              payments: num(w.payments),
            })),
            months: ((j.months as Json[]) ?? []).map((m) => ({
              month: String(m.month),
              from: day(m.from),
              to: day(m.to),
              amountKop: num(m.amountKop),
              payments: num(m.payments),
            })),
            aging: ((j.aging as Json[]) ?? []).map((a) => ({
              fromDays: num(a.fromDays),
              toDays: a.toDays === null || a.toDays === undefined ? null : num(a.toDays),
              contracts: num(a.contracts),
              amountKop: num(a.amountKop),
            })),
            overdueKop: num(j.overdueKop),
          };
        });
      },
    );

    org.get(
      "/org/collections/rows",
      {
        config: { action: "today.forecast" },
        schema: {
          operationId: "getForecastRows",
          tags: ["payments"],
          summary:
            "Платежи по графику за период — список под столбиком прогноза (та же выборка, что сумма столбика)",
          security: BEARER,
          querystring: forecastQuerySchema,
          response: { 200: forecastRowsResponseSchema, ...errors },
        },
      },
      async (request) => {
        staffOf(authOf(request));
        const { from, to } = request.query;
        if (from > to || addDays(from, COLLECTIONS.forecastRowsMaxDays) < to) {
          throw new ApiError(400, "collections.bad_period", t.api.payments.badPeriod);
        }
        return request.withRls(async (tx) => {
          const { rows } = await tx.execute<Json>(
            sql`select * from public.org_forecast_rows(${from}::date, ${to}::date)`,
          );
          const people = await loadMarks(
            tx,
            null,
            rows.map((r) => String(r.person_id)),
          );
          const items = rows.map((r) => ({
            contractId: String(r.contract_id),
            number: String(r.number),
            client: {
              personId: String(r.person_id),
              lastName: String(r.last_name),
              firstName: String(r.first_name),
              mark: people.get(String(r.person_id)) ?? NO_MARK,
            },
            dueDate: day(r.due_date),
            amountKop: num(r.amount_kop),
          }));
          return {
            from,
            to,
            totalKop: items.reduce((sum, i) => sum + i.amountKop, 0),
            items,
          };
        });
      },
    );

    org.get(
      "/org/cash",
      {
        config: { action: "cash.view" },
        schema: {
          operationId: "getCashDay",
          tags: ["payments"],
          summary:
            "Касса за день: принято по способам и по сотрудникам, сторно; не владельцу — только свои",
          security: BEARER,
          querystring: cashQuerySchema,
          response: { 200: cashResponseSchema, ...errors },
        },
      },
      async (request) => {
        const staff = staffOf(authOf(request));
        const date = request.query.date ?? businessToday();
        const onlyOwn = !CASH.allStaffRoles.includes(staff.role);
        return request.withRls(async (tx) => ({
          date,
          onlyOwn,
          ...(await cashDay(tx, date, onlyOwn ? staff.userId : null)),
          reversals: await cashReversals(tx, date, onlyOwn ? staff.userId : null),
        }));
      },
    );

    org.get(
      "/org/cash/export",
      {
        config: { action: "cash.export" },
        schema: {
          operationId: "exportCashMonth",
          tags: ["payments"],
          summary:
            "Выгрузка для бухгалтера: Excel за месяц — итоги дня как в «Кассе», платежи, сторно, списания, договоры; без паспортов",
          security: BEARER,
          querystring: cashExportQuerySchema,
          response: { 200: downloadFileSchema, ...errors },
        },
      },
      async (request, reply) => {
        staffOf(authOf(request));
        const period = exportPeriod(request.query.month, businessToday());
        if (period === null) {
          throw new ApiError(422, "cash.export_month_invalid", t.api.contracts.exportMonthInvalid);
        }
        const { store, data } = await request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.org_cash_export_log(${period.from}::date, ${period.to}::date, ${request.ip}::inet)`,
            );
            const { rows } = await tx.execute<{ name: string }>(
              sql`select name from public.orgs where id = public.app_org()`,
            );
            return {
              store: String(rows[0]?.name ?? ""),
              data: await cashExport(tx, period.from, period.to),
            };
          })
          .catch(rethrow);
        reply.header("cache-control", "no-store");
        return {
          fileName: t.cash.export.fileName(store, request.query.month),
          contentBase64: cashExportWorkbook(data).toString("base64"),
        };
      },
    );
  });

  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    me.post(
      "/me/contracts/:id/payment-claims",
      {
        bodyLimit: Math.ceil(PAYMENTS.claimFileMaxBytes * 1.4),
        schema: {
          operationId: "claimPayment",
          tags: ["payments"],
          summary:
            "Покупатель: «я оплатил» переводом, со скриншотом; магазин подтвердит или отклонит",
          description: "Обязателен заголовок Idempotency-Key (UUID, один на отправку).",
          security: BEARER,
          params: contractIdParamsSchema,
          body: paymentClaimBodySchema,
          response: { 200: paymentClaimResponseSchema, ...errors },
        },
      },
      async (request) => {
        const key = idempotencyKey(request);
        const { amountKop, method, paidOn, comment, screenshot } = request.body;
        let file: {
          id: string;
          key: string;
          mime: string;
          size: number;
          sha: string;
          bytes: Buffer;
        } | null = null;
        if (screenshot) {
          const bytes = Buffer.from(screenshot, "base64");
          const mime = sniffImage(bytes);
          if (
            mime === null ||
            !PAYMENTS.claimFileTypes.includes(mime) ||
            bytes.length > PAYMENTS.claimFileMaxBytes
          ) {
            throw new ApiError(400, "payment.claim_file", P.claimFile);
          }
          const id = randomUUID();
          file = {
            id,
            key: `payments/${request.params.id}/${id}`,
            mime,
            size: bytes.length,
            sha: createHash("sha256").update(bytes).digest("hex"),
            bytes,
          };
        }
        const paymentId = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ id: string }>(
              sql`select public.payment_claim(${request.params.id}::uuid, ${amountKop}, ${method},
                    ${key}::uuid, ${paidOn}::date, ${file?.id ?? null}::uuid, ${file?.key ?? null},
                    ${file?.mime ?? null}, ${file?.size ?? null}, ${file?.sha ?? null},
                    ${comment ?? null}) as id`,
            );
            const id = String(rows[0]?.id);
            // Байты — только когда база приняла сообщение (свой договор, ключ,
            // сумма): чужой договор не оставит файла (ревью E1.5а, п. 5). Повтор
            // с тем же ключом файла не пишет: база вернула прежний платёж.
            const { rows: own } = await tx.execute<{ file: string | null }>(
              sql`select evidence_file_id as file from public.payments where id = ${id}::uuid`,
            );
            if (file !== null && own[0]?.file === file.id) await storage.put(file.key, file.bytes);
            return id;
          })
          .catch(rethrow);
        return { paymentId };
      },
    );
  });
};
