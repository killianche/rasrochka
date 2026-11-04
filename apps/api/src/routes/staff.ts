// «Сотрудники» (E1.8, 03 1.3, D-082). Владелец (staff.manage) приглашает по
// номеру с ролью из STAFF.invitableRoles, меняет роль, отключает доступ;
// приглашённый, войдя по этому номеру, принимает или отказывается. Пишут только
// функции базы 0025 (аудит «было / стало», последний владелец, лимит в сутки);
// отключённый теряет доступ на следующем же запросе (authenticate читает членство).
//
//   GET    /v1/org/staff                       список и ждущие приглашения
//   POST   /v1/org/staff/invites               пригласить по номеру
//   DELETE /v1/org/staff/invites/:id           отозвать приглашение
//   PUT    /v1/org/staff/:userId/role          сменить роль
//   POST   /v1/org/staff/:userId/disable       отключить доступ
//   GET    /v1/me/invites                      мои приглашения (кабинет, без магазина)
//   POST   /v1/me/invites/:id/accept|decline   ответ

import {
  inviteAnswerResponseSchema,
  myInvitesResponseSchema,
  okResponseSchema,
  staffInviteBodySchema,
  staffInviteParamsSchema,
  staffInviteResponseSchema,
  staffResponseSchema,
  staffRoleBodySchema,
  staffUserParamsSchema,
} from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { normalizePhone } from "../auth/phone";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const S = t.api.staff;

