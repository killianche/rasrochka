// Вход (docs/12 §2, docs/10 §4.2, D-031): запрос кода или обратного звонка,
// проверка, сессии и токены, обновление с ротацией, выход, выбор магазина.
//
// Таблицы входа (users, sessions, otp_codes, devices) — без RLS: вход идёт до
// появления контекста запроса. org_members и orgs — под RLS: их читаем в
// контексте самого пользователя (политика «свои места работы»).
import { randomBytes, randomUUID } from "node:crypto";
import type {
  OtpStartResponse,
  OtpVerifyResponse,
  OtpWaitingResponse,
  SessionTokens,
  SwitchOrgResponse,
} from "@rasrochka/contracts";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Config } from "../config";
import type { Db, DbTx } from "../db/client";
import { applyRlsContext } from "../db/rls";
import { orgMembers, orgs, otpCodes, persons, sessions, users } from "../db/schema";
import { ApiError } from "../http/errors";
import type { CaptchaVerifier } from "./captcha";
import { DevOtpProvider, type OtpProvider } from "./otp-provider";
import { normalizePhone, phoneTail } from "./phone";
import {
  IP_LIMITS,
  LONGEST_WINDOW_SEC,
  normalizeIp,
  PHONE_LIMITS,
  retryAfterSec,
} from "./rate-limit";
import {
  type AccessTokens,
  generateOtpCode,
  issueRefreshToken,
  type OrgRole,
  otpCodeHash,
  otpCodeMatches,
  parseRefreshToken,
  REFRESH_TTL_DAYS,
  sameHash,
  type TokenSurface,
} from "./tokens";

/** Код живёт 5 минут, попыток — 5 (docs/10 §6, §7). */
export const OTP_TTL_SEC = 300;
export const OTP_MAX_ATTEMPTS = 5;
/** Повторный запрос кода — не раньше чем через минуту (лимит номера). */
const RESEND_SEC = 60;
/** Как часто приложению спрашивать «был ли звонок». */
const CALL_RETRY_SEC = 3;
/** К провайдеру звонка — не чаще раза в 2 секунды на попытку входа (из xtrud). */
export const CALL_POLL_INTERVAL_MS = 2_000;
const REFRESH_TTL = sql.raw(`interval '${REFRESH_TTL_DAYS} days'`);

export interface ClientInfo {
  ip: string;
  userAgent?: string;
}

export type PlatformRole = "superadmin" | "moderator" | "support" | "finance";
export type OrgStatus = "pending" | "active" | "suspended" | "blocked" | "rejected";

/** Кто вошёл: кладёт плагин аутентификации в request.auth. */
export interface RequestAuth {
  userId: string;
  sessionId: string;
  surface: TokenSurface;
  orgId: string | null;
  role: OrgRole | null;
  /** Статус выбранного магазина (null — магазин не выбран). */
  orgStatus?: OrgStatus | null;
  /** Роль платформы — только после второго шага (TOTP) в этой сессии. */
  platformRole?: PlatformRole | null;
  /** Второй шаг админа: пройден, нужен или не выпущен; null — не админ. */
  secondStep?: "verified" | "required" | "not_enrolled" | null;
}

export interface AuthServiceDeps {
  db: Db;
  config: Config;
  tokens: AccessTokens;
  provider: OtpProvider;
  captcha: CaptchaVerifier | null;
  log: { warn(obj: object, msg: string): void; info(obj: object, msg: string): void };
  callPollIntervalMs?: number;
}

interface OtpContext {
  method?: "code" | "call";
  checkId?: string;
}

type VerifyOutcome =
  | { kind: "ok"; body: OtpVerifyResponse }
  | { kind: "invalid" }
  | { kind: "expired" }
  | { kind: "exceeded" }
  | { kind: "wrong"; attemptsLeft: number };

