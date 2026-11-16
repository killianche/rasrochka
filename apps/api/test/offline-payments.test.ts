// Цикл 13: необычная сумма, приём без сети (время телефона), похожий приём и
// очередь «Проверьте» (D-092) — на одноразовой базе, как payments.test.
import { addDays, businessToday, OFFLINE } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  const started = await startApp(t, {
    env: {
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
      PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
    },
  });
  app = started.app;
  flow = contractFlow(app, started.codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const accept = (token: string, id: string, body: Record<string, unknown>, headers = key()) =>
  flow.call(
    token,
    "POST",
    `/v1/org/contracts/${id}/payments`,
    { method: "cash", ...body },
    headers,
  );
const count = async (id: string) =>
  Number(
    (
      await t.adminPool.query(
        "select count(*) as n from payments where contract_id = $1 and kind = 'regular'",
        [id],
      )
    ).rows[0].n,
  );

describe("необычная сумма (разбор Б: 55 430 ₽ вместо 9 300 ₽ без вопроса)", () => {
  it("больше трёх «к оплате сейчас» без подтверждения — 409, с подтверждением — принят", async () => {
    const { owner, id, card } = await flow.activeContract();
    const due = card.schedule[0].amountKop as number;
    const big = due * 4;
    const refused = await accept(owner.orgToken, id, { amountKop: big });
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.json().error.code).toBe("payment.unusual_amount");
    expect(refused.json().error.message).toContain("4 раз");
    expect(await count(id)).toBe(0);
    const ok = await accept(owner.orgToken, id, { amountKop: big, confirmUnusual: true });
    expect(ok.statusCode, ok.body).toBe(200);
  });

  it("два платежа сразу — без вопроса; повтор того же ключа после приёма — без вопроса", async () => {
    const { owner, id, card } = await flow.activeContract();
    const due = card.schedule[0].amountKop as number;
    const headers = key();
    const first = await accept(owner.orgToken, id, { amountKop: due * 2 }, headers);
    expect(first.statusCode, first.body).toBe(200);
    const replay = await accept(owner.orgToken, id, { amountKop: due * 2 }, headers);
    expect(replay.json().replay).toBe(true);
  });
});

