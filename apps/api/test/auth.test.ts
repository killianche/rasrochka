// Вход (E0.5, docs/12-api.md §2, docs/10-architecture.md §4.2): код и обратный
// звонок, токены, ротация refresh, выход, /me, выбор магазина, устройства.
// Провайдеры подменены: код перехватывается, звонок управляется тестом.
import { randomInt, randomUUID } from "node:crypto";
import { SESSION } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type App, buildApp } from "../src/app";
import type { CaptchaVerifier } from "../src/auth/captcha";
import {
  type CallOtpProvider,
  type CallStart,
  type CallStatus,
  type CodeOtpProvider,
  DevOtpProvider,
} from "../src/auth/otp-provider";
import { AccessTokens } from "../src/auth/tokens";
import type { Config } from "../src/config";
import { TEST_JWT_SECRET, testConfig } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";

/** Перехватывает коды, которые сервер отдал бы в SMS. */
class CapturedCodes implements CodeOtpProvider {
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

/** Обратный звонок, состояние которого задаёт тест. */
class ScriptedCall implements CallOtpProvider {
  readonly method = "call";
  readonly name = "test-call";
  next: CallStart = {
    ok: true,
    checkId: "check-1",
    callPhone: "78007779999",
    callPhonePretty: "8-800-777-9999",
  };
  state: CallStatus = "waiting";
  polled: string[] = [];
  async start(): Promise<CallStart> {
    return this.next;
  }
  async status(checkId: string): Promise<CallStatus> {
    this.polled.push(checkId);
    return this.state;
  }
}

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let ipCounter = 0;

/** Свой номер и адрес на каждый тест: лимиты частоты не мешают соседям. */
const randomPhone = () => `+7928${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
const nextIp = () => {
  ipCounter += 1;
  return `10.20.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
};
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function makeApp(
  options: {
    provider?: CodeOtpProvider | CallOtpProvider;
    captcha?: CaptchaVerifier | null;
    config?: Config;
  } = {},
): Promise<App> {
  const instance = buildApp({
    config: options.config ?? testConfig(t.appUrl),
    pool: t.appPool,
    otpProvider: options.provider ?? codes,
    captcha: options.captcha ?? null,
    auth: { callPollIntervalMs: 0 },
  });
  await instance.ready();
  return instance;
}

