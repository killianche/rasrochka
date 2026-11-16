// Поручители (E2.4, D-120; база 0064): магазин добавляет в черновик только
// своего клиента с приложением → после фиксации условий поручитель сам видит
// приглашение и отвечает «Я поручитель» под хэшем PDF → только тогда магазин
// начинает договор. Поручитель видит только этот договор; сотрудник магазина
// за него не отвечает; число поручителей по тарифу проверяет база; просрочка
// от CONTRACTS.guarantorNotifyDays — пометка для плашки.
import { CONTRACTS } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, randomPhone, startApp } from "./support/business";
import { contractFlow, key, nextFifth, TARIFF } from "./support/contract-flow";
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

const STORE = "Электроника Назрань";
let passportSeq = 700_000;

type Owner = Awaited<ReturnType<typeof ownerWithStore>>;
interface Person {
  personId: string;
  phone: string;
  passport: string;
}

async function store(required = 0, name = STORE) {
  const owner = await ownerWithStore(app, codes, name);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  const tariff = await flow.call(owner.orgToken, "POST", "/v1/org/tariffs", {
    ...TARIFF,
    guarantorsRequired: required,
  });
  expect(tariff.statusCode, tariff.body).toBe(201);
  return { owner, tariffId: tariff.json().id as string };
}

async function client(owner: Owner, lastName: string, firstName: string, phone?: string) {
  const number = String(passportSeq++);
  const p = phone ?? randomPhone().replace("+7928", "+7938");
  const res = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
    lastName,
    firstName,
    birthDate: "1985-04-01",
    phone: p,
    passport: { series: "0000", number },
  });
  expect(res.statusCode, res.body).toBe(201);
  return { personId: res.json().client.id as string, phone: p, passport: number } as Person;
}

