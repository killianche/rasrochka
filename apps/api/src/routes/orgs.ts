// Магазин (docs/12-api.md §3.1): POST /v1/orgs — регистрация (03 US-02, D-051).
// Магазин создаёт функция базы register_org: у orgs нет политики INSERT, и
// прямой insert под ролью API так и остаётся запрещён.

import {
  orgCityBodySchema,
  orgContactsSchema,
  orgRegisterBodySchema,
  orgRegisterResponseSchema,
  orgWhatsappBodySchema,
} from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { normalizePhone } from "../auth/phone";
import { whatsappOf } from "../clients/whatsapp";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

/** SQLSTATE из register_org: уже 3 заявки на проверке. */
const TOO_MANY_PENDING = "RS409";
/** SQLSTATE из register_org: заявка владельца заблокированного магазина или с его ИНН (REGISTRATION). */
const BLOCKED_OWNER = "RS403";
const BLOCKED_INN = "RS406";
/** SQLSTATE из register_org: неверное поле (invalid_parameter_value). */
const INVALID_FIELD = "22023";

/** Контакты своего магазина (RLS orgs_member_read: только свой) и справочник городов. */
async function contacts(tx: DbTx) {
  const { rows } = await tx.execute<{
    phone: string | null;
    whatsapp: string | null;
    city_id: number | null;
  }>(sql`select o.phone, o.whatsapp, o.city_id from public.orgs o where o.id = public.app_org()`);
  const row = rows[0];
  if (row === undefined) throw new ApiError(404, "org.not_found", t.api.org.notFound);
  const cities = await tx.execute<{ id: number; name: string }>(
    sql`select c.id, c.name from public.cities c where c.is_active or c.id = ${row.city_id}::smallint
         order by c.name, c.id`,
  );
  return {
    phone: row.phone,
    whatsapp: row.whatsapp,
    cityId: row.city_id,
    cities: cities.rows.map((c) => ({ id: c.id, name: c.name })),
  };
}

export const orgRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  app.addHook("onRequest", authenticate);

  app.post(
    "/orgs",
    {
      schema: {
        operationId: "registerOrg",
        tags: ["orgs"],
        summary: "Регистрация магазина: статус «на проверке», вы — владелец",
        security: BEARER,
        body: orgRegisterBodySchema,
        response: {
          201: orgRegisterResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const auth = authOf(request);
      if (auth.surface !== "business") {
        throw new ApiError(403, "auth.wrong_surface", t.api.org.registerInBusiness);
      }
      const body = request.body;
      let phone: string | null = null;
      if (body.phone !== undefined) {
        phone = normalizePhone(body.phone);
        if (phone === null) {
          throw new ApiError(400, "org.phone_invalid", t.api.org.phoneInvalid, [
            { field: "body.phone", message: t.api.auth.phoneFieldHint },
          ]);
        }
      }

      let orgId: string;
      try {
        orgId = await request.withRls(async (tx) => {
          const { rows } = await tx.execute<{ id: string }>(
            sql`select public.register_org(${body.kind}, ${body.name}, ${body.inn ?? null},
                                           ${body.address ?? null}, ${phone}, ${request.ip}::inet) as id`,
          );
          const id = rows[0]?.id;
          if (id === undefined) throw new Error("register_org не вернула id");
          // Имя владельца — только если его ещё нет (чужое имя не перезаписываем).
          if (body.ownerName !== undefined) {
            await tx.execute(sql`update public.users set display_name = ${body.ownerName}
                                  where id = ${auth.userId}::uuid and display_name is null`);
          }
          return id;
        });
      } catch (error) {
        const state = sqlState(error);
        // Те же правила полей проверяет zod; 22023 из базы значит, что они
        // разошлись, — всё равно отказ в данных, а не ошибка сервера.
        if (state === INVALID_FIELD) {
          throw new ApiError(400, "request.invalid", t.api.request.invalid);
        }
        if (state === TOO_MANY_PENDING) {
          throw new ApiError(409, "org.too_many_pending", t.api.org.tooManyPending());
        }
        if (state === BLOCKED_OWNER) {
          throw new ApiError(403, "org.apply_blocked_owner", t.api.org.blockedOwner);
        }
        if (state === BLOCKED_INN) {
          throw new ApiError(403, "org.apply_blocked_inn", t.api.org.blockedInn);
        }
        throw error;
      }

      reply.code(201);
      return { org: { id: orgId, name: body.name, kind: body.kind, status: "pending" as const } };
    },
  );

  // WhatsApp магазина (D-101): покупатель видит кнопку рядом со «Позвонить».
  app.get(
    "/org/contacts",
    {
      config: { action: "org.contacts" },
      schema: {
        operationId: "getOrgContacts",
        tags: ["orgs"],
        summary: "Телефон и WhatsApp магазина, которые видят покупатели (владелец)",
        security: BEARER,
        response: { 200: orgContactsSchema, 401: errorResponseSchema, 403: errorResponseSchema },
      },
    },
    async (request) => request.withRls(contacts),
  );

  app.put(
    "/org/contacts/whatsapp",
    {
      config: { action: "org.contacts" },
      schema: {
        operationId: "setOrgWhatsapp",
        tags: ["orgs"],
        summary: "WhatsApp магазина для покупателей; пусто — убрать",
        security: BEARER,
        body: orgWhatsappBodySchema,
        response: {
          200: orgContactsSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const whatsapp = whatsappOf(request.body.whatsapp);
      return request.withRls(async (tx) => {
        // Политика orgs_business_update: только свой магазин; право — config.action.
        await tx.execute(
          sql`update public.orgs set whatsapp = ${whatsapp} where id = public.app_org()`,
        );
        return contacts(tx);
      });
    },
  );

  // Город магазина (D-125): фильтр «Город» на витрине покупателя.
  app.put(
    "/org/contacts/city",
    {
      config: { action: "org.contacts" },
      schema: {
        operationId: "setOrgCity",
        tags: ["orgs"],
        summary: "Город магазина для фильтра витрины; null — не выбран",
        security: BEARER,
        body: orgCityBodySchema,
        response: {
          200: orgContactsSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const { cityId } = request.body;
      return request.withRls(async (tx) => {
        if (cityId !== null) {
          const { rows } = await tx.execute<{ ok: boolean }>(
            sql`select exists (select 1 from public.cities c
                                where c.id = ${cityId}::smallint and c.is_active) as ok`,
          );
          if (rows[0]?.ok !== true) {
            throw new ApiError(400, "request.invalid", t.api.request.invalid, [
              { field: "body.cityId", message: t.api.org.cityUnknown },
            ]);
          }
        }
        await tx.execute(
          sql`update public.orgs set city_id = ${cityId}::smallint where id = public.app_org()`,
        );
        return contacts(tx);
      });
    },
  );
};
