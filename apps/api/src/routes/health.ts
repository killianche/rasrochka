// GET /v1/health — жив ли API и отвечает ли база. Для проверки после деплоя и
// Uptime Kuma: 200 — всё хорошо, 503 — API жив, а база нет.
import { healthDegradedSchema, healthOkSchema } from "@rasrochka/contracts";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type pg from "pg";

export const healthRoutes: FastifyPluginAsyncZod<{ pool: pg.Pool }> = async (app, { pool }) => {
  app.get(
    "/health",
    {
      schema: {
        operationId: "getHealth",
        tags: ["system"],
        summary: "Состояние API и базы",
        response: { 200: healthOkSchema, 503: healthDegradedSchema },
      },
    },
    async (request, reply) => {
      try {
        await pool.query("select 1");
        return { status: "ok", db: "ok" } as const;
      } catch (error) {
        request.log.warn({ err: error }, "база недоступна");
        return reply.code(503).send({ status: "degraded", db: "down" });
      }
    },
  );
};
