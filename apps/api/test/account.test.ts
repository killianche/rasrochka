// Удаление аккаунта покупателя (03 1.22, US-14, D-089): код на номер аккаунта,
// повтор по ключу без сессии, что стёрто и что осталось у магазина; после
// удаления ни один маршрут покупателя не отдаёт данные, а у магазина договор
// цел и суммы те же; тем же номером можно войти снова; сотрудник магазина
// удалить аккаунт из приложения не может.
import { randomUUID } from "node:crypto";
import { ACCOUNT_DELETION } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { bearer, type CapturedCodes, login, startApp } from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ROUTE_MATRIX } from "./support/route-matrix";

const ENV = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: ENV }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const del = (token: string, body: object, key = randomUUID()) =>
  app.inject({
    method: "DELETE",
    url: "/v1/me",
    headers: { ...bearer(token), "idempotency-key": key },
    payload: body,
  });

async function codeFor(token: string, phone: string) {
  const res = await flow.call(token, "POST", "/v1/me/deletion/code");
  expect(res.statusCode, res.body).toBe(200);
  return { otpId: res.json().otpId as string, code: codes.codeFor(phone) };
}

describe("удаление аккаунта покупателя", () => {
  it("с долгом: «что будет» — долг у магазина; код; удалено; повтор по ключу — тот же ответ без сессии", async () => {
    const { owner, id, personId, phone, card } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    // Старое объяснение «трудно платить» (до D-097, прямо в таблицу) — сотрётся.
    const pg = await t.adminPool.connect();
    try {
      await pg.query("select set_config('app.hardship_fn', 'on', false)");
      await pg.query(
        "insert into hardship_requests (contract_id, person_id, message) values ($1, $2, 'Задержали зарплату')",
        [id, personId],
      );
    } finally {
      await pg.query("select set_config('app.hardship_fn', '', false)");
      pg.release();
    }
    await flow.call(buyer, "POST", "/v1/me/devices", {
      provider: "apns",
      token: "ExponentPushToken[test-delete]",
      app: "client",
      platform: "ios",
    });

    const info = await flow.call(buyer, "GET", "/v1/me/deletion");
    expect(info.statusCode, info.body).toBe(200);
    expect(info.json()).toEqual({
      blocked: null,
      debtsKnown: true,
      debts: [
        expect.objectContaining({ contracts: 1, remainingKop: card.remainingKop, overdueKop: 0 }),
      ],
    });

    const { otpId, code } = await codeFor(buyer, phone);
    const wrong = await del(buyer, { otpId, code: code === "000000" ? "111111" : "000000" });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.code).toBe("account.code_wrong");

    const key = randomUUID();
    const done = await del(buyer, { otpId, code }, key);
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json()).toEqual({ deleted: true, replay: false });
    const again = await del(buyer, { otpId, code }, key);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toEqual({ deleted: true, replay: true });

    // Старый вход больше ничего не открывает: каждый маршрут покупателя — 401.
    for (const route of Object.keys(ROUTE_MATRIX)) {
      const row = ROUTE_MATRIX[route];
      if (row?.guard !== "client") continue;
      const [method, path] = route.split(" ") as [string, string];
      const url = path.replace(/\{[^}]+\}/g, id);
      const res = await app.inject({
        method: method as "GET",
        url,
        headers: bearer(buyer),
        ...(method === "GET" ? {} : { payload: {} }),
      });
      expect(res.statusCode, `${route}: ${res.body.slice(0, 120)}`).toBe(401);
    }

    // У магазина договор цел, суммы те же.
    const after = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(after.statusCode).toBe(200);
    expect(after.json()).toMatchObject({
      status: "active",
      remainingKop: card.remainingKop,
      totalKop: card.totalKop,
      client: { id: personId, phone },
    });

    // База: учётная запись без номера, сессии погашены, устройства и объяснения стёрты.
    const { rows } = await t.adminPool.query(
      `select u.status, u.phone, u.deleted_at is not null as deleted,
              (select count(*)::int from sessions s where s.user_id = u.id and s.revoked_at is null) as live,
              (select count(*)::int from devices d where d.user_id = u.id) as devices,
              (select p.user_id from persons p where p.id = $1) as linked,
              (select h.message from hardship_requests h where h.contract_id = $2) as message,
              (select a.meta from audit_log a where a.action = 'account.deleted' and a.entity_id = u.id) as audit,
              (select count(*)::int from otp_codes o
                where o.purpose = 'account_delete' and o.context ->> 'userId' = u.id::text) as deletion_codes
         from users u where u.id = (select actor_user_id from audit_log
                                      where action = 'account.deleted' order by id desc limit 1)`,
      [personId, id],
    );
    expect(rows[0]).toMatchObject({
      status: "deleted",
      phone: null,
      deleted: true,
      live: 0,
      devices: 0,
      linked: null,
      message: null,
      audit: { contracts: 1, openDebt: true },
      // Коды удаления хранят номер и userId — стёрты (ревью цикла 9).
      deletion_codes: 0,
    });
    expect(JSON.stringify(rows[0]?.audit)).not.toContain(phone.slice(-7));

    // Тем же номером — снова: новый вход, договоры — после проверки паспорта.
    expect(ACCOUNT_DELETION.sameNumberAgain).toBe(true);
    const fresh = await login(app, codes, "client", phone);
    const blocked = await flow.call(fresh.accessToken, "GET", "/v1/me/contracts");
    expect(blocked.statusCode).toBe(403);
    const { rows: tail } = await t.adminPool.query<{ tail: string }>(
      "select passport_tail as tail from persons where id = $1",
      [personId],
    );
    const linked = await flow.call(fresh.accessToken, "POST", "/v1/me/identity", {
      passportTail: tail[0]?.tail,
    });
    expect(linked.json(), linked.body).toMatchObject({ ok: true });
    const mine = await flow.call(fresh.accessToken, "GET", "/v1/me/contracts");
    expect(mine.json().contracts.map((c: { id: string }) => c.id)).toContain(id);
  });

  it("паспорт в сессии не подтверждён (номер мог сменить владельца): долгов прежнего не видно, удалить — можно", async () => {
    const { owner, id, personId, phone, card } = await flow.activeContract();
    // Прежний владелец номера привязал человека ко входу и ушёл.
    await flow.buyerLogin(personId, phone);
    await t.adminPool.query("delete from otp_codes where phone = $1 and purpose = 'login'", [
      phone,
    ]);
    // Новый владелец номера: вход по коду, паспорт не подтверждал.
    const fresh = (await login(app, codes, "client", phone)).accessToken;
    const info = await flow.call(fresh, "GET", "/v1/me/deletion");
    expect(info.statusCode, info.body).toBe(200);
    expect(info.json()).toEqual({ blocked: null, debtsKnown: false, debts: [] });
    const { otpId, code } = await codeFor(fresh, phone);
    const done = await del(fresh, { otpId, code });
    expect(done.statusCode, done.body).toBe(200);
    // У магазина договор цел.
    const after = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(after.json()).toMatchObject({ status: "active", remainingKop: card.remainingKop });
  });

  it("два удаления одновременно с одним ключом — оба «удалено», второе — повтор", async () => {
    const { personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const { otpId, code } = await codeFor(buyer, phone);
    const key = randomUUID();
    const [a, b] = await Promise.all([
      del(buyer, { otpId, code }, key),
      del(buyer, { otpId, code }, key),
    ]);
    const answers = [a, b].map((r) => [r.statusCode, r.json()]);
    expect(answers).toContainEqual([200, { deleted: true, replay: false }]);
    expect(answers).toContainEqual([200, { deleted: true, replay: true }]);
  });

  it("сотрудник магазина: «что будет» — нельзя, код не выдаётся", async () => {
    const { owner } = await flow.activeContract();
    // Код раз в минуту на номер — тесту не нужен.
    await t.adminPool.query("delete from otp_codes where phone = $1", [owner.phone]);
    const asBuyer = await login(app, codes, "client", owner.phone);
    const info = await flow.call(asBuyer.accessToken, "GET", "/v1/me/deletion");
    expect(info.json().blocked).toBe("staff");
    const res = await flow.call(asBuyer.accessToken, "POST", "/v1/me/deletion/code");
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("account.is_staff");
  });

  it("код другого человека или входа не подходит; кодов в сутки — не больше правила", async () => {
    const a = await flow.activeContract();
    const b = await flow.activeContract();
    const buyerA = await flow.buyerLogin(a.personId, a.phone);
    const buyerB = await flow.buyerLogin(b.personId, b.phone);
    const { otpId, code } = await codeFor(buyerA, a.phone);
    const foreign = await del(buyerB, { otpId, code });
    expect(foreign.statusCode).toBe(400);
    expect(foreign.json().error.code).toBe("account.code_invalid");
    for (let i = 1; i < ACCOUNT_DELETION.codesPerDay; i++) await codeFor(buyerA, a.phone);
    const tooMany = await flow.call(buyerA, "POST", "/v1/me/deletion/code");
    expect(tooMany.statusCode).toBe(429);
    // Без ключа повтора — отказ до кода.
    const noKey = await app.inject({
      method: "DELETE",
      url: "/v1/me",
      headers: bearer(buyerA),
      payload: { otpId, code },
    });
    expect(noKey.statusCode).toBe(400);
  });

  it("сотрудник магазина в кабинете не удаляет аккаунт маршрутом покупателя", async () => {
    const { owner } = await flow.activeContract();
    const res = await del(owner.orgToken, { otpId: randomUUID(), code: "123456" });
    expect(res.statusCode).toBe(403);
  });
});
