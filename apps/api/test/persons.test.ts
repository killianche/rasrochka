// Б-3 (D-072): люди платформы — под RLS, поиск по телефону — только функцией
// find_person_by_phone с лимитом в день и аудитом.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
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

const lookup = (token: string, phone: string) =>
  app.inject({
    method: "POST",
    url: "/v1/org/persons/lookup",
    headers: bearer(token),
    payload: { phone },
  });

async function person(first = "Мурад", last = "Албаков"): Promise<{ id: string; phone: string }> {
  const phone = randomPhone().replace("+7928", "+7938");
  const { rows } = await t.adminPool.query<{ id: string }>(
    `insert into persons (last_name, first_name) values ($1, $2) returning id`,
    [last, first],
  );
  const id = rows[0]?.id as string;
  await t.adminPool.query(
    `insert into person_phones (person_id, phone, is_primary) values ($1, $2, true)`,
    [id, phone],
  );
  return { id, phone };
}

async function activeStore() {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  return owner;
}

describe("POST /v1/org/persons/lookup", () => {
  it("находит по телефону в любой записи: «Имя Ф.», не покупатель; в аудите — 4 последние цифры", async () => {
    const owner = await activeStore();
    const p = await person();
    const res = await lookup(owner.orgToken, `8 ${p.phone.slice(2)}`);
    expect(res.statusCode, res.body).toBe(200);
    // Не клиент — id человека магазину не отдаётся (иначе его можно было бы вписать себе).
    expect(res.json()).toEqual({
      found: true,
      person: { id: null, displayName: "Мурад А.", isClient: false },
      leftToday: 49,
    });
    const { rows } = await t.adminPool.query(
      `select entity_id, meta from audit_log where actor_org_id = $1 and action = 'person.lookup'`,
      [owner.orgId],
    );
    expect(rows).toEqual([
      { entity_id: p.id, meta: { found: true, phoneTail: p.phone.slice(-4) } },
    ]);
    expect(JSON.stringify(rows)).not.toContain(p.phone);
  });

  it("не нашли — found: false, запрос тоже засчитан", async () => {
    const owner = await activeStore();
    const res = await lookup(owner.orgToken, "+79380000000");
    expect(res.json()).toMatchObject({ found: false, person: null, leftToday: 49 });
  });

  it("уже покупатель магазина — isClient: true", async () => {
    const owner = await activeStore();
    const p = await person("Зарема", "Евлоева");
    await t.adminPool.query(`insert into org_clients (org_id, person_id) values ($1, $2)`, [
      owner.orgId,
      p.id,
    ]);
    expect((await lookup(owner.orgToken, p.phone)).json().person).toEqual({
      id: p.id,
      displayName: "Зарема Е.",
      isClient: true,
    });
  });

  it("кассир и наблюдатель не ищут; магазин на проверке — лимит 20 в день", async () => {
    const owner = await ownerWithStore(app, codes);
    const cashier = await login(app, codes);
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'cashier', 'active')`,
      [owner.orgId, cashier.userId],
    );
    const cashierToken = await switchOrg(app, cashier, owner.orgId);
    expect((await lookup(cashierToken, "+79380000001")).statusCode).toBe(403);

    expect((await lookup(owner.orgToken, "+79380000002")).json().leftToday).toBe(19);
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, $2, 'person.lookup', 'person' from generate_series(1, 19)`,
      [owner.userId, owner.orgId],
    );
    const limited = await lookup(owner.orgToken, "+79380000003");
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe("person.lookup_limit");
    // Отказ тоже в журнале — админка видит перебор после лимита.
    const { rows } = await t.adminPool.query(
      `select count(*)::int as n from audit_log where actor_org_id = $1 and action = 'person.lookup_denied'`,
      [owner.orgId],
    );
    expect(rows[0].n).toBe(1);
  });

  it("лимит на человека по всем магазинам: три заявки «на проверке» не дают 60 поисков", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, null, 'person.lookup', 'person' from generate_series(1, 50)`,
      [owner.userId],
    );
    const res = await lookup(owner.orgToken, "+79380000005");
    expect(res.statusCode).toBe(429);
  });

  it("в базе: кассир функцию не вызовет, даже мимо API", async () => {
    const owner = await activeStore();
    const cashier = await login(app, codes);
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'cashier', 'active')`,
      [owner.orgId, cashier.userId],
    );
    await expect(
      withRlsContext(
        t.appDb,
        { userId: cashier.userId, orgId: owner.orgId, surface: "business" },
        (tx) => tx.execute(sql`select * from public.find_person_by_phone('+79380000006', null)`),
      ),
    ).rejects.toThrow();
  });

  it("отклонённый или заблокированный магазин не ищет", async () => {
    const owner = await activeStore();
    await t.adminPool.query(`update orgs set status = 'rejected' where id = $1`, [owner.orgId]);
    expect((await lookup(owner.orgToken, "+79380000004")).statusCode).toBe(403);
    await t.adminPool.query(`update orgs set status = 'blocked' where id = $1`, [owner.orgId]);
    expect((await lookup(owner.orgToken, "+79380000004")).json().error.code).toBe(
      "auth.org_blocked",
    );
  });
});