const otpInvalid = () => new ApiError(400, "auth.otp_invalid", "Запросите код заново");
const codeExpired = () =>
  new ApiError(400, "auth.code_expired", "Время вышло — запросите код заново");
const providerUnavailable = () =>
  new ApiError(
    503,
    "auth.provider_unavailable",
    "Подтверждение сейчас недоступно. Попробуйте через минуту",
  );

export class AuthService {
  private readonly lastPoll = new Map<string, number>();

  constructor(private readonly deps: AuthServiceDeps) {}

  // ------------------------------------------------------------ запрос кода

  async startOtp(
    input: { phone: string; captchaToken?: string },
    client: ClientInfo,
  ): Promise<OtpStartResponse> {
    const { db, config, provider, captcha } = this.deps;
    const phone = normalizePhone(input.phone);
    if (phone === null) {
      throw new ApiError(400, "auth.phone_invalid", "Нужен мобильный номер вида +7 9XX XXX-XX-XX");
    }
    const ip = normalizeIp(client.ip);
    if (captcha !== null) {
      if (!input.captchaToken) {
        throw new ApiError(403, "auth.captcha_required", "Подтвердите, что вы не робот");
      }
      if (!(await captcha.verify(input.captchaToken, ip))) {
        throw new ApiError(403, "auth.captcha_failed", "Проверка не пройдена, попробуйте ещё раз");
      }
    }

    const otpId = randomUUID();
    const code = provider.method === "code" ? generateOtpCode() : null;
    // У звонка кода нет: в обязательный code_hash кладём отпечаток случайного значения.
    const codeHash = otpCodeHash(
      config.OTP_SECRET,
      otpId,
      code ?? `call:${randomBytes(16).toString("hex")}`,
    );

    await db.transaction(async (tx) => {
      // Одновременные запросы на один номер — по очереди: иначе оба прошли бы лимит.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`otp:${phone}`}))`);
      const retry = await this.retryAfter(tx, phone, ip);
      if (retry !== null) {
        throw new ApiError(
          429,
          "auth.rate_limited",
          `Слишком часто. Попробуйте через ${retry} с`,
          { retryInSec: retry },
          { "retry-after": String(retry) },
        );
      }
      // Попытка засчитывается до обращения к провайдеру — и удачная, и нет.
      await tx.insert(otpCodes).values({
        id: otpId,
        phone,
        purpose: "login",
        codeHash,
        ip,
        expiresAt: sql`now() + make_interval(secs => ${OTP_TTL_SEC})`,
        context: { method: provider.method, provider: provider.name },
      });
    });

    if (provider.method === "code" && code !== null) {
      try {
        await provider.send(phone, code);
      } catch (error) {
        await this.retire(otpId);
        this.deps.log.warn({ err: error, phoneTail: phoneTail(phone) }, "код не отправлен");
        throw providerUnavailable();
      }
      // Код в ответе — только в разработке и только у провайдера dev.
      const devCode =
        config.NODE_ENV === "development" && provider instanceof DevOtpProvider
          ? { devCode: code }
          : {};
      return {
        method: "code",
        otpId,
        expiresInSec: OTP_TTL_SEC,
        resendInSec: RESEND_SEC,
        ...devCode,
      };
    }

    if (provider.method !== "call") throw new Error("провайдер кода без кода");
    const started = await provider.start(phone, ip);
    if (!started.ok) {
      await this.retire(otpId);
      this.deps.log.warn(
        { reason: started.reason, code: started.code, phoneTail: phoneTail(phone) },
        "обратный звонок не начат",
      );
      if (started.reason === "invalid_number") {
        throw new ApiError(400, "auth.phone_invalid", "Этот номер не подходит. Проверьте его");
      }
      throw providerUnavailable();
    }
    await db
      .update(otpCodes)
      .set({
        context: {
          method: "call",
          provider: provider.name,
          checkId: started.checkId,
          callPhone: started.callPhone,
        },
      })
      .where(eq(otpCodes.id, otpId));
    return {
      method: "call",
      otpId,
      expiresInSec: OTP_TTL_SEC,
      resendInSec: RESEND_SEC,
      callPhone: started.callPhone,
      callPhonePretty: started.callPhonePretty,
    };
  }

