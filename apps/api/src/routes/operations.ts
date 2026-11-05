// Операции над договором после подписи (E1.9, D-083; 04 §7). Считает ядро
// (packages/core/src/installments/operations.ts), база сверяет и пишет
// (миграция 0027): подписанная сумма графика та же, долг только уменьшается.
//
//   POST /v1/org/contracts/:id/operations/preview   «было / станет», без записи
//   POST /v1/org/contracts/:id/early-payoff         весь остаток, скидка — владелец
//   POST /v1/org/contracts/:id/restructure          отсрочка: новый график
//   POST /v1/org/contracts/:id/forgive              простить часть или весь остаток
//   POST /v1/org/contracts/:id/return               возврат: весь товар или уменьшить цену
//
// Применение — с заголовком Idempotency-Key (повтор — тот же ответ) и
// expectedRemainingKop: другой сотрудник успел принять платёж — 409.

import { createHash, randomUUID } from "node:crypto";
import {
  contractCardSchema,
  contractIdParamsSchema,
  earlyPayoffBodySchema,
  forgiveBodySchema,
  type OperationPreview,
  type OperationRequest,
  type OperationResult,
  operationPreviewSchema,
  operationRequestSchema,
  operationResultSchema,
  restructureBodySchema,
  returnBodySchema,
} from "@rasrochka/contracts";
import {
  CoreError,
  earlyPayoff,
  formatRub,
  type InstallmentRow,
  openSummary,
  remainingOf,
  restructure,
  returnFull,
  type ScheduleSummary,
  waiveFromEnd,
} from "@rasrochka/core";
import {
  addDays,
  businessToday,
  CONTRACT_OPS,
  type ContractOperation,
  canOrg,
  OPERATION_ACTION,
  reasonNeedsText,
  restructureFirstDueValid,
  restructureLastDueMax,
} from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import { type OperationSheetInput, operationNote, renderOperationSheet } from "../contracts/pdf";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import type { SmsSender } from "../notify/sms";
import { BEARER } from "./auth";
import { card } from "./contracts";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  412: errorResponseSchema,
  422: errorResponseSchema,
} as const;

const E = t.operations.errors;
const notFound = () => new ApiError(404, "contract.not_found", t.api.contracts.notFound);
const notAllowed = () => new ApiError(403, "operation.not_allowed", t.operations.page.noRight);
const notActive = () => new ApiError(412, "operation.not_active", E.notActive);

/** Операция — только у действующего договора и без непроверенного «я оплатил». */
function ready(state: OpState) {
  if (state.status !== "active") throw notActive();
  if (state.pendingClaimKop > 0n) {
    throw new ApiError(
      409,
      "operation.pending_claim",
      E.pendingClaim(formatRub(state.pendingClaimKop)),
    );
  }
}

/** Отпечаток запроса операции: тот же ключ повтора с другим телом — отказ, а не старый ответ. */
const requestHash = (req: OperationRequest) =>
  createHash("sha256").update(JSON.stringify(req)).digest("hex");

/** Отказы функций 0027 — в ответы API. */
const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": notAllowed,
  "22023": () => new ApiError(400, "operation.invalid", t.api.request.invalid),
  RS404: notFound,
  RS412: notActive,
  RSO01: () => new ApiError(409, "operation.changed", E.changed),
  RSO02: () => new ApiError(422, "operation.rows", E.rows),
  RSO03: () => new ApiError(422, "operation.limits", E.limits),
  RSO04: () => new ApiError(400, "operation.reason", E.reason),
  RSO05: () => new ApiError(409, "operation.debt", E.debt),
  RSO06: () => new ApiError(409, "operation.pending_claim", E.pendingClaim(null)),
  RSC03: () => new ApiError(409, "operation.key_reused", E.key),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;
const big = (v: unknown) => BigInt(String(v ?? 0));
const num = (v: unknown) => Number(v ?? 0);

/** Ключ повтора из заголовка — как у платежей. */
function idempotencyKey(request: FastifyRequest): string {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
    throw new ApiError(400, "payment.idempotency_required", t.api.contracts.idempotencyRequired);
  }
  return key;
}

// ---------------------------------------------------------------- состояние договора

