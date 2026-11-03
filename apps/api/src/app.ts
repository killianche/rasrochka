// Сборка приложения Fastify без listen: её используют тесты (inject),
// server.ts (listen) и генерация клиента из OpenAPI (E0.6). Подключение к базе
// здесь не открывается — пул ленивый.
import swagger from "@fastify/swagger";
import Fastify, { type FastifyBaseLogger } from "fastify";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type pg from "pg";
import { authenticate, registerAuthDecorator } from "./auth/authenticate";
import type { CaptchaVerifier } from "./auth/captcha";
import type { OtpProvider } from "./auth/otp-provider";
import { createCaptcha, createOtpProvider } from "./auth/providers";
import { AuthService } from "./auth/service";
import { AccessTokens } from "./auth/tokens";
import type { Config } from "./config";
import { createDb } from "./db/client";
import { errorHandler, notFoundHandler } from "./http/errors";
import { registerRequestContext } from "./http/request-context";
import { TRUSTED_PROXIES } from "./http/trust-proxy";
import { createLogger } from "./logger";
import { authRoutes } from "./routes/auth";
import { healthRoutes } from "./routes/health";
import { meRoutes } from "./routes/me";
import { orgRoutes } from "./routes/orgs";
import { tariffRoutes } from "./routes/tariffs";

export interface AppDeps {
  config: Config;
  /** Пул роли app_api; закрывает его владелец (server.ts или тест). */
  pool: pg.Pool;
  logger?: FastifyBaseLogger;
  /** Провайдер кода; по умолчанию — из конфига (dev или обратный звонок SMS.ru). */
  otpProvider?: OtpProvider;
  /** Капча; по умолчанию — Yandex SmartCaptcha, если задан ключ, иначе выключена. */
  captcha?: CaptchaVerifier | null;
  auth?: { callPollIntervalMs?: number };
}

export function buildApp({ config, pool, logger, otpProvider, captcha, auth }: AppDeps) {
  const loggerInstance: FastifyBaseLogger = logger ?? createLogger(config);
  const app = Fastify({
    loggerInstance,
    trustProxy: TRUSTED_PROXIES,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);
  const db = createDb(pool);
  registerRequestContext(app, db);
  registerAuthDecorator(app);
  const tokens = new AccessTokens(config.JWT_SECRET);
  const service = new AuthService({
    db,
    config,
    tokens,
    provider: otpProvider ?? createOtpProvider(config, app.log),
    captcha: captcha === undefined ? createCaptcha(config) : captcha,
    log: app.log,
    callPollIntervalMs: auth?.callPollIntervalMs,
  });
  const requireAuth = authenticate({ db, tokens });

  app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "Рассрочка API",
        version: "0.0.0",
        description: "Деньги — целые копейки (amountKop), бизнес-даты — YYYY-MM-DD.",
      },
      components: {
        securitySchemes: {
          bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  app.register(
    async (v1) => {
      await v1.register(healthRoutes, { pool });
      await v1.register(authRoutes, { service, authenticate: requireAuth });
      await v1.register(meRoutes, { authenticate: requireAuth });
      await v1.register(orgRoutes, { authenticate: requireAuth });
      await v1.register(tariffRoutes, { authenticate: requireAuth });
      v1.get("/openapi.json", { schema: { hide: true } }, async () => app.swagger());
    },
    { prefix: "/v1" },
  );

  return app;
}

export type App = ReturnType<typeof buildApp>;
