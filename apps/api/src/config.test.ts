import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, loadMigrationConfig } from "./config";

/** Синтетический ключ шифрования: 32 байта в base64. */
const SYNTHETIC_DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const SYNTHETIC_PASSPORT_KEY = Buffer.alloc(32, 9).toString("base64");

const DB = "postgres://app_api:synthetic@127.0.0.1:5440/rasrochka";
const JWT_SECRET = "synthetic-jwt-secret-0123456789abcdef";
const OTP_SECRET = "synthetic-otp-secret-0123456789abcdef";
/** Обязательные переменные. */
const REQ = { DATABASE_URL: DB, JWT_SECRET, OTP_SECRET };

describe("loadConfig", () => {
  it("только обязательные — остальное по умолчанию, слушаем лишь локальный адрес", () => {
    expect(loadConfig({ ...REQ })).toEqual({
      NODE_ENV: "development",
      PORT: 3200,
      HOST: "127.0.0.1",
      LOG_LEVEL: "info",
      DATABASE_URL: DB,
      JWT_SECRET,
      OTP_SECRET,
      OTP_PROVIDER: "dev",
    });
  });

  it("в тестах логи по умолчанию молчат", () => {
    expect(loadConfig({ ...REQ, NODE_ENV: "test" }).LOG_LEVEL).toBe("silent");
  });

  it("заданный LOG_LEVEL сильнее умолчания", () => {
    expect(loadConfig({ ...REQ, NODE_ENV: "test", LOG_LEVEL: "debug" }).LOG_LEVEL).toBe("debug");
  });

  it("PORT из строки окружения становится числом", () => {
    expect(loadConfig({ ...REQ, PORT: "8080" }).PORT).toBe(8080);
  });

  it("пустая строка в env — как не задано", () => {
    const cfg = loadConfig({ ...REQ, PORT: "", HOST: "", LOG_LEVEL: "" });
    expect(cfg.PORT).toBe(3200);
    expect(cfg.HOST).toBe("127.0.0.1");
    expect(cfg.LOG_LEVEL).toBe("info");
  });

  it("без DATABASE_URL — понятная ошибка с именем переменной", () => {
    expect(() => loadConfig({ JWT_SECRET, OTP_SECRET })).toThrow(ConfigError);
    expect(() => loadConfig({ JWT_SECRET, OTP_SECRET })).toThrow(/DATABASE_URL/);
  });

  it("неверные значения перечислены все сразу", () => {
    const run = () => loadConfig({ ...REQ, PORT: "abc", NODE_ENV: "prod", LOG_LEVEL: "loud" });
    expect(run).toThrow(/PORT/);
    expect(run).toThrow(/NODE_ENV/);
    expect(run).toThrow(/LOG_LEVEL/);
  });

  it("порт вне диапазона отклоняется", () => {
    expect(() => loadConfig({ ...REQ, PORT: "70000" })).toThrow(/PORT/);
    expect(() => loadConfig({ ...REQ, PORT: "0" })).toThrow(/PORT/);
  });

  it("строка подключения не к PostgreSQL отклоняется, а пароль из неё не попадает в текст ошибки", () => {
    const run = () => loadConfig({ ...REQ, DATABASE_URL: "mysql://root:hunter2secret@db/app" });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/hunter2secret/);
  });

  it("без JWT_SECRET и OTP_SECRET — ошибка с обоими именами", () => {
    const run = () => loadConfig({ DATABASE_URL: DB });
    expect(run).toThrow(/JWT_SECRET/);
    expect(run).toThrow(/OTP_SECRET/);
  });

  it("секрет короче 32 байт отклоняется, а сам секрет в текст ошибки не попадает", () => {
    const run = () => loadConfig({ ...REQ, JWT_SECRET: "short-synthetic" });
    expect(run).toThrow(/JWT_SECRET/);
    expect(run).not.toThrow(/short-synthetic/);
  });

  it("провайдер кода по умолчанию dev, с ключом SMS.ru — обратный звонок", () => {
    expect(loadConfig({ ...REQ }).OTP_PROVIDER).toBe("dev");
    const withKey = loadConfig({ ...REQ, SMSRU_API_ID: "synthetic-smsru-api-id-0000" });
    expect(withKey.OTP_PROVIDER).toBe("smsru_callcheck");
    expect(withKey.SMSRU_API_ID).toBe("synthetic-smsru-api-id-0000");
  });

  it("в production нужен ключ шифрования секретов, ключ — ровно 32 байта в base64", () => {
    const prod = {
      ...REQ,
      NODE_ENV: "production",
      SMSRU_API_ID: "synthetic-smsru-api-id-0000",
      FILES_DIR: "/srv/rasrochka/files",
      PASSPORT_HMAC_KEY: SYNTHETIC_PASSPORT_KEY,
    };
    expect(() => loadConfig(prod)).toThrow(/DATA_ENCRYPTION_KEY/);
    expect(() => loadConfig({ ...REQ, DATA_ENCRYPTION_KEY: "c2hvcnQ=" })).toThrow(/32 байт/);
    expect(
      loadConfig({ ...prod, DATA_ENCRYPTION_KEY: SYNTHETIC_DATA_KEY }).DATA_ENCRYPTION_KEY,
    ).toBe(SYNTHETIC_DATA_KEY);
  });

  it("в production нужен ключ паспорта, и он не совпадает с ключом шифрования", () => {
    const prod = {
      ...REQ,
      NODE_ENV: "production",
      SMSRU_API_ID: "synthetic-smsru-api-id-0000",
      FILES_DIR: "/srv/rasrochka/files",
      DATA_ENCRYPTION_KEY: SYNTHETIC_DATA_KEY,
    };
    expect(() => loadConfig(prod)).toThrow(/PASSPORT_HMAC_KEY/);
    expect(() =>
      loadConfig({
        ...REQ,
        DATA_ENCRYPTION_KEY: SYNTHETIC_DATA_KEY,
        PASSPORT_HMAC_KEY: SYNTHETIC_DATA_KEY,
      }),
    ).toThrow(/отличаться/);
    expect(
      loadConfig({ ...prod, PASSPORT_HMAC_KEY: SYNTHETIC_PASSPORT_KEY }).PASSPORT_HMAC_KEY,
    ).toBe(SYNTHETIC_PASSPORT_KEY);
  });

  it("в production провайдер dev запрещён — и явно, и по умолчанию", () => {
    expect(() => loadConfig({ ...REQ, NODE_ENV: "production", OTP_PROVIDER: "dev" })).toThrow(
      /OTP_PROVIDER/,
    );
    expect(() => loadConfig({ ...REQ, NODE_ENV: "production" })).toThrow(/OTP_PROVIDER/);
    expect(
      loadConfig({
        ...REQ,
        NODE_ENV: "production",
        SMSRU_API_ID: "synthetic-smsru-api-id-0000",
        FILES_DIR: "/srv/rasrochka/files",
        DATA_ENCRYPTION_KEY: SYNTHETIC_DATA_KEY,
        PASSPORT_HMAC_KEY: SYNTHETIC_PASSPORT_KEY,
      }).OTP_PROVIDER,
    ).toBe("smsru_callcheck");
  });

  it("в production нужна постоянная папка файлов; в разработке — по умолчанию временная", () => {
    const prod = {
      ...REQ,
      NODE_ENV: "production",
      SMSRU_API_ID: "synthetic-smsru-api-id-0000",
      DATA_ENCRYPTION_KEY: SYNTHETIC_DATA_KEY,
      PASSPORT_HMAC_KEY: SYNTHETIC_PASSPORT_KEY,
    };
    expect(() => loadConfig(prod)).toThrow(/FILES_DIR/);
    expect(loadConfig({ ...prod, FILES_DIR: "/srv/rasrochka/files" }).FILES_DIR).toBe(
      "/srv/rasrochka/files",
    );
    expect(loadConfig({ ...REQ }).FILES_DIR).toBeUndefined();
  });

  it("обратный звонок без ключа SMS.ru не запускается", () => {
    expect(() => loadConfig({ ...REQ, OTP_PROVIDER: "smsru_callcheck" })).toThrow(/SMSRU_API_ID/);
  });

  it("капча выключена без ключа и включается ключом сервера", () => {
    expect(loadConfig({ ...REQ }).CAPTCHA_SERVER_KEY).toBeUndefined();
    expect(loadConfig({ ...REQ, CAPTCHA_SERVER_KEY: "synthetic-captcha" }).CAPTCHA_SERVER_KEY).toBe(
      "synthetic-captcha",
    );
  });
});