beforeAll(async () => {
  t = await createTestDatabase();
  codes = new CapturedCodes();
  app = await makeApp();
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

function start(phone: string, ip: string, target: App = app, extra: object = {}) {
  return target.inject({
    method: "POST",
    url: "/v1/auth/otp/start",
    payload: { phone, ...extra },
    remoteAddress: ip,
  });
}

function verify(payload: object, ip: string, target: App = app) {
  return target.inject({ method: "POST", url: "/v1/auth/otp/verify", payload, remoteAddress: ip });
}

interface LoggedIn {
  phone: string;
  ip: string;
  accessToken: string;
  refreshToken: string;
  user: { id: string; phone: string };
}

async function login(appName: "client" | "business" = "client", phone = randomPhone()) {
  const ip = nextIp();
  const started = await start(phone, ip);
  expect(started.statusCode).toBe(200);
  const res = await verify(
    { otpId: started.json().otpId, code: codes.codeFor(phone), app: appName },
    ip,
  );
  expect(res.statusCode).toBe(200);
  const body = res.json<Omit<LoggedIn, "phone" | "ip">>();
  return { ...body, phone, ip };
}

function refresh(refreshToken: string, extra: object = {}, ip = "127.0.0.1") {
  return app.inject({
    method: "POST",
    url: "/v1/auth/refresh",
    payload: { refreshToken, ...extra },
    remoteAddress: ip,
  });
}

function me(accessToken: string) {
  return app.inject({ method: "GET", url: "/v1/me", headers: bearer(accessToken) });
}

/** Сдвинуть прошлые запросы кода в прошлое — вместо ожидания минутами. */
async function agePhoneStarts(phone: string, interval: string) {
  await t.adminPool.query(
    `update otp_codes set created_at = created_at - $2::interval where phone = $1`,
    [phone, interval],
  );
}

async function createOrg(ownerId: string, memberStatus = "active") {
  const orgId = randomUUID();
  await t.adminPool.query(
    "insert into orgs (id, kind, name, status) values ($1, 'store', 'Синтетика Назрань', 'active')",
    [orgId],
  );
  await t.adminPool.query(
    "insert into org_members (org_id, user_id, role, status) values ($1, $2, 'cashier', $3)",
    [orgId, ownerId, memberStatus],
  );
  return orgId;
}

describe("POST /v1/auth/otp/start", () => {
  it("не мобильный номер РФ — 400 auth.phone_invalid", async () => {
    const res = await start("+74951234567", nextIp());
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("auth.phone_invalid");
  });

  it("код уходит провайдеру, в ответе его нет, в базе — только HMAC", async () => {
    const phone = randomPhone();
    const res = await start(`8 (928) ${phone.slice(5, 8)}-${phone.slice(8)}`, nextIp());
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toEqual({
      method: "code",
      otpId: expect.any(String),
      expiresInSec: 300,
      resendInSec: 60,
    });
    const code = codes.codeFor(phone);
    expect(res.body).not.toContain(code);
    const { rows } = await t.adminPool.query<{
      code_hash: string;
      attempts: number;
      phone: string;
    }>("select code_hash, attempts, phone from otp_codes where id = $1", [body.otpId]);
    expect(rows[0]?.phone).toBe(phone);
    expect(rows[0]?.attempts).toBe(0);
    expect(rows[0]?.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.code_hash).not.toContain(code);
  });

  it("повторный запрос раньше 60 секунд — 429 с Retry-After", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    expect((await start(phone, ip)).statusCode).toBe(200);
    const res = await start(phone, ip);
    expect(res.statusCode).toBe(429);
    const retry = Number(res.headers["retry-after"]);
    expect(retry).toBeGreaterThanOrEqual(55);
    expect(retry).toBeLessThanOrEqual(60);
    expect(res.json().error).toMatchObject({
      code: "auth.rate_limited",
      details: { retryInSec: retry },
    });
  });

  it("на номер не больше 3 кодов в час", async () => {
    const phone = randomPhone();
    for (let i = 0; i < 3; i++) {
      expect((await start(phone, nextIp())).statusCode).toBe(200);
      await agePhoneStarts(phone, "2 minutes");
    }
    const res = await start(phone, nextIp());
    expect(res.statusCode).toBe(429);
    // Самый старый из трёх был 6 минут назад: ждать ~54 минуты.
    const retry = Number(res.headers["retry-after"]);
    expect(retry).toBeGreaterThan(53 * 60);
    expect(retry).toBeLessThanOrEqual(54 * 60);
  });

  it("с одного адреса не больше 10 кодов в час", async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i++) expect((await start(randomPhone(), ip)).statusCode).toBe(200);
    const res = await start(randomPhone(), ip);
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(3500);
  });

  it("IPv6 считается по сети /56: соседние адреса делят лимит", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await start(randomPhone(), `2001:db8:77:${(i + 1).toString(16)}::1`);
      expect(res.statusCode).toBe(200);
    }
    const res = await start(randomPhone(), "2001:db8:77:ff::42");
    expect(res.statusCode).toBe(429);
  });
});

describe("devCode — только в разработке с провайдером dev", () => {
  const silentLog = { warn: () => undefined };

  it("NODE_ENV=development и провайдер dev — код в ответе, им можно войти", async () => {
    const dev = await makeApp({
      provider: new DevOtpProvider(silentLog),
      config: testConfig(t.appUrl, { NODE_ENV: "development", LOG_LEVEL: "silent" }),
    });
    try {
      const ip = nextIp();
      const started = await start(randomPhone(), ip, dev);
      expect(started.json().devCode).toMatch(/^\d{6}$/);
      const res = await verify(
        { otpId: started.json().otpId, code: started.json().devCode, app: "client" },
        ip,
        dev,
      );
      expect(res.statusCode).toBe(200);
    } finally {
      await dev.close();
    }
  });

  it.each([["production"], ["test"]])(
    "NODE_ENV=%s — devCode нет даже с провайдером dev",
    async (env) => {
      // В production loadConfig провайдер dev не пропустит; проверяем вторую линию обороны.
      const config = { ...testConfig(t.appUrl), NODE_ENV: env as Config["NODE_ENV"] };
      const other = await makeApp({ provider: new DevOtpProvider(silentLog), config });
      try {
        const res = await start(randomPhone(), nextIp(), other);
        expect(res.statusCode).toBe(200);
        expect(res.json()).not.toHaveProperty("devCode");
      } finally {
        await other.close();
      }
    },
  );
});

