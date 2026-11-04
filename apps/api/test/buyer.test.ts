// E1.6а: приложение покупателя (D-079; план 2026-11-04-e1-6-client-app):
// привязка по номеру и 4 цифрам паспорта на каждом входе, только свои
// рассрочки, реквизиты магазина, «я оплатил» с лимитом частоты и ключом
// повтора, решение магазина видно покупателю, PDF своего договора.
import { randomUUID } from "node:crypto";
import { CLIENT, PAYMENTS } from "@rasrochka/rules";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { withRlsContext } from "../src/db/rls";
import { type CapturedCodes, login, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(new Date());

/** Новый вход на тот же номер (как новый телефон): код раз в минуту тесту не мешает. */
async function relogin(phone: string) {
  await t.adminPool.query("delete from otp_codes where phone = $1 and purpose = 'login'", [phone]);
  return login(app, codes, "client", phone);
}

const tailOf = async (personId: string) =>
  (
    await t.adminPool.query<{ tail: string }>(
      "select passport_tail as tail from persons where id = $1",
      [personId],
    )
  ).rows[0]?.tail as string;

const claim = (token: string, contractId: string, amountKop: number, headers = key()) =>
  flow.call(
    token,
    "POST",
    `/v1/me/contracts/${contractId}/payment-claims`,
    { amountKop, method: "card_transfer", paidOn: today() },
    headers,
  );

describe("привязка по номеру (D-079)", () => {
  it("первый вход: маска имени, без подтверждения рассрочек нет; неверные цифры — попытка; верные — привязка", async () => {
    const { personId, phone } = await flow.activeContract();
    const s = await login(app, codes, "client", phone);
    const state = await flow.call(s.accessToken, "GET", "/v1/me/identity");
    expect(state.json()).toEqual({
      verified: false,
      linked: false,
      found: true,
      maskedName: "М*** А***",
      check: "passport",
      attemptsLeft: CLIENT.identity.maxFailsDay,
    });
    // До подтверждения ни сводки, ни договора, ни «я оплатил».
    const closed = await flow.call(s.accessToken, "GET", "/v1/me/contracts");
    expect(closed.statusCode).toBe(403);
    expect(closed.json().error.code).toBe("client.identity_required");

    const wrong = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: "9999",
    });
    expect(wrong.json()).toEqual({ ok: false, attemptsLeft: CLIENT.identity.maxFailsDay - 1 });
    const ok = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    expect(ok.json()).toEqual({ ok: true, attemptsLeft: null });
    const linked = await t.adminPool.query("select user_id from persons where id = $1", [personId]);
    expect(linked.rows[0].user_id).toBe(s.userId);
    expect((await flow.call(s.accessToken, "GET", "/v1/me/contracts")).statusCode).toBe(200);

    // Аудит: неудачная попытка и привязка.
    const audit = await t.adminPool.query<{ action: string }>(
      "select action from audit_log where actor_user_id = $1 and action like 'client.identity%' order by id",
      [s.userId],
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      "client.identity_failed",
      "client.identity_linked",
    ]);
  });

  it("новый вход на тот же номер — снова подтверждение: номер мог сменить владельца", async () => {
    const { personId, phone } = await flow.activeContract();
    await flow.buyerLogin(personId, phone);
    // Новый владелец номера входит в тот же аккаунт, паспорта прежнего не знает.
    const stranger = await relogin(phone);
    const state = (await flow.call(stranger.accessToken, "GET", "/v1/me/identity")).json();
    expect(state).toMatchObject({ verified: false, linked: true, found: true });
    expect((await flow.call(stranger.accessToken, "GET", "/v1/me/contracts")).statusCode).toBe(403);
    expect((await claim(stranger.accessToken, randomUUID(), 100)).statusCode).toBe(403);
  });

  it("попытки на сутки кончаются — 429, и верные цифры уже не принимаются", async () => {
    const { personId, phone } = await flow.activeContract();
    const s = await login(app, codes, "client", phone);
    for (let i = 0; i < CLIENT.identity.maxFailsDay; i++) {
      const res = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
        passportTail: "0001",
      });
      expect(res.json().ok).toBe(false);
    }
    const locked = await flow.call(s.accessToken, "POST", "/v1/me/identity", {
      passportTail: await tailOf(personId),
    });
    expect(locked.statusCode).toBe(429);
  });

  it("у номера нет рассрочек — «не найдено», подтверждать нечего", async () => {
    const s = await login(app, codes, "client");
    const state = (await flow.call(s.accessToken, "GET", "/v1/me/identity")).json();
    expect(state).toMatchObject({
      verified: false,
      linked: false,
      found: false,
      maskedName: null,
      check: null,
    });
    const res = await flow.call(s.accessToken, "POST", "/v1/me/identity", { passportTail: "1234" });
    expect(res.json().ok).toBe(false);
  });

  it("сотрудник с входом кабинета в маршруты покупателя не ходит", async () => {
    const { owner } = await flow.activeContract();
    const res = await flow.call(owner.orgToken, "GET", "/v1/me/identity");
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("auth.client_only");
  });
});

