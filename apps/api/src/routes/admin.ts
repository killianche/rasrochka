// Админка платформы (docs/12 §5, docs/08 §3): /v1/admin/overview, /orgs,
// /orgs/:id, /orgs/:id/review, /audit. Данные читаются с поверхностью admin
// (политики *_admin_read), статус магазина меняет только функция review_org.

import {
  adminAuditListSchema,
  adminAuditQuerySchema,
  adminNotificationListSchema,
  adminNotificationsQuerySchema,
  adminOrgListSchema,
  adminOrgReviewBodySchema,
  adminOrgSchema,
  adminOrgsQuerySchema,
  adminOverviewSchema,
  adminPeopleQuerySchema,
  adminPeopleResponseSchema,
  adminPersonSchema,
  adminSmsUsageQuerySchema,
  adminSmsUsageSchema,
  holidayListSchema,
  holidayParamsSchema,
  holidaySchema,
} from "@rasrochka/contracts";
import { ADMIN_OVERVIEW, OTP } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { Db, DbTx } from "../db/client";
import { withRlsContext } from "../db/rls";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const AUDIT_PAGE = 50;
const JOURNAL_PAGE = 50;
/** Код причины из базы и очереди (no_device, stale, muted…); всё прочее — ответ провайдера. */
const ERROR_CODE = /^[a-z][a-z_]{1,30}$/;
const ORGS_LIMIT = 200;

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
};

const idParams = z.object({ id: z.uuid() });

const iso = (value: Date | string | null) =>
  value === null ? null : new Date(value).toISOString();