describe("POST /v1/auth/otp/verify — код", () => {
  it("верный код — токены; новый пользователь, личность ещё не привязана", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    const started = await start(phone, ip);
    const res = await verify(
      { otpId: started.json().otpId, code: codes.codeFor(phone), app: "client" },
      ip,
    );
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toEqual({
      accessToken: expect.any(String),
      accessExpiresAt: expect.any(String),
      refreshToken: expect.any(String),
      refreshExpiresAt: expect.any(String),
      user: { id: expect.any(String), phone },
      needsIdentityLink: true,
    });
    const accessMs = Date.parse(body.accessExpiresAt) - Date.now();
    expect(accessMs).toBeGreaterThan(14 * 60_000);
    expect(accessMs).toBeLessThanOrEqual(15 * 60_000);
    const refreshDays = (Date.parse(body.refreshExpiresAt) - Date.now()) / 86_400_000;
    expect(refreshDays).toBeGreaterThan(89.9);
    expect(refreshDays).toBeLessThanOrEqual(90);
    const { rows } = await t.adminPool.query(
      "select app, refresh_token_hash from sessions where user_id = $1",
      [body.user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].app).toBe("client");
    expect(body.refreshToken).not.toContain(rows[0].refresh_token_hash);
  });

  it("повторный вход с того же номера — тот же пользователь, новая сессия", async () => {
    const first = await login();
    await agePhoneStarts(first.phone, "2 minutes");
    const second = await login("client", first.phone);
    expect(second.user.id).toBe(first.user.id);
    const { rows } = await t.adminPool.query("select id from sessions where user_id = $1", [
      first.user.id,
    ]);
    expect(rows).toHaveLength(2);
  });

  it("неверный код — 400 auth.code_invalid и сколько попыток осталось", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    const started = await start(phone, ip);
    const wrong = codes.codeFor(phone) === "000000" ? "111111" : "000000";
    const res = await verify({ otpId: started.json().otpId, code: wrong, app: "client" }, ip);
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatchObject({
      code: "auth.code_invalid",
      details: { attemptsLeft: 4 },
    });
  });

  it("6-я попытка отклоняется даже с верным кодом", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    const { otpId } = (await start(phone, ip)).json();
    const right = codes.codeFor(phone);
    const wrong = right === "000000" ? "111111" : "000000";
    for (let left = 4; left >= 0; left--) {
      const res = await verify({ otpId, code: wrong, app: "client" }, ip);
      expect(res.json().error).toMatchObject({
        code: "auth.code_invalid",
        details: { attemptsLeft: left },
      });
    }
    const sixth = await verify({ otpId, code: right, app: "client" }, ip);
    expect(sixth.statusCode).toBe(400);
    expect(sixth.json().error.code).toBe("auth.attempts_exceeded");
    const { rows } = await t.adminPool.query("select attempts from otp_codes where id = $1", [
      otpId,
    ]);
    expect(rows[0].attempts).toBe(5);
  });

  it("просроченный код — 400 auth.code_expired", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    const { otpId } = (await start(phone, ip)).json();
    await t.adminPool.query(
      "update otp_codes set expires_at = now() - interval '1 second' where id = $1",
      [otpId],
    );
    const res = await verify({ otpId, code: codes.codeFor(phone), app: "client" }, ip);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("auth.code_expired");
  });

  it("код одноразовый: второй вход тем же кодом — 400 auth.otp_invalid", async () => {
    const phone = randomPhone();
    const ip = nextIp();
    const { otpId } = (await start(phone, ip)).json();
    const payload = { otpId, code: codes.codeFor(phone), app: "client" };
    expect((await verify(payload, ip)).statusCode).toBe(200);
    const again = await verify(payload, ip);
    expect(again.statusCode).toBe(400);
    expect(again.json().error.code).toBe("auth.otp_invalid");
  });

  it("неизвестная попытка входа — 400 auth.otp_invalid", async () => {
    const res = await verify({ otpId: randomUUID(), code: "123456", app: "client" }, nextIp());
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("auth.otp_invalid");
  });

  it("заблокированный пользователь не входит — 403 auth.account_blocked", async () => {
    const phone = randomPhone();
    await t.adminPool.query("insert into users (phone, status) values ($1, 'blocked')", [phone]);
    const ip = nextIp();
    const { otpId } = (await start(phone, ip)).json();
    const res = await verify({ otpId, code: codes.codeFor(phone), app: "client" }, ip);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.account_blocked");
  });
});

