// Второй шаг входа админа платформы (10 §4.2; D-071). Код TOTP проверяется на
// сервере: секрет хранится зашифрованным (SecretBox, контекст «totp:<id>»),
// неверных кодов — не больше ADMIN_STEP_MAX_FAILS за ADMIN_STEP_WINDOW_MIN
// минут на человека, тот же код второй раз не принимается. Каждая попытка — в
// admin_totp_attempts, удачный вход — ещё и в журнал аудита.
//
// Выпуск кода — только командой на сервере (scripts/admin-totp.ts), в
// интерфейсе этого нет. Показ текущего кода на экране — только в демо
// (TOTP_DEMO_ON_SCREEN=1, в production сервер с ним не стартует).
import { and, eq, gt, sql } from "drizzle-orm";
import type { Config } from "../config";
import { SecretBox } from "../crypto/secret-box";
import type { Db } from "../db/client";
import { applyRlsContext } from "../db/rls";
import { adminTotpAttempts, sessions, users } from "../db/schema";
import { ApiError } from "../http/errors";
import { normalizeIp } from "./rate-limit";
import type { PlatformRole, RequestAuth } from "./service";
import { matchTotp, TOTP_STEP_SEC, totpCode, totpStep } from "./totp";

export const ADMIN_STEP_MAX_FAILS = 5;
export const ADMIN_STEP_WINDOW_MIN = 15;
/**
 * Потолок неверных кодов за сутки на человека: медленный перебор (5 кодов раз
 * в 15 минут) упирается в него за 1–2 часа. Снять — выпустить код заново
 * командой на сервере (попытки до выпуска не считаются).
 */
export const ADMIN_STEP_MAX_FAILS_DAY = 20;

export const totpContext = (userId: string) => `totp:${userId}`;

export function secretBoxOf(config: Pick<Config, "DATA_ENCRYPTION_KEY">): SecretBox | null {
  return config.DATA_ENCRYPTION_KEY === undefined
    ? null
    : new SecretBox(Buffer.from(config.DATA_ENCRYPTION_KEY, "base64"));
}

const unavailable = () =>
  new ApiError(
    403,
    "auth.second_step_unavailable",
    "Второй шаг для этого номера не выпущен. Его выпускают командой на сервере",
  );

export class AdminStep {
  private readonly box: SecretBox | null;

  constructor(
    private readonly deps: {
      db: Db;
      config: Config;
      now?: () => number;
      log: { warn(obj: object, msg: string): void };
    },
  ) {
    this.box = secretBoxOf(deps.config);
  }
  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  /** Демо-показ кода включён (и это не production — проверяет и конфиг). */
  get demoOnScreen(): boolean {
    return (
      this.deps.config.TOTP_DEMO_ON_SCREEN === "1" && this.deps.config.NODE_ENV !== "production"
    );
  }

