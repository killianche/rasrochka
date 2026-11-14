// E1.1б: вход админа платформы (второй шаг TOTP), проверка магазинов
// (/v1/admin/*, review_org), блокировка магазина в API и в RLS (Б-1, D-070,
// D-071) и демо-показ кода, которого нет в рабочем режиме.
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { totpCode, totpStep } from "../src/auth/totp";
import { loadConfig } from "../src/config";
import { SecretBox } from "../src/crypto/secret-box";
import { withRlsContext } from "../src/db/rls";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  randomPhone,
  type Session,
  startApp,
  switchOrg,
} from "./support/business";
import { TEST_JWT_SECRET, TEST_OTP_SECRET } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEY = randomBytes(32).toString("base64");
const box = new SecretBox(Buffer.from(KEY, "base64"));

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: { DATA_ENCRYPTION_KEY: KEY } }));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const call = (token: string, method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

/** Админ с выпущенным секретом; вход по номеру; второй шаг — по желанию. */
async function admin(
  role: "superadmin" | "moderator" | "support" | "finance",
  { verify = true }: { verify?: boolean } = {},
): Promise<Session & { secret: Buffer }> {
  const phone = randomPhone();
  const { secret } = await enrollAdmin(t.adminPool, box, phone, role);
  const session = await login(app, codes, "business", phone);
  if (verify) {
    const res = await call(session.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(secret, totpStep(Date.now())),
    });
    expect(res.statusCode, res.body).toBe(200);
  }
  return { ...session, secret };
}

/** Ещё один вход на тот же номер: лимит «код раз в минуту» тестам не нужен. */
async function relogin(phone: string): Promise<Session> {
  await t.adminPool.query("delete from otp_codes where phone = $1", [phone]);
  return login(app, codes, "business", phone);
}

const review = (token: string, orgId: string, action: string, reason?: string) =>
  call(token, "POST", `/v1/admin/orgs/${orgId}/review`, { action, ...(reason ? { reason } : {}) });

