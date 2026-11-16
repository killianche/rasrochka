// Вход по демо-ссылке (просьба владельца 04.11.2026): только с DEMO_LOGIN=1 и
// не в production. Без флага адреса нет, в production сервер с флагом не
// стартует. Вход пишется как обычный: пользователь, отметка входа, сессия;
// у админа — второй шаг пройден и строка admin.login в аудите.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { DEMO_BUYER_LOGINS, DEMO_LOGINS } from "@rasrochka/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enrollAdmin } from "../scripts/admin-totp";
import type { App } from "../src/app";
import { loadConfig } from "../src/config";
import { SecretBox } from "../src/crypto/secret-box";
import {
  DEMO_BUYER_TARGETS,
  DEMO_BUYERS,
  DEMO_LOGIN_TARGETS,
  DEMO_PEOPLE,
  DEMO_STORES,
  freshDemoPhone,
} from "../src/demo/people";
import { bearer, type CapturedCodes, login, startApp, switchOrg } from "./support/business";
import { TEST_JWT_SECRET, TEST_OTP_SECRET } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEY = randomBytes(32).toString("base64");

let t: TestDatabase;
let demo: { app: App; codes: CapturedCodes };
let plain: App;

beforeAll(async () => {
  t = await createTestDatabase();
  demo = await startApp(t, {
    env: {
      DATA_ENCRYPTION_KEY: KEY,
      PASSPORT_HMAC_KEY: randomBytes(32).toString("base64"),
      DEMO_LOGIN: "1",
    },
  });
  ({ app: plain } = await startApp(t, { env: { DATA_ENCRYPTION_KEY: KEY } }));
  // Как сид демо: владелец регистрирует «Электронику», кассир в ней работает.
  const owner = await login(demo.app, demo.codes, "business", DEMO_PEOPLE.electroOwner.phone);
  const created = await demo.app.inject({
    method: "POST",
    url: "/v1/orgs",
    headers: bearer(owner.accessToken),
    payload: { kind: "store", name: DEMO_STORES.electronics },
  });
  expect(created.statusCode).toBe(201);
  const orgId = created.json<{ org: { id: string } }>().org.id;
  await switchOrg(demo.app, owner, orgId);
  const cashier = await login(demo.app, demo.codes, "business", DEMO_PEOPLE.cashier.phone);
  await t.adminPool.query(
    `insert into org_members (org_id, user_id, role, status, invited_by)
     values ($1, $2, 'cashier', 'active', $3)`,
    [orgId, cashier.userId, owner.userId],
  );
  await enrollAdmin(
    t.adminPool,
    new SecretBox(Buffer.from(KEY, "base64")),
    DEMO_PEOPLE.admin.phone,
    "superadmin",
  );
});

afterAll(async () => {
  await demo.app.close();
  await plain.close();
  await t.drop();
});

const demoLogin = (app: App, who: string) =>
  app.inject({ method: "POST", url: "/v1/auth/demo-login", payload: { who } });

