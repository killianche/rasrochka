// Конфигурация API из переменных окружения. Секреты — только в окружении
// сервера; в репозитории — пример с синтетическими значениями (.env.example).
import { z } from "zod";

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Роль, которой подключается API (создаёт миграция db/migrations/0001_app_roles.sql). */
export const APP_DB_ROLE = "app_api";

const postgresUrl = () =>
  // Сообщение без значения: в строке подключения пароль, ему не место в логах.
  z.url({
    protocol: /^postgres(ql)?$/,
    error: "нужна строка подключения postgres://пользователь:пароль@хост:порт/база",
  });

export const OTP_PROVIDERS = ["dev", "smsru_callcheck"] as const;
export type OtpProviderName = (typeof OTP_PROVIDERS)[number];

// Сообщение без значения: секрет не должен оказаться в логе запуска.
const secret = () =>
  z
    .string({ error: "нужен секрет не короче 32 байт" })
    .refine((v) => Buffer.byteLength(v) >= 32, { error: "нужен секрет не короче 32 байт" });

const fields = z.object({
  NODE_ENV: z.enum(["development", "test", "production"], {
    error: "ожидается development, test или production",
  }),
  PORT: z.coerce
    .number({ error: "ожидается номер порта" })
    .int({ error: "ожидается целый номер порта" })
    .min(1, { error: "порт от 1 до 65535" })
    .max(65535, { error: "порт от 1 до 65535" }),
  HOST: z.string(),
  LOG_LEVEL: z
    .enum(LOG_LEVELS, { error: `ожидается один из: ${LOG_LEVELS.join(", ")}` })
    .optional(),
  DATABASE_URL: postgresUrl(),
  /** Подпись access JWT (HS256). */
  JWT_SECRET: secret(),
  /** Ключ HMAC кодов входа: в базе — HMAC, не сам код. */
  OTP_SECRET: secret(),
  /** Кто доставляет подтверждение; по умолчанию — обратный звонок, если есть ключ SMS.ru. */
  OTP_PROVIDER: z
    .enum(OTP_PROVIDERS, { error: `ожидается один из: ${OTP_PROVIDERS.join(", ")}` })
    .optional(),
  SMSRU_API_ID: z.string().min(20, { error: "ключ SMS.ru — не короче 20 символов" }).optional(),
  /**
   * Кто шлёт SMS (чеки, напоминания — E1.7): smsru — SMS.ru по SMSRU_API_ID;
   * не задан — журнал на dev и демо, в production SMS не уходят.
   */
  SMS_PROVIDER: z.enum(["smsru"], { error: "ожидается smsru" }).optional(),
  /** Имя отправителя SMS.ru (зарегистрированное у операторов); пусто — общее имя. */
  SMSRU_SMS_FROM: z.string().min(1).max(11).optional(),
  /** Серверный ключ Yandex SmartCaptcha; без него капча выключена. */
  CAPTCHA_SERVER_KEY: z.string().optional(),
  /**
   * Адрес приложения покупателя (веб-версия): ссылка в «Напомнить со своего
   * телефона» (E1.11, D-048) — на вход, а не на страницу с личными данными.
   * Без него текст уходит без ссылки.
   */
  CLIENT_APP_URL: z.url().optional(),
  /**
   * Адрес веб-кабинета: на справке «Долга нет» печатается страница проверки
   * подлинности (…/proverka, цикл 11). Без него на справке — только код.
   */
  CABINET_URL: z.url().optional(),
  /**
   * Папка файлов (фото каталога) на диске. В разработке и тестах по умолчанию —
   * временная папка; в проде — обязательна, пока не выбрано S3-хранилище (D-028).
   */
  FILES_DIR: z.string().min(1).optional(),
  /**
   * Ключ шифрования секретов в базе (TOTP админов, потом паспорта; D-023):
   * 32 байта в base64. Без него вход в админку платформы закрыт; в production
   * обязателен.
   */
  DATA_ENCRYPTION_KEY: z
    .string()
    .refine(
      (v) =>
        Buffer.from(v, "base64").length === 32 && Buffer.from(v, "base64").toString("base64") === v,
      {
        error: "нужен ключ из 32 байт в base64",
      },
    )
    .optional(),
  /**
   * Ключ HMAC для поиска дублей паспорта (D-023, D-074): 32 байта в base64,
   * отдельный от ключа шифрования — утечка одного не раскрывает другое. Без
   * него паспорт клиента не сохранить; в production обязателен.
   */
  PASSPORT_HMAC_KEY: z
    .string()
    .refine(
      (v) =>
        Buffer.from(v, "base64").length === 32 && Buffer.from(v, "base64").toString("base64") === v,
      { error: "нужен ключ из 32 байт в base64" },
    )
    .optional(),
  /**
   * Только демо (выдуманные данные): показать текущий код TOTP админа на
   * экране входа, как код SMS. В production запуск с этим флагом невозможен.
   */
  TOTP_DEMO_ON_SCREEN: z.enum(["0", "1"], { error: "ожидается 0 или 1" }).optional(),
  /**
   * Только демо (выдуманные данные): вход по постоянной ссылке /demo/<кто>
   * без номера и кода (POST /v1/auth/demo-login). В production запуск с этим
   * флагом невозможен, без флага адреса нет вовсе.
   */
  DEMO_LOGIN: z.enum(["0", "1"], { error: "ожидается 0 или 1" }).optional(),
  /**
   * Только демо и тесты (D-135): выдуманный провайдер онлайн-оплаты — страница
   * «Оплатить (демо)» на нашем сервере вместо ЮKassa. В production запуск с
   * этим флагом невозможен.
   */
  ONLINE_PAY_FAKE: z.enum(["0", "1"], { error: "ожидается 0 или 1" }).optional(),
  /**
   * Публичный адрес API (https://…, без /v1): адрес уведомлений ЮKassa, который
   * владелец вставляет в личный кабинет ЮKassa. Нет — кабинет покажет свой адрес.
   */
  API_PUBLIC_URL: z.url().optional(),
  /**
   * Витрина «Товары» (E3.11, D-130): 0 — выключена в этом окружении без новой
   * сборки приложения (вкладки нет, лента, товар, избранное, заявка с витрины и
   * ссылки /p/, /s/ — 404); нет или 1 — включена.
   */
  MARKETPLACE_ENABLED: z.enum(["0", "1"], { error: "ожидается 0 или 1" }).optional(),
  /**
   * Push на iOS (D-131, docs/06 §5): ключ .p8 из Apple Developer (Keys → APNs),
   * его Key ID и Team ID — все три вместе; bundle id приложений — apns-topic.
   * Нет ключа — push на iOS не уходит (в dev и демо — журнал API).
   */
  APNS_KEY_PATH: z.string().min(1).optional(),
  APNS_KEY_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/, { error: "Key ID APNs — 10 знаков" })
    .optional(),
  APNS_TEAM_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/, { error: "Team ID — 10 знаков" })
    .optional(),
  APNS_ENV: z
    .enum(["production", "sandbox"], { error: "ожидается production или sandbox" })
    .optional(),
  APNS_BUNDLE_BUSINESS: z.string().min(1).optional(),
  APNS_BUNDLE_CLIENT: z.string().min(1).optional(),
  /** Push на Android (FCM HTTP v1): путь к JSON служебного аккаунта Firebase. */
  FCM_SERVICE_ACCOUNT_PATH: z.string().min(1).optional(),
});

