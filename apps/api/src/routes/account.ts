// Удаление аккаунта покупателя (03 1.22, US-14, D-089; Apple 5.1.1(v), Google
// Play): «что будет» (можно ли и какие долги останутся у магазинов), код на
// номер аккаунта и само удаление — функцией базы client_account_delete (0036).
// Приложение покупателя и сайт зовут одни и те же маршруты. Что стирается и что
// остаётся — ACCOUNT_DELETION (packages/rules).
import { randomUUID, timingSafeEqual } from "node:crypto";
import {
  accountDeleteBodySchema,
  accountDeleteResponseSchema,
  accountDeleteWaitingSchema,
  accountDeletionCodeSchema,
  accountDeletionInfoSchema,
} from "@rasrochka/contracts";
import { OTP } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { OtpProvider } from "../auth/otp-provider";
import { DevOtpProvider } from "../auth/otp-provider";
import { CALL_POLL_INTERVAL_MS } from "../auth/service";
import { generateOtpCode, otpCodeHash } from "../auth/tokens";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { otpCodes } from "../db/schema";
import { sqlState } from "../db/sql-state";
import { requireClient } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
  503: errorResponseSchema,
};

const A = t.api.account;
const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "account.client_only", A.clientOnly),
  RSA01: () => new ApiError(409, "account.is_staff", A.staff),
  RSA02: () => new ApiError(400, "account.code_invalid", A.codeInvalid),
  RS404: () => new ApiError(404, "account.not_found", A.notFound),
  RS429: () => new ApiError(429, "account.too_many_codes", A.tooMany),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function keyOf(request: FastifyRequest): string | null {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return UUID.test(key) ? key : null;
}

const maskPhone = (phone: string) => `+7 ••• ••• ••-${phone.slice(-2)}`;
const CALL_RETRY_SEC = OTP.callRetrySec;

