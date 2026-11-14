// QR клиента (E2.8, D-123; 08 §1.2 «Мой QR», 08 §4.2, docs/12 §3–4).
//   POST /v1/me/qr           новый код покупателя (прежний гаснет), 90 секунд
//   GET  /v1/me/qr/:id       свой код: действует / отсканирован магазином / устарел
//   POST /v1/org/clients/qr  скан в кабинете: свой клиент → personId, иначе not_client
// В коде — `rq1.` и 256 бит случайных; в базе — только sha256 (как «Снять
// телефоном»). Одноразовость, срок, лимиты и журнал — в функциях базы 0067;
// здесь — выдача ключа и перевод ответов. Скан не открывает историю, рейтинг и
// чужих сведений (D-119, D-088): «не ваш клиент» — без имени, телефона и id.
import { createHash, randomBytes } from "node:crypto";
import {
  type ClientQrScan,
  clientQrScanBodySchema,
  clientQrScanSchema,
  myQrParamsSchema,
  myQrSchema,
  myQrStatusSchema,
} from "@rasrochka/contracts";
import { CLIENT_QR } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { sqlState } from "../db/sql-state";
import { requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const Q = t.api.clientQr;

const tooOften = (sec: number) => () =>
  new ApiError(429, "request.rate_limited", Q.tooOften, undefined, { "retry-after": String(sec) });

const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "client_qr.not_allowed", Q.notAllowed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
  RS404: () => new ApiError(404, "client_qr.not_found", Q.notFound),
  // Лимит сканов — окно минута; лимит выдачи кодов — час (ниже, rethrowIssue).
  RS429: tooOften(60),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

function rethrowIssue(error: unknown): never {
  if (sqlState(error) === "RS429") throw tooOften(600)();
  rethrow(error);
}

type Json = Record<string, unknown>;

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
const iso = (v: unknown) => new Date(String(v)).toISOString();

export const clientQrRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
}> = async (app, { authenticate }) => {
  // ---------------------------------------------------------------- покупатель
  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);
    me.addHook("onRequest", requireIdentity);

    me.post(
      "/me/qr",
      {
        schema: {
          operationId: "createMyQr",
          tags: ["client"],
          summary: `Мой QR: новый код на ${CLIENT_QR.lifetimeSec} с, прежний гаснет; без личных данных`,
          security: BEARER,
          response: { 201: myQrSchema, ...errors },
        },
      },
      async (request, reply) => {
        const secret = randomBytes(32).toString("base64url");
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_qr_issue(${hash(secret)}) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrowIssue);
        reply.header("cache-control", "no-store");
        return reply.code(201).send({
          id: String(r.id),
          code: `${CLIENT_QR.prefix}${secret}`,
          expiresAt: iso(r.expiresAt),
          expiresInSec: CLIENT_QR.lifetimeSec,
        });
      },
    );

    me.get(
      "/me/qr/:id",
      {
        schema: {
          operationId: "getMyQr",
          tags: ["client"],
          summary: "Мой QR: действует, отсканирован (каким магазином) или устарел",
          security: BEARER,
          params: myQrParamsSchema,
          response: { 200: myQrStatusSchema, ...errors },
        },
      },
      async (request) => {
        const r = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_qr_status(${request.params.id}::uuid) as r`,
            );
            return rows[0]?.r ?? {};
          })
          .catch(rethrow);
        return {
          status: String(r.status) as "active" | "scanned" | "expired",
          store: r.store == null ? null : String(r.store),
          scannedAt: r.scannedAt == null ? null : iso(r.scannedAt),
        };
      },
    );
  });

  // ---------------------------------------------------------------- кабинет
  app.post(
    "/org/clients/qr",
    {
      config: { action: "clients.qrScan" },
      onRequest: authenticate,
      schema: {
        operationId: "scanClientQr",
        tags: ["clients"],
        summary:
          "Скан QR клиента: свой клиент → personId (карточка), иначе not_client без сведений; код одноразовый",
        security: BEARER,
        body: clientQrScanBodySchema,
        response: { 200: clientQrScanSchema, ...errors },
      },
    },
    async (request): Promise<ClientQrScan> => {
      staffOf(authOf(request));
      const secret = request.body.code.slice(CLIENT_QR.prefix.length);
      const r = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ r: Json }>(
            sql`select public.org_client_qr_scan(${hash(secret)}, ${request.ip}::inet) as r`,
          );
          return rows[0]?.r ?? {};
        })
        .catch(rethrow);
      if (r.result === "client") return { result: "client", personId: String(r.personId) };
      if (r.result === "not_client") return { result: "not_client" };
      throw new ApiError(404, "client_qr.expired", Q.expired);
    },
  );
};
