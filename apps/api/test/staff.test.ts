// «Сотрудники» (E1.8, D-082): приглашение по номеру → вход по этому номеру →
// «Принять»; смена роли; отключение — отказ на следующем же запросе; последний
// владелец; лимит приглашений; аудит «было / стало»; имя в кассе. Права по
// ролям на все маршруты — матрица изоляции (isolation-matrix.test.ts).
import { STAFF } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  randomPhone,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

type Method = "GET" | "POST" | "PUT" | "DELETE";
const call = (token: string, method: Method, url: string, payload?: object) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

async function shop() {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  return owner;
}

const audit = async (orgId: string, action: string) =>
  (
    await t.adminPool.query(
      "select meta from audit_log where actor_org_id = $1 and action = $2 order by id",
      [orgId, action],
    )
  ).rows.map((r) => r.meta);

describe("приглашение и ответ", () => {
  it("пригласить кассира → войти по номеру → «Вас пригласили» → принять → работает по роли", async () => {
    const owner = await shop();
    const phone = randomPhone();
    const national = `8 ${phone.slice(2, 5)} ${phone.slice(5, 8)}-${phone.slice(8, 10)}-${phone.slice(10)}`;
    const inv = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone: national,
      role: "cashier",
      name: "Тимур А.",
    });
    expect(inv.statusCode, inv.body).toBe(200);
    expect(inv.json().again).toBe(false);
    // Тот же номер ещё раз — то же приглашение, новая роль; дубликата нет.
    const again = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone,
      role: "manager",
    });
    expect(again.json()).toEqual({ id: inv.json().id, again: true });
    const back = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone,
      role: "cashier",
    });
    expect(back.json().id).toBe(inv.json().id);
    const staff = (await call(owner.orgToken, "GET", "/v1/org/staff")).json();
    expect(staff.invites).toHaveLength(1);
    expect(staff.invites[0]).toMatchObject({ role: "cashier", name: "Тимур А." });
    expect(staff.invites[0].phoneMasked).toMatch(/^\+7 \(\d{3}\) •••-••-\d{2}$/);
    expect(staff.members).toEqual([expect.objectContaining({ role: "owner", isMe: true })]);

    // Приглашённый входит по этому номеру.
    const person = await login(app, codes, "business", phone);
    const mine = (await call(person.accessToken, "GET", "/v1/me/invites")).json();
    expect(mine.items).toEqual([
      expect.objectContaining({ id: inv.json().id, orgId: owner.orgId, role: "cashier" }),
    ]);
    const ok = await call(person.accessToken, "POST", `/v1/me/invites/${inv.json().id}/accept`);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ orgId: owner.orgId, already: false });
    // Повтор — тот же ответ.
    expect(
      (await call(person.accessToken, "POST", `/v1/me/invites/${inv.json().id}/accept`)).json(),
    ).toEqual({
      orgId: owner.orgId,
      already: true,
    });
    expect((await call(person.accessToken, "GET", "/v1/me/invites")).json().items).toEqual([]);

    const cashierToken = await switchOrg(app, person, owner.orgId);
    expect((await call(cashierToken, "GET", "/v1/org/today")).statusCode).toBe(200);
    // Кассир — по своей роли: сотрудников и условий не меняет.
    expect((await call(cashierToken, "GET", "/v1/org/staff")).statusCode).toBe(403);
    expect((await call(cashierToken, "POST", "/v1/org/tariffs", {})).statusCode).toBe(403);
    // Имя из приглашения — в «Сотрудниках» и кассе.
    const members = (await call(owner.orgToken, "GET", "/v1/org/staff")).json().members;
    expect(members).toContainEqual(
      expect.objectContaining({
        userId: person.userId,
        name: "Тимур А.",
        role: "cashier",
        status: "active",
      }),
    );
    expect(await audit(owner.orgId, "staff.invite")).toEqual([
      expect.objectContaining({ from: null, to: "cashier", again: false }),
      expect.objectContaining({ from: "cashier", to: "manager", again: true }),
      expect.objectContaining({ from: "manager", to: "cashier", again: true }),
    ]);
    expect(
      (
        await t.adminPool.query(
          "select meta from audit_log where action = 'staff.accept' and actor_user_id = $1",
          [person.userId],
        )
      ).rows[0].meta,
    ).toMatchObject({ from: "none", to: "active", role: "cashier" });
  });

  it("отказ — приглашение закрыто; чужое приглашение — как несуществующее; уже работающий — 409", async () => {
    const owner = await shop();
    const phone = randomPhone();
    const id = (
      await call(owner.orgToken, "POST", "/v1/org/staff/invites", { phone, role: "viewer" })
    ).json().id;
    const stranger = await login(app, codes, "business");
    expect(
      (await call(stranger.accessToken, "POST", `/v1/me/invites/${id}/accept`)).statusCode,
    ).toBe(404);
    const person = await login(app, codes, "business", phone);
    expect(
      (await call(person.accessToken, "POST", `/v1/me/invites/${id}/decline`)).statusCode,
    ).toBe(200);
    const late = await call(person.accessToken, "POST", `/v1/me/invites/${id}/accept`);
    expect(late.statusCode).toBe(409);
    expect(late.json().error.code).toBe("staff.invite_closed");
    // Приглашение нельзя увидеть и отозвать из чужого магазина.
    const other = await shop();
    expect((await call(other.orgToken, "DELETE", `/v1/org/staff/invites/${id}`)).statusCode).toBe(
      404,
    );
    // Покупательское приложение приглашения не видит.
    await t.adminPool.query("delete from otp_codes where phone = $1", [phone]);
    const buyer = await login(app, codes, "client", phone);
    expect((await call(buyer.accessToken, "GET", "/v1/me/invites")).statusCode).toBe(403);
    // Владелец сам себя — уже работает.
    const self = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone: owner.phone,
      role: "manager",
    });
    expect(self.statusCode).toBe(409);
    expect(self.json().error.code).toBe("staff.already_member");
  });

  it("владельцем приглашением не сделать (D-082); лимит приглашений в сутки", async () => {
    const owner = await shop();
    const asOwner = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone: randomPhone(),
      role: "owner",
    });
    expect(asOwner.statusCode).toBe(400);
    for (let i = 0; i < STAFF.invitesPerDay; i++) {
      const r = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
        phone: randomPhone(),
        role: "viewer",
      });
      expect(r.statusCode, r.body).toBe(200);
    }
    const over = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone: randomPhone(),
      role: "viewer",
    });
    expect(over.statusCode).toBe(429);
    expect(over.json().error.code).toBe("staff.too_many_invites");
  });
});

