// Проверка входа для защищённых маршрутов: Bearer → request.auth и
// request.rlsContext (их ждёт request.withRls из E0.4). Кроме подписи и срока
// access проверяется и база: сессия не отозвана (выход, повтор refresh),
// пользователь не заблокирован, сотрудник всё ещё работает в магазине из токена.
// Статус магазина (Б-1, D-070): заблокирован — отказ на любой запрос;
// приостановлен или отклонён — только чтение. То же держит RLS (0010).
// Роль платформы действует, только если в этой сессии пройден второй шаг
// (TOTP) и с тех пор прошло не больше ADMIN_STEP_TTL.
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import { orgMembers, sessions, users } from "../db/schema";
import { ApiError } from "../http/errors";
import { type OrgStatus, orgBlocked, type RequestAuth } from "./service";
import type { AccessTokens } from "./tokens";

declare module "fastify" {
  interface FastifyRequest {
    /** null — запрос без входа. */
    auth: RequestAuth | null;
  }
}

export function registerAuthDecorator(app: FastifyInstance): void {
  app.decorateRequest("auth", null);
}

/** Второй шаг админа действует 12 часов, потом его просят снова. */
export const ADMIN_STEP_TTL_HOURS = 12;
const ADMIN_STEP_TTL = sql.raw(`interval '${ADMIN_STEP_TTL_HOURS} hours'`);

/**
 * Что можно магазину «только для чтения»: запросы, которые ничего не меняют,
 * хоть и идут методом POST (расчёт, поиск по артикулам), и уход в другой магазин.
 */
const READ_ONLY_ALLOWED = new Set([
  "POST /v1/auth/switch-org",
  "POST /v1/me/devices",
  "POST /v1/org/products/lookup",
  "POST /v1/org/tariffs/:id/quote",
  // Админка платформы живёт на своей поверхности: магазин сотрудника-админа ей не помеха.
  "POST /v1/auth/second-step",
  "POST /v1/admin/orgs/:id/review",
]);
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Хук onRequest для защищённых маршрутов. */
export function authenticate(deps: { db: Db; tokens: AccessTokens }) {
  return async function requireAuth(request: FastifyRequest): Promise<void> {
    const match = /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? "");
    if (match?.[1] === undefined) throw new ApiError(401, "auth.required", "Нужно войти");
    const verified = await deps.tokens.verify(match[1]);
    if (!verified.ok) {
      throw verified.reason === "expired"
        ? new ApiError(401, "auth.token_expired", "Токен устарел — обновите его")
        : new ApiError(401, "auth.token_invalid", "Неверный токен входа");
    }
    const { userId, sessionId, surface, orgId } = verified.claims;
    const context = { userId, orgId: orgId ?? null, surface };
    // org_members под RLS: читаем в контексте самого пользователя.
    const [row] = await withRlsContext(deps.db, context, (tx) =>
      tx
        .select({
          active: sql<boolean>`${sessions.revokedAt} is null and ${sessions.expiresAt} > now()`,
          userStatus: users.status,
          memberRole: orgMembers.role,
          // Статус — функцией базы: под RLS заблокированный магазин прячет и
          // строки сотрудников, а ответить нужно «заблокирован», а не «не работаете».
          orgStatus: sql<OrgStatus | null>`public.app_org_status()`,
          platformRole: users.platformRole,
          totpEnrolled: sql<boolean>`${users.totpSecretEnc} is not null`,
          stepFresh: sql<boolean>`coalesce(${sessions.totpVerifiedAt} > now() - ${ADMIN_STEP_TTL}, false)`,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(
          orgMembers,
          orgId === undefined
            ? sql`false`
            : and(
                eq(orgMembers.userId, sessions.userId),
                eq(orgMembers.orgId, orgId),
                eq(orgMembers.status, "active"),
              ),
        )
        .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId))),
    );
    if (row === undefined || !row.active) {
      throw new ApiError(401, "auth.session_revoked", "Сессия завершена — войдите заново");
    }
    if (row.userStatus !== "active") {
      throw new ApiError(
        403,
        "auth.account_blocked",
        "Вход для этого номера закрыт. Напишите в поддержку",
      );
    }
    if (row.orgStatus === "blocked") throw orgBlocked();
    if (orgId !== undefined && row.memberRole === null) {
      throw new ApiError(403, "auth.org_forbidden", "Вы больше не работаете в этом магазине");
    }
    const readOnly = row.orgStatus === "suspended" || row.orgStatus === "rejected";
    if (readOnly && !READS.has(request.method)) {
      const route = `${request.method} ${request.routeOptions.url ?? ""}`;
      if (!READ_ONLY_ALLOWED.has(route)) {
        throw new ApiError(
          403,
          "org.read_only",
          row.orgStatus === "rejected"
            ? "Заявка магазина отклонена — менять данные нельзя, можно только смотреть"
            : "Магазин приостановлен — менять данные нельзя, можно только смотреть",
        );
      }
    }
    const role = row.platformRole;
    request.auth = {
      userId,
      sessionId,
      surface,
      orgId: orgId ?? null,
      role: row.memberRole,
      orgStatus: row.orgStatus,
      platformRole: role !== null && row.totpEnrolled && row.stepFresh ? role : null,
      secondStep:
        role === null
          ? null
          : !row.totpEnrolled
            ? "not_enrolled"
            : row.stepFresh
              ? "verified"
              : "required",
    };
    request.rlsContext = context;
  };
}

/** request.auth после хука authenticate; без него — ошибка программы. */
export function authOf(request: FastifyRequest): RequestAuth {
  if (request.auth === null) throw new Error("маршрут без хука authenticate");
  return request.auth;
}