describe("RLS людей (0012, 0014)", () => {
  it("магазин видит только своих покупателей, напрямую людей не читает и не пишет", async () => {
    const owner = await activeStore();
    const mine = await person("Ахмед", "Оздоев");
    const other = await person("Лейла", "Мальсагова");
    await t.adminPool.query(`insert into org_clients (org_id, person_id) values ($1, $2)`, [
      owner.orgId,
      mine.id,
    ]);
    const seen = await withRlsContext(
      t.appDb,
      { userId: owner.userId, orgId: owner.orgId, surface: "business" },
      async (tx) => {
        const people = await tx.execute<{ id: string }>(
          sql`select id from persons where id in (${mine.id}, ${other.id})`,
        );
        const phones = await tx.execute<{ phone: string }>(
          sql`select phone from person_phones where phone in (${mine.phone}, ${other.phone})`,
        );
        return {
          people: people.rows.map((r) => r.id),
          phones: phones.rows.map((r) => r.phone),
        };
      },
    );
    expect(seen.people).toEqual([mine.id]);
    // С 0014 телефоны своих клиентов магазин берёт из org_clients.phone, а
    // общие номера человека (в том числе введённые другими) ему не видны.
    expect(seen.phones).toEqual([]);
    await expect(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) => tx.execute(sql`insert into persons (last_name, first_name) values ('Х', 'Х')`),
      ),
    ).rejects.toThrow();
  });

  it("магазин не может сам вписать в свои покупатели чужого человека", async () => {
    const owner = await activeStore();
    const stranger = await person("Ислам", "Котиев");
    await expect(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) =>
          tx.execute(
            sql`insert into org_clients (org_id, person_id) values (${owner.orgId}, ${stranger.id})`,
          ),
      ),
    ).rejects.toThrow();
    const seen = await withRlsContext(
      t.appDb,
      { userId: owner.userId, orgId: owner.orgId, surface: "business" },
      async (tx) => (await tx.execute(sql`select id from persons where id = ${stranger.id}`)).rows,
    );
    expect(seen).toEqual([]);
  });

  it("вход работает: человек видит себя (needsIdentityLink — по своей записи)", async () => {
    const phone = randomPhone();
    const first = await login(app, codes, "client", phone);
    await t.adminPool.query(
      `insert into persons (user_id, last_name, first_name) values ($1, 'Цороев', 'Магомед')`,
      [first.userId],
    );
    await t.adminPool.query("delete from otp_codes where phone = $1", [phone]);
    const started = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/start",
      payload: { phone },
      remoteAddress: "10.88.0.1",
    });
    const res = await app.inject({
      method: "POST",
      url: "/v1/auth/otp/verify",
      payload: { otpId: started.json().otpId, code: codes.codeFor(phone), app: "client" },
      remoteAddress: "10.88.0.1",
    });
    expect(res.json().needsIdentityLink).toBe(false);
  });
});