  /** Через сколько секунд снова можно запросить код для номера и адреса (или null). */
  private async retryAfter(tx: DbTx, phone: string, ip: string): Promise<number | null> {
    const window = sql.raw(`interval '${LONGEST_WINDOW_SEC} seconds'`);
    const { rows } = await tx.execute<{
      now: number;
      phone_times: number[];
      ip_times: number[];
    }>(sql`
      select extract(epoch from now())::float8 as now,
        coalesce((select array_agg(extract(epoch from o.created_at)::float8) from otp_codes o
                   where o.phone = ${phone} and o.purpose = 'login' and o.created_at > now() - ${window}), '{}') as phone_times,
        -- IPv6 — по сети /56: у арендованного сервера тысячи адресов /64 (урок xtrud)
        coalesce((select array_agg(extract(epoch from o.created_at)::float8) from otp_codes o
                   where o.purpose = 'login' and o.created_at > now() - ${window}
                     and case when family(${ip}::inet) = 6
                              then o.ip <<= network(set_masklen(${ip}::inet, 56))
                              else o.ip = ${ip}::inet end), '{}') as ip_times`);
    const row = rows[0];
    if (row === undefined) return null;
    const byPhone = retryAfterSec(row.phone_times, row.now, PHONE_LIMITS);
    const byIp = retryAfterSec(row.ip_times, row.now, IP_LIMITS);
    if (byPhone === null) return byIp;
    return byIp === null ? byPhone : Math.max(byPhone, byIp);
  }

  /** Попытка больше не годится для входа, но остаётся в счёте лимитов. */
  private async retire(otpId: string): Promise<void> {
    await this.deps.db
      .update(otpCodes)
      .set({ consumedAt: sql`now()` })
      .where(eq(otpCodes.id, otpId));
  }

  // ------------------------------------------------------------ проверка кода или звонка

  async verifyOtp(
    input: { otpId: string; code?: string; app: TokenSurface },
    client: ClientInfo,
  ): Promise<{ status: 200; body: OtpVerifyResponse } | { status: 202; body: OtpWaitingResponse }> {
    const { db, provider } = this.deps;
    const [row] = await db
      .select({
        purpose: otpCodes.purpose,
        context: otpCodes.context,
        consumedAt: otpCodes.consumedAt,
        expired: sql<boolean>`${otpCodes.expiresAt} <= now()`,
      })
      .from(otpCodes)
      .where(eq(otpCodes.id, input.otpId));
    if (row === undefined || row.purpose !== "login" || row.consumedAt !== null) {
      throw otpInvalid();
    }
    if (row.expired) throw codeExpired();

    const context = row.context as OtpContext;
    if (context.method === "call") {
      // Попытку начали обратным звонком, а провайдер с тех пор сменили — заново.
      if (provider.method !== "call" || !context.checkId) throw otpInvalid();
      if (!this.pollDue(input.otpId)) {
        return { status: 202, body: { status: "waiting", retryInSec: CALL_RETRY_SEC } };
      }
      const status = await provider.status(context.checkId);
      if (status === "waiting") {
        return { status: 202, body: { status: "waiting", retryInSec: CALL_RETRY_SEC } };
      }
      if (status === "expired") {
        await this.retire(input.otpId);
        throw codeExpired();
      }
      if (status === "provider_error") throw providerUnavailable();
      this.lastPoll.delete(input.otpId);
      return { status: 200, body: await this.completeLogin(input.otpId, null, input.app, client) };
    }

    if (input.code === undefined) {
      throw new ApiError(400, "auth.code_required", "Введите код из SMS");
    }
    return {
      status: 200,
      body: await this.completeLogin(input.otpId, input.code, input.app, client),
    };
  }

