// Контекст запроса для RLS. Вход (E0.5) после проверки токена кладёт в
// request.rlsContext пользователя, магазин и поверхность (хук onRequest);
// маршруты ходят в таблицы с RLS только через request.withRls — транзакция с
// set_config(…, true). Нет контекста — 401, а не запрос к базе без контекста.

import { t } from "@rasrochka/texts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Db, DbTx } from "../db/client";
import { type RlsContext, withRlsContext } from "../db/rls";
import { ApiError } from "./errors";

declare module "fastify" {
  interface FastifyRequest {
    /** null — запрос без входа. */
    rlsContext: RlsContext | null;
    withRls<T>(fn: (tx: DbTx) => Promise<T>): Promise<T>;
  }
}

export function registerRequestContext(app: FastifyInstance, db: Db): void {
  async function withRls<T>(this: FastifyRequest, fn: (tx: DbTx) => Promise<T>): Promise<T> {
    if (this.rlsContext === null) throw new ApiError(401, "auth.required", t.api.auth.required);
    return withRlsContext(db, this.rlsContext, fn);
  }
  app.decorateRequest("rlsContext", null);
  app.decorateRequest("withRls", withRls);
}
