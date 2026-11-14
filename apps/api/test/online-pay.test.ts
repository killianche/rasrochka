// Онлайн-оплата взноса (фаза 4, п. 1, D-135): подключение магазина, оплата
// покупателем, уведомление провайдера (подделка, повтор, другая сумма),
// проведение тем же разнесением, что касса, права и «цена не растёт».
import { randomUUID } from "node:crypto";
import { allocate } from "@rasrochka/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { FakeProvider } from "../src/online-pay/fake";
import { YooKassaProvider } from "../src/online-pay/yookassa";
import type { CapturedCodes } from "./support/business";
import { startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
  CLIENT_APP_URL: "https://klient.example",
};
const YK_IP = "185.71.76.10";
const SECRET = "test_SuperSecretKey_123";

/** ЮKassa в памяти: GET /me, POST /payments, GET /payments/:id — по Basic-ключу. */
class YooKassaMock {
  readonly payments = new Map<string, Record<string, unknown>>();
  readonly calls: string[] = [];
  readonly fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const path = url.replace("https://yk.test/v3", "");
    const method = init?.method ?? "GET";
    this.calls.push(`${method} ${path}`);
    const auth = String((init?.headers as Record<string, string>)?.authorization ?? "");
    if (auth !== `Basic ${Buffer.from(`shop-1:${SECRET}`).toString("base64")}`) {
      return new Response(JSON.stringify({ code: "invalid_credentials" }), { status: 401 });
    }
    if (method === "GET" && path === "/me") {
      return Response.json({ account_id: "shop-1", test: true, status: "enabled" });
    }
    if (method === "POST" && path === "/payments") {
      const body = JSON.parse(String(init?.body)) as { amount: { value: string } };
      const id = `yk-${randomUUID()}`;
      const p = {
        id,
        status: "pending",
        paid: false,
        amount: body.amount,
        test: true,
        confirmation: { type: "redirect", confirmation_url: `https://yoomoney.test/pay/${id}` },
      };
      this.payments.set(id, p);
      return Response.json(p);
    }
    const m = /^\/payments\/(.+)$/.exec(path);
    if (method === "GET" && m) {
      const p = this.payments.get(m[1] as string);
      return p ? Response.json(p) : new Response("{}", { status: 404 });
    }
    return new Response("{}", { status: 400 });
  }) as typeof fetch;

  set(id: string, patch: Record<string, unknown>) {
    this.payments.set(id, { ...this.payments.get(id), ...patch });
  }
}

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;
const fake = new FakeProvider((id) => `https://klient.example/v1/online-pay/demo/${id}`);
const yk = new YooKassaMock();

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, {
    env: KEYS,
    sms: null,
    onlinePay: { fake, yookassa: new YooKassaProvider(yk.fetch, "https://yk.test/v3") },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const call: ReturnType<typeof contractFlow>["call"] = (...args) => flow.call(...args);

const webhook = (provider: string, id: string, ip = "127.0.0.1") =>
  app.inject({
    method: "POST",
    url: `/v1/webhooks/payments/${provider}`,
    remoteAddress: ip,
    payload: {
      type: "notification",
      event: "payment.succeeded",
      object: { id, status: "succeeded" },
    },
  });

const pay = (
  token: string,
  contractId: string,
  amountKop: number,
  headers: Record<string, string> = key(),
) => call(token, "POST", `/v1/me/contracts/${contractId}/online-payments`, { amountKop }, headers);

async function contractRow(id: string) {
  const { rows } = await t.adminPool.query(
    `select status, paid_total, remaining_total, total_price,
            (select sum(amount) from installments where contract_id = $1 and is_active) as schedule_sum
       from contracts where id = $1`,
    [id],
  );
  return rows[0];
}

async function onlinePayments(contractId: string) {
  const { rows } = await t.adminPool.query(
    `select id, amount, method, source, status, received_by, idempotency_key from payments
      where contract_id = $1 and source = 'online' order by created_at`,
    [contractId],
  );
  return rows;
}

/** Действующий договор, магазин с демо-оплатой, вход покупателя. */
async function setup(provider: "fake" | "yookassa" = "fake") {
  const c = await flow.activeContract();
  const body =
    provider === "fake"
      ? { provider, shopId: "demo" }
      : { provider, shopId: "shop-1", secret: SECRET };
  const on = await call(c.owner.orgToken, "PUT", "/v1/org/online-pay", body);
  expect(on.statusCode, on.body).toBe(200);
  const buyer = await flow.buyerLogin(c.personId, c.phone);
  return { ...c, buyer };
}

describe("подключение магазина", () => {
  it("владелец подключает и выключает; покупатель видит «Оплатить» только при подключённой", async () => {
    const c = await flow.activeContract();
    const buyer = await flow.buyerLogin(c.personId, c.phone);
    const before = await call(buyer, "GET", `/v1/me/contracts/${c.id}`);
    expect(before.json().onlinePay).toEqual({ available: false, minKop: 100 });
    expect((await pay(buyer, c.id, 10_000)).json().error.code).toBe("online_pay.not_connected");

    const on = await call(c.owner.orgToken, "PUT", "/v1/org/online-pay", {
      provider: "fake",
      shopId: "demo",
    });
    expect(on.json()).toMatchObject({ enabled: true, provider: "fake", shopId: "demo" });
    expect(on.json().webhookUrl).toMatch(/\/v1\/webhooks\/payments\/yookassa$/);
    expect((await call(buyer, "GET", `/v1/me/contracts/${c.id}`)).json().onlinePay.available).toBe(
      true,
    );

    const off = await call(c.owner.orgToken, "DELETE", "/v1/org/online-pay");
    expect(off.json()).toMatchObject({ enabled: false, provider: null });
    expect((await call(buyer, "GET", `/v1/me/contracts/${c.id}`)).json().onlinePay.available).toBe(
      false,
    );
    const audit = await t.adminPool.query(
      `select action from audit_log where actor_org_id = $1 and action like 'org.online_pay%' order by id`,
      [c.owner.orgId],
    );
    expect(audit.rows.map((r) => r.action)).toEqual(["org.online_pay_on", "org.online_pay_off"]);
  });

  it("ключ ЮKassa проверяется у ЮKassa и хранится шифртекстом, назад не отдаётся", async () => {
    const c = await flow.activeContract();
    const bad = await call(c.owner.orgToken, "PUT", "/v1/org/online-pay", {
      provider: "yookassa",
      shopId: "shop-1",
      secret: "wrong",
    });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().error.code).toBe("online_pay.bad_key");
    const ok = await call(c.owner.orgToken, "PUT", "/v1/org/online-pay", {
      provider: "yookassa",
      shopId: "shop-1",
      secret: SECRET,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ enabled: true, provider: "yookassa", testMode: true });
    expect(ok.body).not.toContain(SECRET);
    const { rows } = await t.adminPool.query(
      "select secret_enc from org_online_pay where org_id = $1",
      [c.owner.orgId],
    );
    expect(Buffer.from(rows[0].secret_enc).includes(Buffer.from(SECRET))).toBe(false);
    // Выключение стирает ключ.
    await call(c.owner.orgToken, "DELETE", "/v1/org/online-pay");
    const after = await t.adminPool.query(
      "select secret_enc, enabled from org_online_pay where org_id = $1",
      [c.owner.orgId],
    );
    expect(after.rows[0]).toEqual({ secret_enc: null, enabled: false });
  });

  it("только владелец: кассир и продавец — 403", async () => {
    const c = await flow.activeContract();
    for (const role of ["cashier", "manager"] as const) {
      const m = await flow.member(c.owner.orgId, role);
      expect((await call(m.orgToken, "GET", "/v1/org/online-pay")).statusCode).toBe(403);
      expect(
        (await call(m.orgToken, "PUT", "/v1/org/online-pay", { provider: "fake", shopId: "demo" }))
          .statusCode,
      ).toBe(403);
    }
  });
});

