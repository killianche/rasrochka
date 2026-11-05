// Правила сервиса и политика обработки данных (цикл 9, Л-4): что человек уже
// принял и «Принимаю» при первом входе (и при новой версии текста). Текст и
// версия — t.legal (packages/texts/src/ru/legal.ts); принять можно только
// текущую версию. Запись — функцией базы me_legal_accept (0037).
import { legalAcceptBodySchema, legalStateSchema } from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = { 400: errorResponseSchema, 401: errorResponseSchema, 409: errorResponseSchema };
const current = () => ({ terms: t.legal.terms.version, privacy: t.legal.privacy.version });

export const legalRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);

    me.get(
      "/me/legal",
      {
        schema: {
          operationId: "getMyLegal",
          tags: ["me"],
          summary: "Правила и политика: текущие версии, что принято, нужно ли принять",
          security: BEARER,
          response: { 200: legalStateSchema, ...errors },
        },
      },
      async (request) =>
        request.withRls(async (tx) => {
          const { rows } = await tx.execute<{
            r: { terms: string | null; privacy: string | null };
          }>(sql`select public.me_legal_state() as r`);
          const accepted = rows[0]?.r ?? { terms: null, privacy: null };
          const now = current();
          return {
            current: now,
            accepted,
            needed: accepted.terms !== now.terms || accepted.privacy !== now.privacy,
          };
        }),
    );

    me.post(
      "/me/legal",
      {
        schema: {
          operationId: "acceptMyLegal",
          tags: ["me"],
          summary: "«Принимаю»: правила и политика текущих версий; старая версия — 409",
          security: BEARER,
          body: legalAcceptBodySchema,
          response: { 200: legalStateSchema, ...errors },
        },
      },
      async (request) => {
        const now = current();
        if (request.body.terms !== now.terms || request.body.privacy !== now.privacy) {
          throw new ApiError(409, "legal.version_changed", t.api.legal.versionChanged);
        }
        await request.withRls((tx) =>
          tx.execute(
            sql`select public.me_legal_accept(${now.terms}, ${now.privacy}, ${request.ip}::inet)`,
          ),
        );
        return { current: now, accepted: now, needed: false };
      },
    );
  });
};
