// Схемы входа и профиля (docs/12-api.md §2): сервер валидирует ими запросы и ответы,
// клиенты получают их через OpenAPI → Hey API.
import { ORG_ROLES, PLATFORM_ROLES } from "@rasrochka/rules";
import { z } from "zod";
import { orgStatusSchema } from "./orgs";

export const appSchema = z
  .enum(["client", "business"])
  .meta({ description: "Приложение, из которого вход: клиентское или бизнес" });

const isoDateTime = z.iso.datetime();

export const otpStartBodySchema = z.object({
  phone: z.string().min(1).max(32).meta({
    description: "Мобильный номер РФ в любой записи: +7 928 …, 8 928 …",
    example: "+79280000001",
  }),
  captchaToken: z
    .string()
    .min(1)
    .max(4096)
    .optional()
    .meta({ description: "Токен Yandex SmartCaptcha, если капча включена" }),
});

const otpStartCommon = {
  otpId: z.uuid(),
  expiresInSec: z.int().positive(),
  resendInSec: z.int().positive().meta({ description: "Через сколько можно запросить снова" }),
};

export const otpStartResponseSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("code"),
    ...otpStartCommon,
    devCode: z
      .string()
      .regex(/^\d{6}$/)
      .optional()
      .meta({ description: "Только при NODE_ENV=development и провайдере dev" }),
  }),
  z.object({
    method: z.literal("call"),
    ...otpStartCommon,
    callPhone: z.string().meta({ description: "Номер, на который позвонить (цифры)" }),
    callPhonePretty: z.string(),
  }),
]);

export const otpVerifyBodySchema = z.object({
  otpId: z.uuid(),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional()
    .meta({ description: "Код из SMS; для обратного звонка не нужен" }),
  app: appSchema,
});

export const sessionTokensSchema = z.object({
  accessToken: z.string(),
  accessExpiresAt: isoDateTime,
  refreshToken: z.string(),
  refreshExpiresAt: isoDateTime,
});

export const otpVerifyResponseSchema = sessionTokensSchema.extend({
  user: z.object({ id: z.uuid(), phone: z.string() }),
  needsIdentityLink: z
    .boolean()
    .meta({ description: "Нужно подтвердить личность (паспорт / дата рождения)" }),
});

export const otpWaitingResponseSchema = z.object({
  status: z.literal("waiting"),
  retryInSec: z.int().positive(),
});

export const refreshBodySchema = z.object({
  refreshToken: z.string().min(1).max(512),
  orgId: z
    .uuid()
    .optional()
    .meta({ description: "Магазин, выбранный раньше (switch-org): попадёт в новый access" }),
});

export const logoutBodySchema = z.object({ refreshToken: z.string().min(1).max(512) });

export const orgRoleSchema = z.enum(ORG_ROLES);

export { PLATFORM_ROLES };
export const platformRoleSchema = z.enum(PLATFORM_ROLES);

export const switchOrgBodySchema = z.object({ orgId: z.uuid() });

export const switchOrgResponseSchema = z.object({
  accessToken: z.string(),
  accessExpiresAt: isoDateTime,
  org: z.object({ id: z.uuid(), role: orgRoleSchema }),
});

export const meResponseSchema = z.object({
  user: z.object({ id: z.uuid(), phone: z.string(), displayName: z.string().nullable() }),
  surface: appSchema,
  org: z.object({ id: z.uuid(), role: orgRoleSchema }).nullable(),
  orgs: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      role: orgRoleSchema,
      status: orgStatusSchema,
      reviewNote: z.string().nullable().meta({
        description: "Причина отказа или блокировки — только владельцу; остальным null",
      }),
    }),
  ),
  needsIdentityLink: z.boolean(),
  /** Функции окружения без новой сборки (D-130): marketplace — вкладка «Товары». */
  features: z.object({ marketplace: z.boolean() }),
  platform: z
    .object({
      role: platformRoleSchema,
      secondStep: z.enum(["verified", "required", "not_enrolled"]).meta({
        description:
          "Второй шаг входа (TOTP): verified — пройден; required — нужен код; not_enrolled — код не выпущен",
      }),
    })
    .nullable()
    .meta({ description: "Роль платформы; права действуют только при secondStep = verified" }),
});

export const totpVerifyBodySchema = z.object({
  code: z
    .string()
    .regex(/^\d{6}$/)
    .meta({ description: "6 цифр из приложения-аутентификатора" }),
});

export const totpVerifyResponseSchema = z.object({ platformRole: platformRoleSchema });

export const totpDemoResponseSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  expiresInSec: z.int().min(1).max(30),
});

/**
 * Только демо (DEMO_LOGIN=1, не production): вход по постоянной ссылке
 * /demo/<who> без номера и кода. Кто есть кто — apps/api/src/demo/people.ts.
 */
export const DEMO_LOGINS = [
  "owner-electronics",
  "seller",
  "cashier",
  "viewer",
  "owner-furniture",
  "owner-review",
  "new",
  "admin",
  "invited",
  "owner-big",
] as const;
export type DemoLogin = (typeof DEMO_LOGINS)[number];

/**
 * Покупатели в приложении покупателя (E1.6, дополнение к D-077): одна
 * рассрочка без долгов, просрочка, два магазина, закрытая рассрочка, новый
 * человек без договоров.
 */
export const DEMO_BUYER_LOGINS = [
  "buyer",
  "buyer-overdue",
  "buyer-two-stores",
  "buyer-closed",
  "buyer-confirm",
  "buyer-new",
  "buyer-delete",
] as const;
export type DemoBuyerLogin = (typeof DEMO_BUYER_LOGINS)[number];

export const demoLoginBodySchema = z.object({
  who: z.enum([...DEMO_LOGINS, ...DEMO_BUYER_LOGINS]),
  to: z.string().max(500).optional().meta({
    description:
      "Куда открыть после входа: внутренний путь; {contract:Т-000017} и {client:Фамилия} — подставит сервер",
  }),
});

export const demoLoginResponseSchema = sessionTokensSchema.extend({
  orgId: z.uuid().nullable().meta({
    description: "Магазин, уже выбранный в access; null — выбор магазина или регистрация",
  }),
  next: z.enum(["home", "register", "client"]).meta({
    description: "Куда открыть после входа; client — покупатель, приложение покупателя",
  }),
  to: z.string().nullable().meta({
    description: "Проверенный внутренний путь из to; null — не задан или не прошёл проверку",
  }),
});

export const deviceBodySchema = z.object({
  provider: z.enum(["apns", "fcm", "rustore"]),
  token: z.string().min(1).max(4096),
  app: appSchema,
  platform: z.enum(["ios", "android"]),
  appVersion: z.string().max(64).optional(),
  osVersion: z.string().max(64).optional(),
});

export const deviceResponseSchema = z.object({ deviceId: z.uuid() });

export type OtpStartResponse = z.infer<typeof otpStartResponseSchema>;
export type OtpVerifyResponse = z.infer<typeof otpVerifyResponseSchema>;
export type OtpWaitingResponse = z.infer<typeof otpWaitingResponseSchema>;
export type SessionTokens = z.infer<typeof sessionTokensSchema>;
export type SwitchOrgResponse = z.infer<typeof switchOrgResponseSchema>;
export type DemoLoginResponse = z.infer<typeof demoLoginResponseSchema>;
export type TotpVerifyResponse = z.infer<typeof totpVerifyResponseSchema>;