/** Провайдер кода, выбранный явно или по наличию ключа SMS.ru. */
function otpProviderOf(env: { OTP_PROVIDER?: OtpProviderName; SMSRU_API_ID?: string }) {
  return env.OTP_PROVIDER ?? (env.SMSRU_API_ID === undefined ? "dev" : "smsru_callcheck");
}

const schema = fields.superRefine((env, ctx) => {
  const provider = otpProviderOf(env);
  if (provider === "dev" && env.NODE_ENV === "production") {
    ctx.addIssue({
      code: "custom",
      path: ["OTP_PROVIDER"],
      message: "в production код входа не уходит в лог (dev) — задайте SMSRU_API_ID",
    });
  }
  if (env.NODE_ENV === "production" && env.FILES_DIR === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["FILES_DIR"],
      message: "в production нужна постоянная папка файлов (FILES_DIR)",
    });
  }
  if (env.NODE_ENV === "production" && env.DATA_ENCRYPTION_KEY === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["DATA_ENCRYPTION_KEY"],
      message: "в production нужен ключ шифрования секретов (DATA_ENCRYPTION_KEY)",
    });
  }
  if (env.NODE_ENV === "production" && env.PASSPORT_HMAC_KEY === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["PASSPORT_HMAC_KEY"],
      message: "в production нужен ключ поиска дублей паспорта (PASSPORT_HMAC_KEY)",
    });
  }
  if (
    env.PASSPORT_HMAC_KEY !== undefined &&
    env.DATA_ENCRYPTION_KEY !== undefined &&
    env.PASSPORT_HMAC_KEY === env.DATA_ENCRYPTION_KEY
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["PASSPORT_HMAC_KEY"],
      message: "ключ паспорта должен отличаться от DATA_ENCRYPTION_KEY",
    });
  }
  if (env.NODE_ENV === "production" && env.TOTP_DEMO_ON_SCREEN === "1") {
    ctx.addIssue({
      code: "custom",
      path: ["TOTP_DEMO_ON_SCREEN"],
      message: "код второго шага на экране — только в демо, не в production",
    });
  }
  if (env.DEMO_LOGIN === "1" && (env.NODE_ENV === "production" || provider !== "dev")) {
    // Вход без кода — только там, где и код не настоящий (провайдер dev).
    ctx.addIssue({
      code: "custom",
      path: ["DEMO_LOGIN"],
      message: "вход по демо-ссылке — только в демо (провайдер кода dev, не production)",
    });
  }
  if (env.ONLINE_PAY_FAKE === "1" && (env.NODE_ENV === "production" || provider !== "dev")) {
    // Выдуманная оплата проводит платёж без денег — только там, где всё выдумано.
    ctx.addIssue({
      code: "custom",
      path: ["ONLINE_PAY_FAKE"],
      message: "демо-оплата — только в демо (провайдер кода dev, не production)",
    });
  }
  if (env.TOTP_DEMO_ON_SCREEN === "1" && provider !== "dev") {
    // Код второго шага на экране — только там, где и код SMS не настоящий:
    // стенд с настоящими SMS и этим флагом превратил бы два шага в один.
    ctx.addIssue({
      code: "custom",
      path: ["TOTP_DEMO_ON_SCREEN"],
      message: "код второго шага на экране — только с провайдером кода dev (демо)",
    });
  }
  const apnsKeys = [env.APNS_KEY_PATH, env.APNS_KEY_ID, env.APNS_TEAM_ID].filter(
    (v) => v !== undefined,
  ).length;
  if (apnsKeys !== 0 && apnsKeys !== 3) {
    ctx.addIssue({
      code: "custom",
      path: ["APNS_KEY_PATH"],
      message: "для push на iOS нужны все три: APNS_KEY_PATH, APNS_KEY_ID, APNS_TEAM_ID",
    });
  }
  if (apnsKeys === 3 && env.APNS_BUNDLE_BUSINESS === undefined) {
    // Без bundle id каждый push на iOS молча не уходил бы (ревью D-131).
    ctx.addIssue({
      code: "custom",
      path: ["APNS_BUNDLE_BUSINESS"],
      message: "для push на iOS нужен bundle id приложения магазина (APNS_BUNDLE_BUSINESS)",
    });
  }
  if (provider === "smsru_callcheck" && env.SMSRU_API_ID === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["SMSRU_API_ID"],
      message: "для обратного звонка нужен ключ SMS.ru",
    });
  }
  if (env.SMS_PROVIDER === "smsru" && env.SMSRU_API_ID === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["SMSRU_API_ID"],
      message: "для SMS через SMS.ru нужен ключ SMSRU_API_ID",
    });
  }
});

