// Люди платформы (Б-3, D-072): POST /v1/org/persons/lookup — есть ли человек
// с этим телефоном. Только функция базы find_person_by_phone: лимиты в день на
// магазин и на человека, запись в журнал аудита; наружу — «Имя Ф.» и «уже ваш
// клиент», id — только своего клиента.

import { personLookupBodySchema, personLookupResponseSchema } from "@rasrochka/contracts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { normalizePhone } from "../auth/phone";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffWithRole } from "../http/staff";
import { BEARER } from "./auth";

interface LookupRow {
  person_id: string | null;
  is_found: boolean;
  display_name: string | null;
  is_client: boolean;
  left_today: number;
  limited: boolean;
}

export const personRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  app.addHook("onRequest", authenticate);

  app.post(
    "/org/persons/lookup",
    {
      schema: {
        operationId: "lookupPerson",
        tags: ["persons"],
        summary: "Есть ли человек с этим телефоном (лимит в день, запись в аудит)",
        security: BEARER,
        body: personLookupBodySchema,
        response: {
          200: personLookupResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const auth = authOf(request);
      staffWithRole(
        auth,
        ["owner", "manager"],
        "org.client_editor_only",
        "Искать и добавлять клиентов могут владелец и продавец",
      );
      const phone = normalizePhone(request.body.phone);
      if (phone === null) {
        throw new ApiError(
          400,
          "person.phone_invalid",
          "Нужен мобильный номер вида +7 9XX XXX-XX-XX",
          [{ field: "body.phone", message: "нужен мобильный номер РФ" }],
        );
      }
      let row: LookupRow | undefined;
      try {
        row = await request.withRls(async (tx) => {
          const result = await tx.execute<LookupRow & Record<string, unknown>>(
            sql`select * from public.find_person_by_phone(${phone}, ${request.ip}::inet)`,
          );
          return result.rows[0];
        });
      } catch (error) {
        if (sqlState(error) === "42501") {
          throw new ApiError(403, "org.read_only", "Магазин сейчас не может заводить клиентов");
        }
        throw error;
      }
      if (row === undefined) throw new Error("find_person_by_phone не вернула строку");
      // Отказ по лимиту записан в журнал той же транзакцией — поэтому это
      // строка с limited, а не ошибка базы (ошибка откатила бы запись).
      if (row.limited) {
        throw new ApiError(
          429,
          "person.lookup_limit",
          "Лимит поиска людей на сегодня исчерпан. Он обновится в полночь по Москве",
        );
      }
      return {
        found: row.is_found,
        person:
          row.is_found && row.display_name !== null
            ? { id: row.person_id, displayName: row.display_name, isClient: row.is_client }
            : null,
        leftToday: row.left_today,
      };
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
