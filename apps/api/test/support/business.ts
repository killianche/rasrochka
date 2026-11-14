// Вход в бизнес-кабинет для тестов маршрутов: код перехватывается, магазин
// регистрируется через API и выбирается — как это делает человек.
import { randomInt } from "node:crypto";
import { expect } from "vitest";
import { type App, type AppDeps, buildApp } from "../../src/app";
import type { CodeOtpProvider } from "../../src/auth/otp-provider";
import type { FileStorage } from "../../src/files/storage";
import { testConfig } from "./config";
import type { TestDatabase } from "./database";

/** Перехватывает коды, которые сервер отдал бы в SMS. */
export class CapturedCodes implements CodeOtpProvider {
  readonly method = "code";
  readonly name = "test-capture";
  private readonly codes = new Map<string, string>();
  async send(phone: string, code: string): Promise<void> {
    this.codes.set(phone, code);
  }
  codeFor(phone: string): string {
    const code = this.codes.get(phone);
    if (code === undefined) throw new Error(`кода для ${phone} не было`);
    return code;
  }
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
export const randomPhone = () => `+7928${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;

export interface Session {
  phone: string;
  userId: string;
  accessToken: string;
}

/** Файлы в памяти: тесты не оставляют следов на диске. */
export class MemoryStorage implements FileStorage {
  readonly files = new Map<string, Buffer>();
  async put(key: string, bytes: Buffer): Promise<void> {
    this.files.set(key, bytes);
  }
  async get(key: string): Promise<Buffer | null> {
    return this.files.get(key) ?? null;
  }
  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }
}

export async function startApp(
  t: TestDatabase,
  extra: Partial<Pick<AppDeps, "photoFetcher" | "sms" | "push" | "live" | "onlinePay">> & {
    env?: Record<string, string>;
  } = {},
): Promise<{ app: App; codes: CapturedCodes; storage: MemoryStorage }> {
  const codes = new CapturedCodes();
  const storage = new MemoryStorage();
  const { env, ...deps } = extra;
  const app = buildApp({
    config: testConfig(t.appUrl, env),
    pool: t.appPool,
    otpProvider: codes,
    captcha: null,
    auth: { callPollIntervalMs: 0 },
    storage,
    // Поток событий в тестах закрывается сам за доли секунды: обходы всех
    // маршрутов (матрица изоляции) не ждут его пятиминутного срока.
    live: { streamMaxSec: 0.05 },
    // Push в тестах не уходит в фоне; кому нужен — передаёт свой отправитель.
    push: null,
    ...deps,
  });
  await app.ready();
  return { app, codes, storage };
}

let ipCounter = 0;
/** Свой адрес на каждый вход: лимиты частоты не мешают соседним тестам. */
export const nextIp = (prefix = "10.40") => {
  ipCounter += 1;
  return `${prefix}.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
};

export async function login(
  app: App,
  codes: CapturedCodes,
  appName: "client" | "business" = "business",
  phone = randomPhone(),
): Promise<Session> {
  const ip = nextIp();
  const started = await app.inject({
    method: "POST",
    url: "/v1/auth/otp/start",
    payload: { phone },
    remoteAddress: ip,
  });
  expect(started.statusCode).toBe(200);
  const res = await app.inject({
    method: "POST",
    url: "/v1/auth/otp/verify",
    payload: { otpId: started.json().otpId, code: codes.codeFor(phone), app: appName },
    remoteAddress: ip,
  });
  expect(res.statusCode).toBe(200);
  const body = res.json<{ accessToken: string; user: { id: string } }>();
  return { phone, userId: body.user.id, accessToken: body.accessToken };
}

/** Токен с выбранным магазином. */
export async function switchOrg(app: App, session: Session, orgId: string): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/v1/auth/switch-org",
    headers: bearer(session.accessToken),
    payload: { orgId },
  });
  expect(res.statusCode).toBe(200);
  return res.json<{ accessToken: string }>().accessToken;
}

/** Новый владелец с новым магазином «на проверке»; токен — уже с магазином. */
export async function ownerWithStore(
  app: App,
  codes: CapturedCodes,
  name = "Электроника Назрань",
): Promise<Session & { orgId: string; orgToken: string }> {
  const owner = await login(app, codes);
  const res = await app.inject({
    method: "POST",
    url: "/v1/orgs",
    headers: bearer(owner.accessToken),
    payload: { kind: "store", name },
  });
  expect(res.statusCode).toBe(201);
  const orgId = res.json<{ org: { id: string } }>().org.id;
  return { ...owner, orgId, orgToken: await switchOrg(app, owner, orgId) };
}
