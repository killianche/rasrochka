// Регистрация магазина (E1.1, 03 US-02, D-051): POST /v1/orgs и функция базы
// register_org. Магазин создаётся только ею: прямой insert под ролью API
// по-прежнему запрещён RLS.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { bearer, type CapturedCodes, login as loginAs, startApp } from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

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

const login = (appName: "client" | "business" = "business") => loginAs(app, codes, appName);

function register(accessToken: string, payload: object) {
  return app.inject({
    method: "POST",
    url: "/v1/orgs",
    headers: bearer(accessToken),
    payload,
  });
}

const store = { kind: "store", name: "Электроника Назрань" };

describe("POST /v1/orgs", () => {
  it("создаёт магазин «на проверке», регистрирующий — владелец; магазин можно выбрать", async () => {
    const owner = await login();
    const res = await register(owner.accessToken, {
      ...store,
      name: "  Электроника Назрань  ",
      inn: "0601012345",
      address: "Назрань, ул. Московская, 1",
      phone: "8 (928) 111-22-33",
    });
    expect(res.statusCode).toBe(201);
    const { org } = res.json<{ org: { id: string; name: string; kind: string; status: string } }>();
    expect(org).toMatchObject({ name: "Электроника Назрань", kind: "store", status: "pending" });

    const { rows } = await t.adminPool.query(
      `select o.name, o.inn, o.address, o.phone, o.status, m.role, m.status as member_status
         from orgs o join org_members m on m.org_id = o.id
        where o.id = $1 and m.user_id = $2`,
      [org.id, owner.userId],
    );
    expect(rows).toEqual([
      {
        name: "Электроника Назрань",
        inn: "0601012345",
        address: "Назрань, ул. Московская, 1",
        phone: "+79281112233",
        status: "pending",
        role: "owner",
        member_status: "active",
      },
    ]);

    const me = await app.inject({
      method: "GET",
      url: "/v1/me",
      headers: bearer(owner.accessToken),
    });
    expect(me.json().orgs).toEqual([
      {
        id: org.id,
        name: "Электроника Назрань",
        role: "owner",
        status: "pending",
        reviewNote: null,
      },
    ]);

    const switched = await app.inject({
      method: "POST",
      url: "/v1/auth/switch-org",
      headers: bearer(owner.accessToken),
      payload: { orgId: org.id },
    });
    expect(switched.statusCode).toBe(200);
    expect(switched.json().org).toEqual({ id: org.id, role: "owner" });
  });

  it("имя владельца пишется, только если его ещё нет (цикл 6, В-4)", async () => {
    const s = await login();
    const name = async () =>
      (await t.adminPool.query("select display_name from users where id = $1", [s.userId])).rows[0]
        ?.display_name;
    expect((await register(s.accessToken, { ...store, ownerName: "Руслан К." })).statusCode).toBe(
      201,
    );
    expect(await name()).toBe("Руслан К.");
    // Вторая заявка с другим именем — имя не меняется.
    expect(
      (await register(s.accessToken, { ...store, name: "Второй", ownerName: "Кто-то" })).statusCode,
    ).toBe(201);
    expect(await name()).toBe("Руслан К.");
    expect((await register(s.accessToken, { ...store, ownerName: "x" })).statusCode).toBe(400);
  });

  it("пишет регистрацию в журнал аудита", async () => {
    const owner = await login();
    const res = await app.inject({
      method: "POST",
      url: "/v1/orgs",
      headers: bearer(owner.accessToken),
      payload: { kind: "installment_company", name: "Баракат", inn: "060101234567" },
      remoteAddress: "10.99.0.7",
    });
    expect(res.statusCode).toBe(201);
    const orgId = res.json().org.id;
    const { rows } = await t.adminPool.query(
      `select actor_user_id, actor_org_id, action, entity, host(ip) as ip, meta
         from audit_log where entity_id = $1`,
      [orgId],
    );
    // Название и ИНН — на момент регистрации: владелец может поменять их потом.
    expect(rows).toEqual([
      {
        actor_user_id: owner.userId,
        actor_org_id: orgId,
        action: "org.register",
        entity: "org",
        ip: "10.99.0.7",
        meta: { kind: "installment_company", name: "Баракат", inn: "060101234567" },
      },
    ]);
  });

  it("клиентское приложение магазин не регистрирует — 403", async () => {
    const client = await login("client");
    const res = await register(client.accessToken, store);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.wrong_surface");
  });

  it("без входа — 401", async () => {
    const res = await app.inject({ method: "POST", url: "/v1/orgs", payload: store });
    expect(res.statusCode).toBe(401);
  });

  it("неверные поля — 400 с полем, магазин не создан", async () => {
    const owner = await login();
    const cases: [object, string][] = [
      [{ ...store, name: " Я " }, "request.invalid"],
      [{ ...store, inn: "12345" }, "request.invalid"],
      [{ ...store, kind: "bank" }, "request.invalid"],
      [{ ...store, phone: "+7 8732 22-33-44" }, "org.phone_invalid"],
      [{ ...store, name: "Мага\u0000зин" }, "request.invalid"],
      [{ ...store, name: "Мага\u200Bзин" }, "request.invalid"],
      [{ ...store, address: "\u202Eнизам" }, "request.invalid"],
    ];
    for (const [payload, code] of cases) {
      const res = await register(owner.accessToken, payload);
      expect({ payload, status: res.statusCode, code: res.json().error.code }).toEqual({
        payload,
        status: 400,
        code,
      });
    }
    const { rows } = await t.adminPool.query(
      "select count(*)::int as n from org_members where user_id = $1",
      [owner.userId],
    );
    expect(rows[0].n).toBe(0);
  });

  it("не больше 3 заявок на проверке — четвёртая 409", async () => {
    const owner = await login();
    for (let i = 1; i <= 3; i++) {
      const res = await register(owner.accessToken, { ...store, name: `Магазин ${i}` });
      expect(res.statusCode).toBe(201);
    }
    const fourth = await register(owner.accessToken, { ...store, name: "Магазин 4" });
    expect(fourth.statusCode).toBe(409);
    expect(fourth.json().error.code).toBe("org.too_many_pending");

    // Проверенный магазин в лимит не входит.
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true
        where id = (select org_id from org_members where user_id = $1 limit 1)`,
      [owner.userId],
    );
    expect((await register(owner.accessToken, { ...store, name: "Магазин 4" })).statusCode).toBe(
      201,
    );
  });

  it("лимит — по тому, кто регистрировал, а не по роли владельца", async () => {
    const registrar = await login();
    const bystander = await login();
    for (let i = 1; i <= 3; i++) {
      const res = await register(registrar.accessToken, { ...store, name: `Чужой ${i}` });
      expect(res.statusCode).toBe(201);
    }
    // Владельцем трёх чужих заявок «записали» другого человека — его лимит цел.
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status)
       select a.entity_id, $2, 'owner', 'active' from audit_log a
        where a.action = 'org.register' and a.actor_user_id = $1`,
      [registrar.userId, bystander.userId],
    );
    expect((await register(bystander.accessToken, { ...store, name: "Свой" })).statusCode).toBe(
      201,
    );
    // Передать роль владельца другому не помогает обойти лимит.
    await t.adminPool.query("update org_members set role = 'manager' where user_id = $1", [
      registrar.userId,
    ]);
    expect((await register(registrar.accessToken, { ...store, name: "Ещё" })).statusCode).toBe(409);
  });

  it("одновременные запросы не обходят лимит", async () => {
    const owner = await login();
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        register(owner.accessToken, { ...store, name: `Параллельный ${i}` }),
      ),
    );
    const statuses = results.map((r) => r.statusCode).sort();
    expect(statuses).toEqual([201, 201, 201, 409, 409, 409]);
  });
});