describe("приём без сети: время телефона", () => {
  it("день платежа — по времени приёма, время сохраняется; повтор — тот же платёж", async () => {
    const { owner, id, card } = await flow.activeContract();
    const deviceAt = new Date(Date.now() - 26 * 3_600_000).toISOString();
    const headers = key();
    const body = { amountKop: card.schedule[0].amountKop, deviceAt, deviceId: crypto.randomUUID() };
    const res = await accept(owner.orgToken, id, body, headers);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().payment.deviceAt).toBe(deviceAt);
    expect(res.json().payment.paidOn).not.toBe(businessToday());
    const again = await accept(owner.orgToken, id, body, headers);
    expect(again.json()).toMatchObject({ replay: true, payment: { id: res.json().payment.id } });
    expect(await count(id)).toBe(1);
  });

  it("часы спешат — 422; пролежал дольше срока — 422 и запись владельцу в «Проверьте»", async () => {
    const { owner, id, card } = await flow.activeContract();
    const amountKop = card.schedule[0].amountKop as number;
    const future = await accept(owner.orgToken, id, {
      amountKop,
      deviceAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
    expect(future.json().error.code).toBe("payment.device_time_future");
    const old = await accept(owner.orgToken, id, {
      amountKop,
      deviceAt: new Date(Date.now() - (OFFLINE.acceptMaxAgeHours + 1) * 3_600_000).toISOString(),
    });
    expect(old.json().error.code).toBe("payment.device_time_old");
    expect(await count(id)).toBe(0);
    const todayRes = await flow.call(owner.orgToken, "GET", "/v1/org/today");
    expect(todayRes.statusCode, todayRes.body).toBe(200);
    const today = todayRes.json();
    const rejected = today.checks.filter((c: { kind: string }) => c.kind === "rejected");
    expect(rejected.map((c: { code: string }) => c.code).sort()).toEqual(["RSP09", "RSP10"]);
    expect(rejected[0]).toMatchObject({ contractId: id, amountKop, second: { offline: true } });
    const resolved = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/payment-rejections/${rejected[0].id}/resolve`,
      { note: "Вернули покупателю" },
    );
    expect(resolved.statusCode, resolved.body).toBe(204);
    const after = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(after.checks.filter((c: { kind: string }) => c.kind === "rejected")).toHaveLength(1);
  });

  it("без сети — только наличные", async () => {
    const { owner, id, card } = await flow.activeContract();
    const res = await accept(owner.orgToken, id, {
      amountKop: card.schedule[0].amountKop,
      method: "card_transfer",
      deviceAt: new Date().toISOString(),
    });
    expect(res.statusCode).toBe(400);
  });

  it("договор уже закрыт другим приёмом — отказ записан, деньги не потеряны молча", async () => {
    const { owner, id, card } = await flow.activeContract();
    const all = await accept(owner.orgToken, id, {
      amountKop: card.remainingKop,
      confirmUnusual: true,
    });
    expect(all.json().completed).toBe(true);
    const late = await accept(owner.orgToken, id, {
      amountKop: card.schedule[0].amountKop,
      deviceAt: new Date(Date.now() - 3_600_000).toISOString(),
    });
    expect(late.statusCode).toBe(412);
    const today = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(today.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "rejected", code: "RS412", contractId: id }),
      ]),
    );
  });
});

describe("похожий приём (D-092): два сотрудника приняли один взнос", () => {
  it("второй не отклоняется, а помечается; владелец видит «Проверьте» и решает", async () => {
    const { owner, id, card } = await flow.activeContract();
    const cashier = await flow.member(owner.orgId, "cashier");
    const amountKop = card.schedule[0].amountKop as number;
    const a = await accept(cashier.orgToken, id, { amountKop });
    const b = await accept(owner.orgToken, id, {
      amountKop,
      deviceAt: new Date(Date.now() - 60_000).toISOString(),
      deviceId: crypto.randomUUID(),
    });
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(a.json().payment.similarStatus).toBe(null);
    expect(b.json().payment).toMatchObject({
      similarTo: a.json().payment.id,
      similarStatus: "open",
    });
    // Цена не выросла: второй лёг на следующий платёж графика.
    expect(b.json().payment.allocations[0].seq).toBe(2);
    expect(b.json().remainingKop).toBe(card.remainingKop - 2 * amountKop);

    const today = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    const check = today.checks.find((c: { kind: string }) => c.kind === "similar");
    expect(check).toMatchObject({
      id: b.json().payment.id,
      amountKop,
      first: { offline: false },
      second: { offline: true },
    });
    // Кассир очередь не видит и решать не может.
    const forCashier = (await flow.call(cashier.orgToken, "GET", "/v1/org/today")).json();
    expect(forCashier.checks).toEqual([]);
    const denied = await flow.call(
      cashier.orgToken,
      "POST",
      `/v1/org/payments/${check.id}/similar`,
      {
        note: "сам",
      },
    );
    expect(denied.statusCode).toBe(403);
    // Без причины — нельзя; с причиной — ушло из очереди, в журнале договора.
    const empty = await flow.call(owner.orgToken, "POST", `/v1/org/payments/${check.id}/similar`, {
      note: " ",
    });
    expect(empty.statusCode).toBe(400);
    const ok = await flow.call(owner.orgToken, "POST", `/v1/org/payments/${check.id}/similar`, {
      note: "Покупатель заплатил за два месяца",
    });
    expect(ok.statusCode, ok.body).toBe(204);
    const after = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(after.checks).toEqual([]);
    const events = await t.adminPool.query(
      "select type from contract_events where contract_id = $1 and type like 'payment.similar%' order by id",
      [id],
    );
    expect(events.rows.map((r) => r.type)).toEqual(["payment.similar", "payment.similar_resolved"]);
  });

  it("«Сторно второго» — обычное сторно: из очереди уходит само", async () => {
    const { owner, id, card } = await flow.activeContract();
    const amountKop = card.schedule[0].amountKop as number;
    await accept(owner.orgToken, id, { amountKop });
    const b = await accept(owner.orgToken, id, { amountKop });
    const rev = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/payments/${b.json().payment.id}/reverse`,
      {
        reason: "duplicate",
      },
    );
    expect(rev.statusCode, rev.body).toBe(200);
    const today = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(today.checks).toEqual([]);
  });

  it("в другой день та же сумма — не похожий (ежемесячный платёж)", async () => {
    const { owner, id, card } = await flow.activeContract();
    const amountKop = card.schedule[0].amountKop as number;
    await accept(owner.orgToken, id, {
      amountKop,
      deviceAt: new Date(Date.now() - 30 * 3_600_000).toISOString(),
    });
    const b = await accept(owner.orgToken, id, { amountKop });
    expect(b.json().payment.similarStatus).toBe(null);
    expect(addDays(businessToday(), 0)).toBe(businessToday());
  });
});
