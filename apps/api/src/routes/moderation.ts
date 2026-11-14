// Проверка витрины площадкой (E3.3, D-061, D-129): очередь товаров и
// логотипов, решения «показать» / «отклонить с причиной». Смотрят все роли
// платформы (admin.view), решают — showcase.moderate; роль, второй шаг входа
// и «не по своему магазину» ещё раз проверяет база (admin_*_moderate, 0071),
// каждое решение — в audit_log.

import {
  type AdminModerationQueue,
  adminModerationLogoBodySchema,
  adminModerationProductBodySchema,
  adminModerationQueueSchema,
  adminModerationResultSchema,
  adminOrgShowcaseBodySchema,
} from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyRequest, onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { Db, DbTx } from "../db/client";
import { withRlsContext } from "../db/rls";
import { sqlState } from "../db/sql-state";
import type { SignedFileUrls } from "../files/signed-url";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
};

const idParams = z.object({ id: z.uuid() });

interface DbQueue {
  productsTotal: number | string;
  products: (Omit<
    AdminModerationQueue["products"][number],
    "photos" | "priceKop" | "attributes"
  > & {
    priceKop: number | string;
    attributes: unknown;
    photos: { fileId: string; thumbFileId: string }[];
  })[];
  logos: { orgId: string; name: string; fileId: string; currentFileId: string | null }[];
}

/** Характеристики — только строки «название — значение». */
function attributesOf(value: unknown): { name: string; value: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((a) =>
    a !== null &&
    typeof a === "object" &&
    typeof (a as { name?: unknown }).name === "string" &&
    typeof (a as { value?: unknown }).value === "string"
      ? [{ name: (a as { name: string }).name, value: (a as { value: string }).value }]
      : [],
  );
}

export const moderationRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
  urls: SignedFileUrls;
}> = async (app, { authenticate, db, urls }) => {
  app.addHook("onRequest", authenticate);

  const asAdmin = <T>(request: FastifyRequest, fn: (tx: DbTx) => Promise<T>) => {
    const auth = authOf(request);
    return withRlsContext(
      db,
      { userId: auth.userId, orgId: null, surface: "admin", sessionId: auth.sessionId },
      fn,
    ).catch((error: unknown) => {
      if (error instanceof ApiError) throw error;
      const code = sqlState(error);
      if (code === "P0002") {
        throw new ApiError(404, "moderation.not_found", t.api.moderation.notFound);
      }
      if (code === "RS409") {
        throw new ApiError(409, "moderation.conflict", t.api.moderation.conflict);
      }
      if (code === "22023") throw new ApiError(400, "request.invalid", t.api.admin.checkReason);
      if (code === "42501") {
        throw new ApiError(403, "admin.review_forbidden", t.api.admin.reviewForbidden);
      }
      throw error;
    });
  };

  app.get(
    "/admin/moderation",
    {
      config: { action: "admin.view" },
      schema: {
        operationId: "adminModerationQueue",
        tags: ["admin"],
        summary: "Очередь проверки витрины: товары (сначала скрытые от покупателей) и логотипы",
        security: BEARER,
        response: { 200: adminModerationQueueSchema, ...errors },
      },
    },
    async (request): Promise<AdminModerationQueue> => {
      const q = await asAdmin(request, async (tx) => {
        const { rows } = await tx.execute<{ r: DbQueue }>(
          sql`select public.admin_moderation_queue() as r`,
        );
        return rows[0]?.r as DbQueue;
      });
      return {
        productsTotal: Number(q.productsTotal),
        products: q.products.map((p) => ({
          ...p,
          priceKop: Number(p.priceKop),
          attributes: attributesOf(p.attributes),
          updatedAt: new Date(p.updatedAt).toISOString(),
          photos: p.photos.map((f) => ({
            url: urls.url(f.fileId),
            thumbUrl: urls.url(f.thumbFileId),
          })),
        })),
        logos: q.logos.map((l) => ({
          orgId: l.orgId,
          name: l.name,
          fileId: l.fileId,
          url: urls.url(l.fileId),
          currentUrl: l.currentFileId ? urls.url(l.currentFileId) : null,
        })),
      };
    },
  );

  app.post(
    "/admin/moderation/products/:id",
    {
      config: { action: "showcase.moderate" },
      schema: {
        operationId: "adminModerateProduct",
        tags: ["admin"],
        summary: "Решение по товару: показать покупателям или отклонить с причиной",
        security: BEARER,
        params: idParams,
        body: adminModerationProductBodySchema,
        response: { 200: adminModerationResultSchema, ...errors },
      },
    },
    async (request) => {
      const { decision, reason, seenAt } = request.body;
      const status = await asAdmin(request, async (tx) => {
        const { rows } = await tx.execute<{ s: "listed" | "rejected" }>(
          sql`select public.admin_product_moderate(${request.params.id}::uuid, ${decision},
                ${reason ?? null}, ${request.ip}::inet, ${authOf(request).sessionId}::uuid,
                ${seenAt}::timestamptz) as s`,
        );
        return rows[0]?.s as "listed" | "rejected";
      });
      return { status };
    },
  );

  app.post(
    "/admin/moderation/logos/:id",
    {
      config: { action: "showcase.moderate" },
      schema: {
        operationId: "adminModerateLogo",
        tags: ["admin"],
        summary: "Решение по логотипу магазина (id магазина): показать или отклонить с причиной",
        security: BEARER,
        params: idParams,
        body: adminModerationLogoBodySchema,
        response: { 200: adminModerationResultSchema, ...errors },
      },
    },
    async (request) => {
      const { decision, reason, fileId } = request.body;
      await asAdmin(request, (tx) =>
        tx.execute(
          sql`select public.admin_logo_moderate(${request.params.id}::uuid, ${decision},
                ${reason ?? null}, ${request.ip}::inet, ${authOf(request).sessionId}::uuid,
                ${fileId}::uuid)`,
        ),
      );
      return { status: decision === "approve" ? ("approved" as const) : ("rejected" as const) };
    },
  );

  // Флаг витрины магазина (E3.11, D-130): товары магазина на витрине или нет.
  app.post(
    "/admin/orgs/:id/showcase",
    {
      config: { action: "showcase.moderate" },
      schema: {
        operationId: "adminSetOrgShowcase",
        tags: ["admin"],
        summary: "Включить или выключить товары магазина на витрине покупателей",
        security: BEARER,
        params: idParams,
        body: adminOrgShowcaseBodySchema,
        response: { 200: adminOrgShowcaseBodySchema, ...errors },
      },
    },
    async (request) => {
      const listed = await asAdmin(request, async (tx) => {
        const { rows } = await tx.execute<{ l: boolean }>(
          sql`select public.admin_org_showcase(${request.params.id}::uuid, ${request.body.listed},
                ${request.ip}::inet, ${authOf(request).sessionId}::uuid) as l`,
        );
        return rows[0]?.l === true;
      });
      return { listed };
    },
  );
};