describe("register_org в базе", () => {
  it("прямой insert в orgs под ролью API запрещён RLS", async () => {
    const owner = await login();
    await expectPgError(
      withRlsContext(t.appDb, { userId: owner.userId, orgId: null, surface: "business" }, (tx) =>
        tx.execute(sql`insert into orgs (kind, name) values ('store', 'В обход')`),
      ),
      "42501",
    );
  });

  it("вне бизнес-кабинета функция отказывает", async () => {
    const owner = await login();
    for (const surface of ["client", "admin", "system"] as const) {
      await expectPgError(
        withRlsContext(t.appDb, { userId: owner.userId, orgId: null, surface }, (tx) =>
          tx.execute(sql`select public.register_org('store', 'Магазин', null, null, null, null)`),
        ),
        "42501",
      );
    }
    await expectPgError(
      withRlsContext(t.appDb, { userId: null, orgId: null, surface: "business" }, (tx) =>
        tx.execute(sql`select public.register_org('store', 'Магазин', null, null, null, null)`),
      ),
      "42501",
    );
  });

  it("сама проверяет поля, даже если API пропустил", async () => {
    const owner = await login();
    const call = (kind: string, name: string, inn: string | null, phone: string | null) =>
      withRlsContext(t.appDb, { userId: owner.userId, orgId: null, surface: "business" }, (tx) =>
        tx.execute(sql`select public.register_org(${kind}, ${name}, ${inn}, null, ${phone}, null)`),
      );
    await expectPgError(call("bank", "Магазин", null, null), "22023");
    await expectPgError(call("store", " Я ", null, null), "22023");
    await expectPgError(call("store", "😀", null, null), "22023");
    await expectPgError(call("store", "Мага\u200Bзин", null, null), "22023");
    await expectPgError(call("store", "\u202Eнизам", null, null), "22023");
    await expectPgError(call("store", "Мага\tзин", null, null), "22023");
    await expectPgError(call("store", "Магазин", "123", null), "22023");
    await expectPgError(call("store", "Магазин", null, "88732223344"), "22023");
  });

  it("заблокированный пользователь не регистрирует даже в обход API", async () => {
    const owner = await login();
    await t.adminPool.query("update users set status = 'blocked' where id = $1", [owner.userId]);
    await expectPgError(
      withRlsContext(t.appDb, { userId: owner.userId, orgId: null, surface: "business" }, (tx) =>
        tx.execute(sql`select public.register_org('store', 'Магазин', null, null, null, null)`),
      ),
      "42501",
    );
  });

  it("не READ COMMITTED — отказ: иначе лимит не держится", async () => {
    const owner = await login();
    await expectPgError(
      t.appDb.transaction(
        async (tx) => {
          await tx.execute(sql`select set_config('app.user_id', ${owner.userId}, true),
                                      set_config('app.surface', 'business', true)`);
          await tx.execute(
            sql`select public.register_org('store', 'Магазин', null, null, null, null)`,
          );
        },
        { isolationLevel: "repeatable read" },
      ),
      "25000",
    );
  });

  it("вызвать функцию может только роль API", async () => {
    const { rows } = await t.adminPool.query(
      `select r.rolname,
              has_function_privilege(r.oid, 'public.register_org(text,text,text,text,text,inet)', 'execute') as can
         from pg_roles r where r.rolname in ('app_api', 'app_system')
        order by r.rolname`,
    );
    expect(rows).toEqual([
      { rolname: "app_api", can: true },
      { rolname: "app_system", can: false },
    ]);
    // Обход RLS при записи держится на том, что функция принадлежит владельцу таблиц.
    const proc = await t.adminPool.query(
      `select p.prosecdef, p.proconfig, p.proowner = c.relowner as owns_tables
         from pg_proc p, pg_class c
        where p.oid = 'public.register_org(text,text,text,text,text,inet)'::regprocedure
          and c.oid = 'public.orgs'::regclass`,
    );
    expect(proc.rows).toEqual([
      { prosecdef: true, proconfig: ["search_path=pg_catalog, pg_temp"], owns_tables: true },
    ]);
  });
});

