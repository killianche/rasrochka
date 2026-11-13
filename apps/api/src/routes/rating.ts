// Рейтинг на платформе (E2.2, D-117; 05 §4, docs/12): считает и хранит база
// (0062), здесь — перевод причин из кодов в текст (packages/core,
// t.core.rating). Магазину рейтинг отдельно не отдаётся — только уровень в
// сводке истории (routes/history.ts).
//
//   GET /v1/me/trust   «Мой рейтинг»: уровень, баллы, причины, «Как менялся»

import { myTrustSchema } from "@rasrochka/contracts";
import { type RatingReason, ratingReasonText } from "@rasrochka/core";
import type { RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { sqlState } from "../db/sql-state";
import { requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

type Json = Record<string, unknown>;

const score = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const ratingRoutes: FastifyPluginAsyncZod<{ authenticate: onRequestHookHandler }> = async (
  app,
  { authenticate },
) => {
  const me = app.withTypeProvider<ZodTypeProvider>();
  me.addHook("onRequest", authenticate);
  me.addHook("onRequest", requireClient);
  me.addHook("onRequest", requireIdentity);

  me.get(
    "/me/trust",
    {
      schema: {
        operationId: "getMyTrust",
        tags: ["client"],
        summary: "Покупатель: мой рейтинг на платформе — уровень, баллы, причины и как менялся",
        security: BEARER,
        response: { 200: myTrustSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(sql`select public.client_trust() as r`);
          const r = rows[0]?.r ?? {};
          return {
            tier: String(r.tier) as RatingTierId,
            score: score(r.score),
            reasons: ((r.reasons as RatingReason[] | undefined) ?? []).map(ratingReasonText),
            formulaVersion: Number(r.formulaVersion),
            computedAt: new Date(String(r.computedAt)).toISOString(),
            history: ((r.history as Json[] | undefined) ?? []).map((h) => ({
              at: new Date(String(h.at)).toISOString(),
              tier: String(h.tier) as RatingTierId,
              score: score(h.score),
            })),
          };
        })
        .catch((error: unknown) => {
          if (sqlState(error) === "42501") {
            throw new ApiError(403, "trust.not_allowed", t.api.clients.notAllowed);
          }
          throw error;
        }),
  );
};