describe("POST /v1/auth/otp/verify — обратный звонок", () => {
  it("start выдаёт номер для звонка; до звонка — 202 ждём, после — токены", async () => {
    const call = new ScriptedCall();
    const callApp = await makeApp({ provider: call });
    try {
      const phone = randomPhone();
      const ip = nextIp();
      const started = await start(phone, ip, callApp);
      expect(started.statusCode).toBe(200);
      expect(started.json()).toEqual({
        method: "call",
        otpId: expect.any(String),
        expiresInSec: 300,
        resendInSec: 60,
        callPhone: "78007779999",
        callPhonePretty: "8-800-777-9999",
      });
      const { otpId } = started.json();
      const waiting = await verify({ otpId, app: "business" }, ip, callApp);
      expect(waiting.statusCode).toBe(202);
      expect(waiting.json()).toEqual({ status: "waiting", retryInSec: 3 });
      call.state = "confirmed";
      const done = await verify({ otpId, app: "business" }, ip, callApp);
      expect(done.statusCode).toBe(200);
      expect(done.json().user.phone).toBe(phone);
      expect(call.polled).toEqual(["check-1", "check-1"]);
    } finally {
      await callApp.close();
    }
  });

  it("звонка не было и проверка истекла у провайдера — 400 auth.code_expired", async () => {
    const call = new ScriptedCall();
    call.state = "expired";
    const callApp = await makeApp({ provider: call });
    try {
      const ip = nextIp();
      const { otpId } = (await start(randomPhone(), ip, callApp)).json();
      const res = await verify({ otpId, app: "client" }, ip, callApp);
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe("auth.code_expired");
    } finally {
      await callApp.close();
    }
  });

  it("провайдер недоступен — 503 auth.provider_unavailable, попытка всё равно засчитана", async () => {
    const call = new ScriptedCall();
    call.next = { ok: false, reason: "provider_error", code: 0 };
    const callApp = await makeApp({ provider: call });
    try {
      const phone = randomPhone();
      const ip = nextIp();
      const res = await start(phone, ip, callApp);
      expect(res.statusCode).toBe(503);
      expect(res.json().error.code).toBe("auth.provider_unavailable");
      expect((await start(phone, ip, callApp)).statusCode).toBe(429);
    } finally {
      await callApp.close();
    }
  });
});

describe("капча (Yandex SmartCaptcha, включается ключом)", () => {
  it("включена: без токена — 403 captcha_required, не прошла — 403 captcha_failed, прошла — код", async () => {
    const captcha: CaptchaVerifier = { verify: async (token) => token === "passed" };
    const guarded = await makeApp({ captcha });
    try {
      const none = await start(randomPhone(), nextIp(), guarded);
      expect(none.statusCode).toBe(403);
      expect(none.json().error.code).toBe("auth.captcha_required");
      const failed = await start(randomPhone(), nextIp(), guarded, { captchaToken: "robot" });
      expect(failed.statusCode).toBe(403);
      expect(failed.json().error.code).toBe("auth.captcha_failed");
      const passed = await start(randomPhone(), nextIp(), guarded, { captchaToken: "passed" });
      expect(passed.statusCode).toBe(200);
    } finally {
      await guarded.close();
    }
  });
});