export const adminRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
}> = async (app, { authenticate, db }) => {
  app.addHook("onRequest", authenticate);

  const asAdmin = <T>(userId: string, fn: (tx: DbTx) => Promise<T>) =>
    withRlsContext(db, { userId, orgId: null, surface: "admin" }, fn);

  app.get(
    "/admin/overview",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminOverview",
        tags: ["admin"],
        summary: "Обзор: магазины по статусам, плитки по неделям, споры «Это не я», что сломалось",
        security: BEARER,
        response: { 200: adminOverviewSchema, ...errors },
      },
    },
    async (request) => {
      const auth = authOf(request);
      return asAdmin(auth.userId, async (tx) => {
        const { rows } = await tx.execute<{ status: string; n: number; oldest: Date | null }>(
          sql`select status, count(*)::int as n,
                     min(created_at) filter (where status = 'pending') as oldest
                from orgs group by status`,
        );
        const count = (status: string) => rows.find((r) => r.status === status)?.n ?? 0;
        // Плитки, споры и «что сломалось» (цикл 11) — одна функция базы под RLS админки.
        const { rows: statRows } = await tx.execute<{ j: Record<string, unknown> }>(
          sql`select public.admin_overview_stats(${ADMIN_OVERVIEW.weeks}, ${ADMIN_OVERVIEW.brokenDays}, ${OTP.maxAttempts}) as j`,
        );
        const j = (statRows[0]?.j ?? {}) as {
          weeks?: Record<string, unknown>[];
          disputes?: Record<string, unknown>[];
          broken?: Record<string, unknown>;
        };
        const n = (v: unknown) => Number(v ?? 0);
        // Запросы истории (E2.1, D-116): кто упёрся в лимит или спрашивает людей без договора.
        const { rows: alertRows } = await tx.execute<{ j: Record<string, unknown>[] }>(
          sql`select public.admin_history_alerts() as j`,
        );
        return {
          historyAlerts: (alertRows[0]?.j ?? []).map((a) => ({
            orgId: String(a.orgId),
            store: String(a.store),
            requests: n(a.requests),
            noContract: n(a.noContract),
            limited: Boolean(a.limited),
            passportDenied: n(a.passportDenied),
          })),
          weeks: (j.weeks ?? []).map((w) => ({
            from: String(w.from).slice(0, 10),
            to: String(w.to).slice(0, 10),
            newOrgs: n(w.newOrgs),
            activeContracts: n(w.activeContracts),
            receivedKop: n(w.receivedKop),
            due: n(w.due),
            onTime: n(w.onTime),
          })),
          disputes: (j.disputes ?? []).map((d) => ({
            orgId: String(d.orgId),
            store: String(d.store),
            number: String(d.number),
            reason: String(d.reason),
            at: new Date(String(d.at)).toISOString(),
          })),
          broken: {
            adminStepFailed: n(j.broken?.adminStepFailed),
            notificationsFailed: n(j.broken?.notificationsFailed),
            notificationsSent: n(j.broken?.notificationsSent),
            codesLocked: n(j.broken?.codesLocked),
          },
          orgs: {
            pending: count("pending"),
            active: count("active"),
            suspended: count("suspended"),
            blocked: count("blocked"),
            rejected: count("rejected"),
          },
          oldestPendingAt: iso(rows.find((r) => r.status === "pending")?.oldest ?? null),
        };
      });
    },
  );

  app.get(
    "/admin/orgs",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminListOrgs",
        tags: ["admin"],
        summary: "Магазины: заявки на проверку (старые сверху) или все",
        security: BEARER,
        querystring: adminOrgsQuerySchema,
        response: { 200: adminOrgListSchema, ...errors },
      },
    },
    async (request) => {
      const auth = authOf(request);
      const { filter, q } = request.query;
      const status = filter === "all" ? null : filter;
      const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
      return asAdmin(auth.userId, async (tx) => {
        const { rows } = await tx.execute<OrgRow>(sql`
          select o.id, o.name, o.kind, o.status, o.inn, o.address, o.created_at,
                 w.user_id as owner_id, w.phone as owner_phone, w.display_name as owner_name
            from orgs o
            left join lateral (
              select m.user_id, u.phone, u.display_name from org_members m
                join users u on u.id = m.user_id
               where m.org_id = o.id and m.role = 'owner' and m.status = 'active'
               order by m.user_id limit 1) w on true
           where (${status}::text is null or o.status = ${status})
             and (${like}::text is null or o.name ilike ${like} or o.inn like ${like})
           order by case when o.status = 'pending' then o.created_at end asc nulls last,
                    o.created_at desc
           limit ${ORGS_LIMIT}`);
        return { items: rows.map(listItem) };
      });
    },
  );

  app.get(
    "/admin/orgs/:id",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminGetOrg",
        tags: ["admin"],
        summary: "Карточка магазина: данные, владелец, история решений",
        security: BEARER,
        params: idParams,
        response: { 200: adminOrgSchema, ...errors },
      },
    },
    async (request) => {
      const auth = authOf(request);
      return asAdmin(auth.userId, async (tx) => {
        const org = await orgCard(tx, request.params.id);
        // Просмотр карточки (телефон и имя владельца) — в аудит (разбор цикла 8, П-5).
        await tx.execute(sql`
          insert into audit_log (actor_user_id, action, entity, entity_id, ip)
          values (${auth.userId}::uuid, 'admin.org_view', 'org', ${request.params.id}::uuid, ${request.ip}::inet)`);
        return org;
      });
    },
  );

  app.post(
    "/admin/orgs/:id/review",
    {
      config: { action: "orgs.review" },
      schema: {
        operationId: "adminReviewOrg",
        tags: ["admin"],
        summary: "Решение по магазину: подтвердить, отклонить, заблокировать, вернуть",
        security: BEARER,
        params: idParams,
        body: adminOrgReviewBodySchema,
        response: { 200: adminOrgSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request) => {
      const auth = authOf(request);
      const { action, reason } = request.body;
      try {
        return await asAdmin(auth.userId, async (tx) => {
          await tx.execute(
            sql`select public.review_org(${request.params.id}, ${action}, ${reason ?? null},
                                         ${request.ip}::inet, ${auth.sessionId}::uuid)`,
          );
          return orgCard(tx, request.params.id);
        });
      } catch (error) {
        const state = sqlState(error);
        if (state === "P0002") throw new ApiError(404, "org.not_found", t.api.org.notFound);
        if (state === "RS409") {
          throw new ApiError(409, "org.review_conflict", t.api.admin.reviewConflict);
        }
        if (state === "22023") throw new ApiError(400, "request.invalid", t.api.admin.checkReason);
        if (state === "42501") {
          throw new ApiError(403, "admin.review_forbidden", t.api.admin.reviewForbidden);
        }
        throw error;
      }
    },
  );

  // «Люди» (03 1.20, разбор цикла 8, П-2 и П-3): поиск и карточка — функциями
  // базы 0034 (роль платформы и второй шаг входа проверяет база), каждый поиск и
  // просмотр — в аудит.
  const asAdminSession = <T>(request: FastifyRequest, fn: (tx: DbTx) => Promise<T>) => {
    const auth = authOf(request);
    return withRlsContext(
      db,
      { userId: auth.userId, orgId: null, surface: "admin", sessionId: auth.sessionId },
      fn,
    ).catch((error: unknown) => {
      if (error instanceof ApiError) throw error;
      const code = sqlState(error);
      if (code === "42501") throw new ApiError(403, "admin.forbidden", t.api.admin.forbidden);
      if (code === "RS404")
        throw new ApiError(404, "admin.person_not_found", t.admin.people.notFound);
      if (code === "22023") throw new ApiError(400, "request.invalid", t.api.request.invalid);
      throw error;
    });
  };
  const isoDeep = (v: unknown): unknown => {
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toISOString();
    if (Array.isArray(v)) return v.map(isoDeep);
    if (v !== null && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, isoDeep(x)]));
    return v;
  };

  app.get(
    "/admin/people",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminPeopleSearch",
        tags: ["admin"],
        summary: "Найти человека по номеру или ФИО (Ӏ = I = 1 = l); поиск — в аудит",
        security: BEARER,
        querystring: adminPeopleQuerySchema,
        response: { 200: adminPeopleResponseSchema, ...errors },
      },
    },
    async (request) =>
      asAdminSession(request, async (tx) => {
        const { rows } = await tx.execute<{ r: unknown }>(
          sql`select public.admin_people_search(${request.query.q}, ${request.ip}::inet) as r`,
        );
        return rows[0]?.r as never;
      }),
  );

  app.get(
    "/admin/people/:id",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminGetPerson",
        tags: ["admin"],
        summary:
          "Карточка человека: магазины, договоры (чтение), входы, коды подтверждения; просмотр — в аудит",
        security: BEARER,
        params: idParams,
        response: { 200: adminPersonSchema, ...errors },
      },
    },
    async (request) =>
      asAdminSession(request, async (tx) => {
        const { rows } = await tx.execute<{ r: unknown }>(
          sql`select public.admin_person_card(${request.params.id}::uuid, ${request.ip}::inet) as r`,
        );
        return isoDeep(rows[0]?.r) as never;
      }),
  );

  app.get(
    "/admin/audit",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminAudit",
        tags: ["admin"],
        summary: "Журнал аудита (только чтение), новые сверху; фильтр по магазину",
        security: BEARER,
        querystring: adminAuditQuerySchema,
        response: { 200: adminAuditListSchema, ...errors },
      },
    },
    async (request) => {
      const auth = authOf(request);
      const { orgId, before, action } = request.query;
      return asAdmin(auth.userId, async (tx) => {
        const { rows } = await tx.execute<{
          id: string;
          created_at: Date;
          action: string;
          entity: string;
          entity_id: string | null;
          meta: Record<string, unknown>;
          phone: string | null;
          display_name: string | null;
          platform_role: string | null;
          org_id: string | null;
          org_name: string | null;
        }>(sql`
          select a.id, a.created_at, a.action, a.entity, a.entity_id, a.meta,
                 u.phone, u.display_name, u.platform_role,
                 o.id as org_id, o.name as org_name
            from audit_log a
            left join users u on u.id = a.actor_user_id
            left join orgs o on o.id = coalesce(a.actor_org_id,
                                                case when a.entity = 'org' then a.entity_id end)
           where (${orgId ?? null}::uuid is null
                  or a.actor_org_id = ${orgId ?? null}::uuid
                  or (a.entity = 'org' and a.entity_id = ${orgId ?? null}::uuid))
             and (${before ?? null}::bigint is null or a.id < ${before ?? null}::bigint)
             and (${action ?? null}::text is null or pg_catalog.starts_with(a.action, ${action ?? null}::text))
           order by a.id desc
           limit ${AUDIT_PAGE + 1}`);
        const page = rows.slice(0, AUDIT_PAGE);
        return {
          items: page.map((r) => ({
            id: Number(r.id),
            at: new Date(r.created_at).toISOString(),
            action: r.action,
            entity: r.entity,
            entityId: r.entity_id,
            actor: { phone: r.phone, displayName: r.display_name, platformRole: r.platform_role },
            org: r.org_id && r.org_name ? { id: r.org_id, name: r.org_name } : null,
            meta: r.meta ?? {},
          })),
          nextBefore: rows.length > AUDIT_PAGE ? Number(page.at(-1)?.id) : null,
        };
      });
    },
  );

  // ---------------------------------------------------------------- журнал отправок (E1.7, D-134)
  // Только метаданные: код, канал, итог, магазин и время. Текста, телефона и
  // получателя нет (06 §5); ответ провайдера — словом «provider».
  app.get(
    "/admin/notifications",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminNotifications",
        tags: ["admin"],
        summary: "Журнал push и SMS — без текстов и номеров; фильтры: канал, итог, магазин",
        security: BEARER,
        querystring: adminNotificationsQuerySchema,
        response: { 200: adminNotificationListSchema, ...errors },
      },
    },
    async (request) => {
      const { channel, status, orgId, before } = request.query;
      const [beforeAt, beforeId] = before ? before.split("|") : [null, null];
      return asAdmin(authOf(request).userId, async (tx) => {
        const { rows } = await tx.execute<{
          id: string;
          created_at: string;
          scheduled_for: string;
          sent_at: string | null;
          code: string;
          channel: string;
          status: "queued" | "sent" | "delivered" | "read" | "failed" | "cancelled";
          error: string | null;
          attempts: number;
          org_id: string | null;
          org_name: string | null;
          cursor: string;
        }>(sql`
          select n.id, n.created_at, n.scheduled_for,
                 to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor, n.sent_at, n.code, n.channel, n.status,
                 n.error, n.attempts, o.id as org_id, o.name as org_name
            from public.notifications n
            left join public.orgs o on o.id = n.org_id
           where (${channel ?? null}::text is null or n.channel = ${channel ?? null}::text)
             and (${status ?? null}::text is null or n.status = ${status ?? null}::text)
             and (${orgId ?? null}::uuid is null or n.org_id = ${orgId ?? null}::uuid)
             and (${beforeAt ?? null}::timestamptz is null
                  or (n.created_at, n.id) < (${beforeAt ?? null}::timestamptz, ${beforeId ?? null}::uuid))
           order by n.created_at desc, n.id desc
           limit ${JOURNAL_PAGE + 1}`);
        const page = rows.slice(0, JOURNAL_PAGE);
        const last = page.at(-1);
        return {
          items: page.map((r) => ({
            id: r.id,
            at: new Date(r.created_at).toISOString(),
            scheduledFor: new Date(r.scheduled_for).toISOString(),
            sentAt: iso(r.sent_at),
            code: r.code,
            channel: r.channel,
            status: r.status,
            error: r.error === null ? null : ERROR_CODE.test(r.error) ? r.error : "provider",
            attempts: Number(r.attempts),
            org: r.org_id && r.org_name ? { id: r.org_id, name: r.org_name } : null,
          })),
          nextBefore: rows.length > JOURNAL_PAGE && last ? `${last.cursor}|${last.id}` : null,
        };
      });
    },
  );

  // SMS по магазинам за месяц (06 §5, §6): сколько ушло и сколько не дошло.
  app.get(
    "/admin/notifications/sms-usage",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminSmsUsage",
        tags: ["admin"],
        summary: "SMS по магазинам за месяц: отправлено и не ушло",
        security: BEARER,
        querystring: adminSmsUsageQuerySchema,
        response: { 200: adminSmsUsageSchema, ...errors },
      },
    },
    async (request) =>
      asAdmin(authOf(request).userId, async (tx) => {
        const { rows: m } = await tx.execute<{ month: string }>(
          sql`select coalesce(${request.query.month ?? null}::text,
                              to_char(now() at time zone public.app_business_tz(), 'YYYY-MM')) as month`,
        );
        const month = m[0]?.month ?? "";
        const { rows } = await tx.execute<{
          org_id: string;
          org_name: string;
          sent: number;
          failed: number;
        }>(sql`
          select o.id as org_id, o.name as org_name,
                 count(*) filter (where n.status in ('sent', 'delivered', 'read'))::int as sent,
                 count(*) filter (where n.status = 'failed')::int as failed
            from public.notifications n
            join public.orgs o on o.id = n.org_id
           where n.channel = 'sms'
             -- Месяц — по отправке (как счётчик в кабинете); не ушедшие — по созданию.
             and coalesce(n.sent_at, n.created_at)
                   >= (to_date(${month}, 'YYYY-MM')::timestamp at time zone public.app_business_tz())
             and coalesce(n.sent_at, n.created_at)
                   < ((to_date(${month}, 'YYYY-MM') + interval '1 month')::timestamp
                      at time zone public.app_business_tz())
           group by o.id, o.name
          having count(*) filter (where n.status in ('sent', 'delivered', 'read', 'failed')) > 0
           order by sent desc, o.name`);
        const items = rows.map((r) => ({
          org: { id: r.org_id, name: r.org_name },
          sent: Number(r.sent),
          failed: Number(r.failed),
        }));
        return { month, total: items.reduce((s, i) => s + i.sent, 0), items };
      }),
  );

  // ---------------------------------------------------------------- праздники (06 §4.3)
  // Дни без напоминаний о просрочке и push поручителю: план читает holidays.
  const holidays = async (tx: DbTx) => {
    const { rows } = await tx.execute<{ day: string; name: string }>(
      sql`select h.day::text as day, h.name from public.holidays h
           where h.day >= make_date(extract(year from now())::int - 1, 1, 1)
           order by h.day`,
    );
    return { items: rows };
  };

  app.get(
    "/admin/holidays",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminHolidays",
        tags: ["admin"],
        summary: "Праздники: дни без напоминаний о просрочке (с прошлого года)",
        security: BEARER,
        response: { 200: holidayListSchema, ...errors },
      },
    },
    async (request) => asAdmin(authOf(request).userId, holidays),
  );

  app.post(
    "/admin/holidays",
    {
      config: { action: "holidays.manage" },
      schema: {
        operationId: "adminAddHoliday",
        tags: ["admin"],
        summary: "Добавить праздник или переименовать день; в аудит",
        security: BEARER,
        body: holidaySchema,
        response: { 200: holidayListSchema, ...errors },
      },
    },
    async (request) => {
      const { day, name } = request.body;
      return asAdminSession(request, async (tx) => {
        await tx.execute(
          sql`insert into public.holidays (day, name) values (${day}::date, ${name})
              on conflict (day) do update set name = excluded.name`,
        );
        await tx.execute(
          sql`insert into public.audit_log (actor_user_id, action, entity, ip, meta)
              values (${authOf(request).userId}::uuid, 'admin.holiday_add', 'holiday', ${request.ip}::inet,
                      pg_catalog.jsonb_build_object('day', ${day}::text, 'name', ${name}::text))`,
        );
        return holidays(tx);
      });
    },
  );

  app.delete(
    "/admin/holidays/:day",
    {
      config: { action: "holidays.manage" },
      schema: {
        operationId: "adminRemoveHoliday",
        tags: ["admin"],
        summary: "Убрать праздник; в аудит",
        security: BEARER,
        params: holidayParamsSchema,
        response: { 200: holidayListSchema, ...errors },
      },
    },
    async (request) => {
      const { day } = request.params;
      return asAdminSession(request, async (tx) => {
        const { rows } = await tx.execute<{ name: string }>(
          sql`delete from public.holidays where day = ${day}::date returning name`,
        );
        if (rows.length === 0) {
          throw new ApiError(404, "admin.holiday_not_found", t.admin.holidays.notFound);
        }
        await tx.execute(
          sql`insert into public.audit_log (actor_user_id, action, entity, ip, meta)
              values (${authOf(request).userId}::uuid, 'admin.holiday_remove', 'holiday', ${request.ip}::inet,
                      pg_catalog.jsonb_build_object('day', ${day}::text, 'name', ${rows[0]?.name ?? ""}::text))`,
        );
        return holidays(tx);
      });
    },
  );
};

