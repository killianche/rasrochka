// Магазин (docs/12-api.md §3.1): POST /v1/orgs — регистрация (03 US-02, D-051).
// Магазин создаёт функция базы register_org: у orgs нет политики INSERT, и
// прямой insert под ролью API так и остаётся запрещён.

import { orgRegisterBodySchema, orgRegisterResponseSchema } from "@rasrochka/contracts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { normalizePhone } from "../auth/phone";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

/** SQLSTATE из register_org: уже 3 заявки на проверке. */
const TOO_MANY_PENDING = "RS409";
/** SQLSTATE из register_org: неверное поле (invalid_parameter_value). */
const INVALID_FIELD = "22023";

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
        throw new ApiError(403, "auth.wrong_surface", "Магазин регистрируют в бизнес-кабинете");
      }
      const body = request.body;
      let phone: string | null = null;
      if (body.phone !== undefined) {
        phone = normalizePhone(body.phone);
        if (phone === null) {
          throw new ApiError(
            400,
            "org.phone_invalid",
            "Укажите мобильный номер: +7 9XX XXX-XX-XX",
            [{ field: "body.phone", message: "нужен мобильный номер РФ" }],
          );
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
          return id;
        });
      } catch (error) {
        const state = sqlState(error);
        // Те же правила полей проверяет zod; 22023 из базы значит, что они
        // разошлись, — всё равно отказ в данных, а не ошибка сервера.
        if (state === INVALID_FIELD) {
          throw new ApiError(400, "request.invalid", "Неверные данные запроса");
        }
        if (state === TOO_MANY_PENDING) {
          throw new ApiError(
            409,
            "org.too_many_pending",
            "У вас уже 3 заявки на проверке. Дождитесь проверки или напишите в поддержку",
          );
        }
        throw error;
      }

      reply.code(201);
      return { org: { id: orgId, name: body.name, kind: body.kind, status: "pending" as const } };
    },
  );
};

/** SQLSTATE ошибки PostgreSQL сквозь обёртки Drizzle (DrizzleQueryError.cause). */
function sqlState(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = current.cause;
  }
  return undefined;
}