describe("POST /v1/auth/refresh", () => {
  it("выдаёт новую пару; новый access работает", async () => {
    const session = await login();
    const res = await refresh(session.refreshToken);
    expect(res.statusCode).toBe(200);
    const next = res.json();
    expect(next.refreshToken).not.toBe(session.refreshToken);
    expect((await me(next.accessToken)).statusCode).toBe(200);
  });

  it("повтор старого refresh отзывает всю цепочку сессии", async () => {
    const session = await login();
    const rotated = (await refresh(session.refreshToken)).json();
    // Новый refresh уже в работе у владельца — значит, старый у кого-то другого.
    const next = (await refresh(rotated.refreshToken)).json();
    const reuse = await refresh(session.refreshToken);
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe("auth.refresh_reused");
    // Отозвана вся сессия: и свежий refresh, и свежий access больше не работают.
    const fresh = await refresh(next.refreshToken);
    expect(fresh.statusCode).toBe(401);
    expect(fresh.json().error.code).toBe("auth.session_revoked");
    expect((await me(next.accessToken)).statusCode).toBe(401);
  });

  it("мусор вместо refresh — 401 auth.refresh_invalid", async () => {
    const res = await refresh("not-a-refresh-token");
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("auth.refresh_invalid");
  });

  it("истёкшая сессия — 401 auth.session_expired", async () => {
    const session = await login();
    await t.adminPool.query(
      "update sessions set expires_at = now() - interval '1 second' where user_id = $1",
      [session.user.id],
    );
    const res = await refresh(session.refreshToken);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("auth.session_expired");
  });
});

// Разбор 2026-11-04-payments-and-session, угол 1 (D-078): ответ с новым refresh
// не дошёл (страницу обновили, пока шёл запрос) — тот же старый токен
// принимается один раз, недолго и только с того же адреса. Кража — нет.
describe("refresh: потерянный ответ и кража", () => {
  const sessionRow = async (token: string) =>
    (
      await t.adminPool.query(
        "select revoked_at is not null as revoked from sessions where id = $1",
        [token.split(".")[0]],
      )
    ).rows[0] as { revoked: boolean };

  it("ответ не дошёл: тот же refresh сразу ещё раз — новая пара, сессия жива, запись в аудите", async () => {
    const session = await login();
    const lost = await refresh(session.refreshToken);
    expect(lost.statusCode).toBe(200);
    const again = await refresh(session.refreshToken);
    expect(again.statusCode, again.body).toBe(200);
    const next = again.json();
    expect(next.refreshToken).not.toBe(lost.json().refreshToken);
    expect((await me(next.accessToken)).statusCode).toBe(200);
    expect((await refresh(next.refreshToken)).statusCode).toBe(200);
    expect((await sessionRow(next.refreshToken)).revoked).toBe(false);
    const { rows } = await t.adminPool.query(
      "select action, entity_id from audit_log where actor_user_id = $1 and action = 'auth.refresh_grace'",
      [session.user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].entity_id).toBe(session.refreshToken.split(".")[0]);
  });

  it("после повторного приёма самый первый токен — уже кража; заменённый — недолго принимается", async () => {
    const session = await login();
    const lost = (await refresh(session.refreshToken)).json();
    expect((await refresh(session.refreshToken)).statusCode).toBe(200);
    // Ответ «lost» мог дойти до другой вкладки — он только что заменён, принимается.
    const tab = await refresh(lost.refreshToken);
    expect(tab.statusCode, tab.body).toBe(200);
    // А самый первый токен заменён уже дважды — его повтор кража.
    const old = await refresh(session.refreshToken);
    expect(old.statusCode).toBe(401);
    expect(old.json().error.code).toBe("auth.refresh_reused");
  });

  it("повтор с другого адреса — кража: сессия отозвана", async () => {
    const session = await login();
    await refresh(session.refreshToken, {}, "10.77.0.1");
    const thief = await refresh(session.refreshToken, {}, "10.77.0.2");
    expect(thief.statusCode).toBe(401);
    expect(thief.json().error.code).toBe("auth.refresh_reused");
    expect((await sessionRow(session.refreshToken)).revoked).toBe(true);
  });

  it("повтор позже окна — кража: сессия отозвана", async () => {
    const session = await login();
    await refresh(session.refreshToken);
    await t.adminPool.query(
      "update sessions set rotated_at = now() - make_interval(secs => $2) where id = $1",
      [session.refreshToken.split(".")[0], SESSION.refreshReuseSec + 1],
    );
    const late = await refresh(session.refreshToken);
    expect(late.statusCode).toBe(401);
    expect(late.json().error.code).toBe("auth.refresh_reused");
  });

  it("второй повторный приём того же токена — кража", async () => {
    const session = await login();
    await refresh(session.refreshToken);
    expect((await refresh(session.refreshToken)).statusCode).toBe(200);
    const third = await refresh(session.refreshToken);
    expect(third.statusCode).toBe(401);
    expect(third.json().error.code).toBe("auth.refresh_reused");
  });

  it("выход только что заменённым токеном (другая вкладка обновила сессию) — сессия отозвана", async () => {
    const session = await login();
    const next = (await refresh(session.refreshToken)).json();
    const out = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      payload: { refreshToken: session.refreshToken },
    });
    expect(out.statusCode).toBe(204);
    expect((await sessionRow(session.refreshToken)).revoked).toBe(true);
    expect((await refresh(next.refreshToken)).json().error.code).toBe("auth.session_revoked");
  });

  it("адрес замены неизвестен — повтор не принимается", async () => {
    const session = await login();
    await refresh(session.refreshToken);
    await t.adminPool.query("update sessions set ip = null where id = $1", [
      session.refreshToken.split(".")[0],
    ]);
    const again = await refresh(session.refreshToken);
    expect(again.json().error.code).toBe("auth.refresh_reused");
  });

  it("два одновременных обновления одним токеном — оба получают пару, сессия жива", async () => {
    const session = await login();
    const [a, b] = await Promise.all([
      refresh(session.refreshToken),
      refresh(session.refreshToken),
    ]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect((await sessionRow(session.refreshToken)).revoked).toBe(false);
  });
});

