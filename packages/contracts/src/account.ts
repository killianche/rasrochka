// Удаление аккаунта покупателя (03 1.22, US-14, D-089): что будет, код на номер,
// удаление. Что стирается и что остаётся у магазина — ACCOUNT_DELETION
// (packages/rules); здесь — только то, что зависит от человека: можно ли и
// какие долги у магазинов останутся.
import { z } from "zod";

const kop = z.int().min(0);

export const accountDeletionInfoSchema = z.object({
  /** Почему нельзя: сотрудник магазина или платформы (ACCOUNT_DELETION.blockIfStaff). */
  blocked: z.enum(["staff"]).nullable(),
  /** Долги известны: паспорт в этой сессии подтверждён (D-079). Нет — номер мог
   *  сменить владельца, debts пуст, экран говорит правило, а не «долгов нет». */
  debtsKnown: z.boolean(),
  /** Договоры с остатком — у каких магазинов останется долг (он не меняется). */
  debts: z.array(
    z.object({
      store: z.string(),
      contracts: z.int().min(1),
      remainingKop: kop,
      overdueKop: kop,
    }),
  ),
});
export type AccountDeletionInfo = z.infer<typeof accountDeletionInfoSchema>;

/** Код удаления: на номер аккаунта (провайдер «код») или звонок (провайдер «звонок»). */
export const accountDeletionCodeSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("code"),
    otpId: z.uuid(),
    expiresInSec: z.int(),
    phoneMasked: z.string(),
    devCode: z.string().optional(),
  }),
  z.object({
    method: z.literal("call"),
    otpId: z.uuid(),
    expiresInSec: z.int(),
    phoneMasked: z.string(),
    callPhone: z.string(),
    callPhonePretty: z.string(),
  }),
]);
export type AccountDeletionCode = z.infer<typeof accountDeletionCodeSchema>;

export const accountDeleteBodySchema = z.object({
  otpId: z.uuid(),
  code: z
    .string()
    .regex(/^\d{4,6}$/)
    .optional(),
});

export const accountDeleteResponseSchema = z.object({
  deleted: z.literal(true),
  /** Повтор с тем же Idempotency-Key — аккаунт уже удалён этим запросом. */
  replay: z.boolean(),
});

export const accountDeleteWaitingSchema = z.object({
  status: z.literal("waiting"),
  retryInSec: z.int(),
});

// ---------------------------------------------------------------- правила и политика (цикл 9)

const version = z.string().regex(/^\d+\.\d+$/);

/** Текущие версии (packages/texts/ru/legal.ts) и что человек уже принял. */
export const legalStateSchema = z.object({
  current: z.object({ terms: version, privacy: version }),
  accepted: z.object({ terms: version.nullable(), privacy: version.nullable() }),
  /** Нужно принять: текущая версия хотя бы одного документа ещё не принята. */
  needed: z.boolean(),
});

export const legalAcceptBodySchema = z.object({ terms: version, privacy: version });