describe("второй шаг входа админа", () => {
  it("без кода роль платформы не действует; верный код открывает админку и пишет аудит", async () => {
    const a = await admin("moderator", { verify: false });
    const me = await call(a.accessToken, "GET", "/v1/me");
    expect(me.json().platform).toEqual({ role: "moderator", secondStep: "required" });
    const before = await call(a.accessToken, "GET", "/v1/admin/overview");
    expect(before.statusCode).toBe(403);
    expect(before.json().error.code).toBe("auth.second_step_required");

    const wrong = await call(a.accessToken, "POST", "/v1/auth/second-step", { code: "000000" });
    // Вероятность, что «000000» — верный код, ничтожна, но не ноль: тогда берём другой.
    if (wrong.statusCode === 200) throw new Error("случайно совпал код — перезапустите тест");
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error).toMatchObject({
      code: "auth.code_invalid",
      details: { attemptsLeft: 4 },
    });

    const code = totpCode(a.secret, totpStep(Date.now()));
    const ok = await call(a.accessToken, "POST", "/v1/auth/second-step", { code });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ platformRole: "moderator" });
    expect((await call(a.accessToken, "GET", "/v1/me")).json().platform.secondStep).toBe(
      "verified",
    );
    expect((await call(a.accessToken, "GET", "/v1/admin/overview")).statusCode).toBe(200);

    // Тот же код второй раз — отказ (перехваченный код не войдёт).
    const again = await call(a.accessToken, "POST", "/v1/auth/second-step", { code });
    expect(again.statusCode).toBe(400);
    expect(again.json().error.code).toBe("auth.code_reused");

    const { rows } = await t.adminPool.query(
      `select action, entity_id from audit_log where actor_user_id = $1 and action = 'admin.login'`,
      [a.userId],
    );
    expect(rows).toHaveLength(1);
    const attempts = await t.adminPool.query(
      `select ok from admin_totp_attempts where user_id = $1 order by id`,
      [a.userId],
    );
    expect(attempts.rows.map((r) => r.ok)).toEqual([false, true, false]);
  });

  it("5 неверных кодов за 15 минут — 429, даже верный код не проходит", async () => {
    const a = await admin("support", { verify: false });
    const good = totpCode(a.secret, totpStep(Date.now()));
    const bad = good === "111111" ? "222222" : "111111";
    for (let i = 0; i < 4; i++) {
      expect(
        (await call(a.accessToken, "POST", "/v1/auth/second-step", { code: bad })).statusCode,
      ).toBe(400);
    }
    // Пятая неудача отзывает сессию; новый вход по SMS не обнуляет окно 15 минут.
    expect(
      (await call(a.accessToken, "POST", "/v1/auth/second-step", { code: bad })).statusCode,
    ).toBe(401);
    const again = await relogin(a.phone);
    const limited = await call(again.accessToken, "POST", "/v1/auth/second-step", { code: good });
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("второй шаг через 12 часов просят снова", async () => {
    const a = await admin("superadmin");
    await t.adminPool.query(
      `update sessions set totp_verified_at = now() - interval '13 hours' where user_id = $1`,
      [a.userId],
    );
    expect((await call(a.accessToken, "GET", "/v1/me")).json().platform.secondStep).toBe(
      "required",
    );
    expect((await call(a.accessToken, "GET", "/v1/admin/orgs")).statusCode).toBe(403);
  });

  it("секрет из чужой строки (подмена в базе) не расшифровывается — входа нет", async () => {
    const a = await admin("superadmin", { verify: false });
    const other = await admin("superadmin", { verify: false });
    await t.adminPool.query(
      `update users set totp_secret_enc = (select totp_secret_enc from users where id = $2) where id = $1`,
      [a.userId, other.userId],
    );
    const res = await call(a.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(other.secret, totpStep(Date.now())),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.second_step_unavailable");
  });

  it("обычный сотрудник: platform = null, админка — 403", async () => {
    const owner = await ownerWithStore(app, codes);
    expect((await call(owner.orgToken, "GET", "/v1/me")).json().platform).toBeNull();
    expect((await call(owner.accessToken, "GET", "/v1/admin/orgs")).statusCode).toBe(403);
  });

  it("без ключа шифрования вход в админку закрыт", async () => {
    const plain = await startApp(t);
    try {
      const phone = randomPhone();
      await enrollAdmin(t.adminPool, box, phone, "superadmin");
      const s = await login(plain.app, plain.codes, "business", phone);
      const res = await plain.app.inject({
        method: "POST",
        url: "/v1/auth/second-step",
        headers: bearer(s.accessToken),
        payload: { code: "123456" },
      });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe("auth.second_step_unavailable");
    } finally {
      await plain.app.close();
    }
  });
});

describe("демо-показ кода второго шага", () => {
  it("с флагом демо код отдаётся только своему номеру и им можно войти", async () => {
    const demo = await startApp(t, { env: { DATA_ENCRYPTION_KEY: KEY, TOTP_DEMO_ON_SCREEN: "1" } });
    try {
      const phone = randomPhone();
      await enrollAdmin(t.adminPool, box, phone, "moderator");
      const s = await login(demo.app, demo.codes, "business", phone);
      const shown = await demo.app.inject({
        method: "GET",
        url: "/v1/auth/second-step/demo-code",
        headers: bearer(s.accessToken),
      });
      expect(shown.statusCode).toBe(200);
      const ok = await demo.app.inject({
        method: "POST",
        url: "/v1/auth/second-step",
        headers: bearer(s.accessToken),
        payload: { code: shown.json().code },
      });
      expect(ok.statusCode).toBe(200);
      // После входа показывается следующий код, не уже использованный.
      const next = await demo.app.inject({
        method: "GET",
        url: "/v1/auth/second-step/demo-code",
        headers: bearer(s.accessToken),
      });
      expect(next.json().code).not.toBe(shown.json().code);
      // Сотрудник без роли платформы кода не получает.
      const plain = await login(demo.app, demo.codes);
      const none = await demo.app.inject({
        method: "GET",
        url: "/v1/auth/second-step/demo-code",
        headers: bearer(plain.accessToken),
      });
      expect(none.statusCode).toBe(403);
    } finally {
      await demo.app.close();
    }
  });

  it("без флага адреса нет (404)", async () => {
    const a = await admin("superadmin", { verify: false });
    const res = await call(a.accessToken, "GET", "/v1/auth/second-step/demo-code");
    expect(res.statusCode).toBe(404);
  });

  it("в production сервер с флагом демо не запускается", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://u:p@localhost:5432/db",
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: TEST_OTP_SECRET,
        SMSRU_API_ID: "x".repeat(32),
        FILES_DIR: "/tmp/files",
        DATA_ENCRYPTION_KEY: KEY,
        TOTP_DEMO_ON_SCREEN: "1",
      }),
    ).toThrow(/TOTP_DEMO_ON_SCREEN/);
  });

  it("демо-флаг вместе с настоящими SMS не запускается и вне production", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "development",
        DATABASE_URL: "postgres://u:p@localhost:5432/db",
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: TEST_OTP_SECRET,
        SMSRU_API_ID: "x".repeat(32),
        TOTP_DEMO_ON_SCREEN: "1",
      }),
    ).toThrow(/провайдером кода dev/);
  });

  it("в production без ключа шифрования сервер не запускается", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://u:p@localhost:5432/db",
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: TEST_OTP_SECRET,
        SMSRU_API_ID: "x".repeat(32),
        FILES_DIR: "/tmp/files",
      }),
    ).toThrow(/DATA_ENCRYPTION_KEY/);
  });
});

