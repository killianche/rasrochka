// Сгенерированный клиент (@rasrochka/api-client) против настоящего API: buildApp
// слушает случайный порт поверх одноразовой базы. Ответы типизированы (это
// проверяет typecheck через expectTypeOf) и сверены схемами zod внутри SDK.
import { randomInt } from "node:crypto";
import type { AddressInfo } from "node:net";
import {
  configureApiClient,
  getHealth,
  getMe,
  refreshSession,
  startOtp,
  verifyOtp,
} from "@rasrochka/api-client";
import { afterAll, beforeAll, describe, expect, expectTypeOf, it } from "vitest";
import { type App, buildApp } from "../src/app";
import type { CodeOtpProvider } from "../src/auth/otp-provider";
import { AccessTokens } from "../src/auth/tokens";
import { TEST_JWT_SECRET, testConfig } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";

class CapturedCodes implements CodeOtpProvider {
  readonly method = "code";
  readonly name = "test-capture";
  readonly codes = new Map<string, string>();
  async send(phone: string, code: string): Promise<void> {
    this.codes.set(phone, code);
  }
}

let t: TestDatabase;
let app: App;
let baseUrl: string;
const codes = new CapturedCodes();

beforeAll(async () => {
  t = await createTestDatabase();
  app = buildApp({
    config: testConfig(t.appUrl),
    pool: t.appPool,
    otpProvider: codes,
    captcha: null,
  });
  await app.listen({ port: 0, host: "127.0.0.1" });
  baseUrl = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

describe("сгенерированный покупатель против API", () => {
  it("getHealth — типизированный ответ { status: 'ok', db: 'ok' }", async () => {
    configureApiClient({
      baseUrl,
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
    });
    const { data, response } = await getHealth();
    expect(response?.status).toBe(200);
    expect(data).toEqual({ status: "ok", db: "ok" });
    expectTypeOf(data).toEqualTypeOf<{ status: "ok"; db: "ok" } | undefined>();
  });

  it("ошибка приходит в формате API: неверный номер → auth.phone_invalid", async () => {
    configureApiClient({
      baseUrl,
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
    });
    const { error, response } = await startOtp({ body: { phone: "+74951234567" } });
    expect(response?.status).toBe(400);
    expect(error?.error.code).toBe("auth.phone_invalid");
  });

  it("вход через покупатель: код → токены → /me; истёкший access обновляется сам", async () => {
    const phone = `+7928${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
    let access: string | null = null;
    let refresh = "";
    let refreshed = 0;
    configureApiClient({
      baseUrl,
      getAccessToken: () => access,
      refreshAccessToken: async () => {
        refreshed += 1;
        const { data } = await refreshSession({ body: { refreshToken: refresh } });
        if (data === undefined) return null;
        access = data.accessToken;
        refresh = data.refreshToken;
        return access;
      },
    });

    const started = await startOtp({ body: { phone } });
    expect(started.data?.method).toBe("code");
    const otpId = started.data?.otpId as string;

    const verified = await verifyOtp({
      body: { otpId, code: codes.codes.get(phone), app: "client" },
    });
    expect(verified.response?.status).toBe(200);
    const tokens = verified.data;
    if (tokens === undefined || !("accessToken" in tokens)) throw new Error("ждали токены");
    expectTypeOf(tokens.user.phone).toEqualTypeOf<string>();
    refresh = tokens.refreshToken;

    // Приложение пролежало в фоне дольше 15 минут: access истёк.
    const [sid] = refresh.split(".");
    access = (
      await new AccessTokens(TEST_JWT_SECRET, () => Date.now() - 16 * 60_000).sign({
        userId: tokens.user.id,
        sessionId: sid as string,
        surface: "client",
      })
    ).token;

    const me = await getMe();
    expect(me.response?.status).toBe(200);
    expect(me.data?.user.phone).toBe(phone);
    expect(me.data?.surface).toBe("client");
    expect(refreshed).toBe(1);
  });
});