interface OpState {
  id: string;
  number: string;
  status: string;
  remaining: bigint;
  /** Подтверждённый первый взнос — к возврату при возврате товара. */
  down: bigint;
  orgName: string;
  seller: OperationSheetInput["seller"];
  rows: InstallmentRow[];
  /** «Я оплатил» ждёт проверки: сумма; операция до решения закрыла бы договор мимо неё. */
  pendingClaimKop: bigint;
  /** Последняя дата подписанного графика (первая версия) — от неё предел отсрочки (Р-13). */
  signedLastDue: string;
}

async function opState(tx: DbTx, id: string): Promise<OpState> {
  const { rows } = await tx.execute<Json>(sql`
    select c.id, c.number, c.status, c.remaining_total, o.name as org_name, o.legal_name, o.inn,
           o.address, o.phone,
           coalesce((select sum(p.amount) from public.payments p
                      where p.contract_id = c.id and p.kind = 'down_payment' and p.status = 'confirmed'), 0) as down,
           coalesce((select sum(p.amount) from public.payments p
                      where p.contract_id = c.id and p.status = 'pending'), 0) as pending_claims,
           coalesce((select jsonb_agg(jsonb_build_object('seq', i.seq, 'due', i.due_date, 'amount', i.amount,
                                       'paid', i.paid_amount, 'waived', i.waived_amount)
                                     order by i.due_date, i.seq)
                       from public.installments i where i.contract_id = c.id and i.is_active), '[]'::jsonb)
             as installments,
           (select max(i.due_date)::text from public.installments i
             where i.contract_id = c.id
               and i.version = (select min(x.version) from public.installments x where x.contract_id = c.id))
             as signed_last_due
      from public.contracts c join public.orgs o on o.id = c.org_id
     where c.id = ${id}::uuid`);
  const c = rows[0];
  if (c === undefined) throw notFound();
  const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    id: String(c.id),
    number: String(c.number),
    status: String(c.status),
    remaining: big(c.remaining_total),
    down: big(c.down),
    pendingClaimKop: big(c.pending_claims),
    signedLastDue: String(c.signed_last_due ?? "").slice(0, 10),
    orgName: String(c.org_name),
    seller: {
      name: String(c.legal_name ?? c.org_name),
      inn: str(c.inn),
      address: str(c.address),
      phone: str(c.phone),
    },
    rows: (c.installments as Json[]).map((i) => ({
      seq: num(i.seq),
      due: String(i.due).slice(0, 10),
      amount: big(i.amount),
      paid: big(i.paid),
      waived: big(i.waived),
    })),
  };
}

// ---------------------------------------------------------------- расчёт ядром

interface Computed {
  after: InstallmentRow[];
  decrease: bigint;
  pay: bigint | null;
  refund: bigint | null;
  waivers: { seq: number; amount: number }[];
  allocations: { seq: number; amount: number }[];
  lastDueMax: string | null;
}

const plainAlloc = (xs: readonly { seq: number; amount: bigint }[]) =>
  xs.map((x) => ({ seq: x.seq, amount: Number(x.amount) }));

const invalid = (message: string, field: string, code = "invalid") =>
  new ApiError(422, "operation.invalid", message, [{ field, code, message }]);

/** Ядро считает «станет»; правила отсрочки — из packages/rules. */
function compute(state: OpState, req: OperationRequest): Computed {
  const before = state.remaining;
  try {
    switch (req.kind) {
      case "early_payoff": {
        const r = earlyPayoff(state.rows, BigInt(req.discountKop));
        return {
          after: r.rows,
          decrease: r.discount,
          pay: r.pay,
          refund: null,
          waivers: plainAlloc(r.waivers),
          allocations: plainAlloc(r.allocations),
          lastDueMax: null,
        };
      }
      case "restructure": {
        const from = state.rows.find((r) => r.seq === req.fromSeq);
        if (from === undefined || from.amount - from.paid - (from.waived ?? 0n) <= 0n) {
          throw invalid(E.fromSeq, "body.fromSeq");
        }
        const today = businessToday();
        const firstMax = formatDate(addDays(today, CONTRACT_OPS.restructure.firstDueMaxDays));
        if (!restructureFirstDueValid(req.firstDueDate, today)) {
          throw invalid(E.firstDue(firstMax), "body.firstDueDate");
        }
        const lastDueMax = restructureLastDueMax(
          // Как в базе (0031, Р-13): от последней даты подписанного графика —
          // повторная отсрочка не добавляет ещё extendMonthsMax.
          state.signedLastDue || state.rows.reduce((m, r) => (r.due > m ? r.due : m), ""),
        );
        const r = restructure(state.rows, {
          fromSeq: req.fromSeq,
          newCount: req.payments,
          firstDue: req.firstDueDate,
        });
        const newLast = r.rows.reduce((m, x) => (x.due > m ? x.due : m), "");
        if (newLast > lastDueMax) throw invalid(E.lastDue(formatDate(lastDueMax)), "body.payments");
        return {
          after: r.rows,
          decrease: 0n,
          pay: null,
          refund: null,
          waivers: [],
          allocations: [],
          lastDueMax,
        };
      }
      case "forgive":
      case "return_partial": {
        const r = waiveFromEnd(state.rows, BigInt(req.amountKop));
        return {
          after: r.rows,
          decrease: r.amount,
          pay: null,
          refund: null,
          waivers: plainAlloc(r.waivers),
          allocations: [],
          lastDueMax: null,
        };
      }
      case "return_full": {
        const r = returnFull(state.rows, state.down);
        return {
          after: r.rows,
          decrease: before,
          pay: null,
          refund: r.refund,
          waivers: plainAlloc(r.waivers),
          allocations: [],
          lastDueMax: null,
        };
      }
    }
  } catch (error) {
    if (error instanceof CoreError) {
      throw new ApiError(422, "operation.invalid", error.message, [
        { field: "body", code: error.code, message: error.message },
      ]);
    }
    throw error;
  }
}

