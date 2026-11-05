// Вход (docs/12 §2, docs/10 §4.2, D-031): запрос кода или обратного звонка,
// проверка, сессии и токены, обновление с ротацией, выход, выбор магазина.
//
// Таблицы входа (users, sessions, otp_codes, devices) — без RLS: вход идёт до
// появления контекста запроса. org_members и orgs — под RLS: их читаем в
// контексте самого пользователя (политика «свои места работы»).
import { randomBytes, randomUUID } from "node:crypto";
import type {
  DemoBuyerLogin,
  DemoLogin,
  DemoLoginResponse,
  OtpStartResponse,
  OtpVerifyResponse,
  OtpWaitingResponse,
  SessionTokens,
  SwitchOrgResponse,
} from "@rasrochka/contracts";
import { type OrgStatus, OTP, orgCan, type PlatformRole, SESSION } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { Config } from "../config";
import type { Db, DbTx } from "../db/client";
import { applyRlsContext } from "../db/rls";
import { orgMembers, orgs, otpCodes, persons, sessions, users } from "../db/schema";
import { resolveDemoTarget, safeInternalPath } from "../demo/link";
import { DEMO_BUYER_TARGETS, DEMO_LOGIN_TARGETS, freshDemoPhone } from "../demo/people";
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
export const OTP_TTL_SEC = OTP.ttlSec;
export const OTP_MAX_ATTEMPTS = OTP.maxAttempts;
/** Повторный запрос кода — не раньше чем через минуту (лимит номера). */
const RESEND_SEC = OTP.resendSec;
/** Как часто приложению спрашивать «был ли звонок». */
const CALL_RETRY_SEC = OTP.callRetrySec;
/** К провайдеру звонка — не чаще раза в 2 секунды на попытку входа (из xtrud). */
export const CALL_POLL_INTERVAL_MS = 2_000;
const REFRESH_TTL = sql.raw(`interval '${REFRESH_TTL_DAYS} days'`);

export interface ClientInfo {
  ip: string;
  userAgent?: string;
}

export type { OrgStatus, PlatformRole } from "@rasrochka/rules";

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
  /** Приложение покупателя: личность подтверждена в этой сессии (D-079). */
  identityVerified?: boolean;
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

