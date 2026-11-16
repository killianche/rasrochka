// QR клиента (E2.8, D-123; база 0067): покупатель показывает код на 90 секунд,
// касса магазина сканирует и находит своего клиента. В коде нет личных данных,
// код одноразовый, новый гасит прежний; чужому магазину скан не говорит, кто
// это; наблюдатель не сканирует; попытки ограничены; покупатель видит, кто
// отсканировал, — на экране QR и в «Кто смотрел».
import { CLIENT_QR } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  type CapturedCodes,
  login,
  ownerWithStore,
  randomPhone,
  startApp,
} from "./support/business";
import { contractFlow } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 6).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 7).toString("base64"),
};

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await t?.drop();
});

type Owner = Awaited<ReturnType<typeof ownerWithStore>>;
let passportSeq = 810_000;

async function store(name: string) {
  const owner = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  return owner;
}

/** Клиент магазина (паспорт ввёл магазин) с приложением покупателя. */
async function buyerOf(owner: Owner) {
  const phone = randomPhone().replace("+7928", "+7948");
  const res = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
    lastName: "Евлоев",
    firstName: "Ахмед",
    birthDate: "1990-02-03",
    phone,
    passport: { series: "0000", number: String(passportSeq++) },
  });
  expect(res.statusCode, res.body).toBe(201);
  const personId = res.json().client.id as string;
  const token = await flow.buyerLogin(personId, phone);
  return { personId, phone, token };
}

async function issue(buyerToken: string) {
  const res = await flow.call(buyerToken, "POST", "/v1/me/qr");
  expect(res.statusCode, res.body).toBe(201);
  return res.json<{ id: string; code: string; expiresAt: string; expiresInSec: number }>();
}

const scan = (orgToken: string, code: string) =>
  flow.call(orgToken, "POST", "/v1/org/clients/qr", { code });

const status = (buyerToken: string, id: string) => flow.call(buyerToken, "GET", `/v1/me/qr/${id}`);

describe("код покупателя", () => {
  it("только ключ: rq1. и 43 знака, без личных данных; в базе — sha256", async () => {
    const owner = await store("Электроника Назрань");
    const b = await buyerOf(owner);
    const before = Date.now();
    const qr = await issue(b.token);
    expect(Object.keys(qr).sort()).toEqual(["code", "expiresAt", "expiresInSec", "id"]);
    expect(qr.expiresInSec).toBe(CLIENT_QR.lifetimeSec);
    expect(qr.code).toMatch(/^rq1\.[A-Za-z0-9_-]{43}$/);
    expect(qr.code).not.toContain(b.personId);
    expect(qr.code).not.toContain(b.phone.slice(-7));
    const ttl = Date.parse(qr.expiresAt) - before;
    expect(ttl).toBeGreaterThan((CLIENT_QR.lifetimeSec - 5) * 1000);
    expect(ttl).toBeLessThanOrEqual((CLIENT_QR.lifetimeSec + 5) * 1000);
    const { rows } = await t.adminPool.query<{ token_hash: string }>(
      "select token_hash from client_qr_tokens where id = $1",
      [qr.id],
    );
    expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain(qr.code.slice(4));
  });

  it("срок в базе — не больше 5 минут", async () => {
    const owner = await store("Электроника Сунжа");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    await expect(
      t.adminPool.query(
        "update client_qr_tokens set expires_at = created_at + interval '10 minutes' where id = $1",
        [qr.id],
      ),
    ).rejects.toThrow();
  });

  it("без подтверждённого входа кода нет; кабинет магазина код не берёт", async () => {
    const stranger = await login(app, codes, "client");
    const res = await flow.call(stranger.accessToken, "POST", "/v1/me/qr");
    expect(res.statusCode).toBe(403);
    const owner = await store("Электроника Малгобек");
    expect((await flow.call(owner.orgToken, "POST", "/v1/me/qr")).statusCode).toBe(403);
  });
});