const kopOrNull = (v: bigint | null) => (v === null ? null : Number(v));
const summaryOf = (s: ScheduleSummary) => ({
  count: s.count,
  remainingKop: Number(s.remaining),
  regularKop: kopOrNull(s.regular),
  lastKop: kopOrNull(s.last),
  nextDue: s.nextDue,
  lastDue: s.lastDue,
});

function previewOf(state: OpState, req: OperationRequest, c: Computed): OperationPreview {
  const old = new Map(state.rows.map((r) => [r.seq, r]));
  const row = (r: InstallmentRow, fresh: boolean, changed: boolean) => ({
    seq: r.seq,
    dueDate: r.due,
    amountKop: Number(r.amount),
    paidKop: Number(r.paid),
    waivedKop: Number(r.waived ?? 0n),
    fresh,
    changed,
  });
  return {
    kind: req.kind,
    before: summaryOf(openSummary(state.rows)),
    after: summaryOf(openSummary(c.after)),
    beforeRows: state.rows.map((r) => row(r, false, false)),
    afterRows: c.after.map((r) => {
      const was = old.get(r.seq);
      const changed =
        was === undefined ||
        was.amount !== r.amount ||
        was.paid !== r.paid ||
        (was.waived ?? 0n) !== (r.waived ?? 0n) ||
        was.due !== r.due;
      return row(r, was === undefined, changed);
    }),
    debtDecreaseKop: Number(c.decrease),
    payKop: kopOrNull(c.pay),
    refundKop: kopOrNull(c.refund),
    closes: remainingOf(c.after) === 0n,
    lastDueMax: c.lastDueMax,
  };
}

// ---------------------------------------------------------------- тексты SMS и листа

function lineOf(s: ScheduleSummary): string {
  const S = t.operations.summary;
  if (s.count === 0 || s.regular === null || s.lastDue === null) return S.none;
  const base = S.line(s.count, formatRub(s.regular), formatDate(s.lastDue));
  return s.last !== null && s.last !== s.regular && s.count > 1
    ? `${base}, ${S.lastDiffers(formatRub(s.last))}`
    : base;
}

function noticeOf(state: OpState, req: OperationRequest, c: Computed): string {
  const S = t.operations.sms;
  const left = formatRub(remainingOf(c.after));
  switch (req.kind) {
    case "early_payoff":
      return S.early_payoff(
        state.orgName,
        state.number,
        formatRub(c.pay ?? 0n),
        c.decrease > 0n ? formatRub(c.decrease) : null,
      );
    case "restructure": {
      const next = openSummary(c.after);
      return S.restructure(
        state.orgName,
        state.number,
        left,
        next.nextDue ? formatDate(next.nextDue) : "—",
        formatRub(next.regular ?? 0n),
      );
    }
    case "forgive":
      return S.forgive(state.orgName, state.number, formatRub(c.decrease), left);
    case "return_partial":
      return S.return_partial(state.orgName, state.number, formatRub(c.decrease), left);
    case "return_full":
      return S.return_full(state.orgName, state.number, formatRub(c.refund ?? 0n));
  }
}