describe("роль и доступ", () => {
  async function withCashier() {
    const owner = await shop();
    const phone = randomPhone();
    const id = (
      await call(owner.orgToken, "POST", "/v1/org/staff/invites", { phone, role: "cashier" })
    ).json().id;
    const person = await login(app, codes, "business", phone);
    await call(person.accessToken, "POST", `/v1/me/invites/${id}/accept`);
    return { owner, person, token: await switchOrg(app, person, owner.orgId) };
  }

  it("отключить — открытая сессия сотрудника получает отказ на следующем запросе", async () => {
    const { owner, person, token } = await withCashier();
    expect((await call(token, "GET", "/v1/org/today")).statusCode).toBe(200);
    const off = await call(owner.orgToken, "POST", `/v1/org/staff/${person.userId}/disable`);
    expect(off.statusCode, off.body).toBe(200);
    const after = await call(token, "GET", "/v1/org/today");
    expect(after.statusCode).toBe(403);
    expect(after.json().error.code).toBe("auth.org_forbidden");
    // Выбрать магазин снова нельзя.
    const again = await app.inject({
      method: "POST",
      url: "/v1/auth/switch-org",
      headers: bearer(person.accessToken),
      payload: { orgId: owner.orgId },
    });
    expect(again.statusCode).toBe(403);
    expect(await audit(owner.orgId, "staff.disable")).toEqual([
      expect.objectContaining({ from: "active", to: "disabled", role: "cashier" }),
    ]);
  });

  it("сменить роль — сразу по новой роли; было / стало в аудите", async () => {
    const { owner, person, token } = await withCashier();
    expect((await call(token, "GET", "/v1/org/clients")).statusCode).toBe(200);
    const res = await call(owner.orgToken, "PUT", `/v1/org/staff/${person.userId}/role`, {
      role: "manager",
    });
    expect(res.statusCode, res.body).toBe(200);
    // Продавец заводит клиентов — тот же токен, права уже новые.
    const lookup = await call(token, "POST", "/v1/org/persons/lookup", { phone: randomPhone() });
    expect(lookup.statusCode, lookup.body).toBe(200);
    expect(await audit(owner.orgId, "staff.role")).toEqual([
      expect.objectContaining({ from: "cashier", to: "manager" }),
    ]);
  });

  it("последнего владельца не понизить и не отключить; владельцем ролью не сделать", async () => {
    const { owner, person } = await withCashier();
    const self = await call(owner.orgToken, "POST", `/v1/org/staff/${owner.userId}/disable`);
    expect(self.statusCode).toBe(409);
    expect(self.json().error.code).toBe("staff.last_owner");
    const demote = await call(owner.orgToken, "PUT", `/v1/org/staff/${owner.userId}/role`, {
      role: "viewer",
    });
    expect(demote.statusCode).toBe(409);
    const promote = await call(owner.orgToken, "PUT", `/v1/org/staff/${person.userId}/role`, {
      role: "owner",
    });
    expect(promote.statusCode).toBe(400);
    // Чужой сотрудник — как несуществующий.
    const other = await shop();
    expect(
      (await call(other.orgToken, "POST", `/v1/org/staff/${person.userId}/disable`)).statusCode,
    ).toBe(404);
  });

  it("запись в org_members у роли API отозвана — только функциями", async () => {
    const { rows } = await t.adminPool.query(
      "select privilege_type from information_schema.table_privileges where table_name = 'org_members' and grantee = 'app_api' order by 1",
    );
    expect(rows.map((r) => r.privilege_type)).toEqual(["SELECT"]);
  });
});