describe("скан в кабинете", () => {
  it("свой покупатель → карточка; покупатель видит магазин; повтор — устарел", async () => {
    const owner = await store("Электроника Магас");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    expect((await status(b.token, qr.id)).json()).toMatchObject({ status: "active", store: null });

    const res = await scan(owner.orgToken, qr.code);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ result: "client", personId: b.personId });

    const seen = (await status(b.token, qr.id)).json();
    expect(seen).toMatchObject({ status: "scanned", store: "Электроника Магас" });
    expect(seen.scannedAt).toEqual(expect.any(String));

    const again = await scan(owner.orgToken, qr.code);
    expect(again.statusCode).toBe(404);
    expect(again.json().error.code).toBe("client_qr.expired");
  });

  it("чужой магазин: «не ваш покупатель» без имени, телефона и id", async () => {
    const owner = await store("Мебель Магас");
    const other = await store("Дом и уют Карабулак");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    const res = await scan(other.orgToken, qr.code);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ result: "not_client" });
    expect(res.body).not.toContain(b.personId);
    expect(res.body).not.toContain("Евлоев");
    expect(res.body).not.toContain(b.phone.slice(-7));
    // Код погашен — и для своего магазина тоже: одноразовый при любом ответе.
    expect((await scan(owner.orgToken, qr.code)).statusCode).toBe(404);
    expect((await status(b.token, qr.id)).json()).toMatchObject({
      status: "scanned",
      store: "Дом и уют Карабулак",
    });
  });

  it("новый код гасит прежний", async () => {
    const owner = await store("Электроника Плиево");
    const b = await buyerOf(owner);
    const first = await issue(b.token);
    const second = await issue(b.token);
    expect((await scan(owner.orgToken, first.code)).statusCode).toBe(404);
    expect((await status(b.token, first.id)).json()).toMatchObject({ status: "expired" });
    expect((await scan(owner.orgToken, second.code)).json()).toMatchObject({ result: "client" });
  });

  it("истёкший код — устарел", async () => {
    const owner = await store("Электроника Экажево");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    await t.adminPool.query(
      `update client_qr_tokens set created_at = now() - interval '3 minutes',
              expires_at = now() - interval '1 minute' where id = $1`,
      [qr.id],
    );
    const res = await scan(owner.orgToken, qr.code);
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe("client_qr.expired");
    expect((await status(b.token, qr.id)).json()).toMatchObject({ status: "expired" });
  });

  it("неверный код — 400; похожий, но незнакомый — 404", async () => {
    const owner = await store("Электроника Назрань 2");
    expect((await scan(owner.orgToken, "https://evil.example/x")).statusCode).toBe(400);
    expect((await scan(owner.orgToken, `rq1.${"B".repeat(43)}`)).statusCode).toBe(404);
  });

  it("продавец и кассир сканируют, наблюдатель и покупатель — нет", async () => {
    const owner = await store("Электроника Барсуки");
    const manager = await flow.member(owner.orgId, "manager");
    const cashier = await flow.member(owner.orgId, "cashier");
    const viewer = await flow.member(owner.orgId, "viewer");
    const b = await buyerOf(owner);
    const q1 = await issue(b.token);
    expect((await scan(manager.orgToken, q1.code)).json()).toMatchObject({ result: "client" });
    const q2 = await issue(b.token);
    expect((await scan(cashier.orgToken, q2.code)).json()).toMatchObject({ result: "client" });
    const q3 = await issue(b.token);
    const asViewer = await scan(viewer.orgToken, q3.code);
    expect(asViewer.statusCode, asViewer.body).toBe(403);
    const asBuyer = await scan(b.token, q3.code);
    expect(asBuyer.statusCode, asBuyer.body).toBe(403);
    // Наблюдатель код не погасил.
    expect((await status(b.token, q3.id)).json()).toMatchObject({ status: "active" });
  });

  it("свой код смотрит только хозяин", async () => {
    const owner = await store("Электроника Кантышево");
    const a = await buyerOf(owner);
    const b = await buyerOf(owner);
    const qr = await issue(a.token);
    expect((await status(b.token, qr.id)).statusCode).toBe(404);
  });

  it("журнал: попытка в client_qr_scans, аудит person.qr_scanned, «Кто смотрел» — qr", async () => {
    const owner = await store("Электроника Троицкая");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    await scan(owner.orgToken, qr.code);
    const audit = await t.adminPool.query<{ meta: { result: string } }>(
      `select meta from audit_log where action = 'person.qr_scanned' and entity_id = $1`,
      [b.personId],
    );
    expect(audit.rows.map((r) => r.meta.result)).toEqual(["client"]);
    const lookups = (await flow.call(b.token, "GET", "/v1/me/lookups")).json();
    expect(lookups.log).toContainEqual(
      expect.objectContaining({ kind: "qr", store: "Электроника Троицкая" }),
    );
  });
});

