// Состояние договора для разнесения платежа — одно на кассу (routes/payments.ts)
// и онлайн-оплату (online-pay/service.ts, D-135): остаток, порядок разнесения из
// снимка условий, график. Разнесение считает ядро (allocate), база сверяет суммы.
import {
  type AllocationOrder,
  allocate,
  CoreError,
  formatRub,
  type InstallmentRow,
} from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";
import { ApiError } from "../http/errors";

type Json = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const big = (v: unknown) => BigInt(String(v ?? 0));
const day = (v: unknown) => String(v).slice(0, 10);

/** Договор для расчёта: остаток, порядок разнесения, график. */
export interface ContractState {
  id: string;
  number: string;
  status: string;
  remaining: bigint;
  orgName: string;
  order: AllocationOrder;
  rows: InstallmentRow[];
}

/** Строка договора (поля как в запросе ниже и в online_pay_prepare, 0077) → состояние. */
export function stateFromRow(c: Json): ContractState {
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

/** Договор своего магазина (RLS кабинета). */
export async function contractState(tx: DbTx, contractId: string): Promise<ContractState> {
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
  return stateFromRow(c);
}

/** Разнести сумму ядром; больше остатка — отказ языком ядра. */
export function allocationsFor(state: ContractState, amount: bigint) {
  try {
    return allocate(state.rows, amount, state.order).allocations.map((a) => ({
      seq: a.seq,
      amount: Number(a.amount),
    }));
  } catch (error) {
    if (error instanceof CoreError) {
      throw new ApiError(422, "payment.exceeds_remaining", t.api.payments.exceeds, [
        { field: "body.amountKop", code: error.code, message: error.message },
      ]);
    }
    throw error;
  }
}

/** Чек клиенту SMS: «Принято …, осталось …» или «долг погашен». */
export function receiptText(state: ContractState, amount: bigint): string {
  const left = state.remaining - amount;
  return left === 0n
    ? t.payments.receipt.smsPaidOff(formatRub(amount), state.orgName, state.number)
    : t.payments.receipt.sms(formatRub(amount), state.orgName, state.number, formatRub(left));
}