describe("вход по демо-ссылке", () => {
  it("с to — сразу на страницу: договор по номеру, покупатель по фамилии; чужой сайт — нет", async () => {
    const go = (to: string) =>
      demo.app.inject({
        method: "POST",
        url: "/v1/auth/demo-login",
        payload: { who: "owner-electronics", to },
      });
    expect((await go("/clients?letter=V")).json().to).toBe("/clients?letter=V");
    expect((await go("https://evil.example/")).json().to).toBeNull();
    expect((await go("//evil.example/")).json().to).toBeNull();
    // Клиента с такой фамилией нет — подстановки нет; сам запрос не падает (роль API
    // читает людей только функциями базы).
    const noClient = await go("/contracts/new?client={client:Нетакого}");
    expect(noClient.statusCode, noClient.body).toBe(200);
    expect(noClient.json().to).toBeNull();
    // Договора с таким номером в магазине нет — подстановки нет, на главную.
    expect((await go("/contracts/{contract:Т-999999}")).json().to).toBeNull();
    // Без to — как раньше: to = null.
    expect((await demoLogin(demo.app, "owner-electronics")).json().to).toBeNull();
  });

  it("владелец входит сразу в свой магазин; вход записан как обычный", async () => {
    const res = await demoLogin(demo.app, "owner-electronics");
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.next).toBe("home");
    expect(body.orgId).toEqual(expect.any(String));
    const me = await demo.app.inject({
      method: "GET",
      url: "/v1/me",
      headers: bearer(body.accessToken),
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.phone).toBe(DEMO_PEOPLE.electroOwner.phone);
    expect(me.json().org).toEqual({ id: body.orgId, role: "owner" });
    // refresh этой сессии работает, как после входа по коду.
    const refreshed = await demo.app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: body.refreshToken, orgId: body.orgId },
    });
    expect(refreshed.statusCode).toBe(200);
    const { rows } = await t.adminPool.query(
      `select u.last_login_at is not null as logged, count(s.id)::int as sessions
         from users u join sessions s on s.user_id = u.id
        where u.phone = $1 group by u.last_login_at`,
      [DEMO_PEOPLE.electroOwner.phone],
    );
    expect(rows[0]).toMatchObject({ logged: true });
    expect(rows[0].sessions).toBeGreaterThanOrEqual(2);
  });

  it("кассир — в магазин с ролью кассира; продавец без магазина — на выбор", async () => {
    const cashier = (await demoLogin(demo.app, "cashier")).json();
    expect(cashier.orgId).toEqual(expect.any(String));
    // Человека ещё нет в базе — войти можно, магазин не выбран.
    const seller = (await demoLogin(demo.app, "seller")).json();
    expect(seller).toMatchObject({ orgId: null, next: "home" });
  });

  it("админ: второй шаг пройден, в аудите admin.login с пометкой ссылки", async () => {
    const res = await demoLogin(demo.app, "admin");
    expect(res.statusCode, res.body).toBe(200);
    const me = await demo.app.inject({
      method: "GET",
      url: "/v1/me",
      headers: bearer(res.json().accessToken),
    });
    expect(me.json().platform).toEqual({ role: "superadmin", secondStep: "verified" });
    const { rows } = await t.adminPool.query(
      `select a.meta from audit_log a join users u on u.id = a.actor_user_id
        where u.phone = $1 and a.action = 'admin.login'`,
      [DEMO_PEOPLE.admin.phone],
    );
    expect(rows).toContainEqual({ meta: { via: "demo_link" } });
  });

  it("новый человек — каждый раз свой номер и регистрация магазина", async () => {
    const a = (await demoLogin(demo.app, "new")).json();
    const b = (await demoLogin(demo.app, "new")).json();
    expect(a).toMatchObject({ next: "register", orgId: null });
    const phones = await Promise.all(
      [a, b].map(
        async (s) =>
          (
            await demo.app.inject({ method: "GET", url: "/v1/me", headers: bearer(s.accessToken) })
          ).json().user.phone,
      ),
    );
    expect(phones[0]).not.toBe(phones[1]);
    expect(phones[0]).toMatch(/^\+7999\d{7}$/);
  });

  it("на главной демо — кнопка на каждую роль и ни одной лишней", () => {
    const html = readFileSync(
      new URL("../../../deploy/demo/landing/index.html", import.meta.url),
      "utf8",
    );
    const links = (host: string) =>
      new Set([...html.matchAll(new RegExp(`${host}[^"]*/demo/([a-z-]+)"`, "g"))].map((m) => m[1]));
    expect([...links("rasrochka-kabinet")].sort()).toEqual([...DEMO_LOGINS].sort());
    // Покупатели — в приложении покупателя (E1.6).
    expect([...links("rasrochka-klient")].sort()).toEqual([...DEMO_BUYER_LOGINS].sort());
  });

  it("неизвестная роль — 400", async () => {
    expect((await demoLogin(demo.app, "root")).statusCode).toBe(400);
  });

  it("покупатель: сессия приложения покупателя, личность на этом входе подтверждена (D-079)", async () => {
    // Магазин заводит покупателя, как сид: номер и паспорт — из DEMO_BUYERS.
    const ownerToken = (await demoLogin(demo.app, "owner-electronics")).json<{
      accessToken: string;
    }>().accessToken;
    const b = DEMO_BUYERS.gazikov;
    const created = await demo.app.inject({
      method: "POST",
      url: "/v1/org/clients",
      headers: bearer(ownerToken),
      payload: {
        lastName: b.lastName,
        firstName: b.firstName,
        phone: b.phone,
        passport: b.passport,
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const res = await demoLogin(demo.app, "buyer");
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().next).toBe("client");
    const identity = await demo.app.inject({
      method: "GET",
      url: "/v1/me/identity",
      headers: bearer(res.json().accessToken),
    });
    expect(identity.json()).toMatchObject({ verified: true, linked: true });
    // Новый человек: рассрочек нет, подтверждать нечего.
    const fresh = await demoLogin(demo.app, "buyer-new");
    const none = await demo.app.inject({
      method: "GET",
      url: "/v1/me/identity",
      headers: bearer(fresh.json().accessToken),
    });
    expect(none.json()).toMatchObject({ verified: false, found: false });
  });

  it("каждая ссылка описана: кто, номер, магазин", () => {
    expect(Object.keys(DEMO_BUYER_TARGETS).sort()).toEqual([...DEMO_BUYER_LOGINS].sort());
    expect(Object.keys(DEMO_LOGIN_TARGETS).sort()).toEqual([...DEMO_LOGINS].sort());
    expect(freshDemoPhone(() => 0)).toBe("+79990000000");
  });
});

describe("в рабочем режиме входа по ссылке нет", () => {
  it("без флага адреса нет (404)", async () => {
    expect((await demoLogin(plain, "owner-electronics")).statusCode).toBe(404);
  });

  it("в production сервер с флагом не запускается", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://u:p@localhost:5432/db",
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: TEST_OTP_SECRET,
        SMSRU_API_ID: "x".repeat(32),
        FILES_DIR: "/tmp/files",
        DATA_ENCRYPTION_KEY: KEY,
        PASSPORT_HMAC_KEY: randomBytes(32).toString("base64"),
        DEMO_LOGIN: "1",
      }),
    ).toThrow(/DEMO_LOGIN/);
  });

  it("с настоящими SMS флаг не запускается и вне production", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "development",
        DATABASE_URL: "postgres://u:p@localhost:5432/db",
        JWT_SECRET: TEST_JWT_SECRET,
        OTP_SECRET: TEST_OTP_SECRET,
        SMSRU_API_ID: "x".repeat(32),
        DEMO_LOGIN: "1",
      }),
    ).toThrow(/DEMO_LOGIN/);
  });
});