  async verify(
    auth: RequestAuth,
    code: string,
    ip: string,
  ): Promise<{ platformRole: PlatformRole }> {
    const { db } = this.deps;
    const box = this.box;
    if (box === null) throw unavailable();
    const address = normalizeIp(ip);

    type Outcome =
      | { kind: "ok"; role: PlatformRole }
      | { kind: "wrong" | "reused"; left: number }
      | { kind: "revoked" | "locked" }
      | { kind: "limited"; retry: number };
    const outcome = await db.transaction(async (tx): Promise<Outcome> => {
      // Замок на человека: две попытки одновременно не проскочат лимит и не
      // примут один код дважды.
      const [user] = await tx
        .select({
          role: users.platformRole,
          secret: users.totpSecretEnc,
          lastStep: users.totpLastStep,
          status: users.status,
          issuedAt: users.totpIssuedAt,
        })
        .from(users)
        .where(eq(users.id, auth.userId))
        .for("update");
      if (
        user === undefined ||
        user.status !== "active" ||
        user.role === null ||
        user.secret === null
      ) {
        throw unavailable();
      }
      // Попытки до выпуска текущего кода не считаются: новый выпуск снимает блокировку.
      const since = user.issuedAt ?? new Date(0);
      const window = sql`greatest(now() - make_interval(mins => ${ADMIN_STEP_WINDOW_MIN}), ${since.toISOString()}::timestamptz)`;
      const fails = await tx
        .select({ at: adminTotpAttempts.createdAt })
        .from(adminTotpAttempts)
        .where(
          and(
            eq(adminTotpAttempts.userId, auth.userId),
            eq(adminTotpAttempts.ok, false),
            gt(adminTotpAttempts.createdAt, window),
          ),
        )
        .orderBy(adminTotpAttempts.createdAt);
      const [day] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(adminTotpAttempts)
        .where(
          and(
            eq(adminTotpAttempts.userId, auth.userId),
            eq(adminTotpAttempts.ok, false),
            gt(
              adminTotpAttempts.createdAt,
              sql`greatest(now() - interval '1 day', ${since.toISOString()}::timestamptz)`,
            ),
          ),
        );
      if ((day?.n ?? 0) >= ADMIN_STEP_MAX_FAILS_DAY) return { kind: "locked" };
      if (fails.length >= ADMIN_STEP_MAX_FAILS) {
        const first = fails[0]?.at ?? new Date(this.now());
        const retry = Math.max(
          1,
          Math.ceil((first.getTime() + ADMIN_STEP_WINDOW_MIN * 60_000 - this.now()) / 1000),
        );
        return { kind: "limited", retry };
      }

      let secret: Buffer;
      try {
        secret = box.open(Buffer.from(user.secret), totpContext(auth.userId));
      } catch {
        // Другой ключ или подменённая строка — секрет не наш: входа нет.
        this.deps.log.warn({ userId: auth.userId }, "секрет TOTP не расшифровался");
        throw unavailable();
      }
      const step = matchTotp(secret, code, this.now());
      const record = { userId: auth.userId, sessionId: auth.sessionId, ip: address };
      const reused = step !== null && user.lastStep !== null && BigInt(step) <= user.lastStep;
      if (step === null || reused) {
        // Повтор принятого кода — тоже неудача: так выглядит перехват кода.
        await tx.insert(adminTotpAttempts).values({ ...record, ok: false });
        await applyRlsContext(tx, { userId: auth.userId, orgId: null, surface: "business" });
        await tx.execute(sql`insert into audit_log (actor_user_id, action, entity, entity_id, ip, meta)
          values (${auth.userId}, 'admin.second_step_failed', 'session', ${auth.sessionId},
                  ${address}::inet, ${JSON.stringify({ reused })}::jsonb)`);
        const left = ADMIN_STEP_MAX_FAILS - fails.length - 1;
        if (left <= 0) {
          // Пятая неудача подряд — сессия отзывается: дальше снова код SMS
          // (первый шаг), а не бесконечный перебор с украденного refresh.
          await tx
            .update(sessions)
            .set({ revokedAt: sql`now()` })
            .where(eq(sessions.id, auth.sessionId));
          return { kind: "revoked" };
        }
        return { kind: reused ? "reused" : "wrong", left };
      }
      await tx
        .update(users)
        .set({ totpLastStep: BigInt(step) })
        .where(eq(users.id, auth.userId));
      await tx
        .update(sessions)
        .set({ totpVerifiedAt: sql`now()` })
        .where(eq(sessions.id, auth.sessionId));
      await tx.insert(adminTotpAttempts).values({ ...record, ok: true });
      await applyRlsContext(tx, { userId: auth.userId, orgId: null, surface: "admin" });
      await tx.execute(sql`insert into audit_log (actor_user_id, action, entity, entity_id, ip, meta)
        values (${auth.userId}, 'admin.login', 'session', ${auth.sessionId}, ${address}::inet,
                ${JSON.stringify({ role: user.role })}::jsonb)`);
      return { kind: "ok", role: user.role };
    });

    // Неудачная попытка записана до ответа: транзакция выше уже закоммичена.
    switch (outcome.kind) {
      case "ok":
        return { platformRole: outcome.role };
      case "limited":
        throw new ApiError(
          429,
          "auth.rate_limited",
          `Слишком много неверных кодов. Попробуйте через ${Math.ceil(outcome.retry / 60)} мин`,
          { retryInSec: outcome.retry },
          { "retry-after": String(outcome.retry) },
        );
      case "wrong":
        throw new ApiError(400, "auth.code_invalid", "Неверный код", {
          attemptsLeft: Math.max(0, outcome.left),
        });
      case "revoked":
        throw new ApiError(
          401,
          "auth.session_revoked",
          "Слишком много неверных кодов — сессия завершена. Войдите заново",
        );
      case "locked":
        throw new ApiError(
          429,
          "auth.second_step_locked",
          "Слишком много неверных кодов за сутки. Вход в админку закрыт — код выпускают заново на сервере",
        );
      case "reused":
        throw new ApiError(
          400,
          "auth.code_reused",
          "Этот код уже использован. Дождитесь следующего в приложении",
          { attemptsLeft: Math.max(0, outcome.left) },
        );
    }
  }

  /** Демо: текущий код своего секрета и сколько он ещё действует. */
  async demoCode(auth: RequestAuth): Promise<{ code: string; expiresInSec: number }> {
    if (!this.demoOnScreen) throw new ApiError(404, "route.not_found", "Такого адреса нет");
    const box = this.box;
    if (box === null) throw unavailable();
    const [user] = await this.deps.db
      .select({
        role: users.platformRole,
        secret: users.totpSecretEnc,
        lastStep: users.totpLastStep,
      })
      .from(users)
      .where(eq(users.id, auth.userId));
    if (user?.role == null || user.secret === null) throw unavailable();
    const secret = box.open(Buffer.from(user.secret), totpContext(auth.userId));
    const now = this.now();
    const left = TOTP_STEP_SEC - Math.floor((now / 1000) % TOTP_STEP_SEC);
    // Текущий код уже принят (вышли и вошли за те же 30 с) — показываем
    // следующий: сервер принимает и соседний шаг.
    const current = totpStep(now);
    const used = user.lastStep !== null && user.lastStep >= BigInt(current);
    const step = used ? current + 1 : current;
    return {
      code: totpCode(secret, step),
      expiresInSec: Math.min(TOTP_STEP_SEC, Math.max(1, left)),
    };
  }
}