function verdictOf(c: Computed, remaining: bigint): string {
  const V = t.operations.verdict;
  return c.decrease === 0n ? V.same(formatRub(remaining)) : V.decreased(formatRub(c.decrease));
}

const reasonLabel = (req: OperationRequest): string =>
  req.reasonText?.trim() ||
  (req.reason ? t.operations.reasons[req.reason] : undefined) ||
  req.reason ||
  t.operations.title[req.kind];

// ---------------------------------------------------------------- маршруты

export interface OperationRoutesOptions {
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  sms: SmsSender | null;
}

const applyResponse = z.object({ result: operationResultSchema, card: contractCardSchema });

export const operationRoutes: FastifyPluginAsyncZod<OperationRoutesOptions> = async (
  app,
  { authenticate, storage, sms },
) => {
  /** SMS об операции из очереди; сбой отправки операцию не отменяет. */
  const sendNotice = async (request: FastifyRequest, notificationId: string | null) => {
    if (notificationId === null || sms === null) return notificationId !== null;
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
      .catch((e: unknown) => request.log.warn({ err: e }, "операция: SMS не отмечено"));
    return result.ok;
  };

  /**
   * Повтор с тем же ключом (Р-14): SMS ушло с первым запросом — отвечаем, что с
   * ним стало по записи уведомления; в очереди или сбой — не «отправлено».
   */
  const noticeStatus = async (request: FastifyRequest, notificationId: string | null) => {
    if (notificationId === null) return false;
    const { rows } = await request.withRls((tx) =>
      tx.execute<{ status: string }>(
        sql`select n.status from public.notifications n where n.id = ${notificationId}::uuid`,
      ),
    );
    const status = rows[0]?.status;
    return status === "sent" || status === "delivered";
  };

  /** Право на вид операции (и на скидку) — по правилам, до расчёта. */
  const requireRight = (request: FastifyRequest, req: OperationRequest) => {
    const { role } = staffOf(authOf(request));
    if (!canOrg(role, OPERATION_ACTION[req.kind])) throw notAllowed();
    if (
      req.kind === "early_payoff" &&
      req.discountKop > 0 &&
      !canOrg(role, CONTRACT_OPS.earlyPayoff.discountAction)
    ) {
      throw notAllowed();
    }
    if ("reason" in req && req.reason && reasonNeedsText(req.reason) && !req.reasonText?.trim()) {
      throw new ApiError(400, "operation.reason", E.reason, [
        { field: "body.reasonText", code: "required", message: E.reason },
      ]);
    }
    if (req.kind === "early_payoff" && req.discountKop > 0 && !req.reason) {
      throw new ApiError(400, "operation.reason", E.reason, [
        { field: "body.reason", code: "required", message: E.reason },
      ]);
    }
  };

  /** Применить операцию: замок → повтор → расчёт → лист → база → байты листа → SMS. */
  const apply = async (
    request: FastifyRequest<{ Params: { id: string } }>,
    req: OperationRequest,
    expected: number,
  ) => {
    requireRight(request, req);
    const key = idempotencyKey(request);
    const id = request.params.id;
    const auth = staffOf(authOf(request));
    const out = await request
      .withRls(async (tx) => {
        await tx.execute(sql`select public.payment_lock(${id}::uuid, null::uuid)`);
        // Повтор (обрыв связи, второе нажатие): тот же ответ, без расчёта по новому состоянию.
        const { rows: done } = await tx.execute<Json>(
          sql`select a.contract_id, a.payload ->> 'op' as op, a.payload ->> 'hash' as hash,
                     a.payload -> 'result' as r
                from public.contract_adjustments a where a.idempotency_key = ${key}::uuid`,
        );
        const prior = done[0];
        const hash = requestHash(req);
        if (prior !== undefined) {
          if (
            String(prior.contract_id) !== id ||
            prior.op !== req.kind ||
            (prior.hash !== null && prior.hash !== hash)
          ) {
            throw new ApiError(409, "operation.key_reused", E.key);
          }
          return { r: { ...(prior.r as Json), replay: true }, card: await card(tx, id) };
        }
        // Ключ уже у платежа (досрочка пишет платёж с тем же ключом) — отказ, а не 500.
        const { rows: paid } = await tx.execute(
          sql`select 1 from public.payments where idempotency_key = ${key}::uuid`,
        );
        if (paid.length > 0) throw new ApiError(409, "operation.key_reused", E.key);
        // База кладёт отпечаток в запись операции и сверяет его при повторе (0030).
        await tx.execute(sql`select set_config('app.op_hash', ${hash}, true)`);
        const state = await opState(tx, id);
        ready(state);
        if (BigInt(expected) !== state.remaining) {
          throw new ApiError(409, "operation.changed", E.changed);
        }
        const c = compute(state, req);
        const notice = noticeOf(state, req, c);
        const reasonCode = "reason" in req ? (req.reason ?? null) : null;
        const reasonText = req.reasonText?.trim() || null;
        // Лист для печати — до записи: в базу идёт его хэш, байты — после.
        const sheetKind = CONTRACT_OPS.sheet[req.kind as ContractOperation];
        let sheet: {
          fileId: string;
          key: string;
          size: number;
          sha256: string;
          kind: string;
        } | null = null;
        let bytes: Buffer | null = null;
        if (sheetKind !== null) {
          const current = await card(tx, id);
          const name = [
            current.client.lastName,
            current.client.firstName,
            current.client.middleName,
          ]
            .filter(Boolean)
            .join(" ");
          bytes = await renderOperationSheet({
            kind: sheetKind,
            number: state.number,
            date: businessToday(),
            seller: state.seller,
            buyer: { name, phone: current.client.phone },
            operation: t.operations.title[req.kind],
            reason: reasonLabel(req),
            verdict: verdictOf(c, remainingOf(c.after)),
            note: operationNote(req.kind, c.decrease),
            before: lineOf(openSummary(state.rows)),
            after: lineOf(openSummary(c.after)),
            schedule:
              req.kind === "return_full"
                ? []
                : c.after.map((r) => ({
                    seq: r.seq,
                    dueDate: r.due,
                    amountKop: r.amount,
                    paidKop: r.paid,
                    waivedKop: r.waived ?? 0n,
                  })),
            refundKop: c.refund,
            annulledKop: req.kind === "return_full" ? c.decrease : null,
            guarantors: current.guarantors.map((g) => ({
              name: [g.lastName, g.firstName, g.middleName].filter(Boolean).join(" "),
            })),
          });
          const fileId = randomUUID();
          sheet = {
            fileId,
            key: `contracts/${auth.orgId}/${fileId}.pdf`,
            size: bytes.length,
            sha256: createHash("sha256").update(bytes).digest("hex"),
            kind: sheetKind,
          };
        }
        const sheetJson = sheet === null ? null : JSON.stringify(sheet);
        const exp = BigInt(expected);
        let result: Json;
        switch (req.kind) {
          case "early_payoff": {
            const { rows } = await tx.execute<{ r: Json }>(sql`select public.contract_early_payoff(
                ${id}::uuid, ${key}::uuid, ${exp}, ${req.method}, ${BigInt(req.discountKop)},
                ${reasonCode}, ${reasonText}, ${JSON.stringify(c.waivers)}::jsonb,
                ${JSON.stringify(c.allocations)}::jsonb, ${notice}) as r`);
            result = rows[0]?.r ?? {};
            break;
          }
          case "restructure": {
            const rowsJson = JSON.stringify(
              c.after.map((r) => ({
                seq: r.seq,
                due: r.due,
                amount: Number(r.amount),
                paid: Number(r.paid),
                waived: Number(r.waived ?? 0n),
              })),
            );
            const { rows } = await tx.execute<{ r: Json }>(sql`select public.contract_restructure(
                ${id}::uuid, ${key}::uuid, ${exp}, ${rowsJson}::jsonb, ${reasonCode}, ${reasonText},
                ${sheetJson}::jsonb, ${notice}) as r`);
            result = rows[0]?.r ?? {};
            break;
          }
          case "forgive":
          case "return_partial": {
            const { rows } = await tx.execute<{ r: Json }>(sql`select public.contract_waive(
                ${id}::uuid, ${key}::uuid, ${exp}, ${req.kind}, ${c.decrease},
                ${JSON.stringify(c.waivers)}::jsonb, ${reasonCode}, ${reasonText},
                ${sheetJson}::jsonb, ${notice}) as r`);
            result = rows[0]?.r ?? {};
            break;
          }
          case "return_full": {
            const { rows } = await tx.execute<{ r: Json }>(sql`select public.contract_return_full(
                ${id}::uuid, ${key}::uuid, ${exp}, ${JSON.stringify(c.waivers)}::jsonb, ${c.refund},
                ${reasonCode}, ${reasonText}, ${sheetJson}::jsonb, ${notice}) as r`);
            result = rows[0]?.r ?? {};
            break;
          }
        }
        // Байты — последними: сбой записи откатывает и учёт (как PDF договора).
        if (sheet !== null && bytes !== null && result.replay !== true) {
          await storage.put(sheet.key, bytes);
        }
        return { r: result, card: await card(tx, id) };
      })
      .catch(rethrow);
    const r = out.r;
    const noticeSent =
      r.replay === true
        ? await noticeStatus(request, str(r.notificationId))
        : await sendNotice(request, str(r.notificationId));
    const result: OperationResult = {
      adjustmentId: String(r.adjustmentId),
      kind: r.kind as OperationResult["kind"],
      amountKop: num(r.amountKop),
      remainingKop: num(r.remainingKop),
      status: String(r.status),
      payKop: r.payKop === undefined || r.payKop === null ? null : num(r.payKop),
      refundKop: r.refundKop === undefined || r.refundKop === null ? null : num(r.refundKop),
      documentId: str(r.documentId),
      noticeSent,
      replay: r.replay === true,
    };
    return { result, card: out.card };
  };

  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.post(
      "/org/contracts/:id/operations/preview",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "previewContractOperation",
          tags: ["operations"],
          summary:
            "«Было / станет» для досрочки, отсрочки, прощения, возврата: считает ядро, ничего не пишет",
          description:
            "Право на сам вид операции — по правилам (contracts.earlyPayoff, contracts.restructure, contracts.forgive, contracts.return; скидка — contracts.discount): иначе 403.",
          security: BEARER,
          params: contractIdParamsSchema,
          body: operationRequestSchema,
          response: { 200: operationPreviewSchema, ...errors },
        },
      },
      async (request) => {
        requireRight(request, request.body);
        return request
          .withRls(async (tx) => {
            const state = await opState(tx, request.params.id);
            ready(state);
            return previewOf(state, request.body, compute(state, request.body));
          })
          .catch(rethrow);
      },
    );

    const applyDoc = (operationId: string) => ({
      operationId,
      tags: ["operations"],
      description:
        "Обязателен заголовок Idempotency-Key (UUID, один на экран операции): повтор — тот же ответ (replay: true). expectedRemainingKop — остаток из предпросмотра: изменился — 409 operation.changed.",
      security: BEARER,
      params: contractIdParamsSchema,
      response: { 200: applyResponse, ...errors },
    });

    org.post(
      "/org/contracts/:id/early-payoff",
      {
        config: { action: "contracts.earlyPayoff" },
        schema: {
          ...applyDoc("earlyPayoffContract"),
          summary:
            "Досрочно весь остаток: платёж по графику и, по решению владельца, скидка — договор закрыт",
          body: earlyPayoffBodySchema,
        },
      },
      async (request) => {
        const { expectedRemainingKop, ...req } = request.body;
        return apply(request, req, expectedRemainingKop);
      },
    );

    org.post(
      "/org/contracts/:id/restructure",
      {
        config: { action: "contracts.restructure" },
        schema: {
          ...applyDoc("restructureContract"),
          summary: "Отсрочка: новый график, сумма долга та же",
          body: restructureBodySchema,
        },
      },
      async (request) => {
        const { expectedRemainingKop, ...req } = request.body;
        return apply(request, req, expectedRemainingKop);
      },
    );

    org.post(
      "/org/contracts/:id/forgive",
      {
        config: { action: "contracts.forgive" },
        schema: {
          ...applyDoc("forgiveContractDebt"),
          summary: "Простить часть долга или весь остаток: списание с последних платежей",
          body: forgiveBodySchema,
        },
      },
      async (request) => {
        const { expectedRemainingKop, ...req } = request.body;
        return apply(request, req, expectedRemainingKop);
      },
    );

    org.post(
      "/org/contracts/:id/return",
      {
        config: { action: "contracts.return" },
        schema: {
          ...applyDoc("returnContractGoods"),
          summary:
            "Возврат товара: весь (остаток аннулирован, уплаченное — к возврату) или уменьшить цену",
          body: returnBodySchema,
        },
      },
      async (request) => {
        const { expectedRemainingKop, ...req } = request.body;
        return apply(request, req, expectedRemainingKop);
      },
    );
  });
};

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