export const accountRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
  config: Config;
  provider: OtpProvider;
}> = async (app, { authenticate, db, config, provider }) => {
  const lastPoll = new Map<string, number>();

  const replayed = async (key: string) => {
    const { rows } = await db.execute<{ done: boolean }>(
      sql`select public.account_deletion_replay(${key}::uuid) as done`,
    );
    return rows[0]?.done === true;
  };

  // Повтор удаления после обрыва связи: сессии уже нет — ответ по ключу
  // (его знает только приложение, сделавшее запрос), иначе обычный вход.
  // Два запроса одновременно (ревью цикла 9): первый погасил сессию, пока
  // второй шёл ко входу, — второй тоже отвечает повтором, а не 401.
  const authenticateOrReplay: onRequestHookHandler = async function (request, reply) {
    const key = request.method === "DELETE" ? keyOf(request) : null;
    const replay = () => reply.code(200).send({ deleted: true, replay: true });
    if (key !== null && (await replayed(key))) return replay();
    try {
      return await authenticate.call(this, request, reply, () => {});
    } catch (error) {
      if (key !== null && (await replayed(key))) return replay();
      throw error;
    }
  };

  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticateOrReplay);
    me.addHook("onRequest", async (request, reply) => {
      if (reply.sent) return;
      await requireClient(request);
    });

    me.get(
      "/me/deletion",
      {
        schema: {
          operationId: "getAccountDeletion",
          tags: ["account"],
          summary: "Удалить аккаунт: можно ли и какие долги останутся у магазинов",
          security: BEARER,
          response: { 200: accountDeletionInfoSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{
              r: { blocked: string | null; debtsKnown: boolean; debts: unknown[] };
            }>(sql`select public.client_account_deletion_info() as r`);
            const r = rows[0]?.r ?? { blocked: null, debtsKnown: false, debts: [] };
            return {
              blocked: r.blocked === "staff" ? ("staff" as const) : null,
              debtsKnown: r.debtsKnown === true,
              debts: (r.debts as Record<string, unknown>[]).map((d) => ({
                store: String(d.store),
                contracts: Number(d.contracts),
                remainingKop: Number(d.remainingKop),
                overdueKop: Number(d.overdueKop),
              })),
            };
          })
          .catch(rethrow),
    );

    me.post(
      "/me/deletion/code",
      {
        schema: {
          operationId: "startAccountDeletion",
          tags: ["account"],
          summary:
            "Код удаления на номер аккаунта (или звонок); не чаще ACCOUNT_DELETION.codesPerDay",
          security: BEARER,
          response: { 200: accountDeletionCodeSchema, ...errors },
        },
      },
      async (request) => {
        const otpId = randomUUID();
        const code = provider.method === "code" ? generateOtpCode() : null;
        const codeHash = otpCodeHash(config.OTP_SECRET, otpId, code ?? `call:${randomUUID()}`);
        const phone = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ phone: string }>(
              sql`select public.client_account_delete_start(${otpId}::uuid, ${codeHash},
                    ${OTP.ttlSec}, ${request.ip}::inet) as phone`,
            );
            return String(rows[0]?.phone);
          })
          .catch(rethrow);
        const unavailable = () =>
          new ApiError(503, "account.provider_unavailable", A.providerUnavailable);
        const retire = () =>
          db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));
        if (provider.method === "code" && code !== null) {
          try {
            await provider.send(phone, code);
          } catch {
            await retire();
            throw unavailable();
          }
          const devCode =
            config.NODE_ENV === "development" && provider instanceof DevOtpProvider
              ? { devCode: code }
              : {};
          return {
            method: "code" as const,
            otpId,
            expiresInSec: OTP.ttlSec,
            phoneMasked: maskPhone(phone),
            ...devCode,
          };
        }
        if (provider.method !== "call") throw unavailable();
        const started = await provider.start(phone, request.ip);
        if (!started.ok) {
          await retire();
          throw unavailable();
        }
        await db
          .update(otpCodes)
          .set({
            context: sql`${otpCodes.context} || ${JSON.stringify({ checkId: started.checkId })}::jsonb`,
          })
          .where(eq(otpCodes.id, otpId));
        return {
          method: "call" as const,
          otpId,
          expiresInSec: OTP.ttlSec,
          phoneMasked: maskPhone(phone),
          callPhone: started.callPhone,
          callPhonePretty: started.callPhonePretty,
        };
      },
    );

    me.delete(
      "/me",
      {
        schema: {
          operationId: "deleteMyAccount",
          tags: ["account"],
          summary:
            "Удалить аккаунт покупателя: вход, устройства, объяснения — сразу; договоры и долг остаются у магазина",
          description:
            "Обязателен Idempotency-Key (UUID): повтор после обрыва связи — тот же ответ (replay: true), даже без сессии. 202 — звонка ещё нет (провайдер «звонок»).",
          security: BEARER,
          body: accountDeleteBodySchema,
          response: {
            200: accountDeleteResponseSchema,
            202: accountDeleteWaitingSchema,
            ...errors,
          },
        },
      },
      async (request, reply) => {
        const key = keyOf(request);
        if (key === null) {
          throw new ApiError(400, "account.idempotency_required", A.idempotencyRequired);
        }
        try {
          return await deleteAccount(request, reply, key);
        } catch (error) {
          // Первый запрос с этим ключом успел удалить (гонка двух запросов) —
          // повтор, а не «код не подходит».
          if (await replayed(key)) return { deleted: true as const, replay: true };
          throw error;
        }
      },
    );
  });

  async function deleteAccount(
    request: FastifyRequest<{ Body: { otpId: string; code?: string | undefined } }>,
    reply: FastifyReply,
    key: string,
  ) {
    const { otpId, code } = request.body;
    const userId = authOf(request).userId;
    const invalid = () => new ApiError(400, "account.code_invalid", A.codeInvalid);
    const [row] = await db
      .select({
        purpose: otpCodes.purpose,
        context: otpCodes.context,
        codeHash: otpCodes.codeHash,
        consumedAt: otpCodes.consumedAt,
        expired: sql<boolean>`${otpCodes.expiresAt} <= now()`,
      })
      .from(otpCodes)
      .where(eq(otpCodes.id, otpId));
    const context = (row?.context ?? {}) as { userId?: string; checkId?: string };
    if (
      row === undefined ||
      row.purpose !== "account_delete" ||
      context.userId !== userId ||
      row.consumedAt !== null
    ) {
      throw invalid();
    }
    if (row.expired) throw new ApiError(400, "account.code_expired", A.codeExpired);
    if (context.checkId) {
      if (provider.method !== "call") throw invalid();
      const now = Date.now();
      const last = lastPoll.get(otpId);
      if (last !== undefined && now - last < CALL_POLL_INTERVAL_MS) {
        reply.code(202);
        return { status: "waiting" as const, retryInSec: CALL_RETRY_SEC };
      }
      lastPoll.set(otpId, now);
      if (lastPoll.size > 10_000) lastPoll.clear();
      const status = await provider.status(context.checkId);
      if (status === "waiting") {
        reply.code(202);
        return { status: "waiting" as const, retryInSec: CALL_RETRY_SEC };
      }
      if (status === "expired") {
        await db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));
        throw new ApiError(400, "account.code_expired", A.codeExpired);
      }
      if (status === "provider_error") {
        throw new ApiError(503, "account.provider_unavailable", A.providerUnavailable);
      }
      lastPoll.delete(otpId);
    } else {
      if (code === undefined) throw new ApiError(400, "account.code_wrong", A.codeWrong);
      // Попытка засчитывается до сравнения одним UPDATE (как подпись договора).
      const counted = await db
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(
          and(
            eq(otpCodes.id, otpId),
            sql`${otpCodes.attempts} < ${OTP.maxAttempts}`,
            sql`${otpCodes.consumedAt} is null`,
          ),
        )
        .returning({ attempts: otpCodes.attempts });
      if (counted.length === 0) throw invalid();
      const expected = Buffer.from(row.codeHash);
      const given = Buffer.from(otpCodeHash(config.OTP_SECRET, otpId, code));
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
        if ((counted[0]?.attempts ?? 0) >= OTP.maxAttempts) {
          await db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));
        }
        throw new ApiError(400, "account.code_wrong", A.codeWrong);
      }
    }
    return request
      .withRls(async (tx) => {
        const { rows } = await tx.execute<{ r: { replay: boolean } }>(
          sql`select public.client_account_delete(${otpId}::uuid, ${key}::uuid, ${request.ip}::inet) as r`,
        );
        return { deleted: true as const, replay: rows[0]?.r.replay === true };
      })
      .catch(rethrow);
  }
};