const otpInvalid = () => new ApiError(400, "auth.otp_invalid", t.api.auth.otpInvalid);
const codeExpired = () => new ApiError(400, "auth.code_expired", t.api.auth.codeExpired);
const providerUnavailable = () =>
  new ApiError(503, "auth.provider_unavailable", t.api.auth.providerUnavailable);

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
      throw new ApiError(400, "auth.phone_invalid", t.api.auth.phoneFormat);
    }
    const ip = normalizeIp(client.ip);
    if (captcha !== null) {
      if (!input.captchaToken) {
        throw new ApiError(403, "auth.captcha_required", t.api.auth.captchaRequired);
      }
      if (!(await captcha.verify(input.captchaToken, ip))) {
        throw new ApiError(403, "auth.captcha_failed", t.api.auth.captchaFailed);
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
          t.api.auth.tooOften(retry),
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
        throw new ApiError(400, "auth.phone_invalid", t.api.auth.phoneRejected);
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
      throw new ApiError(400, "auth.code_required", t.api.auth.codeRequired);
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
        throw new ApiError(403, "auth.account_blocked", t.api.auth.accountBlocked);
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
          user: { id: user.id, phone: user.phone ?? row.phone },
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
        throw new ApiError(400, "auth.attempts_exceeded", t.api.auth.attemptsExceeded);
      case "wrong":
        throw new ApiError(400, "auth.code_invalid", t.api.auth.codeInvalid, {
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

  // ------------------------------------------------------------ демо: вход по ссылке

  /** Вход по демо-ссылке включён (и это не production — проверяет и конфиг). */
  get demoLoginEnabled(): boolean {
    const { config } = this.deps;
    return config.DEMO_LOGIN === "1" && config.NODE_ENV !== "production";
  }

  /**
   * Только демо: вход за выдуманного человека без номера и кода. Записи — как
   * у обычного входа (пользователь, отметка входа, сессия кабинета); у админа
   * второй шаг отмечен пройденным и, как при коде, — строка admin.login в
   * аудите. Магазин сразу выбран в access, как после «Выбрать магазин».
   */
  async demoLogin(
    who: DemoLogin | DemoBuyerLogin,
    client: ClientInfo,
    to?: string,
  ): Promise<DemoLoginResponse> {
    if (!this.demoLoginEnabled)
      throw new ApiError(404, "route.not_found", t.api.request.notFoundAddress);
    if (who in DEMO_BUYER_TARGETS) return this.demoBuyerLogin(who as DemoBuyerLogin, client, to);
    const target = DEMO_LOGIN_TARGETS[who as DemoLogin];
    const phone = target.person?.phone ?? freshDemoPhone();
    const result = await this.deps.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ phone, phoneVerifiedAt: sql`now()`, lastLoginAt: sql`now()` })
        .onConflictDoUpdate({ target: users.phone, set: { lastLoginAt: sql`now()` } })
        .returning({ id: users.id, status: users.status });
      if (user === undefined) throw new Error("пользователь не записан");
      if (user.status !== "active") {
        throw new ApiError(403, "auth.account_blocked", t.api.auth.accountBlocked);
      }
      const tokens = await this.createSession(tx, user.id, "business", client);
      const sessionId = parseRefreshToken(tokens.refreshToken)?.sessionId;
      if (sessionId === undefined) throw new Error("сессия не записана");
      if (target.admin) {
        await tx
          .update(sessions)
          .set({ totpVerifiedAt: sql`now()` })
          .where(eq(sessions.id, sessionId));
        await applyRlsContext(tx, { userId: user.id, orgId: null, surface: "admin" });
        await tx.execute(sql`insert into audit_log (actor_user_id, action, entity, entity_id, ip, meta)
          values (${user.id}, 'admin.login', 'session', ${sessionId}, ${normalizeIp(client.ip)}::inet,
                  ${JSON.stringify({ via: "demo_link" })}::jsonb)`);
      }
      if (target.store === null) {
        return { userId: user.id, sessionId, tokens, orgId: null, to: safeInternalPath(to) };
      }
      await applyRlsContext(tx, { userId: user.id, orgId: null, surface: "business" });
      const [org] = await tx
        .select({ id: orgs.id })
        .from(orgMembers)
        .innerJoin(orgs, eq(orgs.id, orgMembers.orgId))
        .where(and(eq(orgMembers.userId, user.id), eq(orgs.name, target.store)))
        .limit(1);
      if (org === undefined) return { userId: user.id, sessionId, tokens, orgId: null, to: null };
      const role = await activeRole(tx, user.id, org.id);
      if (role === null) return { userId: user.id, sessionId, tokens, orgId: null, to: null };
      // Путь после входа (цикл 10): подстановки ищутся только в этом магазине.
      await applyRlsContext(tx, { userId: user.id, orgId: org.id, surface: "business", sessionId });
      const dest =
        to === undefined
          ? null
          : await resolveDemoTarget(tx, to, { surface: "business", orgId: org.id });
      const access = await this.deps.tokens.sign({
        userId: user.id,
        sessionId,
        surface: "business",
        orgId: org.id,
        role,
      });
      return {
        userId: user.id,
        sessionId,
        tokens: {
          ...tokens,
          accessToken: access.token,
          accessExpiresAt: access.expiresAt.toISOString(),
        },
        orgId: org.id,
        to: dest,
      };
    });
    this.deps.log.info(
      { userId: result.userId, sessionId: result.sessionId, who },
      "вход по демо-ссылке",
    );
    return {
      ...result.tokens,
      orgId: result.orgId,
      next: target.person === null ? "register" : "home",
      to: result.to,
    };
  }

  /**
   * Только демо: покупатель в приложении покупателя (дополнение к D-077).
   * Сессия приложения покупателя; личность на этом входе подтверждается той
   * же функцией базы, что и 4 цифры паспорта в приложении (D-079): человек
   * привязывается, в аудите — client.identity_linked / verified.
   */
  private async demoBuyerLogin(
    who: DemoBuyerLogin,
    client: ClientInfo,
    to?: string,
  ): Promise<DemoLoginResponse> {
    const { buyer } = DEMO_BUYER_TARGETS[who];
    const phone = buyer?.phone ?? freshDemoPhone();
    const { tokens, dest } = await this.deps.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ phone, phoneVerifiedAt: sql`now()`, lastLoginAt: sql`now()` })
        .onConflictDoUpdate({ target: users.phone, set: { lastLoginAt: sql`now()` } })
        .returning({ id: users.id, status: users.status });
      if (user === undefined) throw new Error("пользователь не записан");
      if (user.status !== "active") {
        throw new ApiError(403, "auth.account_blocked", t.api.auth.accountBlocked);
      }
      const issued = await this.createSession(tx, user.id, "client", client);
      const sessionId = parseRefreshToken(issued.refreshToken)?.sessionId;
      if (sessionId === undefined) throw new Error("сессия не записана");
      if (buyer !== null) {
        await applyRlsContext(tx, { userId: user.id, orgId: null, surface: "client", sessionId });
        await tx.execute(sql`select public.client_identity_verify(${buyer.passport.number.slice(-4)}, null,
          ${normalizeIp(client.ip)}::inet)`);
        // Покупатели демо правила уже приняли (цикл 9) — экран «Правила» видит
        // только новый человек (buyer-new).
        await tx.execute(sql`select public.me_legal_accept(${t.legal.terms.version},
          ${t.legal.privacy.version}, ${normalizeIp(client.ip)}::inet)
          where (public.me_legal_state() ->> 'terms') is distinct from ${t.legal.terms.version}
             or (public.me_legal_state() ->> 'privacy') is distinct from ${t.legal.privacy.version}`);
      }
      // Путь после входа (цикл 10): договор — только среди своих.
      const target =
        to === undefined || buyer === null
          ? safeInternalPath(to)
          : await resolveDemoTarget(tx, to, { surface: "client" });
      return { tokens: issued, dest: target };
    });
    this.deps.log.info({ who }, "вход покупателя по демо-ссылке");
    return { ...tokens, orgId: null, next: "client", to: dest };
  }

  // ------------------------------------------------------------ обновление и выход

  /**
   * Ротация refresh. Предъявили не текущий секрет сессии (старый, уже
   * обменянный, или подделку) — значит, токен утёк: сессия отзывается целиком.
   * Исключение (D-078): только что заменённый токен — ответ с новым мог не
   * дойти (страницу обновили, пока шёл запрос). Он принимается не позже
   * SESSION.refreshReuseSec после замены и только с того же адреса; приём —
   * тоже ротация (заменённым становится выданный тогда токен) и запись
   * auth.refresh_grace в аудите. Повтор с другого адреса, позже окна или
   * токена старше последнего заменённого — кража.
   */
  async refresh(
    input: { refreshToken: string; orgId?: string },
    client: ClientInfo,
  ): Promise<SessionTokens> {
    const parsed = parseRefreshToken(input.refreshToken);
    if (parsed === null) throw new ApiError(401, "auth.refresh_invalid", t.api.auth.refreshInvalid);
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
          prevHash: sessions.prevRefreshTokenHash,
          inReuseWindow: sql<boolean>`coalesce(${sessions.rotatedAt} > now() - make_interval(secs => ${SESSION.refreshReuseSec}), false)`,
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
      const address = normalizeIp(client.ip);
      let grace = false;
      if (!sameHash(s.hash, parsed.hash)) {
        grace =
          s.prevHash !== null &&
          sameHash(s.prevHash, parsed.hash) &&
          s.inReuseWindow &&
          // Адрес замены неизвестен — окна нет (ревью угла 1, п. 5).
          s.ip !== null &&
          s.ip === address;
        if (!grace) {
          await revoke();
          return { kind: "reused", userId: s.userId };
        }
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
          // Заменённый сейчас — тот, что был текущим (при повторном приёме —
          // выданный в потерянном ответе): недолго принимается ещё раз.
          prevRefreshTokenHash: s.hash,
          rotatedAt: sql`now()`,
          lastUsedAt: sql`now()`,
          ip: address,
          expiresAt: sql`now() + ${REFRESH_TTL}`,
          // Второй шаг админа привязан к адресу: refresh с другого адреса (украденный
          // токен) не получает админку без нового кода из приложения.
          ...(s.ip !== null && s.ip !== address ? { totpVerifiedAt: null } : {}),
        })
        .where(eq(sessions.id, parsed.sessionId))
        .returning({ expiresAt: sessions.expiresAt });
      if (grace) {
        await applyRlsContext(tx, { userId: s.userId, orgId: null, surface });
        await tx.execute(sql`insert into audit_log (actor_user_id, action, entity, entity_id, ip, meta)
          values (${s.userId}, 'auth.refresh_grace', 'session', ${parsed.sessionId}, ${address}::inet,
                  ${JSON.stringify({ windowSec: SESSION.refreshReuseSec })}::jsonb)`);
      }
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
        throw new ApiError(401, "auth.refresh_invalid", t.api.auth.refreshInvalid);
      case "revoked":
        throw new ApiError(401, "auth.session_revoked", t.api.auth.sessionRevoked);
      case "expired":
        throw new ApiError(401, "auth.session_expired", t.api.auth.sessionExpired);
      case "blocked":
        throw new ApiError(403, "auth.account_blocked", t.api.auth.accountBlocked);
      case "reused":
        this.deps.log.warn(
          { userId: outcome.userId, sessionId: parsed.sessionId },
          "повтор старого refresh — сессия отозвана",
        );
        throw new ApiError(401, "auth.refresh_reused", t.api.auth.refreshReused);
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
          // И только что заменённым: «Выйти», пока другая вкладка обновляла
          // сессию, должно отозвать её (ревью угла 1, п. 1).
          or(
            eq(sessions.refreshTokenHash, parsed.hash),
            eq(sessions.prevRefreshTokenHash, parsed.hash),
          ),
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

const wrongSurface = () => new ApiError(403, "auth.wrong_surface", t.api.auth.orgPickInBusiness);
const orgForbidden = () => new ApiError(403, "auth.org_forbidden", t.api.auth.orgForbidden);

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
  if (row !== undefined && !orgCan(row.status, "read")) throw orgBlocked();
  return row?.role ?? null;
}

export const orgBlocked = () => new ApiError(403, "auth.org_blocked", t.api.auth.orgBlocked);