describe("POST /v1/auth/logout", () => {
  it("отзывает сессию: ни refresh, ни access больше не работают", async () => {
    const session = await login();
    const res = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      payload: { refreshToken: session.refreshToken },
    });
    expect(res.statusCode).toBe(204);
    expect((await refresh(session.refreshToken)).statusCode).toBe(401);
    expect((await me(session.accessToken)).statusCode).toBe(401);
  });

  it("чужой или испорченный токен — тоже 204, но сессия жива", async () => {
    const session = await login();
    const [sid] = session.refreshToken.split(".");
    const res = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      payload: { refreshToken: `${sid}.${"x".repeat(43)}` },
    });
    expect(res.statusCode).toBe(204);
    expect((await me(session.accessToken)).statusCode).toBe(200);
  });
});

describe("access-токен и GET /v1/me", () => {
  it("без входа — 401 auth.required", async () => {
    const res = await app.inject({ method: "GET", url: "/v1/me" });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("auth.required");
  });

  it("истёкший access — 401 auth.token_expired", async () => {
    const session = await login();
    const [sid] = session.refreshToken.split(".");
    const old = await new AccessTokens(TEST_JWT_SECRET, () => Date.now() - 16 * 60_000).sign({
      userId: session.user.id,
      sessionId: sid as string,
      surface: "client",
    });
    const res = await me(old.token);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("auth.token_expired");
  });

  it("подделанный access (чужой секрет) — 401 auth.token_invalid", async () => {
    const session = await login();
    const [sid] = session.refreshToken.split(".");
    const forged = await new AccessTokens("attacker-synthetic-secret-0123456789abcdef").sign({
      userId: session.user.id,
      sessionId: sid as string,
      surface: "client",
    });
    const res = await me(forged.token);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("auth.token_invalid");
  });

  it("профиль, поверхность и магазины сотрудника", async () => {
    const session = await login("business");
    const orgId = await createOrg(session.user.id);
    const res = await me(session.accessToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      user: { id: session.user.id, phone: session.phone, displayName: null },
      surface: "business",
      org: null,
      orgs: [
        {
          id: orgId,
          name: "Синтетика Назрань",
          role: "cashier",
          status: "active",
          reviewNote: null,
        },
      ],
      platform: null,
      needsIdentityLink: true,
      features: { marketplace: true },
    });
  });
});