describe("проверка магазинов", () => {
  it("открыть карточку магазина — запись в аудит «кто и когда смотрел»; в истории решений её нет (цикл 8, П-5)", async () => {
    const mod = await admin("moderator");
    const owner = await ownerWithStore(app, codes, "Аудит просмотров");
    const card = await call(mod.accessToken, "GET", `/v1/admin/orgs/${owner.orgId}`);
    expect(card.statusCode, card.body).toBe(200);
    // Сотрудники с ролью и входом (П-1): владелец — в списке.
    expect(card.json().staff).toEqual([
      expect.objectContaining({ phone: owner.phone, role: "owner", status: "active" }),
    ]);
    const again = await call(mod.accessToken, "GET", `/v1/admin/orgs/${owner.orgId}`);
    expect(again.json().history.map((h: { action: string }) => h.action)).not.toContain(
      "admin.org_view",
    );
    const audit = await call(mod.accessToken, "GET", `/v1/admin/audit?orgId=${owner.orgId}`);
    const views = audit
      .json()
      .items.filter((i: { action: string }) => i.action === "admin.org_view");
    expect(views).toHaveLength(2);
    expect(views[0]).toMatchObject({ actor: { phone: mod.phone } });
  });

  it("модератор подтверждает заявку: магазин работает, в аудите — кто и когда", async () => {
    const mod = await admin("moderator");
    const owner = await ownerWithStore(app, codes, "Дом и уют Карабулак");
    const list = await call(mod.accessToken, "GET", "/v1/admin/orgs?filter=pending");
    const item = list.json().items.find((o: { id: string }) => o.id === owner.orgId);
    expect(item).toMatchObject({ status: "pending", owner: { phone: owner.phone } });

    const res = await review(mod.accessToken, owner.orgId, "approve");
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ status: "active", reviewNote: null });
    expect(res.json().verifiedAt).not.toBeNull();
    expect(res.json().history[0]).toMatchObject({
      action: "org.approve",
      from: "pending",
      to: "active",
      actorPhone: mod.phone,
    });
    const me = await call(owner.accessToken, "GET", "/v1/me");
    expect(me.json().orgs[0]).toMatchObject({ status: "active", reviewNote: null });

    const audit = await call(mod.accessToken, "GET", `/v1/admin/audit?orgId=${owner.orgId}`);
    expect(audit.json().items.map((i: { action: string }) => i.action)).toEqual([
      "org.approve",
      "org.register",
    ]);
  });

  it("отклонение — только с причиной; её видит владелец, но не продавец; «вернуть» — снова на проверку", async () => {
    const mod = await admin("superadmin");
    const owner = await ownerWithStore(app, codes);
    const seller = await login(app, codes);
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')`,
      [owner.orgId, seller.userId],
    );
    expect((await review(mod.accessToken, owner.orgId, "reject")).statusCode).toBe(400);
    const res = await review(mod.accessToken, owner.orgId, "reject", "ИНН не совпадает с адресом");
    expect(res.json()).toMatchObject({
      status: "rejected",
      reviewNote: "ИНН не совпадает с адресом",
    });

    expect((await call(owner.accessToken, "GET", "/v1/me")).json().orgs[0]).toMatchObject({
      status: "rejected",
      reviewNote: "ИНН не совпадает с адресом",
    });
    expect((await call(seller.accessToken, "GET", "/v1/me")).json().orgs[0]).toMatchObject({
      status: "rejected",
      reviewNote: null,
    });
    // Отклонённый магазин — только чтение.
    const sellerToken = await switchOrg(app, seller, owner.orgId);
    expect((await call(sellerToken, "GET", "/v1/org/products")).statusCode).toBe(200);
    const write = await call(sellerToken, "POST", "/v1/org/products", {
      title: "Утюг",
      priceKop: 500_000,
    });
    expect(write.statusCode).toBe(403);
    expect(write.json().error.code).toBe("org.read_only");

    const back = await review(mod.accessToken, owner.orgId, "restore");
    expect(back.json()).toMatchObject({ status: "pending", reviewNote: null });
  });

  it("повторная заявка с ИНН заблокированного магазина — предупреждение в карточке", async () => {
    const mod = await admin("moderator");
    const first = await login(app, codes);
    const register = (token: string, name: string) =>
      call(token, "POST", "/v1/orgs", { kind: "store", name, inn: "0601999999" });
    const a = (await register(first.accessToken, "Техно Назрань")).json().org.id;
    await review(mod.accessToken, a, "block", "Обман покупателей");
    const second = await login(app, codes);
    const b = (await register(second.accessToken, "Техно Назрань 2")).json().org.id;
    const card = await call(mod.accessToken, "GET", `/v1/admin/orgs/${b}`);
    expect(card.json().innMatches).toEqual([{ id: a, name: "Техно Назрань", status: "blocked" }]);
  });

  it("невозможный переход — 409; поддержка и финансы только смотрят", async () => {
    const mod = await admin("moderator");
    const owner = await ownerWithStore(app, codes);
    expect((await review(mod.accessToken, owner.orgId, "restore")).statusCode).toBe(409);
    for (const role of ["support", "finance"] as const) {
      const viewer = await admin(role);
      expect(
        (await call(viewer.accessToken, "GET", `/v1/admin/orgs/${owner.orgId}`)).statusCode,
      ).toBe(200);
      const res = await review(viewer.accessToken, owner.orgId, "approve");
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe("admin.role_forbidden");
    }
    expect(
      (await call(mod.accessToken, "GET", `/v1/admin/orgs/${crypto.randomUUID()}`)).statusCode,
    ).toBe(404);
  });

  it("review_org в базе: не с поверхности admin и без нужной роли — отказ", async () => {
    const owner = await ownerWithStore(app, codes);
    const support = await admin("support");
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) =>
          tx.execute(
            sql`select public.review_org(${owner.orgId}, 'approve', null, null, (select id from sessions where user_id = ${support.userId} limit 1))`,
          ),
      ),
      "42501",
    );
    await expectPgError(
      withRlsContext(t.appDb, { userId: support.userId, orgId: null, surface: "admin" }, (tx) =>
        tx.execute(
          sql`select public.review_org(${owner.orgId}, 'approve', null, null, (select id from sessions where user_id = ${support.userId} limit 1))`,
        ),
      ),
      "42501",
    );
    // Модератор, у которого второй шаг устарел, в базе тоже не решает.
    const mod = await admin("moderator");
    await t.adminPool.query(
      `update sessions set totp_verified_at = now() - interval '13 hours' where user_id = $1`,
      [mod.userId],
    );
    await expectPgError(
      withRlsContext(t.appDb, { userId: mod.userId, orgId: null, surface: "admin" }, (tx) =>
        tx.execute(
          sql`select public.review_org(${owner.orgId}, 'approve', null, null, (select id from sessions where user_id = ${mod.userId} limit 1))`,
        ),
      ),
      "42501",
    );
    // Прямое обновление статуса с поверхности admin больше не проходит (политика снята).
    const updated = await withRlsContext(
      t.appDb,
      { userId: support.userId, orgId: null, surface: "admin" },
      (tx) =>
        tx.execute(
          sql`update orgs set status = 'active', showcase_trusted = true where id = ${owner.orgId}`,
        ),
    );
    expect(updated.rowCount).toBe(0);
  });
});

