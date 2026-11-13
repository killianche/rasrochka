// Подтверждение с телефона клиента (D-031): звонок клиента на выданный номер
// или код у провайдера code (dev — в разработке и демо; SMS — E1.7, тем же
// провайдером). Одно место для подтверждения договора и согласия на историю
// (E2.1, D-116): попытка живёт в otp_codes, запись попытки делает функция базы
// (она знает телефон из карточки магазина), здесь — доставка и проверка.
import { randomUUID, timingSafeEqual } from "node:crypto";
import { OTP } from "@rasrochka/rules";
import { and, eq, sql } from "drizzle-orm";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { otpCodes } from "../db/schema";
import type { ApiError } from "../http/errors";
import { DevOtpProvider, type OtpProvider } from "./otp-provider";
import { generateOtpCode, otpCodeHash } from "./tokens";

const CALL_POLL_INTERVAL_MS = 2_000;

/** «+7 ••• ••• ••-01»: номер клиента на экране продавца. */
export const maskPhone = (phone: string) => `+7 ••• ••• ••-${phone.slice(-2)}`;

export type PhoneCheckStart =
  | {
      method: "call";
      otpId: string;
      expiresInSec: number;
      clientPhoneMasked: string;
      callPhone: string;
      callPhonePretty: string;
    }
  | {
      method: "code";
      otpId: string;
      expiresInSec: number;
      clientPhoneMasked: string;
      devCode?: string;
    };

export type PhoneCheckResult = "confirmed" | { waiting: number };

export interface PhoneCheckErrors {
  /** Попытки нет, она чужая или уже использована. */
  invalid: () => ApiError;
  expired: () => ApiError;
  wrongCode: () => ApiError;
  unavailable: () => ApiError;
}

export function phoneChecks(db: Db, config: Config, provider: OtpProvider) {
  const lastPoll = new Map<string, number>();

  /** Новая попытка: id и хэш для записи функцией базы; код — только у провайдера code. */
  function prepare() {
    const otpId = randomUUID();
    const code = provider.method === "code" ? generateOtpCode() : null;
    const codeHash = otpCodeHash(config.OTP_SECRET, otpId, code ?? `call:${randomUUID()}`);
    return { otpId, code, codeHash };
  }

  const retire = (otpId: string) =>
    db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));

  /** Доставить: код — провайдеру; звонок — начать проверку и запомнить check_id. */
  async function deliver(
    attempt: ReturnType<typeof prepare>,
    phone: string,
    ip: string,
    errors: Pick<PhoneCheckErrors, "unavailable">,
  ): Promise<PhoneCheckStart> {
    const { otpId, code } = attempt;
    if (provider.method === "code" && code !== null) {
      try {
        await provider.send(phone, code);
      } catch {
        await retire(otpId);
        throw errors.unavailable();
      }
      const devCode =
        config.NODE_ENV === "development" && provider instanceof DevOtpProvider
          ? { devCode: code }
          : {};
      return {
        method: "code",
        otpId,
        expiresInSec: OTP.ttlSec,
        clientPhoneMasked: maskPhone(phone),
        ...devCode,
      };
    }
    if (provider.method !== "call") throw errors.unavailable();
    const started = await provider.start(phone, ip);
    if (!started.ok) {
      await retire(otpId);
      throw errors.unavailable();
    }
    await db
      .update(otpCodes)
      .set({
        context: sql`${otpCodes.context} || ${JSON.stringify({ method: "call", checkId: started.checkId })}::jsonb`,
      })
      .where(eq(otpCodes.id, otpId));
    return {
      method: "call",
      otpId,
      expiresInSec: OTP.ttlSec,
      clientPhoneMasked: maskPhone(phone),
      callPhone: started.callPhone,
      callPhonePretty: started.callPhonePretty,
    };
  }

  /**
   * Проверить попытку: назначение и контекст — `owns` (чья попытка); звонок —
   * статус у провайдера (не чаще раза в 2 с); код — попытка засчитывается до
   * сравнения одним UPDATE (параллельные запросы не обойдут лимит).
   * Отметку «использована» ставит функция базы, которая записывает итог.
   */
  async function verify(
    otpId: string,
    code: string | undefined,
    purpose: (typeof otpCodes.$inferSelect)["purpose"],
    owns: (context: Record<string, unknown>) => boolean,
    errors: PhoneCheckErrors,
  ): Promise<PhoneCheckResult> {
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
    const context = (row?.context ?? {}) as Record<string, unknown> & { checkId?: string };
    if (row === undefined || row.purpose !== purpose || !owns(context) || row.consumedAt !== null) {
      throw errors.invalid();
    }
    if (row.expired) throw errors.expired();
    if (context.checkId) {
      if (provider.method !== "call") throw errors.invalid();
      const now = Date.now();
      const last = lastPoll.get(otpId);
      if (last !== undefined && now - last < CALL_POLL_INTERVAL_MS) {
        return { waiting: OTP.callRetrySec };
      }
      lastPoll.set(otpId, now);
      if (lastPoll.size > 10_000) lastPoll.clear();
      const status = await provider.status(context.checkId);
      if (status === "waiting") return { waiting: OTP.callRetrySec };
      if (status === "expired") {
        await retire(otpId);
        throw errors.expired();
      }
      if (status === "provider_error") throw errors.unavailable();
      lastPoll.delete(otpId);
      return "confirmed";
    }
    if (code === undefined) throw errors.wrongCode();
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
    if (counted.length === 0) throw errors.invalid();
    const expected = Buffer.from(row.codeHash);
    const given = Buffer.from(otpCodeHash(config.OTP_SECRET, otpId, code));
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      if ((counted[0]?.attempts ?? 0) >= OTP.maxAttempts) await retire(otpId);
      throw errors.wrongCode();
    }
    return "confirmed";
  }

  return { prepare, deliver, verify };
}
