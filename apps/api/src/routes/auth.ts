// Маршруты входа /v1/auth/* (docs/12-api.md §2).

import {
  logoutBodySchema,
  otpStartBodySchema,
  otpStartResponseSchema,
  otpVerifyBodySchema,
  otpVerifyResponseSchema,
  otpWaitingResponseSchema,
  refreshBodySchema,
  sessionTokensSchema,
  switchOrgBodySchema,
  switchOrgResponseSchema,
} from "@rasrochka/contracts";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { AuthService } from "../auth/service";
import { errorResponseSchema } from "../http/errors";

export interface AuthRoutesOptions {
  service: AuthService;
  authenticate: onRequestHookHandler;
}

export const BEARER = [{ bearerAuth: [] }];

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (
  app,
  { service, authenticate },
) => {
  const client = (request: { ip: string; headers: { "user-agent"?: string } }) => ({
    ip: request.ip,
    userAgent: request.headers["user-agent"],
  });

  app.post(
    "/auth/otp/start",
    {
      schema: {
        operationId: "startOtp",
        tags: ["auth"],
        summary: "Начать вход: код или обратный звонок",
        body: otpStartBodySchema,
        response: {
          200: otpStartResponseSchema,
          400: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
          503: errorResponseSchema,
        },
      },
    },
    async (request) => service.startOtp(request.body, client(request)),
  );

  app.post(
    "/auth/otp/verify",
    {
      schema: {
        operationId: "verifyOtp",
        tags: ["auth"],
        summary: "Код или звонок → токены; 202 — звонка ещё не было",
        body: otpVerifyBodySchema,
        response: {
          200: otpVerifyResponseSchema,
          202: otpWaitingResponseSchema,
          400: errorResponseSchema,
          403: errorResponseSchema,
          503: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.verifyOtp(request.body, client(request));
      return reply.code(result.status).send(result.body);
    },
  );

  app.post(
    "/auth/refresh",
    {
      schema: {
        operationId: "refreshSession",
        tags: ["auth"],
        summary: "Новая пара токенов; старый refresh больше не действует",
        body: refreshBodySchema,
        response: {
          200: sessionTokensSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => service.refresh(request.body, client(request)),
  );

  app.post(
    "/auth/logout",
    {
      schema: {
        operationId: "logout",
        tags: ["auth"],
        summary: "Отозвать сессию",
        body: logoutBodySchema,
        response: {
          204: z.null().meta({ description: "Сессия отозвана (или её не было)" }),
          400: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await service.logout(request.body.refreshToken);
      return reply.code(204).send(null);
    },
  );

  app.post(
    "/auth/switch-org",
    {
      onRequest: authenticate,
      schema: {
        operationId: "switchOrg",
        tags: ["auth"],
        summary: "Сотрудник выбирает магазин: в токене появляются магазин и роль",
        security: BEARER,
        body: switchOrgBodySchema,
        response: {
          200: switchOrgResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => service.switchOrg(authOf(request), request.body.orgId),
  );
};