async function draft(owner: Owner, tariffId: string, personId: string) {
  const res = await flow.call(owner.orgToken, "POST", "/v1/org/contracts", {
    personId,
    tariffId,
    items: [
      { name: "Samsung Galaxy A55 8/256", qty: 1, unitPriceKop: 4_599_000, serial: "SN-777" },
    ],
    termMonths: 6,
    downKop: 1_000_000,
    firstDueDate: nextFifth(),
    clauses: [],
  });
  expect(res.statusCode, res.body).toBe(201);
  const id = res.json().id as string;
  const seen = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`);
  expect(seen.statusCode, seen.body).toBe(200);
  return id;
}

const setGuarantor = (owner: Owner, id: string, personId: string, relation = "Брат") =>
  flow.call(owner.orgToken, "PUT", `/v1/org/contracts/${id}/guarantors/${personId}`, {
    relation,
  });

async function sign(owner: Owner, id: string) {
  const res = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
  expect(res.statusCode, res.body).toBe(200);
}

async function buyerConfirms(owner: Owner, id: string, phone: string) {
  const start = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/start`);
  const verify = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/verify`, {
    otpId: start.json().otpId,
    code: codes.codeFor(phone),
  });
  expect(verify.statusCode, verify.body).toBe(200);
}

const activate = (owner: Owner, id: string) =>
  flow.call(
    owner.orgToken,
    "POST",
    `/v1/org/contracts/${id}/activate`,
    { downPaymentMethod: "cash" },
    key(),
  );

async function docSha(id: string): Promise<string> {
  const { rows } = await t.adminPool.query<{ sha: string }>(
    `select sha256 as sha from contract_documents where contract_id = $1 and kind = 'contract_pdf'`,
    [id],
  );
  return rows[0]?.sha as string;
}

/** Магазин, покупатель, поручитель с приложением, черновик с поручителем и зафиксированные условия. */
async function invited() {
  const { owner, tariffId } = await store();
  const buyer = await client(owner, "Аушев", "Мурад");
  const g = await client(owner, "Евлоев", "Руслан");
  const gToken = await flow.buyerLogin(g.personId, g.phone);
  const id = await draft(owner, tariffId, buyer.personId);
  const added = await setGuarantor(owner, id, g.personId);
  expect(added.statusCode, added.body).toBe(200);
  expect(added.json().guarantors).toMatchObject([{ personId: g.personId, status: "invited" }]);
  // Черновик поручитель не видит: условия ещё меняются.
  expect((await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items).toEqual([]);
  await sign(owner, id);
  return { owner, tariffId, buyer, g, gToken, id };
}

const guaranteeUrl = (id: string, tail = "") => `/v1/me/guarantees/${id}${tail}`;

describe("поручитель соглашается сам в приложении (D-120)", () => {
  it("приглашение → условия → «Я поручитель» под хэшем PDF → магазин начинает договор", async () => {
    const { owner, buyer, g, gToken, id } = await invited();
    const list = await flow.call(gToken, "GET", "/v1/me/guarantees");
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().items).toEqual([
      expect.objectContaining({
        contractId: id,
        store: STORE,
        buyer: "Мурад А.",
        relation: "Брат",
        status: "invited",
        contractStatus: "awaiting_signature",
        remainingKop: null,
        alert: false,
      }),
    ]);
    const detail = await flow.call(gToken, "GET", guaranteeUrl(id));
    expect(detail.statusCode, detail.body).toBe(200);
    const sha = await docSha(id);
    expect(detail.json()).toMatchObject({
      items: [{ name: "Samsung Galaxy A55 8/256", qty: 1 }],
      totalPriceKop: expect.any(Number),
      downKop: 1_000_000,
      termMonths: 6,
      liability: "joint",
      documentSha256: sha,
      nextDueDate: null,
    });
    expect(detail.json().schedule).toHaveLength(6);
    // Только этот договор: ни телефона, ни паспорта, ни фамилии покупателя, ни серийного номера.
    for (const secret of [buyer.phone.slice(2), buyer.passport, "Аушев", "SN-777"]) {
      expect(detail.body).not.toContain(secret);
    }

    // Покупатель подтвердил, а поручитель ещё нет — начать нельзя.
    await buyerConfirms(owner, id, buyer.phone);
    const early = await activate(owner, id);
    expect(early.statusCode, early.body).toBe(428);
    expect(early.json().error.code).toBe("contract.guarantor_not_confirmed");

    const yes = await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: sha,
    });
    expect(yes.statusCode, yes.body).toBe(200);
    expect(yes.json()).toEqual({ contractId: id, status: "confirmed" });
    const again = await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: sha,
    });
    expect(again.json()).toEqual({ contractId: id, status: "confirmed" });
    const no = await flow.call(gToken, "POST", guaranteeUrl(id, "/decline"));
    expect(no.statusCode).toBe(409);
    expect(no.json().error.code).toBe("guarantee.already_confirmed");

    const card = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(card.json().guarantors).toMatchObject([{ status: "confirmed" }]);
    const ok = await activate(owner, id);
    expect(ok.statusCode, ok.body).toBe(200);

    const { rows: sig } = await t.adminPool.query(
      `select role, method, document_sha256 as sha from contract_signatures
        where contract_id = $1 and signer_person_id = $2`,
      [id, g.personId],
    );
    expect(sig).toEqual([{ role: "guarantor", method: "in_app", sha }]);
    const { rows: row } = await t.adminPool.query(
      `select status, consent_version, document_sha256 as sha, answer_ip is not null as ip
         from contract_guarantors where contract_id = $1`,
      [id],
    );
    expect(row[0]).toEqual({ status: "confirmed", consent_version: "0.1", sha, ip: true });
    const { rows: audit } = await t.adminPool.query(
      `select action from audit_log where entity_id = $1 and action like 'person.guarantor%'`,
      [g.personId],
    );
    expect(audit.map((a) => a.action)).toEqual(["person.guarantor_confirmed"]);
    const { rows: ev } = await t.adminPool.query(
      `select type from contract_events where contract_id = $1 and type like 'guarantor.%' order by id`,
      [id],
    );
    expect(ev.map((e) => e.type)).toEqual(["guarantor.added", "guarantor.confirmed"]);

    // После согласия — остаток и ближайший платёж; ответить уже нечем.
    const after = await flow.call(gToken, "GET", guaranteeUrl(id));
    expect(after.json()).toMatchObject({
      status: "confirmed",
      contractStatus: "active",
      documentSha256: null,
      nextDueDate: nextFifth(),
    });
    expect(after.json().remainingKop).toBeGreaterThan(0);
  });

  it("«Не согласен» — начать нельзя; пока договор на подписи, можно передумать", async () => {
    const { owner, buyer, gToken, id } = await invited();
    const no = await flow.call(gToken, "POST", guaranteeUrl(id, "/decline"));
    expect(no.statusCode, no.body).toBe(200);
    expect(no.json()).toEqual({ contractId: id, status: "declined" });
    const card = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(card.json().guarantors).toMatchObject([{ status: "declined" }]);
    await buyerConfirms(owner, id, buyer.phone);
    expect((await activate(owner, id)).statusCode).toBe(428);
    expect((await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items).toMatchObject([
      { status: "declined" },
    ]);
    const yes = await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: await docSha(id),
    });
    expect(yes.json()).toEqual({ contractId: id, status: "confirmed" });
    expect((await activate(owner, id)).statusCode).toBe(200);
  });

  it("условия не те, что он видел (другой хэш), — 409, согласия нет", async () => {
    const { gToken, id } = await invited();
    const res = await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: "a".repeat(64),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("guarantee.terms_changed");
    const { rows } = await t.adminPool.query(
      `select status from contract_guarantors where contract_id = $1`,
      [id],
    );
    expect(rows[0]?.status).toBe("invited");
  });

  it("договор отменили — приглашение пропало, ответить нельзя", async () => {
    const { owner, gToken, id } = await invited();
    const cancel = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/cancel`, {
      reason: "Покупатель передумал",
    });
    expect(cancel.statusCode, cancel.body).toBe(200);
    expect((await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items).toEqual([]);
    expect((await flow.call(gToken, "POST", guaranteeUrl(id, "/decline"))).statusCode).toBe(404);
  });
  it("поручитель удалил аккаунт, не ответив, — приглашение «отказался», в журнале договора", async () => {
    const { owner, g, id } = await invited();
    await t.adminPool.query(`update persons set user_id = null where id = $1`, [g.personId]);
    const card = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}`);
    expect(card.json().guarantors).toMatchObject([{ status: "declined" }]);
    const { rows } = await t.adminPool.query(
      `select payload->>'reason' as reason from contract_events
        where contract_id = $1 and type = 'guarantor.declined'`,
      [id],
    );
    expect(rows).toEqual([{ reason: "account_deleted" }]);
  });
});

describe("кто добавляет и кто отвечает", () => {
  it("поручитель без приложения — 409: кабинет просит установить приложение", async () => {
    const { owner, tariffId } = await store();
    const buyer = await client(owner, "Аушев", "Мурад");
    const g = await client(owner, "Евлоев", "Руслан");
    const id = await draft(owner, tariffId, buyer.personId);
    const res = await setGuarantor(owner, id, g.personId);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("contract.guarantor_no_app");
  });

  it("кассир и наблюдатель не добавляют; чужой магазин — 404; не свой покупатель и сам покупатель — 400", async () => {
    const { owner, tariffId } = await store();
    const buyer = await client(owner, "Аушев", "Мурад");
    const g = await client(owner, "Евлоев", "Руслан");
    await flow.buyerLogin(g.personId, g.phone);
    const id = await draft(owner, tariffId, buyer.personId);
    for (const role of ["cashier", "viewer"] as const) {
      const m = await flow.member(owner.orgId, role);
      expect((await setGuarantor(m as unknown as Owner, id, g.personId)).statusCode).toBe(403);
    }
    const other = await store(0, "Мебель Магас");
    const foreign = await setGuarantor(other.owner, id, g.personId);
    expect(foreign.statusCode).toBe(404);
    // Человек другого магазина (с приложением) — не клиент этого.
    const stranger = await client(other.owner, "Барахоев", "Ислам");
    await flow.buyerLogin(stranger.personId, stranger.phone);
    const notMine = await setGuarantor(owner, id, stranger.personId);
    expect(notMine.statusCode).toBe(400);
    expect(notMine.json().error.code).toBe("contract.guarantor_invalid");
    expect((await setGuarantor(owner, id, buyer.personId)).statusCode).toBe(400);
  });

  it("чужое приглашение и сам покупатель — 404; покупатель и поручитель не видят друг у друга лишнего", async () => {
    const { owner, buyer, g, gToken, id } = await invited();
    // Посторонний покупатель с приложением.
    const other = await client(owner, "Цечоев", "Адам");
    const otherToken = await flow.buyerLogin(other.personId, other.phone);
    expect((await flow.call(otherToken, "GET", guaranteeUrl(id))).statusCode).toBe(404);
    expect(
      (
        await flow.call(otherToken, "POST", guaranteeUrl(id, "/confirm"), {
          documentSha256: await docSha(id),
        })
      ).statusCode,
    ).toBe(404);
    // Покупатель — не поручитель своего договора.
    const buyerToken = await flow.buyerLogin(buyer.personId, buyer.phone);
    expect((await flow.call(buyerToken, "GET", "/v1/me/guarantees")).json().items).toEqual([]);
    expect((await flow.call(buyerToken, "GET", guaranteeUrl(id))).statusCode).toBe(404);
    // Поручитель не видит договор как свою рассрочку.
    expect((await flow.call(gToken, "GET", `/v1/me/contracts/${id}`)).statusCode).toBe(404);
    const mine = await flow.call(gToken, "GET", "/v1/me/contracts");
    expect(mine.body).not.toContain(id);
    // Другой договор того же покупателя поручитель не видит вовсе.
    const { tariffId } = await t.adminPool
      .query<{ tariffId: string }>(`select tariff_id as "tariffId" from contracts where id = $1`, [
        id,
      ])
      .then((r) => r.rows[0] as { tariffId: string });
    const second = await draft(owner, tariffId, buyer.personId);
    await sign(owner, second);
    expect((await flow.call(gToken, "GET", guaranteeUrl(second))).statusCode).toBe(404);
    const items = (await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items;
    expect(items.map((i: { contractId: string }) => i.contractId)).toEqual([id]);
    expect(g.personId).toBeTruthy();
  });

  it("сотрудник магазина не может ответить за поручителя своего магазина — 403 и запись в аудит", async () => {
    const { owner, g, gToken, id } = await invited();
    const { rows: u } = await t.adminPool.query<{ user_id: string }>(
      `select user_id from persons where id = $1`,
      [g.personId],
    );
    await t.adminPool.query(
      `insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')`,
      [owner.orgId, u[0]?.user_id],
    );
    const self = await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: await docSha(id),
    });
    expect(self.statusCode, self.body).toBe(403);
    expect(self.json().error.code).toBe("guarantee.own_store");
    const { rows } = await t.adminPool.query(
      `select g.status, (select count(*)::int from audit_log a
                          where a.action = 'person.guarantor_self_answer' and a.entity_id = g.person_id) as n
         from contract_guarantors g where g.contract_id = $1`,
      [id],
    );
    expect(rows[0]).toEqual({ status: "invited", n: 1 });
  });

  it("писать в contract_guarantors напрямую роль API не может", async () => {
    const { id, g } = await invited();
    const c = await t.appPool.connect();
    try {
      await expect(
        c.query(
          `update contract_guarantors set status = 'confirmed' where contract_id = $1 and person_id = $2`,
          [id, g.personId],
        ),
      ).rejects.toThrow(/permission denied/);
    } finally {
      c.release();
    }
  });
});

