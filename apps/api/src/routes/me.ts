// Профиль и устройства вошедшего пользователя: GET /v1/me, POST /v1/me/devices.

import { deviceBodySchema, deviceResponseSchema, meResponseSchema } from "@rasrochka/contracts";
import { canOrg } from "@rasrochka/rules";
import { and, asc, eq, sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { devices, orgMembers, orgs, persons, sessions, users } from "../db/schema";
import { errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

export const meRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  /** Витрина «Товары» в окружении (D-130) — приложение прячет вкладку без новой сборки. */
  marketplace: boolean;
}> = async (app, { authenticate, marketplace }) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/me",
    {
      schema: {
        operationId: "getMe",
        tags: ["me"],
        summary: "Профиль, магазины и роли",
        security: BEARER,
        response: { 200: meResponseSchema, 401: errorResponseSchema, 403: errorResponseSchema },
      },
    },
    async (request) => {
      const auth = authOf(request);
      return request.withRls(async (tx) => {
        const [user] = await tx
          .select({
            id: users.id,
            phone: users.phone,
            displayName: users.displayName,
            platformRole: users.platformRole,
          })
          .from(users)
          .where(eq(users.id, auth.userId));
        // У удалённого аккаунта сессий нет (0036): номер есть у каждого живого.
        if (user === undefined || user.phone === null)
          throw new Error("пользователь сессии не найден");
        const rows = await tx
          .select({
            id: orgs.id,
            name: orgs.name,
            role: orgMembers.role,
            status: orgs.status,
            reviewNote: orgs.reviewNote,
          })
          .from(orgMembers)
          .innerJoin(orgs, eq(orgs.id, orgMembers.orgId))
          .where(and(eq(orgMembers.userId, auth.userId), eq(orgMembers.status, "active")))
          .orderBy(asc(orgs.name));
        const [person] = await tx
          .select({ id: persons.id })
          .from(persons)
          .where(eq(persons.userId, auth.userId))
          .limit(1);
        // Причину отказа или блокировки видит владелец (05: решение админа —
        // владельцу); остальным сотрудникам — только статус.
        const memberships = rows.map((m) => ({
          ...m,
          reviewNote: canOrg(m.role, "org.reviewNote") ? m.reviewNote : null,
        }));
        const platform =
          auth.secondStep == null || user.platformRole === null
            ? null
            : { role: user.platformRole, secondStep: auth.secondStep };
        return {
          user: { id: user.id, phone: user.phone, displayName: user.displayName },
          surface: auth.surface,
          platform,
          org:
            auth.orgId !== null && auth.role !== null ? { id: auth.orgId, role: auth.role } : null,
          orgs: memberships,
          needsIdentityLink: person === undefined,
          features: { marketplace },
        };
      });
    },
  );

  app.post(
    "/me/devices",
    {
      schema: {
        operationId: "registerDevice",
        tags: ["me"],
        summary: "Push-токен устройства; повтор не создаёт новую запись",
        security: BEARER,
        body: deviceBodySchema,
        response: {
          200: deviceResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const auth = authOf(request);
      const body = request.body;
      return request.withRls(async (tx) => {
        // Токен push принадлежит устройству: вошёл другой человек — запись переходит к нему.
        const [device] = await tx
          .insert(devices)
          .values({
            userId: auth.userId,
            app: body.app,
            platform: body.platform,
            pushProvider: body.provider,
            pushToken: body.token,
            appVersion: body.appVersion,
            osVersion: body.osVersion,
          })
          .onConflictDoUpdate({
            target: [devices.pushProvider, devices.pushToken],
            set: {
              userId: auth.userId,
              app: body.app,
              platform: body.platform,
              appVersion: body.appVersion ?? null,
              osVersion: body.osVersion ?? null,
              lastSeenAt: sql`now()`,
            },
          })
          .returning({ id: devices.id });
        if (device === undefined) throw new Error("устройство не записано");
        await tx
          .update(sessions)
          .set({ deviceId: device.id })
          .where(eq(sessions.id, auth.sessionId));
        return { deviceId: device.id };
      });
    },
  );
};