describe("ревью безопасности E1.8", () => {
  it("В1: номер того, кто пригласил, — не целиком (у владельца нет имени)", async () => {
    const owner = await shop();
    const phone = randomPhone();
    const id = (
      await call(owner.orgToken, "POST", "/v1/org/staff/invites", { phone, role: "cashier" })
    ).json().id;
    const person = await login(app, codes, "business", phone);
    const mine = await call(person.accessToken, "GET", "/v1/me/invites");
    expect(mine.body).not.toContain(owner.phone);
    expect(mine.json().items[0]).toMatchObject({
      id,
      invitedByName: expect.stringMatching(/•••-••-\d{2}$/),
    });
    const list = await call(owner.orgToken, "GET", "/v1/org/staff");
    expect(list.body).not.toContain(owner.phone);
    expect(list.body).not.toContain(phone);
  });

  it("В2: другого владельца в кабинете не понизить и не отключить; себя — можно, если владелец не последний", async () => {
    const owner = await shop();
    const second = await login(app, codes, "business");
    await t.adminPool.query(
      "insert into org_members (org_id, user_id, role, status) values ($1, $2, 'owner', 'active')",
      [owner.orgId, second.userId],
    );
    const demote = await call(owner.orgToken, "PUT", `/v1/org/staff/${second.userId}/role`, {
      role: "viewer",
    });
    expect(demote.statusCode).toBe(403);
    expect(demote.json().error.code).toBe("staff.owner_by_support");
    expect(
      (await call(owner.orgToken, "POST", `/v1/org/staff/${second.userId}/disable`)).statusCode,
    ).toBe(403);
    const self = await call(owner.orgToken, "PUT", `/v1/org/staff/${owner.userId}/role`, {
      role: "manager",
    });
    expect(self.statusCode, self.body).toBe(200);
  });

  it("М1: ждущее приглашение не возвращает доступ отключённому и не меняет роль работающему", async () => {
    const owner = await shop();
    const phone = randomPhone();
    const first = (
      await call(owner.orgToken, "POST", "/v1/org/staff/invites", { phone, role: "cashier" })
    ).json().id;
    const person = await login(app, codes, "business", phone);
    await call(person.accessToken, "POST", `/v1/me/invites/${first}/accept`);
    // Как после гонки: ещё одно приглашение на номер работающего кассира.
    const { rows } = await t.adminPool.query(
      `insert into org_invites (org_id, phone, role, invited_by, expires_at)
       values ($1, $2, 'manager', $3, now() + interval '1 day') returning id`,
      [owner.orgId, phone, owner.userId],
    );
    const stray = rows[0].id as string;
    const busy = await call(person.accessToken, "POST", `/v1/me/invites/${stray}/accept`);
    expect(busy.statusCode).toBe(409);
    expect(busy.json().error.code).toBe("staff.already_member");
    // Отключили — ждущее приглашение закрыто, доступ им не вернуть.
    await call(owner.orgToken, "POST", `/v1/org/staff/${person.userId}/disable`);
    const back = await call(person.accessToken, "POST", `/v1/me/invites/${stray}/accept`);
    expect(back.statusCode).toBe(409);
    expect(back.json().error.code).toBe("staff.invite_closed");
    const role = await t.adminPool.query(
      "select role, status from org_members where org_id = $1 and user_id = $2",
      [owner.orgId, person.userId],
    );
    expect(role.rows[0]).toEqual({ role: "cashier", status: "disabled" });
  });

  it("М3: имя с невидимыми символами (направление письма) — отказ", async () => {
    const owner = await shop();
    const res = await call(owner.orgToken, "POST", "/v1/org/staff/invites", {
      phone: randomPhone(),
      role: "cashier",
      name: "‮абв",
    });
    expect(res.statusCode).toBe(400);
  });
});