describe("loadMigrationConfig", () => {
  const OWNER = "postgres://postgres:owner-synthetic@127.0.0.1:5440/rasrochka";

  it("миграции — владельцем схемы, пароль роли API — из DATABASE_URL", () => {
    expect(loadMigrationConfig({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: DB })).toEqual({
      migrationUrl: OWNER,
      appRolePassword: "synthetic",
    });
  });

  it("пароль с экранированными символами раскодируется", () => {
    const url = "postgres://app_api:p%40ss%2Fword@127.0.0.1:5440/rasrochka";
    expect(
      loadMigrationConfig({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: url }).appRolePassword,
    ).toBe("p@ss/word");
  });

  it("без MIGRATION_DATABASE_URL — понятная ошибка", () => {
    expect(() => loadMigrationConfig({ DATABASE_URL: DB })).toThrow(/MIGRATION_DATABASE_URL/);
  });

  it("приложение должно подключаться ролью app_api, а не владельцем", () => {
    expect(() =>
      loadMigrationConfig({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: OWNER }),
    ).toThrow(/app_api/);
  });

  it("пароль роли API — только печатные ASCII (так SCRAM-хэш совпадёт с проверкой сервера)", () => {
    const url = "postgres://app_api:%D0%BF%D0%B0%D1%80%D0%BE%D0%BB%D1%8C@127.0.0.1:5440/rasrochka";
    expect(() => loadMigrationConfig({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: url })).toThrow(
      /ASCII/,
    );
  });

  it("без пароля роли app_api — ошибка, а не роль с пустым паролем", () => {
    const url = "postgres://app_api@127.0.0.1:5440/rasrochka";
    expect(() => loadMigrationConfig({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: url })).toThrow(
      /нет пароля/,
    );
  });
});

describe("push (D-131)", () => {
  const APNS = { APNS_KEY_PATH: "/etc/rasrochka/apns.p8", APNS_KEY_ID: "ABCDE12345" };
  it("ключ APNs — все три вместе, иначе запуск падает", () => {
    expect(() => loadConfig({ ...REQ, ...APNS })).toThrow(/APNS_KEY_PATH/);
  });
  it("с ключом APNs нужен bundle id приложения магазина", () => {
    const keys = { ...REQ, ...APNS, APNS_TEAM_ID: "TEAM123456" };
    expect(() => loadConfig(keys)).toThrow(/APNS_BUNDLE_BUSINESS/);
    expect(
      loadConfig({ ...keys, APNS_BUNDLE_BUSINESS: "app.rasrochka.business" }).APNS_KEY_ID,
    ).toBe("ABCDE12345");
  });
});
