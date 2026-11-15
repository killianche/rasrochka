// Сборка приложения Fastify без listen: её используют тесты (inject),
// server.ts (listen) и генерация клиента из OpenAPI (E0.6). Подключение к базе
// здесь не открывается — пул ленивый.

import { tmpdir } from "node:os";
import { join } from "node:path";
import swagger from "@fastify/swagger";
import { LIVE } from "@rasrochka/rules";
import Fastify, { type FastifyBaseLogger } from "fastify";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type pg from "pg";
import { AdminStep } from "./auth/admin-step";
import { authenticate, registerAuthDecorator } from "./auth/authenticate";
import type { CaptchaVerifier } from "./auth/captcha";
import type { OtpProvider } from "./auth/otp-provider";
import { createCaptcha, createOtpProvider } from "./auth/providers";
import { AuthService } from "./auth/service";
import { AccessTokens } from "./auth/tokens";
import { type PhotoFetcher, SafePhotoFetcher } from "./catalog-import/photo-fetch";
import { PhotoImporter } from "./catalog-import/photo-worker";
import { DocumentSealer } from "./clients/documents";
import type { Config } from "./config";
import { PassportVault } from "./crypto/passport";
import { SecretBox } from "./crypto/secret-box";
import { createDb } from "./db/client";
import { OrgEventHub } from "./events/org-events";
import { SignedFileUrls } from "./files/signed-url";
import { DiskStorage, type FileStorage } from "./files/storage";
import { errorHandler, notFoundHandler } from "./http/errors";
import { registerPermissions } from "./http/permissions";
import { registerRequestContext } from "./http/request-context";
import { TRUSTED_PROXIES } from "./http/trust-proxy";
import { createLogger } from "./logger";
import { PushDispatcher } from "./notify/push/dispatcher";
import { createPushSender, type PushSender } from "./notify/push/sender";
import { createSmsSender, type SmsSender } from "./notify/sms";
import { FakeProvider } from "./online-pay/fake";
import { type PaymentProvider, PaymentProviders } from "./online-pay/provider";
import { OnlinePayService } from "./online-pay/service";
import { YooKassaProvider } from "./online-pay/yookassa";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { buyerRoutes } from "./routes/buyer";
import { catalogRoutes } from "./routes/catalog";
import { clientDocumentRoutes } from "./routes/client-documents";
import { clientImportRoutes } from "./routes/client-imports";
import { clientQrRoutes } from "./routes/client-qr";
import { clientRoutes } from "./routes/clients";
import { contractRoutes } from "./routes/contracts";
import { delinquencyRoutes } from "./routes/delinquency";
import { eventRoutes, type LiveLimits } from "./routes/events";
import { fileRoutes } from "./routes/files";
import { guaranteesRoutes } from "./routes/guarantees";
import { healthRoutes } from "./routes/health";
import { historyRoutes } from "./routes/history";
import { importRoutes } from "./routes/imports";
import { legalRoutes } from "./routes/legal";
import { meRoutes } from "./routes/me";
import { moderationRoutes } from "./routes/moderation";
import { onlinePayRoutes } from "./routes/online-pay";
import { operationRoutes } from "./routes/operations";
import { orgRoutes } from "./routes/orgs";
import { paymentRoutes } from "./routes/payments";
import { personRoutes } from "./routes/persons";
import { photoLinkRoutes } from "./routes/photo-links";
import { productRoutes } from "./routes/products";
import { reminderRoutes } from "./routes/reminders";
import { reportRoutes } from "./routes/reports";
import { requestRoutes } from "./routes/requests";
import { shareRoutes } from "./routes/share";
import { showcaseRoutes } from "./routes/showcase";
import { staffRoutes } from "./routes/staff";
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
  /** Хранилище байтов файлов; по умолчанию — диск (FILES_DIR или временная папка). */
  storage?: FileStorage;
  /** Скачивание фото по ссылкам из файла; по умолчанию — с защитой от SSRF. */
  photoFetcher?: PhotoFetcher;
  /** SMS клиенту (чек); по умолчанию — журнал на dev, иначе нет отправителя. */
  sms?: SmsSender | null;
  /** Push (D-131); по умолчанию — APNs/FCM по ключам, журнал на dev, иначе нет. */
  push?: PushSender | null;
  /** Лимиты потока событий (тесты укорачивают срок жизни). */
  live?: LiveLimits;
  /**
   * Онлайн-оплата (D-135): провайдеры вместо настоящих (тесты подменяют ЮKassa).
   * По умолчанию — ЮKassa по HTTP и выдуманный при ONLINE_PAY_FAKE=1.
   */
  onlinePay?: { yookassa?: PaymentProvider; fake?: FakeProvider | null };
}