describe("реквизиты для оплаты", () => {
  const DETAILS = {
    sbpPhone: "8 928 000-00-01",
    sbpBank: "Т-Банк",
    recipient: "Ибрагим М.",
    cardNumber: "2200 1234 5678 9012",
    cashAddress: "Назрань, ул. Московская, 1",
    cashHours: "9:00–19:00",
    note: null,
  };

  it("владелец задаёт, номер приводится к +7, правка — в аудит; продавец не меняет, наблюдатель видит", async () => {
    const { owner } = await flow.activeContract();
    const res = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", DETAILS);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().details).toMatchObject({
      sbpPhone: "+79280000001",
      cardNumber: "2200123456789012",
    });
    const audit = await t.adminPool.query<{ meta: { cardTail: string } }>(
      "select meta from audit_log where actor_org_id = $1 and action = 'org.payment_details'",
      [owner.orgId],
    );
    expect(audit.rows[0]?.meta.cardTail).toBe("9012");
    const manager = await flow.member(owner.orgId, "manager");
    expect(
      (await flow.call(manager.orgToken, "PUT", "/v1/org/payment-details", DETAILS)).statusCode,
    ).toBe(403);
    const viewer = await flow.member(owner.orgId, "viewer");
    const seen = await flow.call(viewer.orgToken, "GET", "/v1/org/payment-details");
    expect(seen.json().details.recipient).toBe("Ибрагим М.");
  });

  it("номер без банка и получателя — 400; чужой номер не мобильный — 400", async () => {
    const { owner } = await flow.activeContract();
    const half = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      ...DETAILS,
      sbpBank: null,
    });
    expect(half.statusCode).toBe(400);
    const bad = await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      ...DETAILS,
      sbpPhone: "123",
    });
    expect(bad.statusCode).toBe(400);
  });

  it("роль API пишет реквизиты только функцией", async () => {
    const { owner } = await flow.activeContract();
    await expectPgError(
      withRlsContext(
        t.appDb,
        { userId: owner.userId, orgId: owner.orgId, surface: "business" },
        (tx) =>
          tx.execute(
            sql`insert into org_payment_details (org_id, note) values (${owner.orgId}, 'подмена')`,
          ),
      ),
      "42501",
    );
  });
});