describe("второй шаг: перебор, другие сессии, смена адреса, снятие роли", () => {
  it("5 неверных кодов — сессия отозвана, пишется аудит; 20 за сутки — вход закрыт до нового выпуска", async () => {
    const a = await admin("moderator", { verify: false });
    const good = totpCode(a.secret, totpStep(Date.now()));
    const bad = good === "111111" ? "222222" : "111111";
    for (let i = 0; i < 4; i++) {
      expect(
        (await call(a.accessToken, "POST", "/v1/auth/second-step", { code: bad })).statusCode,
      ).toBe(400);
    }
    const fifth = await call(a.accessToken, "POST", "/v1/auth/second-step", { code: bad });
    expect(fifth.statusCode).toBe(401);
    expect((await call(a.accessToken, "GET", "/v1/me")).statusCode).toBe(401);
    const { rows } = await t.adminPool.query(
      `select count(*)::int as n from audit_log where actor_user_id = $1 and action = 'admin.second_step_failed'`,
      [a.userId],
    );
    expect(rows[0].n).toBe(5);

    // Суточный потолок: 20 неудач (считаем и старые, вне окна 15 минут; код выпущен раньше них).
    await t.adminPool.query(
      `update users set totp_issued_at = now() - interval '1 day' where id = $1`,
      [a.userId],
    );
    await t.adminPool.query(
      `insert into admin_totp_attempts (user_id, session_id, ok, created_at)
       select $1, (select id from sessions where user_id = $1 limit 1), false, now() - interval '2 hours'
         from generate_series(1, 15)`,
      [a.userId],
    );
    const again = await relogin(a.phone);
    const locked = await call(again.accessToken, "POST", "/v1/auth/second-step", { code: good });
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe("auth.second_step_locked");
    // Новый выпуск кода на сервере снимает блокировку.
    const { secret } = await enrollAdmin(t.adminPool, box, a.phone, "moderator");
    const ok = await call(again.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(secret, totpStep(Date.now())),
    });
    expect(ok.statusCode).toBe(200);
  });

  it("второй шаг одной сессии не открывает админку другой; два входа одним кодом — только один", async () => {
    const a = await admin("superadmin", { verify: false });
    const other = await relogin(a.phone);
    const code = totpCode(a.secret, totpStep(Date.now()));
    const [first, second] = await Promise.all([
      call(a.accessToken, "POST", "/v1/auth/second-step", { code }),
      call(other.accessToken, "POST", "/v1/auth/second-step", { code }),
    ]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 400]);
    const winner = first.statusCode === 200 ? a : other;
    const loser = first.statusCode === 200 ? other : a;
    expect((await call(winner.accessToken, "GET", "/v1/admin/overview")).statusCode).toBe(200);
    expect((await call(loser.accessToken, "GET", "/v1/admin/overview")).statusCode).toBe(403);
  });

  it("refresh с того же адреса сохраняет второй шаг, с другого — просит код снова", async () => {
    const phone = randomPhone();
    const { secret } = await enrollAdmin(t.adminPool, box, phone, "moderator");
    const ip = "10.77.0.1";
    const started = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/start",
      payload: { phone },
      remoteAddress: ip,
    });
    const verified = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/verify",
      payload: { otpId: started.json().otpId, code: codes.codeFor(phone), app: "business" },
      remoteAddress: ip,
    });
    const { accessToken, refreshToken } = verified.json();
    const step = await app.inject({
      method: "POST",
      url: "/v1/auth/second-step",
      headers: bearer(accessToken),
      payload: { code: totpCode(secret, totpStep(Date.now())) },
      remoteAddress: ip,
    });
    expect(step.statusCode).toBe(200);
    const refresh = (token: string, from: string) =>
      app.inject({
        method: "POST",
        url: "/v1/auth/refresh",
        payload: { refreshToken: token },
        remoteAddress: from,
      });
    const same = await refresh(refreshToken, ip);
    const me1 = await call(same.json().accessToken, "GET", "/v1/me");
    expect(me1.json().platform.secondStep).toBe("verified");
    const moved = await refresh(same.json().refreshToken, "10.77.9.9");
    const me2 = await call(moved.json().accessToken, "GET", "/v1/me");
    expect(me2.json().platform.secondStep).toBe("required");
  });

  it("роль сняли командой — админка закрыта сразу, в той же сессии", async () => {
    const a = await admin("superadmin");
    expect((await call(a.accessToken, "GET", "/v1/admin/overview")).statusCode).toBe(200);
    await t.adminPool.query(
      `update users set platform_role = null, totp_secret_enc = null where id = $1`,
      [a.userId],
    );
    expect((await call(a.accessToken, "GET", "/v1/admin/overview")).statusCode).toBe(403);
  });

  it("админ — сотрудник магазина: по своему магазину решить не может", async () => {
    const owner = await ownerWithStore(app, codes);
    const { secret } = await enrollAdmin(t.adminPool, box, owner.phone, "moderator");
    const step = await call(owner.accessToken, "POST", "/v1/auth/second-step", {
      code: totpCode(secret, totpStep(Date.now())),
    });
    expect(step.statusCode).toBe(200);
    const res = await review(owner.accessToken, owner.orgId, "approve");
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("admin.review_forbidden");
  });
});

