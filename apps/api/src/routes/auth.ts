// Маршруты входа /v1/auth/* (docs/12-api.md §2).

import {
  demoLoginBodySchema,
  demoLoginResponseSchema,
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
  totpDemoResponseSchema,
  totpVerifyBodySchema,
  totpVerifyResponseSchema,
} from "@rasrochka/contracts";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AdminStep } from "../auth/admin-step";
import { authOf } from "../auth/authenticate";
import type { AuthService } from "../auth/service";
import { errorResponseSchema } from "../http/errors";

export interface AuthRoutesOptions {
  service: AuthService;
  adminStep: AdminStep;
  authenticate: onRequestHookHandler;
}

export const BEARER = [{ bearerAuth: [] }];

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (
  app,
  { service, adminStep, authenticate },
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

  app.post(
    "/auth/second-step",
    {
      onRequest: authenticate,
      schema: {
        operationId: "verifySecondStep",
        tags: ["auth"],
        summary: "Админ платформы: код из приложения-аутентификатора (TOTP) — второй шаг входа",
        security: BEARER,
        body: totpVerifyBodySchema,
        response: {
          200: totpVerifyResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (request) => adminStep.verify(authOf(request), request.body.code, request.ip),
  );

  // Только демо с выдуманными данными (TOTP_DEMO_ON_SCREEN=1, не production):
  // в рабочем режиме адреса нет вовсе.
  if (adminStep.demoOnScreen) {
    app.get(
      "/auth/second-step/demo-code",
      {
        onRequest: authenticate,
        schema: {
          operationId: "secondStepDemoCode",
          tags: ["auth"],
          summary: "Только демо: текущий код второго шага своего номера",
          security: BEARER,
          response: {
            200: totpDemoResponseSchema,
            401: errorResponseSchema,
            403: errorResponseSchema,
          },
        },
      },
      async (request) => adminStep.demoCode(authOf(request)),
    );
  }

  // Только демо с выдуманными данными (DEMO_LOGIN=1, не production): вход по
  // постоянной ссылке без номера и кода. В рабочем режиме адреса нет вовсе.
  if (service.demoLoginEnabled) {
    app.post(
      "/auth/demo-login",
      {
        schema: {
          operationId: "demoLogin",
          tags: ["auth"],
          summary: "Только демо: войти за выдуманного человека по ссылке",
          body: demoLoginBodySchema,
          response: {
            200: demoLoginResponseSchema,
            400: errorResponseSchema,
            403: errorResponseSchema,
          },
        },
      },
      async (request) => service.demoLogin(request.body.who, client(request), request.body.to),
    );
  }
};