describe("POST /v1/auth/switch-org", () => {
  function switchOrg(accessToken: string, orgId: string) {
    return app.inject({
      method: "POST",
      url: "/v1/auth/switch-org",
      headers: bearer(accessToken),
      payload: { orgId },
    });
  }

  it("сотрудник выбирает свой магазин — в токене магазин и роль, они переживают refresh", async () => {
    const session = await login("business");
    const orgId = await createOrg(session.user.id);
    const res = await switchOrg(session.accessToken, orgId);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.org).toEqual({ id: orgId, role: "cashier" });
    expect((await me(body.accessToken)).json().org).toEqual({ id: orgId, role: "cashier" });
    const refreshed = await refresh(session.refreshToken, { orgId });
    expect(refreshed.statusCode).toBe(200);
    expect((await me(refreshed.json().accessToken)).json().org).toEqual({
      id: orgId,
      role: "cashier",
    });
  });

  it("чужой магазин — 403 auth.org_forbidden", async () => {
    const session = await login("business");
    const stranger = await login("business");
    const foreignOrg = await createOrg(stranger.user.id);
    const res = await switchOrg(session.accessToken, foreignOrg);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.org_forbidden");
    const viaRefresh = await refresh(session.refreshToken, { orgId: foreignOrg });
    expect(viaRefresh.statusCode).toBe(403);
  });

  it("клиентское приложение магазин не выбирает — 403 auth.wrong_surface", async () => {
    const session = await login("client");
    const orgId = await createOrg(session.user.id);
    const res = await switchOrg(session.accessToken, orgId);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.wrong_surface");
  });

  it("отключённого сотрудника старый токен магазина больше не пускает", async () => {
    const session = await login("business");
    const orgId = await createOrg(session.user.id);
    const { accessToken } = (await switchOrg(session.accessToken, orgId)).json();
    await t.adminPool.query("update org_members set status = 'disabled' where org_id = $1", [
      orgId,
    ]);
    const res = await me(accessToken);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.org_forbidden");
  });
});

describe("POST /v1/me/devices", () => {
  const device = (token: string) => ({
    provider: "rustore",
    token,
    app: "client",
    platform: "android",
    appVersion: "0.1.0",
  });

  it("повторная регистрация того же токена не плодит записи", async () => {
    const session = await login();
    const pushToken = `push-${randomUUID()}`;
    const first = await app.inject({
      method: "POST",
      url: "/v1/me/devices",
      headers: bearer(session.accessToken),
      payload: device(pushToken),
    });
    const second = await app.inject({
      method: "POST",
      url: "/v1/me/devices",
      headers: bearer(session.accessToken),
      payload: device(pushToken),
    });
    expect(first.statusCode).toBe(200);
    expect(second.json().deviceId).toBe(first.json().deviceId);
    const { rows } = await t.adminPool.query("select user_id from devices where push_token = $1", [
      pushToken,
    ]);
    expect(rows).toEqual([{ user_id: session.user.id }]);
  });

  it("токен устройства переходит к тому, кто вошёл на нём последним", async () => {
    const pushToken = `push-${randomUUID()}`;
    const a = await login();
    const b = await login();
    for (const s of [a, b]) {
      await app.inject({
        method: "POST",
        url: "/v1/me/devices",
        headers: bearer(s.accessToken),
        payload: device(pushToken),
      });
    }
    const { rows } = await t.adminPool.query("select user_id from devices where push_token = $1", [
      pushToken,
    ]);
    expect(rows).toEqual([{ user_id: b.user.id }]);
  });

  it("неизвестный провайдер push — 400 request.invalid; без входа — 401", async () => {
    const session = await login();
    const bad = await app.inject({
      method: "POST",
      url: "/v1/me/devices",
      headers: bearer(session.accessToken),
      payload: { ...device("t"), provider: "pigeon" },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe("request.invalid");
    const anonymous = await app.inject({
      method: "POST",
      url: "/v1/me/devices",
      payload: device("t"),
    });
    expect(anonymous.statusCode).toBe(401);
  });
});
