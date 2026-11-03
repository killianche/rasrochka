// Проверка входа для защищённых маршрутов: Bearer → request.auth и
// request.rlsContext (их ждёт request.withRls из E0.4). Кроме подписи и срока
// access проверяется и база: сессия не отозвана (выход, повтор refresh),
// пользователь не заблокирован, сотрудник всё ещё работает в магазине из токена.
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Db } from "../db/client";
import { withRlsContext } from "../db/rls";
import { orgMembers, sessions, users } from "../db/schema";
import { ApiError } from "../http/errors";
import type { RequestAuth } from "./service";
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
    if (orgId !== undefined && row.memberRole === null) {
      throw new ApiError(403, "auth.org_forbidden", "Вы больше не работаете в этом магазине");
    }
    request.auth = {
      userId,
      sessionId,
      surface,
      orgId: orgId ?? null,
      role: row.memberRole,
    };
    request.rlsContext = context;
  };
}

/** request.auth после хука authenticate; без него — ошибка программы. */
export function authOf(request: FastifyRequest): RequestAuth {
  if (request.auth === null) throw new Error("маршрут без хука authenticate");
  return request.auth;
}