const DB_ERRORS: Record<string, () => ApiError> = {
  RS404: () => new ApiError(404, "staff.not_found", S.notFound),
  RSS01: () => new ApiError(409, "staff.already_member", S.alreadyMember),
  RSS02: () => new ApiError(429, "staff.too_many_invites", S.tooManyInvites()),
  RSS03: () => new ApiError(400, "staff.role_not_allowed", S.roleNotAllowed),
  RSS04: () => new ApiError(409, "staff.last_owner", S.lastOwner),
  RSS05: () => new ApiError(409, "staff.invite_closed", S.inviteClosed),
  RSS06: () => new ApiError(403, "staff.owner_by_support", S.ownerBySupport),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  "42501": () => new ApiError(403, "auth.wrong_surface", S.businessOnly),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;
const iso = (v: unknown) => new Date(String(v)).toISOString();
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** Кто пригласил: имя, иначе номер со скрытыми цифрами — целиком номер не отдаём (ревью, В1). */
const whoInvited = (i: Json) =>
  str(i.invitedByName) ?? (i.invitedByPhone ? t.staff.phoneMask(String(i.invitedByPhone)) : null);

export const staffRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/org/staff",
    {
      config: { action: "staff.manage" },
      schema: {
        operationId: "listStaff",
        tags: ["staff"],
        summary: "Сотрудники магазина и ждущие ответа приглашения (владелец)",
        security: BEARER,
        response: { 200: staffResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ j: Json }>(sql`select public.org_staff() as j`);
          const j = rows[0]?.j ?? {};
          return {
            members: ((j.members as Json[]) ?? []).map((m) => ({
              userId: String(m.userId),
              name: str(m.name),
              phoneMasked: t.staff.phoneMask(String(m.phone)),
              role: m.role as never,
              status: m.status as never,
              since: iso(m.since),
              isMe: Boolean(m.isMe),
            })),
            invites: ((j.invites as Json[]) ?? []).map((i) => ({
              id: String(i.id),
              phoneMasked: t.staff.phoneMask(String(i.phone)),
              role: i.role as never,
              name: str(i.name),
              createdAt: iso(i.createdAt),
              expiresAt: iso(i.expiresAt),
              invitedByName: whoInvited(i),
            })),
          };
        })
        .catch(rethrow),
  );

  app.post(
    "/org/staff/invites",
    {
      config: { action: "staff.manage" },
      schema: {
        operationId: "inviteStaff",
        tags: ["staff"],
        summary:
          "Пригласить по номеру с ролью; тот же номер в ожидании — то же приглашение; лимит в сутки",
        security: BEARER,
        body: staffInviteBodySchema,
        response: { 200: staffInviteResponseSchema, ...errors },
      },
    },
    async (request) => {
      const phone = normalizePhone(request.body.phone);
      if (phone === null) {
        throw new ApiError(400, "request.invalid", t.api.auth.phoneFieldHint, [
          { field: "body.phone", code: "invalid", message: t.api.auth.phoneFieldHint },
        ]);
      }
      return request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(
            sql`select public.org_staff_invite(${phone}, ${request.body.role}, ${request.body.name ?? null}) as r`,
          );
          const r = rows[0]?.r ?? {};
          return { id: String(r.id), again: Boolean(r.again) };
        })
        .catch(rethrow);
    },
  );

  app.delete(
    "/org/staff/invites/:id",
    {
      config: { action: "staff.manage" },
      schema: {
        operationId: "revokeStaffInvite",
        tags: ["staff"],
        summary: "Отозвать приглашение; уже отвеченное — без изменений",
        security: BEARER,
        params: staffInviteParamsSchema,
        response: { 200: okResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          await tx.execute(sql`select public.org_staff_invite_revoke(${request.params.id}::uuid)`);
          return { ok: true as const };
        })
        .catch(rethrow),
  );

  app.put(
    "/org/staff/:userId/role",
    {
      config: { action: "staff.manage" },
      schema: {
        operationId: "setStaffRole",
        tags: ["staff"],
        summary:
          "Сменить роль сотрудника; владельцем — нет (D-082); последнего владельца не понизить",
        security: BEARER,
        params: staffUserParamsSchema,
        body: staffRoleBodySchema,
        response: { 200: okResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          await tx.execute(
            sql`select public.org_staff_set_role(${request.params.userId}::uuid, ${request.body.role})`,
          );
          return { ok: true as const };
        })
        .catch(rethrow),
  );

  app.post(
    "/org/staff/:userId/disable",
    {
      config: { action: "staff.manage" },
      schema: {
        operationId: "disableStaff",
        tags: ["staff"],
        summary:
          "Отключить доступ — сразу, на следующем запросе сотрудника; последнего владельца — нет",
        security: BEARER,
        params: staffUserParamsSchema,
        response: { 200: okResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          await tx.execute(sql`select public.org_staff_disable(${request.params.userId}::uuid)`);
          return { ok: true as const };
        })
        .catch(rethrow),
  );

  app.get(
    "/me/invites",
    {
      schema: {
        operationId: "listMyInvites",
        tags: ["staff"],
        summary: "Приглашения в магазины на номер этого входа (кабинет, магазин не нужен)",
        security: BEARER,
        response: { 200: myInvitesResponseSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ j: Json[] }>(sql`select public.my_invites() as j`);
          return {
            items: (rows[0]?.j ?? []).map((i) => ({
              id: String(i.id),
              orgId: String(i.orgId),
              orgName: String(i.orgName),
              role: i.role as never,
              invitedByName: whoInvited(i),
              expiresAt: iso(i.expiresAt),
            })),
          };
        })
        .catch(rethrow),
  );

  for (const answer of ["accept", "decline"] as const) {
    app.post(
      `/me/invites/:id/${answer}`,
      {
        schema: {
          operationId: answer === "accept" ? "acceptInvite" : "declineInvite",
          tags: ["staff"],
          summary:
            answer === "accept"
              ? "Принять приглашение: человек — сотрудник магазина с ролью из приглашения"
              : "Отказаться от приглашения",
          security: BEARER,
          params: staffInviteParamsSchema,
          response: { 200: inviteAnswerResponseSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.invite_answer(${request.params.id}::uuid, ${answer === "accept"}) as r`,
            );
            const r = rows[0]?.r ?? {};
            return { orgId: String(r.orgId), already: Boolean(r.already) };
          })
          .catch(rethrow),
    );
  }
};