const DEFAULTS = { NODE_ENV: "development", PORT: "3200", HOST: "127.0.0.1" } as const;

export type Config = Omit<z.infer<typeof schema>, "LOG_LEVEL" | "OTP_PROVIDER"> & {
  LOG_LEVEL: LogLevel;
  OTP_PROVIDER: OtpProviderName;
};

export class ConfigError extends Error {
  override name = "ConfigError";
}

/**
 * Читает и проверяет окружение. Пустая строка считается «не задано» — так
 * пишут в .env, когда хотят умолчание. Ошибки перечисляются все сразу, чтобы
 * не чинить запуск по одной переменной.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const input: Record<string, string> = { ...DEFAULTS };
  for (const key of Object.keys(fields.shape)) {
    const value = env[key];
    if (value !== undefined && value !== "") input[key] = value;
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`Некорректная конфигурация: ${issues}`);
  }
  const { LOG_LEVEL, ...rest } = parsed.data;
  return {
    ...rest,
    // В тестах логи молчат, если уровень не задан явно.
    LOG_LEVEL: LOG_LEVEL ?? (rest.NODE_ENV === "test" ? "silent" : "info"),
    OTP_PROVIDER: otpProviderOf(rest),
  };
}

export interface MigrationConfig {
  /** Владелец схемы: создаёт таблицы и роли. */
  migrationUrl: string;
  /** Пароль роли app_api — тот же, с которым подключается приложение. */
  appRolePassword: string;
}

const migrationSchema = z.object({
  MIGRATION_DATABASE_URL: postgresUrl(),
  DATABASE_URL: postgresUrl(),
});

/**
 * Окружение `pnpm db:migrate`. Пароль роли API берётся из DATABASE_URL, чтобы
 * он жил в одном месте и не расходился с тем, чем подключается приложение.
 */
export function loadMigrationConfig(env: NodeJS.ProcessEnv = process.env): MigrationConfig {
  const parsed = migrationSchema.safeParse({
    MIGRATION_DATABASE_URL: env.MIGRATION_DATABASE_URL || undefined,
    DATABASE_URL: env.DATABASE_URL || undefined,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`Некорректная конфигурация миграций: ${issues}`);
  }
  const appUrl = new URL(parsed.data.DATABASE_URL);
  if (decodeURIComponent(appUrl.username) !== APP_DB_ROLE) {
    throw new ConfigError(
      `Некорректная конфигурация миграций: DATABASE_URL должен подключаться ролью ${APP_DB_ROLE} (без BYPASSRLS), а не владельцем схемы`,
    );
  }
  const appRolePassword = decodeURIComponent(appUrl.password);
  if (appRolePassword === "") {
    throw new ConfigError(
      `Некорректная конфигурация миграций: в DATABASE_URL нет пароля роли ${APP_DB_ROLE}`,
    );
  }
  if (!/^[\x21-\x7e]+$/.test(appRolePassword)) {
    throw new ConfigError(
      `Некорректная конфигурация миграций: пароль роли ${APP_DB_ROLE} — только печатные ASCII-символы (для SCRAM-хэша)`,
    );
  }
  return { migrationUrl: parsed.data.MIGRATION_DATABASE_URL, appRolePassword };
}
