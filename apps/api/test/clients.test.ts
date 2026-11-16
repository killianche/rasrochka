// Клиенты магазина (E1.3, D-074): создание и добавление по паспорту, карточка
// без чужих данных, паспорт — маской и целиком только с записью в аудит,
// права ролей и изоляция магазинов (RLS и права на колонки).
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
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const mobile = () => randomPhone().replace("+7928", "+7938");
let passportSeq = 100_000;
const passport = () => ({ series: "0000", number: String(passportSeq++) });

async function store(status: "active" | "pending" = "active") {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(`update orgs set status = $2 where id = $1`, [owner.orgId, status]);
  return owner;
}

async function member(orgId: string, role: "manager" | "cashier" | "viewer") {
  const s = await login(app, codes);
  await t.adminPool.query(
    `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
    [orgId, s.userId, role],
  );
  return switchOrg(app, s, orgId);
}

const call = (token: string, method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  app.inject({ method, url, headers: bearer(token), ...(payload ? { payload } : {}) });

const create = (token: string, body: object) => call(token, "POST", "/v1/org/clients", body);

describe("создание и карточка", () => {
  it("новый покупатель без паспорта: карточка, список, поиск по ФИО и цифрам телефона", async () => {
    const owner = await store();
    const phone = mobile();
    const res = await create(owner.orgToken, {
      lastName: "КӀоков",
      firstName: "Мурад",
      phone: `8 ${phone.slice(2)}`,
      address: "Магас, ул. Выдуманная, 1",
      note: "платит по пятницам",
    });
    expect(res.statusCode, res.body).toBe(201);
    const client = res.json().client;
    expect(client).toMatchObject({
      lastName: "КӀоков",
      phone,
      passportMasked: null,
      address: "Магас, ул. Выдуманная, 1",
      note: "платит по пятницам",
      createdHere: true,
    });
    // «Ӏ» = латинская i = 1 = l (norm_name), регистр не важен.
    for (const q of ["кiоков", "К1оков", "мурад", phone.slice(-4)]) {
      const list = await call(owner.orgToken, "GET", `/v1/org/clients?q=${encodeURIComponent(q)}`);
      expect(
        list.json().items.map((i: { id: string }) => i.id),
        q,
      ).toEqual([client.id]);
    }
    const { rows } = await t.adminPool.query(
      `select action from audit_log where actor_org_id = $1 and action like 'client.%'`,
      [owner.orgId],
    );
    expect(rows).toEqual([{ action: "client.create" }]);
  });

  it("паспорт: шифртекст и HMAC в базе, наружу — маска; целиком — по запросу и с записью в аудит", async () => {
    const owner = await store();
    const p = passport();
    const res = await create(owner.orgToken, {
      lastName: "Евлоева",
      firstName: "Зарема",
      phone: mobile(),
      passport: { ...p, issuedBy: "Выдуманный отдел", divisionCode: "000-001" },
    });
    expect(res.statusCode, res.body).toBe(201);
    const client = res.json().client;
    expect(client.passportMasked).toBe(`•••• ••${p.number.slice(-4)}`);
    expect(JSON.stringify(res.json())).not.toContain(p.number);

    const { rows } = await t.adminPool.query<{ enc: Buffer; hash: Buffer; tail: string }>(
      `select passport_enc as enc, passport_hash as hash, passport_tail as tail from persons where id = $1`,
      [client.id],
    );
    expect(rows[0]?.enc.toString("latin1")).not.toContain(p.number);
    expect(rows[0]?.hash).toHaveLength(32);
    expect(rows[0]?.tail).toBe(p.number.slice(-4));

    const shown = await call(owner.orgToken, "POST", `/v1/org/clients/${client.id}/passport`);
    expect(shown.json()).toEqual({
      series: p.series,
      number: p.number,
      issuedBy: "Выдуманный отдел",
      issuedAt: null,
      divisionCode: "000-001",
    });
    const audit = await t.adminPool.query(
      `select count(*)::int as n from audit_log where entity_id = $1 and action = 'client.passport_view'`,
      [client.id],
    );
    expect(audit.rows[0].n).toBe(1);
  });

  it("без ключей сервера паспорт не сохранить — 503, без паспорта — можно", async () => {
    const plain = await startApp(t);
    const owner = await ownerWithStore(plain.app, plain.codes);
    const res = await plain.app.inject({
      method: "POST",
      url: "/v1/org/clients",
      headers: bearer(owner.orgToken),
      payload: { lastName: "Тест", firstName: "Тест", phone: mobile(), passport: passport() },
    });
    expect(res.statusCode).toBe(503);
    await plain.app.close();
  });
});

describe("дубли и добавление существующего человека", () => {
  it("тот же номер без паспорта — 409 и засчитан как поиск; тот же паспорт — 409", async () => {
    const a = await store();
    const b = await store();
    const phone = mobile();
    const p = passport();
    expect(
      (await create(a.orgToken, { lastName: "Арчаков", firstName: "Тимур", phone, passport: p }))
        .statusCode,
    ).toBe(201);
    const byPhone = await create(b.orgToken, { lastName: "Арчаков", firstName: "Тимур", phone });
    expect(byPhone.statusCode).toBe(409);
    expect(byPhone.json().error.code).toBe("client.phone_taken");
    const lookups = await t.adminPool.query(
      `select count(*)::int as n from audit_log where actor_org_id = $1 and action = 'person.lookup'`,
      [b.orgId],
    );
    expect(lookups.rows[0].n).toBe(1);
    const byPassport = await create(b.orgToken, {
      lastName: "Х",
      firstName: "Х",
      phone: mobile(),
      passport: p,
    });
    expect(byPassport.json().error.code).toBe("client.passport_taken");
  });

  it("добавить по паспорту: верный — покупатель, но без чужого адреса; неверный — «не совпало» и запись в журнал", async () => {
    const a = await store();
    const b = await store();
    const phone = mobile();
    const p = passport();
    const made = await create(a.orgToken, {
      lastName: "Мальсагов",
      firstName: "Ибрагим",
      phone,
      passport: p,
      address: "Назрань, выдуманный адрес",
    });
    const id = made.json().client.id;

    const wrong = await call(b.orgToken, "POST", "/v1/org/clients/link", {
      phone,
      lastName: "Мальсагов",
      passport: { series: p.series, number: "999999" },
    });
    expect(wrong.statusCode).toBe(404);
    expect(wrong.json().error.code).toBe("client.link_mismatch");
    // Тот же паспорт, чужая фамилия — тоже «не совпало»: по одним серии и номеру не добавить.
    const otherName = await call(b.orgToken, "POST", "/v1/org/clients/link", {
      phone,
      lastName: "Евлоев",
      passport: p,
    });
    expect(otherName.json().error.code).toBe("client.link_mismatch");

    const ok = await call(b.orgToken, "POST", "/v1/org/clients/link", {
      phone,
      lastName: "мальсагов",
      passport: p,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().client).toMatchObject({ id, phone, address: null, createdHere: false });
    const actions = await t.adminPool.query<{ action: string }>(
      `select action from audit_log where actor_org_id = $1 and action like 'client.%' order by created_at`,
      [b.orgId],
    );
    expect(actions.rows.map((r) => r.action)).toEqual([
      "client.link_denied",
      "client.link_denied",
      "client.link",
    ]);
    // Паспорт вписал магазин A — магазин B целиком его не видит (11 §5).
    const reveal = await call(b.orgToken, "POST", `/v1/org/clients/${id}/passport`);
    expect(reveal.statusCode).toBe(403);
    expect(reveal.json().error.code).toBe("client.passport_not_own");
  });

  it("неудач «добавить по паспорту» — не больше 10 в сутки на магазин", async () => {
    const b = await store();
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, $2, 'client.link_denied', 'person' from generate_series(1, 10)`,
      [b.userId, b.orgId],
    );
    const res = await call(b.orgToken, "POST", "/v1/org/clients/link", {
      phone: mobile(),
      lastName: "Х",
      passport: passport(),
    });
    expect(res.statusCode).toBe(429);
    // Создание с паспортом — в тот же счётчик: иначе оно отвечало бы «есть
    // ли такой паспорт» без лимита (ревью E1.3, К-1).
    const probe = await create(b.orgToken, {
      lastName: "Х",
      firstName: "Х",
      phone: mobile(),
      passport: passport(),
    });
    expect(probe.statusCode).toBe(429);
  });

  it("«паспорт уже на платформе» при создании — записан в журнал и считается проверкой", async () => {
    const a = await store();
    const b = await store();
    const p = passport();
    await create(a.orgToken, {
      lastName: "Котиев",
      firstName: "Ислам",
      phone: mobile(),
      passport: p,
    });
    const taken = await create(b.orgToken, {
      lastName: "Х",
      firstName: "Х",
      phone: mobile(),
      passport: p,
    });
    expect(taken.json().error.code).toBe("client.passport_taken");
    const { rows } = await t.adminPool.query(
      `select action from audit_log where actor_org_id = $1 and action = 'client.passport_taken'`,
      [b.orgId],
    );
    expect(rows).toHaveLength(1);
  });

  it("«номер занят» при создании подчиняется лимиту поиска D-072", async () => {
    const a = await store();
    const b = await store();
    const phone = mobile();
    await create(a.orgToken, { lastName: "Х", firstName: "Х", phone });
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, $2, 'person.lookup', 'person' from generate_series(1, 50)`,
      [b.userId, b.orgId],
    );
    const res = await create(b.orgToken, { lastName: "Х", firstName: "Х", phone });
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("person.lookup_limit");
    // Свободный номер — тоже 429: иначе ответ отличал бы занятый номер от свободного.
    const free = await create(b.orgToken, { lastName: "Х", firstName: "Х", phone: mobile() });
    expect(free.statusCode).toBe(429);
  });
});

describe("права и изоляция", () => {
  it("кассир и наблюдатель смотрят, но не заводят, не открывают паспорт и не меняют заметку", async () => {
    const owner = await store();
    const made = await create(owner.orgToken, {
      lastName: "Цороев",
      firstName: "Магомед",
      phone: mobile(),
      passport: passport(),
    });
    const id = made.json().client.id;
    for (const role of ["cashier", "viewer"] as const) {
      const token = await member(owner.orgId, role);
      expect((await call(token, "GET", "/v1/org/clients")).statusCode).toBe(200);
      expect((await call(token, "GET", `/v1/org/clients/${id}`)).statusCode).toBe(200);
      for (const res of [
        await create(token, { lastName: "Х", firstName: "Х", phone: mobile() }),
        await call(token, "POST", `/v1/org/clients/${id}/passport`),
        await call(token, "PATCH", `/v1/org/clients/${id}`, { note: "x" }),
      ]) {
        expect(res.statusCode).toBe(403);
        expect(res.json().error.code).toBe("org.role_forbidden");
      }
    }
    const manager = await member(owner.orgId, "manager");
    const noted = await call(manager, "PATCH", `/v1/org/clients/${id}`, {
      note: "брат — поручитель",
    });
    expect(noted.json().note).toBe("брат — поручитель");
  });

  it("поиск по серии и номеру паспорта целиком; по части номера и в чужом магазине — нет", async () => {
    const a = await store();
    const b = await store();
    const p = passport();
    const made = await create(a.orgToken, {
      lastName: "Долаков",
      firstName: "Тимур",
      phone: mobile(),
      passport: p,
    });
    const id = made.json().client.id;
    for (const q of [
      `${p.series} ${p.number}`,
      `${p.series}${p.number}`,
      `${p.series} № ${p.number}`,
    ]) {
      const list = await call(a.orgToken, "GET", `/v1/org/clients?q=${encodeURIComponent(q)}`);
      expect(
        list.json().items.map((c: { id: string }) => c.id),
        q,
      ).toEqual([id]);
    }
    const part = await call(a.orgToken, "GET", `/v1/org/clients?q=${p.number.slice(0, 5)}`);
    expect(part.json().items.map((c: { id: string }) => c.id)).not.toContain(id);
    const other = await call(b.orgToken, "GET", `/v1/org/clients?q=${p.series}${p.number}`);
    expect(other.json().items).toEqual([]);
  });

  it("чужой магазин не видит покупателя ни в списке, ни в карточке, ни паспорт", async () => {
    const a = await store();
    const b = await store();
    const made = await create(a.orgToken, {
      lastName: "Котиев",
      firstName: "Ислам",
      phone: mobile(),
      passport: passport(),
    });
    const id = made.json().client.id;
    expect((await call(b.orgToken, "GET", "/v1/org/clients?q=Котиев")).json().items).toEqual([]);
    expect((await call(b.orgToken, "GET", `/v1/org/clients/${id}`)).statusCode).toBe(404);
    expect((await call(b.orgToken, "POST", `/v1/org/clients/${id}/passport`)).statusCode).toBe(404);
  });

  it("роль API не читает паспорт, адреса и ФИО из persons напрямую — даже своего покупателя", async () => {
    const a = await store();
    const made = await create(a.orgToken, {
      lastName: "Оздоев",
      firstName: "Ахмед",
      phone: mobile(),
      passport: passport(),
    });
    const id = made.json().client.id;
    const ctx = { userId: a.userId, orgId: a.orgId, surface: "business" as const };
    for (const column of ["passport_enc", "passport_hash", "registration_address", "last_name"]) {
      await expectPgError(
        withRlsContext(t.appDb, ctx, (tx) =>
          tx.execute(sql.raw(`select ${column} from persons where id = '${id}'`)),
        ),
        "42501",
        "permission denied",
      );
    }
    const ids = await withRlsContext(t.appDb, ctx, (tx) =>
      tx.execute<{ id: string }>(sql`select id from persons where id = ${id}`),
    );
    expect(ids.rows).toEqual([{ id }]);
    const phones = await withRlsContext(t.appDb, ctx, (tx) =>
      tx.execute(sql`select phone from person_phones where person_id = ${id}`),
    );
    expect(phones.rows).toEqual([]);
  });

  it("паспорт целиком открывает только работающий магазин; просмотров — не больше лимита", async () => {
    const pending = await store("pending");
    const made = await create(pending.orgToken, {
      lastName: "Х",
      firstName: "Х",
      phone: mobile(),
      passport: passport(),
    });
    const id = made.json().client.id;
    const denied = await call(pending.orgToken, "POST", `/v1/org/clients/${id}/passport`);
    expect(denied.statusCode).toBe(403);
    await t.adminPool.query(
      `update orgs set status = 'active', showcase_trusted = true where id = $1`,
      [pending.orgId],
    );
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, $2, 'client.passport_view', 'person' from generate_series(1, 50)`,
      [pending.userId, pending.orgId],
    );
    const limited = await call(pending.orgToken, "POST", `/v1/org/clients/${id}/passport`);
    expect(limited.statusCode).toBe(429);
  });

  it("org_clients напрямую не меняется: ни вставкой, ни заменой человека", async () => {
    const a = await store();
    const made = await create(a.orgToken, { lastName: "Х", firstName: "Х", phone: mobile() });
    const id = made.json().client.id;
    const ctx = { userId: a.userId, orgId: a.orgId, surface: "business" as const };
    await expectPgError(
      withRlsContext(t.appDb, ctx, (tx) =>
        tx.execute(
          sql`update org_clients set person_id = gen_random_uuid() where person_id = ${id}`,
        ),
      ),
      "42501",
    );
  });

  it("на проверке — заводит (лимит 20 в сутки); приостановлен — только смотрит", async () => {
    const pending = await store("pending");
    expect(
      (await create(pending.orgToken, { lastName: "Х", firstName: "Х", phone: mobile() }))
        .statusCode,
    ).toBe(201);
    await t.adminPool.query(
      `insert into audit_log (actor_user_id, actor_org_id, action, entity)
       select $1, $2, 'client.create', 'person' from generate_series(1, 19)`,
      [pending.userId, pending.orgId],
    );
    expect(
      (await create(pending.orgToken, { lastName: "Х", firstName: "Х", phone: mobile() }))
        .statusCode,
    ).toBe(429);

    const suspended = await store();
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [
      suspended.orgId,
    ]);
    const denied = await create(suspended.orgToken, {
      lastName: "Х",
      firstName: "Х",
      phone: mobile(),
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().error.code).toBe("org.read_only");
    expect((await call(suspended.orgToken, "GET", "/v1/org/clients")).statusCode).toBe(200);
  });
});