describe("правила тарифа и просрочка", () => {
  it("тариф требует поручителя — без него условия не зафиксировать", async () => {
    const { owner, tariffId } = await store(1);
    const buyer = await client(owner, "Аушев", "Мурад");
    const id = await draft(owner, tariffId, buyer.personId);
    const res = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("contract.guarantors_required");
    const g = await client(owner, "Евлоев", "Руслан");
    await flow.buyerLogin(g.personId, g.phone);
    expect((await setGuarantor(owner, id, g.personId)).statusCode).toBe(200);
    await sign(owner, id);
  });

  it(`просрочка от ${CONTRACTS.guarantorNotifyDays} дней — пометка поручителю; раньше — нет`, async () => {
    const { owner, buyer, gToken, id } = await invited();
    await buyerConfirms(owner, id, buyer.phone);
    await flow.call(gToken, "POST", guaranteeUrl(id, "/confirm"), {
      documentSha256: await docSha(id),
    });
    expect((await activate(owner, id)).statusCode).toBe(200);
    const shift = async (days: number) => {
      const c = await t.adminPool.connect();
      try {
        await c.query("set session_replication_role = replica");
        await c.query(
          `update installments set due_date = due_date - $2::int where contract_id = $1`,
          [id, days],
        );
      } finally {
        await c.query("set session_replication_role = origin");
        c.release();
      }
      await t.adminPool.query("select public.app_overdue_nightly()");
    };
    const first = new Date(`${nextFifth()}T00:00:00Z`).getTime();
    const today = Date.now();
    const toToday = Math.ceil((first - today) / 86_400_000);
    // Первый платёж просрочен на 5 дней (больше льготных 3) — магазин видит, поручителю ещё рано.
    await shift(toToday + 5);
    let row = (await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items[0];
    expect(row.overdueKop).toBeGreaterThan(0);
    expect(row.alert).toBe(false);
    await shift(CONTRACTS.guarantorNotifyDays);
    row = (await flow.call(gToken, "GET", "/v1/me/guarantees")).json().items[0];
    expect(row.alert).toBe(true);
    expect(row.overdueDays).toBeGreaterThanOrEqual(CONTRACTS.guarantorNotifyDays);
  });
});