export function buildApp({
  config,
  pool,
  logger,
  otpProvider,
  captcha,
  auth,
  storage,
  photoFetcher,
  sms,
  push,
  live,
  onlinePay,
}: AppDeps) {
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
  const files = storage ?? new DiskStorage(config.FILES_DIR ?? join(tmpdir(), "rasrochka-files"));
  const urls = new SignedFileUrls(config.JWT_SECRET);
  /** Витрина «Товары» в окружении (E3.11, D-130). */
  const marketplace = config.MARKETPLACE_ENABLED !== "0";
  // Фото по ссылкам из файла — в фоне; очередь запускает server.ts (photoImporter.start).
  const photoImporter = new PhotoImporter({
    db,
    storage: files,
    fetcher: photoFetcher ?? new SafePhotoFetcher(),
    logger: loggerInstance,
  });
  app.decorate("photoImporter", photoImporter);
  // Живое «Сегодня»: одно подключение LISTEN на процесс, пока есть подписчики.
  const orgEvents = new OrgEventHub(pool, loggerInstance, LIVE.retryMs);
  app.addHook("onClose", async () => orgEvents.stop());
  app.addHook("onClose", async () => photoImporter.stop());
  // Push из очереди notifications (D-131); таймер запускает server.ts (pushDispatcher.start).
  // SMS: чеки (маршруты оплат) и каскад напоминаний покупателю (E1.7).
  const smsSender = sms === undefined ? createSmsSender(config, loggerInstance) : sms;
  const pushDispatcher = new PushDispatcher({
    db,
    sender: push === undefined ? createPushSender(config, loggerInstance) : push,
    sms: smsSender,
    logger: loggerInstance,
  });
  app.decorate("pushDispatcher", pushDispatcher);
  app.addHook("onClose", async () => pushDispatcher.stop());
  // Один провайдер на вход и на подтверждение договора клиентом (D-031, D-075).
  const provider = otpProvider ?? createOtpProvider(config, app.log);
  const service = new AuthService({
    db,
    config,
    tokens,
    provider,
    captcha: captcha === undefined ? createCaptcha(config) : captcha,
    log: app.log,
    callPollIntervalMs: auth?.callPollIntervalMs,
  });
  const requireAuth = authenticate({ db, tokens });
  const adminStep = new AdminStep({ db, config, log: app.log });
  // Паспорта клиентов: нужны оба ключа — шифрования и HMAC (D-023, D-074).
  const vault =
    config.DATA_ENCRYPTION_KEY !== undefined && config.PASSPORT_HMAC_KEY !== undefined
      ? new PassportVault(config.DATA_ENCRYPTION_KEY, config.PASSPORT_HMAC_KEY)
      : null;
  // Фото документов клиента (E1.3б): тот же ключ данных, свой контекст на файл.
  const documentSealer =
    config.DATA_ENCRYPTION_KEY !== undefined
      ? new DocumentSealer(new SecretBox(Buffer.from(config.DATA_ENCRYPTION_KEY, "base64")))
      : null;

  // Онлайн-оплата (D-135): ЮKassa магазина; выдуманный провайдер — только демо и тесты.
  const clientAppUrl = config.CLIENT_APP_URL ?? null;
  const fakePay =
    onlinePay?.fake !== undefined
      ? onlinePay.fake
      : config.ONLINE_PAY_FAKE === "1"
        ? new FakeProvider(
            (id) => `${(clientAppUrl ?? "").replace(/\/+$/, "")}/v1/online-pay/demo/${id}`,
          )
        : null;
  const onlinePayService = new OnlinePayService({
    db,
    providers: new PaymentProviders([
      onlinePay?.yookassa ?? new YooKassaProvider(),
      ...(fakePay ? [fakePay] : []),
    ]),
    box:
      config.DATA_ENCRYPTION_KEY !== undefined
        ? new SecretBox(Buffer.from(config.DATA_ENCRYPTION_KEY, "base64"))
        : null,
    sms: smsSender,
    logger: loggerInstance,
    clientAppUrl,
    allowTest: config.NODE_ENV !== "production",
  });
  app.decorate("onlinePay", onlinePayService);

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

  // Права по матрице @rasrochka/rules: хук onRoute ставит проверку действия
  // каждому маршруту и не даст зарегистрировать /v1/org или /v1/admin без него.
  registerPermissions(app);

  app.register(
    async (v1) => {
      await v1.register(healthRoutes, { pool });
      await v1.register(authRoutes, { service, adminStep, authenticate: requireAuth });
      await v1.register(adminRoutes, { authenticate: requireAuth, db });
      await v1.register(moderationRoutes, { authenticate: requireAuth, db, urls });
      await v1.register(meRoutes, { authenticate: requireAuth, marketplace });
      await v1.register(accountRoutes, { authenticate: requireAuth, db, config, provider });
      await v1.register(legalRoutes, { authenticate: requireAuth });
      await v1.register(buyerRoutes, {
        authenticate: requireAuth,
        config,
        storage: files,
        photos: urls,
      });
      await v1.register(catalogRoutes, {
        authenticate: requireAuth,
        urls,
        clientAppUrl: config.CLIENT_APP_URL ?? null,
        marketplace,
      });
      await v1.register(requestRoutes, {
        authenticate: requireAuth,
        urls,
        marketplace,
        push: pushDispatcher,
      });
      await v1.register(staffRoutes, { authenticate: requireAuth });
      await v1.register(orgRoutes, { authenticate: requireAuth });
      await v1.register(showcaseRoutes, { authenticate: requireAuth, storage: files, urls });
      await v1.register(personRoutes, { authenticate: requireAuth });
      await v1.register(clientRoutes, { authenticate: requireAuth, vault });
      await v1.register(clientImportRoutes, { authenticate: requireAuth, vault });
      await v1.register(clientDocumentRoutes, {
        authenticate: requireAuth,
        storage: files,
        sealer: documentSealer,
      });
      await v1.register(tariffRoutes, { authenticate: requireAuth });
      await v1.register(contractRoutes, {
        authenticate: requireAuth,
        db,
        config,
        provider,
        storage: files,
        vault,
        push: pushDispatcher,
      });
      await v1.register(paymentRoutes, {
        authenticate: requireAuth,
        sms: smsSender,
      });
      await v1.register(operationRoutes, {
        authenticate: requireAuth,
        storage: files,
        sms: smsSender,
      });
      await v1.register(onlinePayRoutes, {
        authenticate: requireAuth,
        service: onlinePayService,
        fake: fakePay,
        apiPublicUrl: config.API_PUBLIC_URL ?? null,
        clientAppUrl,
      });
      await v1.register(delinquencyRoutes, { authenticate: requireAuth });
      await v1.register(historyRoutes, { authenticate: requireAuth });
      await v1.register(guaranteesRoutes, { authenticate: requireAuth });
      await v1.register(clientQrRoutes, { authenticate: requireAuth });
      await v1.register(reportRoutes, { authenticate: requireAuth });
      await v1.register(eventRoutes, { authenticate: requireAuth, hub: orgEvents, limits: live });
      await v1.register(reminderRoutes, {
        authenticate: requireAuth,
        clientAppUrl: config.CLIENT_APP_URL ?? null,
      });
      await v1.register(productRoutes, { authenticate: requireAuth, storage: files, urls });
      await v1.register(fileRoutes, { db, storage: files, urls });
      await v1.register(photoLinkRoutes, { authenticate: requireAuth, db, storage: files });
      await v1.register(importRoutes, {
        authenticate: requireAuth,
        storage: files,
        photos: photoImporter,
      });
      v1.get("/openapi.json", { schema: { hide: true } }, async () => app.swagger());
    },
    { prefix: "/v1" },
  );

  // Ссылки /p/:товар и /s/:магазин (E3.10, D-126) — страницы без входа, вне /v1.
  app.register(shareRoutes, { db, urls, base: config.CLIENT_APP_URL ?? null, marketplace });

  return app;
}

export type App = ReturnType<typeof buildApp>;

declare module "fastify" {
  interface FastifyInstance {
    /** Очередь фото по ссылкам из загруженного файла. */
    photoImporter: PhotoImporter;
    pushDispatcher: PushDispatcher;
    /** Онлайн-оплата (D-135): сверка висящих попыток (server.ts, команда online:reconcile). */
    onlinePay: OnlinePayService;
  }
}