describe("граничные случаи (ревью)", () => {
  it("два скана одного кода одновременно — один находит, второй «устарел»", async () => {
    const owner = await store("Электроника Али-Юрт");
    const cashier = await flow.member(owner.orgId, "cashier");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    const [x, y] = await Promise.all([
      scan(owner.orgToken, qr.code),
      scan(cashier.orgToken, qr.code),
    ]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 404]);
  });

  it("приостановленный магазин находит своего покупателя, заблокированный — нет", async () => {
    const owner = await store("Электроника Яндаре");
    const b = await buyerOf(owner);
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    const q1 = await issue(b.token);
    expect((await scan(owner.orgToken, q1.code)).json()).toMatchObject({ result: "client" });
    await t.adminPool.query(`update orgs set status = 'blocked' where id = $1`, [owner.orgId]);
    const q2 = await issue(b.token);
    expect((await scan(owner.orgToken, q2.code)).statusCode).toBe(403);
    expect((await status(b.token, q2.id)).json()).toMatchObject({ status: "active" });
  });

  it("отключённый сотрудник не сканирует", async () => {
    const owner = await store("Электроника Гамурзиево");
    const cashier = await flow.member(owner.orgId, "cashier");
    const b = await buyerOf(owner);
    await t.adminPool.query(
      `update org_members set status = 'disabled' where org_id = $1 and user_id = $2`,
      [owner.orgId, cashier.userId],
    );
    const qr = await issue(b.token);
    expect((await scan(cashier.orgToken, qr.code)).statusCode).toBe(403);
  });

  it("вход покупателя заблокирован — «устарел», код не гаснет и не пишет «отсканировал»", async () => {
    const owner = await store("Электроника Плиево 2");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    const { rows } = await t.adminPool.query<{ user_id: string }>(
      "select user_id from client_qr_tokens where id = $1",
      [qr.id],
    );
    await t.adminPool.query(`update users set status = 'blocked' where id = $1`, [
      rows[0]?.user_id,
    ]);
    expect((await scan(owner.orgToken, qr.code)).statusCode).toBe(404);
    const used = await t.adminPool.query("select used_at from client_qr_tokens where id = $1", [
      qr.id,
    ]);
    expect(used.rows[0]?.used_at).toBeNull();
  });

  it("лимит выдачи — retry-after на окно выдачи, не минута", async () => {
    const owner = await store("Электроника Барсуки 2");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    await t.adminPool.query(
      `insert into client_qr_tokens (user_id, token_hash, created_at, expires_at)
       select user_id, md5(random()::text) || md5(random()::text), now() - interval '1 minute', now() - interval '30 seconds'
         from client_qr_tokens, generate_series(1, $2) where id = $1`,
      [qr.id, CLIENT_QR.issuePerHour],
    );
    const res = await flow.call(b.token, "POST", "/v1/me/qr");
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(60);
  });

  it("коды старше суток убираются при выдаче", async () => {
    const owner = await store("Электроника Насыр-Корт 2");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    const old = await t.adminPool.query<{ id: string }>(
      `insert into client_qr_tokens (user_id, token_hash, created_at, expires_at)
       select user_id, md5(random()::text) || md5(random()::text), now() - interval '3 days', now() - interval '3 days' + interval '1 minute'
         from client_qr_tokens where id = $1 returning id`,
      [qr.id],
    );
    await issue(b.token);
    const left = await t.adminPool.query("select 1 from client_qr_tokens where id = $1", [
      old.rows[0]?.id,
    ]);
    expect(left.rowCount).toBe(0);
  });
});

describe("лимиты", () => {
  it(`сотрудник — не больше ${CLIENT_QR.scansPerMinute} попыток в минуту, неудачные считаются`, async () => {
    const owner = await store("Электроника Сагопши");
    for (let i = 0; i < CLIENT_QR.scansPerMinute; i++) {
      const res = await scan(owner.orgToken, `rq1.${String(i).padStart(43, "C")}`);
      expect(res.statusCode).toBe(404);
    }
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    const res = await scan(owner.orgToken, qr.code);
    expect(res.statusCode).toBe(429);
    // Отказ по лимиту код не гасит.
    expect((await status(b.token, qr.id)).json()).toMatchObject({ status: "active" });
  });

  it(`покупатель — не больше ${CLIENT_QR.issuePerHour} кодов в час`, async () => {
    const owner = await store("Электроника Насыр-Корт");
    const b = await buyerOf(owner);
    const qr = await issue(b.token);
    await t.adminPool.query(
      `insert into client_qr_tokens (user_id, token_hash, created_at, expires_at)
       select user_id, md5(random()::text) || md5(random()::text), now() - interval '1 minute', now() - interval '30 seconds'
         from client_qr_tokens, generate_series(1, $2) where id = $1`,
      [qr.id, CLIENT_QR.issuePerHour],
    );
    const res = await flow.call(b.token, "POST", "/v1/me/qr");
    expect(res.statusCode).toBe(429);
  });
});