  /** Опрашивать провайдера звонка не чаще CALL_POLL_INTERVAL_MS на попытку. */
  private pollDue(otpId: string): boolean {
    const interval = this.deps.callPollIntervalMs ?? CALL_POLL_INTERVAL_MS;
    const now = Date.now();
    const last = this.lastPoll.get(otpId);
    if (last !== undefined && now - last < interval) return false;
    this.lastPoll.set(otpId, now);
    // Память не растёт: старые отметки (дольше жизни кода) выбрасываем.
    if (this.lastPoll.size > 10_000) {
      for (const [id, at] of this.lastPoll)
        if (now - at > OTP_TTL_SEC * 1000) this.lastPoll.delete(id);
    }
    return true;
  }

  /**
   * Одна транзакция: попытка блокируется, код сверяется (неверный — попытка
   * засчитывается и фиксируется), затем пользователь и сессия.
   */
  private async completeLogin(
    otpId: string,
    code: string | null,
    app: TokenSurface,
    client: ClientInfo,
  ): Promise<OtpVerifyResponse> {
    const { db, config } = this.deps;
    const outcome = await db.transaction(async (tx): Promise<VerifyOutcome> => {
      const [row] = await tx
        .select({
          phone: otpCodes.phone,
          attempts: otpCodes.attempts,
          codeHash: otpCodes.codeHash,
          consumedAt: otpCodes.consumedAt,
          expired: sql<boolean>`${otpCodes.expiresAt} <= now()`,
        })
        .from(otpCodes)
        .where(eq(otpCodes.id, otpId))
        .for("update");
      if (row === undefined || row.consumedAt !== null) return { kind: "invalid" };
      if (row.expired) return { kind: "expired" };
      if (code !== null) {
        if (row.attempts >= OTP_MAX_ATTEMPTS) return { kind: "exceeded" };
        if (!otpCodeMatches(config.OTP_SECRET, otpId, code, row.codeHash)) {
          const attempts = row.attempts + 1;
          await tx.update(otpCodes).set({ attempts }).where(eq(otpCodes.id, otpId));
          return { kind: "wrong", attemptsLeft: OTP_MAX_ATTEMPTS - attempts };
        }
      }
      await tx.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));

      const [user] = await tx
        .insert(users)
        .values({ phone: row.phone, phoneVerifiedAt: sql`now()`, lastLoginAt: sql`now()` })
        .onConflictDoUpdate({
          target: users.phone,
          set: {
            lastLoginAt: sql`now()`,
            phoneVerifiedAt: sql`coalesce(${users.phoneVerifiedAt}, now())`,
          },
        })
        .returning({ id: users.id, phone: users.phone, status: users.status });
      if (user === undefined) throw new Error("пользователь не записан");
      if (user.status !== "active") {
        // Откат: код не тратится, вход не отмечается.
        throw new ApiError(
          403,
          "auth.account_blocked",
          "Вход для этого номера закрыт. Напишите в поддержку",
        );
      }
      const tokens = await this.createSession(tx, user.id, app, client);
      // persons под RLS (0012): человек видит только себя — в своём контексте.
      await applyRlsContext(tx, { userId: user.id, orgId: null, surface: app });
      const [person] = await tx
        .select({ id: persons.id })
        .from(persons)
        .where(eq(persons.userId, user.id))
        .limit(1);
      return {
        kind: "ok",
        body: {
          ...tokens,
          user: { id: user.id, phone: user.phone },
          needsIdentityLink: person === undefined,
        },
      };
    });

    switch (outcome.kind) {
      case "ok":
        return outcome.body;
      case "invalid":
        throw otpInvalid();
      case "expired":
        throw codeExpired();
      case "exceeded":
        throw new ApiError(
          400,
          "auth.attempts_exceeded",
          "Попытки закончились — запросите новый код",
        );
      case "wrong":
        throw new ApiError(400, "auth.code_invalid", "Неверный код", {
          attemptsLeft: outcome.attemptsLeft,
        });
    }
  }

  private async createSession(
    tx: DbTx,
    userId: string,
    app: TokenSurface,
    client: ClientInfo,
  ): Promise<SessionTokens> {
    const sessionId = randomUUID();
    const refresh = issueRefreshToken(sessionId);
    const [row] = await tx
      .insert(sessions)
      .values({
        id: sessionId,
        userId,
        app,
        refreshTokenHash: refresh.hash,
        ip: normalizeIp(client.ip),
        userAgent: client.userAgent?.slice(0, 512),
        expiresAt: sql`now() + ${REFRESH_TTL}`,
      })
      .returning({ expiresAt: sessions.expiresAt });
    const access = await this.deps.tokens.sign({ userId, sessionId, surface: app });
    return {
      accessToken: access.token,
      accessExpiresAt: access.expiresAt.toISOString(),
      refreshToken: refresh.token,
      refreshExpiresAt: (row?.expiresAt ?? new Date()).toISOString(),
    };
  }

  // ------------------------------------------------------------ обновление и выход

  /**
   * Ротация refresh. Предъявили не текущий секрет сессии (старый, уже
   * обменянный, или подделку) — значит, токен утёк: сессия отзывается целиком.
   */
  async refresh(
    input: { refreshToken: string; orgId?: string },
    client: ClientInfo,
  ): Promise<SessionTokens> {
    const parsed = parseRefreshToken(input.refreshToken);
    if (parsed === null) throw new ApiError(401, "auth.refresh_invalid", "Войдите заново");
    const { db, tokens } = this.deps;

    type Outcome =
      | { kind: "ok"; body: SessionTokens }
      | { kind: "invalid" | "revoked" | "expired" | "blocked" }
      | { kind: "reused"; userId: string };
    const outcome = await db.transaction(async (tx): Promise<Outcome> => {
      const [s] = await tx
        .select({
          userId: sessions.userId,
          app: sessions.app,
          ip: sessions.ip,
          hash: sessions.refreshTokenHash,
          revokedAt: sessions.revokedAt,
          expired: sql<boolean>`${sessions.expiresAt} <= now()`,
          userStatus: users.status,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(eq(sessions.id, parsed.sessionId))
        .for("update", { of: sessions });
      if (s === undefined || s.app === "admin") return { kind: "invalid" };
      if (s.revokedAt !== null) return { kind: "revoked" };
      if (s.expired) return { kind: "expired" };
      const revoke = () =>
        tx.update(sessions).set({ revokedAt: sql`now()` }).where(eq(sessions.id, parsed.sessionId));
      if (!sameHash(s.hash, parsed.hash)) {
        await revoke();
        return { kind: "reused", userId: s.userId };
      }
      if (s.userStatus !== "active") {
        await revoke();
        return { kind: "blocked" };
      }
      const surface = s.app;
      let org: { orgId: string; role: OrgRole } | undefined;
      if (input.orgId !== undefined) {
        if (surface !== "business") throw wrongSurface();
        await applyRlsContext(tx, { userId: s.userId, orgId: null, surface });
        const role = await activeRole(tx, s.userId, input.orgId);
        if (role === null) throw orgForbidden();
        org = { orgId: input.orgId, role };
      }
      const next = issueRefreshToken(parsed.sessionId);
      const [row] = await tx
        .update(sessions)
        .set({
          refreshTokenHash: next.hash,
          lastUsedAt: sql`now()`,
          ip: normalizeIp(client.ip),
          expiresAt: sql`now() + ${REFRESH_TTL}`,
          // Второй шаг админа привязан к адресу: refresh с другого адреса (украденный
          // токен) не получает админку без нового кода из приложения.
          ...(s.ip !== null && s.ip !== normalizeIp(client.ip) ? { totpVerifiedAt: null } : {}),
        })
        .where(eq(sessions.id, parsed.sessionId))
        .returning({ expiresAt: sessions.expiresAt });
      const access = await tokens.sign({
        userId: s.userId,
        sessionId: parsed.sessionId,
        surface,
        ...org,
      });
      return {
        kind: "ok",
        body: {
          accessToken: access.token,
          accessExpiresAt: access.expiresAt.toISOString(),
          refreshToken: next.token,
          refreshExpiresAt: (row?.expiresAt ?? new Date()).toISOString(),
        },
      };
    });

    switch (outcome.kind) {
      case "ok":
        return outcome.body;
      case "invalid":
        throw new ApiError(401, "auth.refresh_invalid", "Войдите заново");
      case "revoked":
        throw new ApiError(401, "auth.session_revoked", "Сессия завершена — войдите заново");
      case "expired":
        throw new ApiError(401, "auth.session_expired", "Сессия истекла — войдите заново");
      case "blocked":
        throw new ApiError(
          403,
          "auth.account_blocked",
          "Вход для этого номера закрыт. Напишите в поддержку",
        );
      case "reused":
        this.deps.log.warn(
          { userId: outcome.userId, sessionId: parsed.sessionId },
          "повтор старого refresh — сессия отозвана",
        );
        throw new ApiError(
          401,
          "auth.refresh_reused",
          "Сессия завершена из соображений безопасности — войдите заново",
        );
    }
  }

  /** Выход: отзывает сессию этого refresh. Чужой или испорченный токен — молча ничего. */
  async logout(refreshToken: string): Promise<void> {
    const parsed = parseRefreshToken(refreshToken);
    if (parsed === null) return;
    await this.deps.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(
        and(
          eq(sessions.id, parsed.sessionId),
          isNull(sessions.revokedAt),
          eq(sessions.refreshTokenHash, parsed.hash),
        ),
      );
  }

  // ------------------------------------------------------------ выбор магазина

  async switchOrg(auth: RequestAuth, orgId: string): Promise<SwitchOrgResponse> {
    if (auth.surface !== "business") throw wrongSurface();
    const role = await this.deps.db.transaction(async (tx) => {
      await applyRlsContext(tx, { userId: auth.userId, orgId: null, surface: auth.surface });
      return activeRole(tx, auth.userId, orgId);
    });
    if (role === null) throw orgForbidden();
    const access = await this.deps.tokens.sign({
      userId: auth.userId,
      sessionId: auth.sessionId,
      surface: "business",
      orgId,
      role,
    });
    return {
      accessToken: access.token,
      accessExpiresAt: access.expiresAt.toISOString(),
      org: { id: orgId, role },
    };
  }
}

const wrongSurface = () =>
  new ApiError(403, "auth.wrong_surface", "Магазин выбирают в бизнес-приложении");
const orgForbidden = () =>
  new ApiError(403, "auth.org_forbidden", "Вы не работаете в этом магазине");

/**
 * Роль действующего сотрудника (в контексте самого пользователя — RLS
 * org_members). Заблокированный магазин выбрать нельзя (Б-1): 403 сразу.
 */
export async function activeRole(tx: DbTx, userId: string, orgId: string): Promise<OrgRole | null> {
  const [row] = await tx
    .select({ role: orgMembers.role, status: orgs.status })
    .from(orgMembers)
    .innerJoin(orgs, eq(orgs.id, orgMembers.orgId))
    .where(
      and(
        eq(orgMembers.orgId, orgId),
        eq(orgMembers.userId, userId),
        eq(orgMembers.status, "active"),
      ),
    );
  if (row?.status === "blocked") throw orgBlocked();
  return row?.role ?? null;
}

export const orgBlocked = () =>
  new ApiError(
    403,
    "auth.org_blocked",
    "Магазин заблокирован администрацией платформы. Выберите другой магазин или напишите в поддержку",
  );