describe("проверку магазина делает только админка", () => {
  async function pendingOrgOf() {
    const owner = await login();
    const res = await register(owner.accessToken, { ...store, name: "На проверке" });
    expect(res.statusCode).toBe(201);
    return { owner, orgId: res.json().org.id as string };
  }

  it("владелец не может сам перевести магазин в «проверен» или в маркетплейс", async () => {
    const { owner, orgId } = await pendingOrgOf();
    const asOwner = { userId: owner.userId, orgId, surface: "business" as const };
    for (const change of [
      sql`update orgs set status = 'active' where id = ${orgId}`,
      sql`update orgs set showcase_trusted = true where id = ${orgId}`,
      sql`update orgs set verified_at = now() where id = ${orgId}`,
      sql`update orgs set verified_by = ${owner.userId} where id = ${orgId}`,
      sql`update orgs set is_listed = false where id = ${orgId}`,
    ]) {
      await expectPgError(
        withRlsContext(t.appDb, asOwner, (tx) => tx.execute(change)),
        "42501",
      );
    }
    // Остальное в профиле своего магазина владелец меняет.
    await withRlsContext(t.appDb, asOwner, (tx) =>
      tx.execute(sql`update orgs set name = 'Электроника Магас' where id = ${orgId}`),
    );
    const { rows } = await t.adminPool.query("select name, status from orgs where id = $1", [
      orgId,
    ]);
    expect(rows).toEqual([{ name: "Электроника Магас", status: "pending" }]);
  });

  it("админка подтверждает магазин только функцией review_org (0010), прямой update не проходит", async () => {
    const { owner, orgId } = await pendingOrgOf();
    const direct = await withRlsContext(
      t.appDb,
      { userId: owner.userId, orgId: null, surface: "admin" },
      (tx) =>
        tx.execute(
          sql`update orgs set status = 'active', showcase_trusted = true, verified_at = now() where id = ${orgId}`,
        ),
    );
    expect(direct.rowCount).toBe(0);
    // Модератор — другой человек (по своему магазину решать нельзя) с пройденным вторым шагом.
    const moderator = await login();
    await t.adminPool.query("update users set platform_role = 'moderator' where id = $1", [
      moderator.userId,
    ]);
    await t.adminPool.query("update sessions set totp_verified_at = now() where user_id = $1", [
      moderator.userId,
    ]);
    await withRlsContext(
      t.appDb,
      { userId: moderator.userId, orgId: null, surface: "admin" },
      (tx) =>
        tx.execute(
          sql`select public.review_org(${orgId}, 'approve', null, null, (select id from sessions where user_id = ${moderator.userId} limit 1))`,
        ),
    );
    const { rows } = await t.adminPool.query("select status from orgs where id = $1", [orgId]);
    expect(rows).toEqual([{ status: "active" }]);
  });
});