type OrgRow = {
  id: string;
  name: string;
  kind: "store" | "installment_company";
  status: "pending" | "active" | "suspended" | "blocked" | "rejected";
  inn: string | null;
  address: string | null;
  created_at: Date;
  owner_id: string | null;
  owner_phone: string | null;
  owner_name: string | null;
};

function listItem(r: OrgRow) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    status: r.status,
    inn: r.inn,
    address: r.address,
    createdAt: new Date(r.created_at).toISOString(),
    owner:
      r.owner_id && r.owner_phone
        ? { userId: r.owner_id, phone: r.owner_phone, displayName: r.owner_name }
        : null,
  };
}

async function orgCard(tx: DbTx, id: string) {
  const { rows } = await tx.execute<
    OrgRow & {
      phone: string | null;
      review_note: string | null;
      reviewed_at: Date | null;
      verified_at: Date | null;
      is_listed: boolean;
      showcase_trusted: boolean;
      staff: number;
      products: number;
      tariffs: number;
    }
  >(sql`
    select o.id, o.name, o.kind, o.status, o.inn, o.address, o.created_at, o.phone,
           o.review_note, o.reviewed_at, o.verified_at, o.is_listed, o.showcase_trusted,
           w.user_id as owner_id, w.phone as owner_phone, w.display_name as owner_name,
           (select count(*)::int from org_members m where m.org_id = o.id and m.status = 'active') as staff,
           (select count(*)::int from products p where p.org_id = o.id and p.archived_at is null) as products,
           (select count(*)::int from tariffs t where t.org_id = o.id) as tariffs
      from orgs o
      left join lateral (
        select m.user_id, u.phone, u.display_name from org_members m
          join users u on u.id = m.user_id
         where m.org_id = o.id and m.role = 'owner' and m.status = 'active'
         order by m.user_id limit 1) w on true
     where o.id = ${id}`);
  const row = rows[0];
  if (row === undefined) throw new ApiError(404, "org.not_found", t.api.org.notFound);
  const history = await tx.execute<{
    created_at: Date;
    action: string;
    phone: string | null;
    name: string | null;
    meta: Record<string, unknown>;
  }>(sql`
    select a.created_at, a.action, u.phone, u.display_name as name, a.meta from audit_log a
      left join users u on u.id = a.actor_user_id
     where a.entity = 'org' and a.entity_id = ${id}
       -- Просмотры админки — в «Аудите», а не в истории решений по магазину.
       and a.action <> 'admin.org_view'
     order by a.id desc limit 50`);
  // Тот же ИНН у заблокированного или отклонённого магазина — повод для
  // проверки: блокировку можно пытаться обойти новой заявкой (ревью E1.1б).
  const matches = row.inn
    ? (
        await tx.execute<{ id: string; name: string; status: OrgRow["status"] }>(sql`
          select id, name, status from orgs
           where inn = ${row.inn} and id <> ${id} and status in ('blocked', 'rejected')
           order by created_at desc limit 10`)
      ).rows
    : [];
  // Сотрудники и приглашения (разбор цикла 8, П-1): звонок «сотрудник не видит
  // договоры» — какая у него роль, активен ли, когда входил, ждёт ли приглашение.
  const members = await tx.execute<{
    phone: string;
    name: string | null;
    role: string;
    status: string;
    last_login_at: Date | null;
  }>(sql`
    select u.phone, u.display_name as name, m.role, m.status, u.last_login_at
      from org_members m join users u on u.id = m.user_id
     where m.org_id = ${id}
     order by m.status, m.role, u.display_name`);
  const invites = await tx.execute<{ phone: string; role: string; created_at: Date }>(sql`
    select i.phone, i.role, i.created_at from org_invites i
     where i.org_id = ${id} and i.status = 'pending' order by i.created_at desc`);
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    ...listItem(row),
    staff: members.rows.map((m) => ({
      phone: m.phone,
      name: m.name,
      role: m.role,
      status: m.status,
      lastLoginAt: iso(m.last_login_at),
    })),
    invites: invites.rows.map((i) => ({
      phone: i.phone,
      role: i.role,
      at: iso(i.created_at) as string,
    })),
    phone: row.phone,
    reviewNote: row.review_note,
    reviewedAt: iso(row.reviewed_at),
    verifiedAt: iso(row.verified_at),
    counts: { staff: row.staff, products: row.products, tariffs: row.tariffs },
    showcase: { listed: row.is_listed, trusted: row.showcase_trusted },
    innMatches: matches,
    history: history.rows.map((h) => ({
      at: new Date(h.created_at).toISOString(),
      action: h.action,
      actorPhone: h.phone,
      actorName: h.name,
      from: text(h.meta?.from),
      to: text(h.meta?.to),
      reason: text(h.meta?.reason),
    })),
  };
}