describe("оплата покупателем и уведомление", () => {
  it("оплата очередного платежа: проведена как касса — то же разнесение ядра, долг уменьшился, цена та же", async () => {
    const c = await setup();
    const before = await contractRow(c.id);
    const next = Number(c.rows[0]?.amount);
    const started = await pay(c.buyer, c.id, next);
    expect(started.statusCode, started.body).toBe(200);
    const a = started.json();
    expect(a).toMatchObject({ status: "pending", amountKop: next, replay: false });
    expect(a.confirmationUrl).toMatch(/^https:\/\/klient\.example\/v1\/online-pay\/demo\/fake-/);
    const providerId = String(a.confirmationUrl).split("/").pop() as string;

    // Уведомление до оплаты (подделка «succeeded» в теле) — провайдер говорит pending: не проводим.
    expect((await webhook("fake", providerId)).json()).toEqual({ ok: true });
    expect(await onlinePayments(c.id)).toHaveLength(0);

    fake.settle(providerId, "succeeded");
    expect((await webhook("fake", providerId)).statusCode).toBe(200);
    // Повтор уведомления (ЮKassa шлёт до 24 часов) — тот же один платёж.
    await webhook("fake", providerId);
    const list = await onlinePayments(c.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      method: "online",
      source: "online",
      status: "confirmed",
      received_by: null,
    });
    // Ключ платежа — не id попытки: его знает покупатель (ревью D-135, п. 1).
    expect(list[0].idempotency_key).not.toBe(a.id);
    expect(Number(list[0].amount)).toBe(next);

    // Разнесение — ядро по тем же строкам графика, что у кассы.
    const { rows: alloc } = await t.adminPool.query(
      `select i.seq, a.amount from payment_allocations a join installments i on i.id = a.installment_id
        where a.payment_id = $1 order by i.seq`,
      [list[0].id],
    );
    const expected = allocate(
      c.rows.map((r) => ({ ...r, paid: 0n })),
      BigInt(next),
      "fifo",
    ).allocations.map((x) => ({ seq: x.seq, amount: String(x.amount) }));
    expect(alloc.map((r) => ({ seq: r.seq, amount: String(r.amount) }))).toEqual(expected);

    const after = await contractRow(c.id);
    expect(BigInt(after.remaining_total)).toBe(BigInt(before.remaining_total) - BigInt(next));
    expect(after.total_price).toBe(before.total_price);
    expect(after.schedule_sum).toBe(before.schedule_sum);

    // Покупатель видит онлайн-платёж в договоре и в «Платежах» (схема ответа — со способом «онлайн»).
    const card = await call(c.buyer, "GET", `/v1/me/contracts/${c.id}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json().payments).toEqual(
      expect.arrayContaining([expect.objectContaining({ method: "online", amountKop: next })]),
    );
    const mine = await call(c.buyer, "GET", "/v1/me/payments");
    expect(mine.statusCode, mine.body).toBe(200);
    // Покупатель после возврата — «Оплачено».
    const status = await call(c.buyer, "GET", `/v1/me/online-payments/${a.id}`);
    expect(status.json()).toMatchObject({ status: "succeeded", paymentId: list[0].id });
    // Магазин видит платёж «онлайн» в платежах договора и в кассе.
    const payments = await call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}/payments`);
    expect(payments.json().items[0]).toMatchObject({ method: "online", source: "online" });
    const cash = await call(c.owner.orgToken, "GET", "/v1/org/cash");
    expect(cash.json().byMethod).toEqual(
      expect.arrayContaining([expect.objectContaining({ method: "online", amountKop: next })]),
    );
    // Журнал договора: принят онлайн.
    const ev = await t.adminPool.query(
      `select payload from contract_events where contract_id = $1 and type = 'payment.accepted'
        and payload ->> 'online' = 'true'`,
      [c.id],
    );
    expect(ev.rows).toHaveLength(1);
  });

  it("повтор нажатия с тем же ключом — та же попытка; ключ с другой суммой — 409", async () => {
    const c = await setup();
    const k = key();
    const first = await pay(c.buyer, c.id, 50_000, k);
    const again = await pay(c.buyer, c.id, 50_000, k);
    expect(again.json()).toMatchObject({ id: first.json().id, replay: true, status: "pending" });
    expect((await pay(c.buyer, c.id, 60_000, k)).statusCode).toBe(409);
    expect((await pay(c.buyer, c.id, 50_000, {})).statusCode).toBe(400);
  });

  it("сумма: не больше остатка и не меньше 1 ₽", async () => {
    const c = await setup();
    const row = await contractRow(c.id);
    expect((await pay(c.buyer, c.id, Number(row.remaining_total) + 1)).json().error.code).toBe(
      "payment.exceeds_remaining",
    );
    expect((await pay(c.buyer, c.id, 99)).json().error.code).toBe("online_pay.too_small");
    const all = await pay(c.buyer, c.id, Number(row.remaining_total));
    expect(all.statusCode, all.body).toBe(200);
  });

  it("отказ на странице оплаты — попытка отменена, платежа нет", async () => {
    const c = await setup();
    const a = (await pay(c.buyer, c.id, 30_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    const page = await app.inject({ method: "GET", url: `/v1/online-pay/demo/${providerId}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("Оплатить (демо)");
    const res = await app.inject({
      method: "POST",
      url: `/v1/online-pay/demo/${providerId}/cancel`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "",
    });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe(`https://klient.example/contract/${c.id}?pay=${a.id}`);
    expect((await call(c.buyer, "GET", `/v1/me/online-payments/${a.id}`)).json().status).toBe(
      "canceled",
    );
    expect(await onlinePayments(c.id)).toHaveLength(0);
  });

  it("демо-страница «Оплатить» проводит платёж тем же обработчиком", async () => {
    const c = await setup();
    const a = (await pay(c.buyer, c.id, 30_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    const res = await app.inject({
      method: "POST",
      url: `/v1/online-pay/demo/${providerId}/pay`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "",
    });
    expect(res.statusCode).toBe(303);
    expect(await onlinePayments(c.id)).toHaveLength(1);
  });

  it("деньги пришли, а договор уже погашен кассой — не проводим, владельцу «требует внимания»", async () => {
    const c = await setup();
    const row = await contractRow(c.id);
    const a = (await pay(c.buyer, c.id, Number(row.remaining_total))).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    const cash = await call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/payments`,
      { amountKop: Number(row.remaining_total), method: "cash", confirmUnusual: true },
      key(),
    );
    expect(cash.statusCode, cash.body).toBe(200);
    fake.settle(providerId, "succeeded");
    await webhook("fake", providerId);
    expect(await onlinePayments(c.id)).toHaveLength(0);
    const after = await contractRow(c.id);
    expect(after.status).toBe("completed");
    const settings = await call(c.owner.orgToken, "GET", "/v1/org/online-pay");
    expect(settings.json().attempts[0]).toMatchObject({
      id: a.id,
      status: "succeeded",
      problem: "contract_closed",
      paymentId: null,
    });
  });

  it("сторно онлайн-платежа — обычное, владельцем; кассир — нет", async () => {
    const c = await setup();
    const a = (await pay(c.buyer, c.id, 30_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    fake.settle(providerId, "succeeded");
    await webhook("fake", providerId);
    const [p] = await onlinePayments(c.id);
    const cashier = await flow.member(c.owner.orgId, "cashier");
    const denied = await call(cashier.orgToken, "POST", `/v1/org/payments/${p.id}/reverse`, {
      reason: "not_received",
    });
    expect(denied.statusCode).toBe(403);
    const ok = await call(c.owner.orgToken, "POST", `/v1/org/payments/${p.id}/reverse`, {
      reason: "not_received",
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().payment).toMatchObject({ status: "reversed", method: "online" });
  });
});

describe("ЮKassa: уведомление проверяется", () => {
  it("не с адреса ЮKassa — 403; с адреса — проверка статуса запросом; другая сумма — не проводим", async () => {
    const c = await setup("yookassa");
    const a = (await pay(c.buyer, c.id, 40_000)).json();
    expect(a.confirmationUrl).toMatch(/^https:\/\/yoomoney\.test\/pay\/yk-/);
    const providerId = String(a.confirmationUrl).split("/").pop() as string;

    // Подделка с чужого адреса — даже не спрашиваем ЮKassa.
    const calls = yk.calls.length;
    expect((await webhook("yookassa", providerId, "203.0.113.5")).statusCode).toBe(403);
    expect(yk.calls.length).toBe(calls);
    // С адреса ЮKassa, но платёж в ЮKassa ещё не оплачен — платежа нет.
    expect((await webhook("yookassa", providerId, YK_IP)).statusCode).toBe(200);
    expect(yk.calls.at(-1)).toBe(`GET /payments/${providerId}`);
    expect(await onlinePayments(c.id)).toHaveLength(0);
    // Оплачен, но сумма в ЮKassa меньше — в график не проводим.
    yk.set(providerId, {
      status: "succeeded",
      paid: true,
      amount: { value: "100.00", currency: "RUB" },
    });
    await webhook("yookassa", providerId, YK_IP);
    expect(await onlinePayments(c.id)).toHaveLength(0);
    const { rows } = await t.adminPool.query(
      "select status, problem from online_payments where id = $1",
      [a.id],
    );
    expect(rows[0]).toEqual({ status: "succeeded", problem: "amount_mismatch" });
  });

  it("IPv6 ЮKassa принимается; оплаченный — проведён; чужой id — ok: false", async () => {
    const c = await setup("yookassa");
    const a = (await pay(c.buyer, c.id, 40_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    yk.set(providerId, { status: "succeeded", paid: true });
    expect((await webhook("yookassa", providerId, "2a02:5180::1")).json()).toEqual({ ok: true });
    expect(await onlinePayments(c.id)).toHaveLength(1);
    expect((await webhook("yookassa", "yk-unknown", YK_IP)).json()).toEqual({ ok: false });
  });

  it("сверка: уведомление не дошло — сервер спрашивает ЮKassa сам", async () => {
    const c = await setup("yookassa");
    const a = (await pay(c.buyer, c.id, 20_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    yk.set(providerId, { status: "succeeded", paid: true });
    const r = await app.onlinePay.reconcile(0);
    expect(r.succeeded).toBeGreaterThanOrEqual(1);
    expect(await onlinePayments(c.id)).toHaveLength(1);
  });
});

describe("ревью D-135", () => {
  it("платёж с ключом = id попытки уже есть (старое «я оплатил») — проводка не ломается", async () => {
    const c = await setup();
    const a = (await pay(c.buyer, c.id, 30_000)).json();
    await t.adminPool.query(
      `insert into payments (org_id, contract_id, amount, paid_on, method, source, status, idempotency_key, kind)
       select org_id, id, 30000, current_date, 'card_transfer', 'client_report', 'pending', $2, 'regular'
         from contracts where id = $1`,
      [c.id, a.id],
    );
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    fake.settle(providerId, "succeeded");
    expect((await webhook("fake", providerId)).statusCode).toBe(200);
    expect(await onlinePayments(c.id)).toHaveLength(1);
  });

  it("тестовый платёж там, где деньги настоящие, — не проводим, владельцу «требует внимания»", async () => {
    const c = await setup("yookassa");
    const a = (await pay(c.buyer, c.id, 20_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    yk.set(providerId, { status: "succeeded", paid: true, test: true });
    // Как на проде: сервис не принимает тестовые платежи (allowTest = false).
    const service = app.onlinePay as unknown as { deps: { allowTest: boolean } };
    service.deps.allowTest = false;
    try {
      await webhook("yookassa", providerId, YK_IP);
    } finally {
      service.deps.allowTest = true;
    }
    expect(await onlinePayments(c.id)).toHaveLength(0);
    const { rows } = await t.adminPool.query(
      "select status, problem from online_payments where id = $1",
      [a.id],
    );
    expect(rows[0]).toEqual({ status: "succeeded", problem: "test_payment" });
  });

  it("магазин выключил, пока покупатель на странице ЮKassa, — оплата всё равно проведена, потом ключ стёрт", async () => {
    const c = await setup("yookassa");
    const a = (await pay(c.buyer, c.id, 20_000)).json();
    const providerId = String(a.confirmationUrl).split("/").pop() as string;
    await call(c.owner.orgToken, "DELETE", "/v1/org/online-pay");
    const kept = await t.adminPool.query(
      "select enabled, secret_enc is not null as has_key from org_online_pay where org_id = $1",
      [c.owner.orgId],
    );
    expect(kept.rows[0]).toEqual({ enabled: false, has_key: true });
    yk.set(providerId, { status: "succeeded", paid: true });
    await webhook("yookassa", providerId, YK_IP);
    expect(await onlinePayments(c.id)).toHaveLength(1);
    await app.onlinePay.reconcile(0);
    const wiped = await t.adminPool.query(
      "select secret_enc is not null as has_key from org_online_pay where org_id = $1",
      [c.owner.orgId],
    );
    expect(wiped.rows[0]).toEqual({ has_key: false });
  });

  it("на проде тестовый магазин ЮKassa не подключить", async () => {
    const c = await flow.activeContract();
    const service = app.onlinePay as unknown as { deps: { allowTest: boolean } };
    service.deps.allowTest = false;
    try {
      const res = await call(c.owner.orgToken, "PUT", "/v1/org/online-pay", {
        provider: "yookassa",
        shopId: "shop-1",
        secret: SECRET,
      });
      expect(res.statusCode).toBe(422);
      expect(res.json().error.code).toBe("online_pay.test_shop");
    } finally {
      service.deps.allowTest = true;
    }
  });
});

describe("права покупателя", () => {
  it("чужой договор — 404; токен магазина — 403; чужая попытка — 404", async () => {
    const mine = await setup();
    const other = await setup();
    expect((await pay(other.buyer, mine.id, 10_000)).statusCode).toBe(404);
    expect((await pay(mine.owner.orgToken, mine.id, 10_000)).statusCode).toBe(403);
    const a = (await pay(mine.buyer, mine.id, 10_000)).json();
    expect((await call(other.buyer, "GET", `/v1/me/online-payments/${a.id}`)).statusCode).toBe(404);
  });

  it("база: покупатель не пишет в таблицы оплаты напрямую", async () => {
    const c = await setup();
    const client = await t.appPool.connect();
    try {
      await client.query("begin");
      await client.query(
        `select set_config('app.surface', 'client', true), set_config('app.user_id', $1, true)`,
        [randomUUID()],
      );
      await expect(
        client.query(`update online_payments set status = 'succeeded' where contract_id = $1`, [
          c.id,
        ]),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await client.query("rollback");
      client.release();
    }
    // Служебные функции — только поверхность system.
    const biz = await t.appPool.connect();
    try {
      await biz.query("begin");
      await biz.query(`select set_config('app.surface', 'business', true)`);
      await expect(
        biz.query("select public.online_pay_apply(gen_random_uuid(), 1, '[]'::jsonb, null)"),
      ).rejects.toThrow(/служебная/);
    } finally {
      await biz.query("rollback");
      biz.release();
    }
  });
});