describe("блокировка магазина (Б-1)", () => {
  it("продавец заблокированного магазина ничего не может в нём, а во втором магазине работает", async () => {
    const mod = await admin("moderator");
    const a = await ownerWithStore(app, codes, "Электроника Назрань");
    const b = await ownerWithStore(app, codes, "Мебель Магас");
    const seller = await login(app, codes);
    for (const orgId of [a.orgId, b.orgId]) {
      await t.adminPool.query(
        `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')`,
        [orgId, seller.userId],
      );
    }
    const tokenA = await switchOrg(app, seller, a.orgId);
    const tokenB = await switchOrg(app, seller, b.orgId);
    expect(
      (await call(tokenA, "POST", "/v1/org/products", { title: "Утюг", priceKop: 500_000 }))
        .statusCode,
    ).toBe(201);

    const blocked = await review(mod.accessToken, a.orgId, "block", "Жалобы покупателей, проверка");
    expect(blocked.json()).toMatchObject({ status: "blocked" });

    // Уже выданный токен с магазином A — отказ на любой запрос.
    for (const [method, url] of [
      ["GET", "/v1/org/products"],
      ["GET", "/v1/me"],
      ["POST", "/v1/org/products"],
    ] as const) {
      const res = await call(
        tokenA,
        method,
        url,
        method === "POST" ? { title: "Плита", priceKop: 900_000 } : undefined,
      );
      expect(res.statusCode, `${method} ${url}`).toBe(403);
      expect(res.json().error.code).toBe("auth.org_blocked");
    }
    // Выбрать магазин A заново нельзя ни выбором, ни через обновление токена.
    const sw = await call(seller.accessToken, "POST", "/v1/auth/switch-org", { orgId: a.orgId });
    expect(sw.json().error.code).toBe("auth.org_blocked");
    // Во втором магазине — как раньше.
    expect((await call(tokenB, "GET", "/v1/org/products")).statusCode).toBe(200);
    expect(
      (await call(tokenB, "POST", "/v1/org/products", { title: "Стул", priceKop: 400_000 }))
        .statusCode,
    ).toBe(201);
    // В списке магазинов он виден со статусом — без причины (её видит владелец).
    const me = await call(seller.accessToken, "GET", "/v1/me");
    expect(me.json().orgs.find((o: { id: string }) => o.id === a.orgId)).toMatchObject({
      status: "blocked",
      reviewNote: null,
    });
    expect((await call(a.accessToken, "GET", "/v1/me")).json().orgs[0].reviewNote).toBe(
      "Жалобы покупателей, проверка",
    );

    // «Вернуть»: магазин уже не был проверен (pending до блока) — снова на проверку.
    expect((await review(mod.accessToken, a.orgId, "restore")).json().status).toBe("pending");
    expect(
      (await call(seller.accessToken, "POST", "/v1/auth/switch-org", { orgId: a.orgId }))
        .statusCode,
    ).toBe(200);
  });

  it("RLS: заблокированный магазин в контексте — пусто и запись запрещена; приостановленный — только чтение", async () => {
    const owner = await ownerWithStore(app, codes);
    expect(
      (await call(owner.orgToken, "POST", "/v1/org/products", { title: "Утюг", priceKop: 500_000 }))
        .statusCode,
    ).toBe(201);
    const ctx = { userId: owner.userId, orgId: owner.orgId, surface: "business" as const };
    const count = () =>
      withRlsContext(t.appDb, ctx, async (tx) => {
        const res = await tx.execute<{ n: number }>(sql`select count(*)::int as n from products`);
        return res.rows[0]?.n;
      });
    const insert = () =>
      withRlsContext(t.appDb, ctx, (tx) =>
        tx.execute(sql`insert into products (org_id, title, price, sku)
                       values (${owner.orgId}, 'Плита', 900000, 'T-9')`),
      );
    expect(await count()).toBe(1);

    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    expect(await count()).toBe(1);
    await expectPgError(insert(), "42501");
    const updated = await withRlsContext(t.appDb, ctx, (tx) =>
      tx.execute(sql`update products set title = 'Утюг 2' where org_id = ${owner.orgId}`),
    );
    expect(updated.rowCount).toBe(0);
    // Через API: читать можно, менять — нет, расчёт по условиям — можно.
    expect((await call(owner.orgToken, "GET", "/v1/org/products")).statusCode).toBe(200);
    expect(
      (
        await call(owner.orgToken, "POST", "/v1/org/products", {
          title: "Плита",
          priceKop: 900_000,
        })
      ).json().error.code,
    ).toBe("org.read_only");

    await t.adminPool.query(`update orgs set status = 'blocked' where id = $1`, [owner.orgId]);
    expect(await count()).toBe(0);
    await expectPgError(insert(), "42501");
    // Клиентов блокировка магазина не касается: их поверхность ограничения не получает.
    const client = await withRlsContext(
      t.appDb,
      { userId: owner.userId, orgId: null, surface: "client" },
      async (tx) =>
        (await tx.execute(sql`select count(*)::int as n from orgs where id = ${owner.orgId}`))
          .rows[0],
    );
    expect(client).toEqual({ n: 1 });
  });
});

