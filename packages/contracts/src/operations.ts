// Операции над договором после подписи (E1.9, D-083; docs/12 §3.3). Новый
// график, скидку и списания считает сервер ядром; кабинет присылает только
// решение человека: сколько, с какого платежа, причину. Применение сверяет
// остаток с предпросмотром (expectedRemainingKop) — иначе «договор изменился».
import { CONTRACT_OPS, OPERATION_REASONS, PAYMENT_METHODS } from "@rasrochka/rules";
import { z } from "zod";
import { MONEY_MAX_KOP } from "./tariffs";

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
const kop = z.int().min(0);
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);
const reasonText = z.string().trim().max(CONTRACT_OPS.reasonMax).refine(visible).nullish();
const amount = z.int().min(1).max(MONEY_MAX_KOP);

export const earlyPayoffRequestSchema = z.object({
  kind: z.literal("early_payoff"),
  /** Скидка магазина (только с правом contracts.discount); 0 — без скидки. */
  discountKop: z.int().min(0).max(MONEY_MAX_KOP).default(0),
  method: z.enum(PAYMENT_METHODS),
  reason: z.enum(OPERATION_REASONS.early_payoff).nullish(),
  reasonText,
});
export const restructureRequestSchema = z.object({
  kind: z.literal("restructure"),
  /** С какого платежа переносить (номер строки графика). */
  fromSeq: z.int().min(1),
  payments: z.int().min(1).max(CONTRACT_OPS.restructure.paymentsMax),
  firstDueDate: isoDate,
  reason: z.enum(OPERATION_REASONS.restructure),
  reasonText,
});
export const forgiveRequestSchema = z.object({
  kind: z.literal("forgive"),
  amountKop: amount,
  reason: z.enum(OPERATION_REASONS.forgive),
  reasonText,
});
export const returnPartialRequestSchema = z.object({
  kind: z.literal("return_partial"),
  amountKop: amount,
  reason: z.enum(OPERATION_REASONS.return_partial),
  reasonText,
});
export const returnFullRequestSchema = z.object({
  kind: z.literal("return_full"),
  reason: z.enum(OPERATION_REASONS.return_full),
  reasonText,
});

/** Предпросмотр: любая операция. */
export const operationRequestSchema = z.discriminatedUnion("kind", [
  earlyPayoffRequestSchema,
  restructureRequestSchema,
  forgiveRequestSchema,
  returnPartialRequestSchema,
  returnFullRequestSchema,
]);
export type OperationRequest = z.infer<typeof operationRequestSchema>;

/** Применить: то же + остаток, который человек видел в предпросмотре. */
const expected = { expectedRemainingKop: kop };
export const earlyPayoffBodySchema = earlyPayoffRequestSchema.extend(expected);
export const restructureBodySchema = restructureRequestSchema.extend(expected);
export const forgiveBodySchema = forgiveRequestSchema.extend(expected);
export const returnBodySchema = z.discriminatedUnion("kind", [
  returnPartialRequestSchema.extend(expected),
  returnFullRequestSchema.extend(expected),
]);

const operationRowSchema = z.object({
  seq: z.int(),
  dueDate: isoDate,
  amountKop: kop,
  paidKop: kop,
  waivedKop: kop,
  /** Строки нет в «было» — новый платёж (отсрочка). */
  fresh: z.boolean(),
  /** Строка изменилась: сумма, списание или оплата. */
  changed: z.boolean(),
});
const summarySchema = z.object({
  count: z.int(),
  remainingKop: kop,
  regularKop: kop.nullable(),
  lastKop: kop.nullable(),
  nextDue: isoDate.nullable(),
  lastDue: isoDate.nullable(),
});

export const operationPreviewSchema = z.object({
  kind: z.enum(["early_payoff", "restructure", "forgive", "return_partial", "return_full"]),
  before: summarySchema,
  after: summarySchema,
  beforeRows: z.array(operationRowSchema),
  afterRows: z.array(operationRowSchema),
  /** На сколько уменьшился долг; 0 — «Сумма долга не изменилась». */
  debtDecreaseKop: kop,
  /** Досрочка: сколько клиент платит сейчас. */
  payKop: kop.nullable(),
  /** Возврат всего товара: вернуть клиенту (взнос и оплаченное). */
  refundKop: kop.nullable(),
  /** Договор закроется (остаток 0). */
  closes: z.boolean(),
  /** Отсрочка: самая поздняя допустимая последняя дата. */
  lastDueMax: isoDate.nullable(),
});
export type OperationPreview = z.infer<typeof operationPreviewSchema>;

export const operationResultSchema = z.object({
  adjustmentId: z.uuid(),
  kind: operationPreviewSchema.shape.kind,
  amountKop: kop,
  remainingKop: kop,
  status: z.string(),
  payKop: kop.nullable(),
  refundKop: kop.nullable(),
  documentId: z.uuid().nullable(),
  /** SMS покупателю поставлено в очередь (у клиента есть телефон). */
  noticeSent: z.boolean(),
  replay: z.boolean(),
});
export type OperationResult = z.infer<typeof operationResultSchema>;

/** Операция в истории договора (кабинет и приложение покупателя). */
export const contractOperationSchema = z.object({
  id: z.uuid(),
  kind: operationPreviewSchema.shape.kind,
  amountKop: kop,
  refundKop: kop.nullable(),
  createdAt: isoDateTime,
  reasonCode: z.string().nullable(),
  documentId: z.uuid().nullable(),
});
export type ContractOperationItem = z.infer<typeof contractOperationSchema>;