describe("рассрочки покупателя", () => {
  it("сводка, договор с реквизитами без лишнего, график; «я оплатил» → «на проверке» → решение магазина", async () => {
    const { owner, id, personId, phone, card } = await flow.activeContract();
    await flow.call(owner.orgToken, "PUT", "/v1/org/payment-details", {
      sbpPhone: "+79280000001",
      sbpBank: "Т-Банк",
      recipient: "Ибрагим М.",
      cardNumber: null,
      cashAddress: null,
      cashHours: "9:00–19:00",
      note: "В комментарии — номер договора",
    });
    await t.adminPool.query(
      `update orgs set inn = '0601234567', address = 'Назрань, ул. Московская, 1' where id = $1`,
      [owner.orgId],
    );
    const buyer = await flow.buyerLogin(personId, phone);

    const list = (await flow.call(buyer, "GET", "/v1/me/contracts")).json();
    expect(list.summary.remainingKop).toBe(card.remainingKop);
    expect(list.summary.next).toMatchObject({
      contractId: id,
      amountKop: card.schedule[0].amountKop,
    });
    expect(list.contracts).toHaveLength(1);
    expect(list.contracts[0]).toMatchObject({
      id,
      title: "Samsung Galaxy A55 8/256",
      installmentsPaid: 0,
    });

    const res = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    expect(res.statusCode, res.body).toBe(200);
    const c = res.json();
    expect(c.store.payment).toMatchObject({
      sbpPhone: "+79280000001",
      cashAddress: "Назрань, ул. Московская, 1",
    });
    expect(c.schedule).toHaveLength(6);
    expect(c.buyerLastName).toBe("Аушев");
    // Ни ИНН, ни настроек, ни паспорта, ни телефонов сотрудников.
    expect(res.body).not.toContain("0601234567");
    expect(res.body).not.toMatch(/passport|settings|inn/i);

    // «Я оплатил»: тот же ключ — то же сообщение; в сводке «на проверке».
    const k = key();
    const first = await claim(buyer, id, 100_000, k);
    expect(first.statusCode, first.body).toBe(200);
    const again = await claim(buyer, id, 100_000, k);
    expect(again.json().paymentId).toBe(first.json().paymentId);
    const pending = (await flow.call(buyer, "GET", "/v1/me/contracts")).json();
    expect(pending.summary.pendingKop).toBe(100_000);

    // Магазин не нашёл — покупатель видит причину; второе — подтвердил, остаток меньше.
    await flow.call(owner.orgToken, "POST", `/v1/org/payments/${first.json().paymentId}/claim`, {
      decision: "reject",
      reason: "Перевода с вашей карты не нашли",
    });
    const second = await claim(buyer, id, 200_000);
    const ok = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/payments/${second.json().paymentId}/claim`,
      {
        decision: "confirm",
      },
    );
    expect(ok.statusCode, ok.body).toBe(200);
    const after = (await flow.call(buyer, "GET", `/v1/me/contracts/${id}`)).json();
    const byId = new Map(after.payments.map((p: { id: string }) => [p.id, p]));
    expect(byId.get(first.json().paymentId)).toMatchObject({
      status: "rejected",
      rejectReason: "Перевода с вашей карты не нашли",
    });
    expect(byId.get(second.json().paymentId)).toMatchObject({ status: "confirmed" });
    expect(after.remainingKop).toBe(card.remainingKop - 200_000);

    const feed = (await flow.call(buyer, "GET", "/v1/me/payments")).json();
    expect(feed.history.map((p: { id: string }) => p.id)).toContain(second.json().paymentId);
    expect(feed.due[0]).toMatchObject({ contractId: id, seq: 1 });
  });

  it("сторно покупатель видит отменённым с кодом причины, без текста сотрудника", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    const p = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      {
        amountKop: 100_000,
        method: "cash",
      },
      key(),
    );
    await flow.call(owner.orgToken, "POST", `/v1/org/payments/${p.json().payment.id}/reverse`, {
      reason: "other",
      text: "Тимур ошибся кнопкой",
    });
    const buyer = await flow.buyerLogin(personId, phone);
    const res = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    const reversed = res.json().payments.find((x: { id: string }) => x.id === p.json().payment.id);
    expect(reversed).toMatchObject({ status: "reversed", reversalCode: "other" });
    expect(res.body).not.toContain("Тимур ошибся");
  });

  it("«я оплатил» — не больше claimsPendingPerContract на проверке сразу: дальше 429", async () => {
    const { id, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    for (let i = 0; i < PAYMENTS.claimsPendingPerContract; i++) {
      expect((await claim(buyer, id, 10_000 + i)).statusCode).toBe(200);
    }
    const res = await claim(buyer, id, 50_000);
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("payment.claim_too_often");
  });

  it("PDF своего договора — ссылка на 5 минут; чужой — 404", async () => {
    const a = await flow.activeContract();
    const b = await flow.activeContract();
    const buyer = await flow.buyerLogin(a.personId, a.phone);
    const card = (await flow.call(buyer, "GET", `/v1/me/contracts/${a.id}`)).json();
    const doc = card.documents[0];
    expect(doc?.kind).toBe("contract_pdf");
    const link = await flow.call(buyer, "GET", `/v1/me/contracts/${a.id}/documents/${doc.id}`);
    expect(link.statusCode, link.body).toBe(200);
    expect(link.json().url).toMatch(/^\/v1\/contract-documents\//);
    const { rows } = await t.adminPool.query<{ id: string }>(
      "select id from contract_documents where contract_id = $1 limit 1",
      [b.id],
    );
    const foreign = await flow.call(
      buyer,
      "GET",
      `/v1/me/contracts/${b.id}/documents/${rows[0]?.id}`,
    );
    expect(foreign.statusCode).toBe(404);
    expect((await flow.call(buyer, "GET", `/v1/me/contracts/${b.id}`)).statusCode).toBe(404);
  });
});