describe("«Люди» (03 1.20, цикл 8)", () => {
  async function person(last: string, first: string, phone: string) {
    const { rows } = await t.adminPool.query<{ id: string }>(
      "insert into persons (last_name, first_name, birth_date) values ($1, $2, '1990-03-02') returning id",
      [last, first],
    );
    const id = String(rows[0]?.id);
    await t.adminPool.query(
      "insert into person_phones (person_id, phone, is_primary) values ($1, $2, true)",
      [id, phone],
    );
    return id;
  }

  it("номер или ФИО (Ӏ = I); карточка с кодами без самих кодов; поиск и просмотр — в аудит", async () => {
    const support = await admin("support");
    const id = await person("ГӀазикова", "Лейла", "+79381112233");
    await t.adminPool.query(
      "insert into otp_codes (phone, purpose, code_hash, expires_at, attempts) values ($1, 'login', 'секрет-хэш', now() - interval '1 minute', 1)",
      ["+79381112233"],
    );
    const byPhone = await call(
      support.accessToken,
      "GET",
      `/v1/admin/people?q=${encodeURIComponent("8 938 111-22-33")}`,
    );
    expect(byPhone.statusCode, byPhone.body).toBe(200);
    expect(byPhone.json()).toMatchObject({ kind: "phone" });
    expect(byPhone.json().items.map((p: { id: string }) => p.id)).toContain(id);
    const byName = await call(
      support.accessToken,
      "GET",
      `/v1/admin/people?q=${encodeURIComponent("гIазикова")}`,
    );
    expect(byName.json().items.map((p: { id: string }) => p.id)).toContain(id);

    const card = await call(support.accessToken, "GET", `/v1/admin/people/${id}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json()).toMatchObject({
      lastName: "ГӀазикова",
      phones: ["+79381112233"],
      hasApp: false,
    });
    expect(card.json().codes[0]).toMatchObject({ purpose: "login", state: "expired", attempts: 1 });
    expect(card.body).not.toContain("секрет-хэш");

    const audit = await call(support.accessToken, "GET", "/v1/admin/audit?action=admin.");
    const actions = audit.json().items.map((i: { action: string }) => i.action);
    expect(actions).toContain("admin.person_view");
    expect(actions).toContain("admin.person_search");
    expect(actions.every((a: string) => a.startsWith("admin."))).toBe(true);
    // В аудите — не сам запрос (номер), а только вид поиска.
    expect(JSON.stringify(audit.json())).not.toContain("111-22-33");
  });

  it("сотрудник магазина — 403; функция базы мимо админки — отказ; неизвестный — 404", async () => {
    const owner = await ownerWithStore(app, codes, "Не админ");
    expect((await call(owner.orgToken, "GET", "/v1/admin/people?q=Евлоева")).statusCode).toBe(403);
    await expectPgError(
      (async () => {
        const c = await t.adminPool.connect();
        try {
          await c.query("begin");
          await c.query("set local role app_api");
          await c.query(
            "select set_config('app.user_id', $1, true), set_config('app.surface', 'business', true)",
            [owner.userId],
          );
          await c.query("select public.admin_people_search('Евлоева', null)");
        } finally {
          await c.query("rollback").catch(() => undefined);
          c.release();
        }
      })(),
      "42501",
    );
    const support = await admin("support");
    expect(
      (
        await call(
          support.accessToken,
          "GET",
          "/v1/admin/people/0190a000-0000-7000-8000-000000000000",
        )
      ).statusCode,
    ).toBe(404);
  });
});
