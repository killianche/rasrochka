import { allocate } from "@rasrochka/core";
import {
  businessToday,
  COLLECTIONS,
  daysBetween,
  findForbiddenWords,
  PAYMENTS,
} from "@rasrochka/rules";
import { t as texts } from "@rasrochka/texts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import type { SmsResult, SmsSender } from "../src/notify/sms";
import {
  type CapturedCodes,
  type MemoryStorage,
  ownerWithStore,
  startApp,
} from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

/** SMS в памяти: что ушло клиенту. */
class CapturedSms implements SmsSender {
  readonly name = "test";
  readonly sent: { phone: string; text: string }[] = [];
  async send(phone: string, text: string): Promise<SmsResult> {
    this.sent.push({ phone, text });
    return { ok: true, providerId: `t${this.sent.length}` };
  }
}

let t: TestDatabase;
let codes: CapturedCodes;
let storage: MemoryStorage;
let app: App;
const sms = new CapturedSms();

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes, storage } = await startApp(t, { env: KEYS, sms }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

// Оформление договора и вход покупателя — общие с buyer.test (support/contract-flow).
let flow: ReturnType<typeof contractFlow>;
const call: ReturnType<typeof contractFlow>["call"] = (...args) => flow.call(...args);
const member: ReturnType<typeof contractFlow>["member"] = (...args) => flow.member(...args);
const activeContract: ReturnType<typeof contractFlow>["activeContract"] = (...args) =>
  flow.activeContract(...args);
const buyerLogin: ReturnType<typeof contractFlow>["buyerLogin"] = (...args) =>
  flow.buyerLogin(...args);

const accept = (token: string, id: string, amountKop: number, headers = key(), method = "cash") =>
  call(
    token,
    "POST",
    `/v1/org/contracts/${id}/payments`,
    { amountKop, method, confirmUnusual: true },
    headers,
  );

const contractRow = async (id: string) =>
  (
    await t.adminPool.query(
      `select status, paid_total, remaining_total, overdue_amount, overdue_days, next_due_date,
              next_due_amount from contracts where id = $1`,
      [id],
    )
  ).rows[0];

/** Сдвинуть график в прошлое (как будто прошли месяцы): мимо заморозки, только в тесте. */
async function shiftScheduleBack(id: string, days: number) {
  const c = await t.adminPool.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(`update installments set due_date = due_date - $2::int where contract_id = $1`, [
      id,
      days,
    ]);
  } finally {
    await c.query("set session_replication_role = origin");
    c.release();
  }
  await t.adminPool.query("select public.app_overdue_nightly()");
}

describe("приём платежа", () => {
  it("очередной платёж: разнесение FIFO ядром, остаток, чек клиенту без запрещённых слов", async () => {
    const { owner, id, phone, card } = await activeContract();
    const first = card.schedule[0].amountKop as number;
    const res = await accept(owner.orgToken, id, first);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.payment).toMatchObject({ amountKop: first, status: "confirmed", kind: "regular" });
    expect(body.payment.allocations).toEqual([{ seq: 1, amountKop: first }]);
    expect(body.remainingKop).toBe(card.remainingKop - first);
    expect(body.receiptSent).toBe(true);
    const receipt = sms.sent.at(-1);
    expect(receipt?.phone).toBe(phone);
    expect(receipt?.text).toContain("Принято");
    expect(findForbiddenWords(receipt?.text ?? "")).toEqual([]);
    const row = await contractRow(id);
    expect(Number(row.paid_total)).toBe(first);
    expect(Number(row.next_due_amount)).toBe(card.schedule[1].amountKop);
  });

  it("двойное нажатие параллельно (тот же ключ) — один платёж", async () => {
    const { owner, id } = await activeContract();
    const headers = key();
    const [a, b] = await Promise.all([
      accept(owner.orgToken, id, 500_000, headers),
      accept(owner.orgToken, id, 500_000, headers),
    ]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(a.json().payment.id).toBe(b.json().payment.id);
    expect([a.json().replay, b.json().replay].sort()).toEqual([false, true]);
    const { rows } = await t.adminPool.query(
      "select count(*)::int as n from payments where contract_id = $1 and kind = 'regular'",
      [id],
    );
    expect(rows[0].n).toBe(1);
  });

  it("«Сегодня»: первые шаги нового магазина — по его данным (цикл 6, В-1)", async () => {
    const fresh = await ownerWithStore(app, codes);
    const empty = await call(fresh.orgToken, "GET", "/v1/org/today");
    expect(empty.statusCode, empty.body).toBe(200);
    expect(empty.json().setup).toEqual({
      tariffs: false,
      paymentDetails: false,
      products: false,
      clients: false,
      contracts: false,
      staff: false,
    });
    const { owner } = await activeContract();
    const ready = (await call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(ready.setup).toMatchObject({ tariffs: true, clients: true, contracts: true });
  });

  it("повтор после обрыва (тот же ключ): тот же платёж и тот же ответ о чеке (цикл 6, В-9)", async () => {
    const { owner, id } = await activeContract();
    const headers = key();
    const first = await accept(owner.orgToken, id, 300_000, headers);
    expect(first.json()).toMatchObject({ replay: false, receipt: "sent", receiptSent: true });
    const sent = sms.sent.length;
    const again = await accept(owner.orgToken, id, 300_000, headers);
    expect(again.statusCode, again.body).toBe(200);
    // Раньше: receiptSent false → «Чек не отправлен: у клиента нет телефона».
    expect(again.json()).toMatchObject({ replay: true, receipt: "sent", receiptSent: true });
    expect(again.json().payment.id).toBe(first.json().payment.id);
    expect(sms.sent.length).toBe(sent);
  });

  it("тот же ключ с другой суммой — отказ, а не второй платёж", async () => {
    const { owner, id } = await activeContract();
    const headers = key();
    expect((await accept(owner.orgToken, id, 500_000, headers)).statusCode).toBe(200);
    const again = await accept(owner.orgToken, id, 600_000, headers);
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("payment.key_reused");
    expect((await accept(owner.orgToken, id, 500_000, headers, "terminal")).statusCode).toBe(409);
  });

  it("больше остатка — отказ; ровно остаток — договор завершён", async () => {
    const { owner, id, card } = await activeContract();
    const over = await accept(owner.orgToken, id, card.remainingKop + 1);
    expect(over.statusCode).toBe(422);
    expect(over.json().error.code).toBe("payment.exceeds_remaining");
    const all = await accept(owner.orgToken, id, card.remainingKop);
    expect(all.statusCode, all.body).toBe(200);
    expect(all.json()).toMatchObject({ remainingKop: 0, completed: true });
    expect((await contractRow(id)).status).toBe("completed");
    expect(sms.sent.at(-1)?.text).toContain("оплачена полностью");
    const after = await accept(owner.orgToken, id, 100);
    expect(after.statusCode).toBe(412);
  });

  it("«с конца» (пример 3): лишнее ложится на последний платёж", async () => {
    const { owner, id, card } = await activeContract("from_end");
    const first = card.schedule[0].amountKop as number;
    const res = await accept(owner.orgToken, id, first + 290_000);
    expect(res.statusCode, res.body).toBe(200);
    const last = card.schedule.at(-1).seq as number;
    expect(res.json().payment.allocations).toEqual([
      { seq: 1, amountKop: first },
      { seq: last, amountKop: 290_000 },
    ]);
    // Та же раскладка, что даёт ядро.
    const rows = card.schedule.map((r: { seq: number; dueDate: string; amountKop: number }) => ({
      seq: r.seq,
      due: r.dueDate,
      amount: BigInt(r.amountKop),
      paid: 0n,
    }));
    expect(
      allocate(rows, BigInt(first + 290_000), "from_end").allocations.map((a) => Number(a.amount)),
    ).toEqual([first, 290_000]);
  });

  it("без Idempotency-Key — 400", async () => {
    const { owner, id } = await activeContract();
    const res = await call(owner.orgToken, "POST", `/v1/org/contracts/${id}/payments`, {
      amountKop: 100,
      method: "cash",
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("сторно", () => {
  it("с причиной: платёж остаётся, остальные разносятся заново, остаток и просрочка пересчитаны", async () => {
    const { owner, id, card } = await activeContract();
    const first = card.schedule[0].amountKop as number;
    const p1 = (await accept(owner.orgToken, id, first)).json().payment;
    const p2 = (await accept(owner.orgToken, id, 300_000)).json().payment;
    expect(p2.allocations).toEqual([{ seq: 2, amountKop: 300_000 }]);
    // Первый платёж графика уже прошёл с запасом льготных дней.
    await shiftScheduleBack(id, 40);
    expect(Number((await contractRow(id)).overdue_amount)).toBe(0);

    const noReason = await call(owner.orgToken, "POST", `/v1/org/payments/${p1.id}/reverse`, {
      reason: "other",
    });
    expect(noReason.statusCode).toBe(400);
    const res = await call(owner.orgToken, "POST", `/v1/org/payments/${p1.id}/reverse`, {
      reason: "wrong_contract",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().payment).toMatchObject({
      status: "reversed",
      reversalCode: "wrong_contract",
    });
    // Второй платёж теперь гасит первый платёж графика (FIFO заново).
    const list = (await call(owner.orgToken, "GET", `/v1/org/contracts/${id}/payments`)).json()
      .items;
    const second = list.find((p: { id: string }) => p.id === p2.id);
    expect(second.allocations).toEqual([{ seq: 1, amountKop: 300_000 }]);
    const row = await contractRow(id);
    expect(Number(row.paid_total)).toBe(300_000);
    expect(Number(row.remaining_total)).toBe(card.remainingKop - 300_000);
    expect(Number(row.overdue_amount)).toBe(first - 300_000);
    expect(row.overdue_days).toBeGreaterThan(0);
    expect(sms.sent.at(-1)?.text).toContain("отменён");
    // Повтор того же сторно (ответ потерялся, «Повторить») — тот же результат,
    // без второго пересчёта и второго SMS (ревью цикла 6, п. 1).
    const sentBefore = sms.sent.length;
    const again = await call(owner.orgToken, "POST", `/v1/org/payments/${p1.id}/reverse`, {
      reason: "wrong_contract",
    });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ replay: true, remainingKop: card.remainingKop - 300_000 });
    expect(sms.sent.length).toBe(sentBefore);
    const events = (await call(owner.orgToken, "GET", `/v1/org/contracts/${id}`)).json().events;
    expect(events.filter((e: { type: string }) => e.type === "payment.reversed")).toHaveLength(1);
    // Сторно того же платежа с другой причиной — нельзя.
    expect(
      (
        await call(owner.orgToken, "POST", `/v1/org/payments/${p1.id}/reverse`, {
          reason: "duplicate",
        })
      ).statusCode,
    ).toBe(412);
  });

  it("сторно последнего платежа возвращает завершённый договор в «действует»", async () => {
    const { owner, id, card } = await activeContract();
    const all = (await accept(owner.orgToken, id, card.remainingKop)).json().payment;
    expect((await contractRow(id)).status).toBe("completed");
    const res = await call(owner.orgToken, "POST", `/v1/org/payments/${all.id}/reverse`, {
      reason: "wrong_amount",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await contractRow(id)).status).toBe("active");
    expect(res.json().remainingKop).toBe(card.remainingKop);
  });

  it("кассир — только свой платёж и только в тот же день; владелец — любой", async () => {
    const { owner, id } = await activeContract();
    const cashier = await member(owner.orgId, "cashier");
    const other = await member(owner.orgId, "cashier");
    const own = (await accept(cashier.orgToken, id, 100_000)).json().payment;
    expect(own.canReverse).toBe(true);
    const ownersPayment = (await accept(owner.orgToken, id, 100_000)).json().payment;
    const notOwn = await call(
      cashier.orgToken,
      "POST",
      `/v1/org/payments/${ownersPayment.id}/reverse`,
      {
        reason: "duplicate",
      },
    );
    expect(notOwn.statusCode).toBe(403);
    expect(notOwn.json().error.code).toBe("payment.reverse_not_own");
    const byOther = await call(other.orgToken, "POST", `/v1/org/payments/${own.id}/reverse`, {
      reason: "duplicate",
    });
    expect(byOther.json().error.code).toBe("payment.reverse_not_own");
    // Вчерашний свой — уже нельзя (PAYMENTS.reverse.ownDays = 0).
    const yesterday = (await accept(cashier.orgToken, id, 100_000)).json().payment;
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      // Срок сторно своим — от дня приёма в кассу (confirmed_at), не от даты клиента.
      await c.query(
        "update payments set confirmed_at = confirmed_at - interval '1 day' where id = $1",
        [yesterday.id],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    const late = await call(cashier.orgToken, "POST", `/v1/org/payments/${yesterday.id}/reverse`, {
      reason: "duplicate",
    });
    expect(late.statusCode).toBe(403);
    expect(late.json().error.code).toBe("payment.reverse_too_late");
    expect(PAYMENTS.reverse.ownDays).toBe(0);
    expect(
      (
        await call(cashier.orgToken, "POST", `/v1/org/payments/${own.id}/reverse`, {
          reason: "duplicate",
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await call(owner.orgToken, "POST", `/v1/org/payments/${yesterday.id}/reverse`, {
          reason: "duplicate",
        })
      ).statusCode,
    ).toBe(200);
    // Наблюдатель не принимает и не сторнирует.
    const viewer = await member(owner.orgId, "viewer");
    expect((await accept(viewer.orgToken, id, 100)).statusCode).toBe(403);
  });
});

describe("магазины и статусы (D-070, D-076)", () => {
  it("чужой магазин не видит и не пишет платежи", async () => {
    const { owner, id } = await activeContract();
    const p = (await accept(owner.orgToken, id, 100_000)).json().payment;
    const stranger = await ownerWithStore(app, codes, "Чужой магазин");
    expect((await accept(stranger.orgToken, id, 100)).statusCode).toBe(404);
    expect(
      (
        await call(stranger.orgToken, "POST", `/v1/org/payments/${p.id}/reverse`, {
          reason: "duplicate",
        })
      ).statusCode,
    ).toBe(404);
    // Чужой договор — 404, как карточка (матрица изоляции), а не пустой список.
    const list = await call(stranger.orgToken, "GET", `/v1/org/contracts/${id}/payments`);
    expect(list.statusCode).toBe(404);
    const today = (await call(stranger.orgToken, "GET", "/v1/org/today")).json();
    expect([...today.overdue, ...today.dueToday, ...today.claims]).toEqual([]);
  });

  it("заблокированный не принимает; приостановленный — принимает (D-076), но договор не оформит", async () => {
    const { owner, id } = await activeContract();
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    expect((await accept(owner.orgToken, id, 100_000)).statusCode).toBe(200);
    await t.adminPool.query(`update orgs set status = 'blocked' where id = $1`, [owner.orgId]);
    expect((await accept(owner.orgToken, id, 100_000)).statusCode).toBe(403);
  });
});

describe("«я оплатил», «Сегодня», касса", () => {
  async function buyerToken(personId: string, phone: string) {
    return buyerLogin(personId, phone);
  }

  it("покупатель сообщает со скриншотом; магазин видит в «Сегодня» и подтверждает", async () => {
    const { owner, id, personId, phone } = await activeContract();
    const buyer = await buyerToken(personId, phone);
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const today = businessToday();
    const claim = await call(
      buyer,
      "POST",
      `/v1/me/contracts/${id}/payment-claims`,
      { amountKop: 710_000, method: "card_transfer", paidOn: today, screenshot: png },
      key(),
    );
    expect(claim.statusCode, claim.body).toBe(200);
    const { paymentId } = claim.json();
    // Чужой договор покупатель отметить не может.
    const otherContract = await activeContract();
    const foreign = await call(
      buyer,
      "POST",
      `/v1/me/contracts/${otherContract.id}/payment-claims`,
      { amountKop: 100, method: "card_transfer", paidOn: today },
      key(),
    );
    // Чужой договор — как несуществующий (матрица изоляции).
    expect(foreign.statusCode).toBe(404);

    const board = (await call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(board.claims).toHaveLength(1);
    expect(board.claims[0]).toMatchObject({ paymentId, amountKop: 710_000, hasEvidence: true });
    const evidence = await call(owner.orgToken, "GET", `/v1/org/payments/${paymentId}/evidence`);
    expect(evidence.statusCode).toBe(200);
    expect(evidence.headers["content-type"]).toBe("image/png");

    const rejectNoReason = await call(
      owner.orgToken,
      "POST",
      `/v1/org/payments/${paymentId}/claim`,
      {
        decision: "reject",
      },
    );
    expect(rejectNoReason.statusCode).toBe(400);
    const ok = await call(owner.orgToken, "POST", `/v1/org/payments/${paymentId}/claim`, {
      decision: "confirm",
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().payment).toMatchObject({
      status: "confirmed",
      allocations: [{ seq: 1, amountKop: 710_000 }],
    });
    expect((await call(owner.orgToken, "GET", "/v1/org/today")).json().claims).toEqual([]);
    // Двойное нажатие «Подтвердить» — тот же ответ.
    const again = await call(owner.orgToken, "POST", `/v1/org/payments/${paymentId}/claim`, {
      decision: "confirm",
    });
    expect(again.json().replay).toBe(true);
  });

  it("«Сегодня»: просрочка и ждём сегодня; касса по сотрудникам, кассир видит своё", async () => {
    const { owner, id } = await activeContract();
    await shiftScheduleBack(id, 40);
    const board = (await call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(board.overdue.map((r: { contractId: string }) => r.contractId)).toContain(id);
    const cashier = await member(owner.orgId, "cashier");
    await accept(cashier.orgToken, id, 200_000);
    await accept(owner.orgToken, id, 300_000);
    const ownerCash = (await call(owner.orgToken, "GET", "/v1/org/cash")).json();
    expect(ownerCash).toMatchObject({ onlyOwn: false, totalKop: 1_000_000 + 500_000, count: 3 });
    expect(ownerCash.byStaff).toHaveLength(2);
    const cashierCash = (await call(cashier.orgToken, "GET", "/v1/org/cash")).json();
    expect(cashierCash).toMatchObject({ onlyOwn: true, totalKop: 200_000, count: 1 });
    expect(cashierCash.byStaff.map((s: { userId: string }) => s.userId)).toEqual([cashier.userId]);
  });

  it("«Кому звонить»: платёж в льготные дни — в прогнозе этой недели, не в возрасте долга (ревью цикла 7)", async () => {
    const { owner, id, card } = await activeContract();
    const first = card.schedule[0];
    await shiftScheduleBack(id, daysBetween(businessToday(), first.dueDate) + 1);
    const row = await contractRow(id);
    expect(Number(row.overdue_amount)).toBe(0);
    const c = (await call(owner.orgToken, "GET", "/v1/org/collections")).json();
    expect(c.weeks[0].amountKop).toBeGreaterThanOrEqual(first.amountKop);
    expect(c.months[0].amountKop).toBeGreaterThanOrEqual(first.amountKop);
    expect(c.overdueKop).toBe(0);
  });

  it("«Кому звонить» (E1.9б): прогноз по графику, возраст долга, кто сколько принял сегодня", async () => {
    const { owner, id } = await activeContract();
    await shiftScheduleBack(id, 40);
    const cashier = await member(owner.orgId, "cashier");
    await accept(cashier.orgToken, id, 100_000);
    const row = await contractRow(id);
    expect(Number(row.overdue_amount)).toBeGreaterThan(0);

    const res = await call(owner.orgToken, "GET", "/v1/org/collections");
    expect(res.statusCode, res.body).toBe(200);
    const c = res.json();
    expect(c.weeks).toHaveLength(COLLECTIONS.forecastWeeks);
    expect(c.months).toHaveLength(COLLECTIONS.forecastMonths);
    expect(c.aging.map((a: { fromDays: number }) => a.fromDays)).toEqual([1, 8, 31, 91]);
    expect(c.aging.at(-1).toDays).toBeNull();
    // Возраст долга: договор в своей группе, сумма = просрочка договора.
    const bucket = c.aging.find(
      (a: { fromDays: number; toDays: number | null }) =>
        row.overdue_days >= a.fromDays && (a.toDays === null || row.overdue_days <= a.toDays),
    );
    expect(bucket).toMatchObject({ contracts: 1, amountKop: Number(row.overdue_amount) });
    expect(c.overdueKop).toBe(Number(row.overdue_amount));
    // Прогноз: открытое по будущим платежам — та же сумма, что в графике (просроченное не входит).
    const { rows } = await t.adminPool.query(
      `select coalesce(sum(amount - paid_amount - waived_amount), 0)::bigint as left
         from installments where contract_id = $1 and is_active and due_date >= public.app_business_today()
          and due_date < (date_trunc('month', public.app_business_today()) + make_interval(months => $2))::date`,
      [id, COLLECTIONS.forecastMonths],
    );
    const months = c.months.reduce((s: number, m: { amountKop: number }) => s + m.amountKop, 0);
    expect(months).toBe(Number(rows[0].left));
    expect(c.weeks[0].from).toBe(c.date);

    // Кассиру прогноз магазина не нужен (today.forecast), «Сегодня» без чужой кассы.
    expect((await call(cashier.orgToken, "GET", "/v1/org/collections")).statusCode).toBe(403);
    const ownerBoard = (await call(owner.orgToken, "GET", "/v1/org/today")).json();
    // Взнос принял владелец, платёж — кассир; больше — выше.
    expect(ownerBoard.total.byStaff).toEqual([
      expect.objectContaining({ amountKop: 1_000_000, count: 1 }),
      expect.objectContaining({ amountKop: 100_000, count: 1 }),
    ]);
    const cashierBoard = (await call(cashier.orgToken, "GET", "/v1/org/today")).json();
    expect(cashierBoard.total.byStaff).toEqual([]);
    // Чужой магазин видит только своё: пустой прогноз.
    const stranger = await activeContract();
    const foreign = (await call(stranger.owner.orgToken, "GET", "/v1/org/collections")).json();
    expect(foreign.overdueKop).toBe(0);
  });

  it("столбики прогноза (цикл 11): список платежей периода = сумма столбика, недели и месяцы", async () => {
    const { owner, id, card } = await activeContract();
    const first = card.schedule[0];
    // Первый платёж в льготных днях — его забирает период, который начинается сегодня.
    await shiftScheduleBack(id, daysBetween(businessToday(), first.dueDate) + 1);
    const c = (await call(owner.orgToken, "GET", "/v1/org/collections")).json();
    const periods = [
      ...c.weeks.map((w: { from: string; to: string; amountKop: number; payments: number }) => w),
      ...c.months.map((m: { from: string; to: string; amountKop: number; payments: number }) => m),
    ];
    for (const p of periods) {
      const res = await call(
        owner.orgToken,
        "GET",
        `/v1/org/collections/rows?from=${p.from}&to=${p.to}`,
      );
      expect(res.statusCode, res.body).toBe(200);
      const list = res.json();
      expect(list.totalKop).toBe(p.amountKop);
      expect(list.items).toHaveLength(p.payments);
      expect(list.items.reduce((s: number, i: { amountKop: number }) => s + i.amountKop, 0)).toBe(
        p.amountKop,
      );
    }
    const today = c.weeks[0];
    const list = (
      await call(
        owner.orgToken,
        "GET",
        `/v1/org/collections/rows?from=${today.from}&to=${today.to}`,
      )
    ).json();
    expect(list.items[0]).toMatchObject({ contractId: id, client: { mark: { stop: null } } });
    expect(JSON.stringify(list)).not.toMatch(/passport|phone/i);
    // Неверный период — 400; кассиру прогноз не положен; чужой магазин — пусто.
    expect(
      (
        await call(
          owner.orgToken,
          "GET",
          `/v1/org/collections/rows?from=${today.to}&to=${today.from}`,
        )
      ).statusCode,
    ).toBe(400);
    expect(
      (await call(owner.orgToken, "GET", `/v1/org/collections/rows?from=2026-01-01&to=2026-12-31`))
        .statusCode,
    ).toBe(400);
    const cashier = await member(owner.orgId, "cashier");
    const url = `/v1/org/collections/rows?from=${today.from}&to=${today.to}`;
    expect((await call(cashier.orgToken, "GET", url)).statusCode).toBe(403);
    const stranger = await activeContract();
    const foreign = (await call(stranger.owner.orgToken, "GET", url)).json();
    expect(foreign.items.map((i: { contractId: string }) => i.contractId)).not.toContain(id);
  });

  it("мини-график (цикл 11): прошлые дни — отдельным рядом той же длины, вплотную к текущим", async () => {
    const { owner } = await activeContract();
    const board = (await call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(board.days).toHaveLength(COLLECTIONS.sparkDays);
    expect(board.previousDays).toHaveLength(COLLECTIONS.sparkDays);
    expect(board.days.at(-1).date).toBe(businessToday());
    expect(daysBetween(board.previousDays.at(-1).date, board.days[0].date)).toBe(1);
  });
});

describe("инварианты в базе", () => {
  it("разнесение не равно сумме платежа — база не даст закоммитить", async () => {
    const { id } = await activeContract();
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      const org = (await c.query("select org_id from contracts where id = $1", [id])).rows[0]
        .org_id;
      const p = await c.query(
        `insert into payments (org_id, contract_id, amount, paid_on, method, source, status, idempotency_key, kind, confirmed_at)
         values ($1, $2, 500, current_date, 'cash', 'merchant', 'confirmed', gen_random_uuid(), 'regular', now()) returning id`,
        [org, id],
      );
      const inst = (
        await c.query("select id from installments where contract_id = $1 and seq = 1", [id])
      ).rows[0].id;
      await c.query(
        "insert into payment_allocations (payment_id, installment_id, amount) values ($1, $2, 400)",
        [p.rows[0].id, inst],
      );
      await expectPgError(c.query("commit"), "RSP01");
    } finally {
      await c.query("rollback").catch(() => undefined);
      c.release();
    }
  });

  it("сторно без причины не записать; платёж не удалить", async () => {
    const { owner, id } = await activeContract();
    const p = (await accept(owner.orgToken, id, 100_000)).json().payment;
    await expectPgError(
      t.adminPool.query(
        "update payments set status = 'reversed', reversed_at = now() where id = $1",
        [p.id],
      ),
      "23514",
    );
    await expectPgError(t.appPool.query("delete from payments where id = $1", [p.id]), "42501");
  });

  it("ночной пересчёт — команда базы: просрочка появляется без платежей", async () => {
    const { id } = await activeContract();
    await shiftScheduleBack(id, 40);
    const row = await contractRow(id);
    expect(Number(row.overdue_amount)).toBeGreaterThan(0);
    const { rows } = await t.appPool.query("select public.app_overdue_nightly() as n");
    expect(rows[0].n).toBeGreaterThan(0);
  });

  it("тексты чека — без запрещённых слов", () => {
    const sample = [
      texts.payments.receipt.sms("7 100 ₽", "Электроника", "А-000001", "35 500 ₽"),
      texts.payments.receipt.smsPaidOff("7 100 ₽", "Электроника", "А-000001"),
      texts.payments.receipt.reversedSms("7 100 ₽", "4 ноября", "Электроника", "Ошибка в сумме"),
    ];
    for (const text of sample) expect(findForbiddenWords(text)).toEqual([]);
  });
});

// Ревью денег и безопасности E1.5а (отдельный агент, differential-review).
describe("ревью E1.5а", () => {
  async function buyerToken(personId: string, phone: string) {
    return buyerLogin(personId, phone);
  }
  const mskToday = () => businessToday();

  it("п. 1: сторно на завершённом договоре, у которого первая дата уже прошла", async () => {
    const { owner, id, card } = await activeContract();
    const all = (await accept(owner.orgToken, id, card.remainingKop)).json().payment;
    await shiftScheduleBack(id, 40);
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query("update contracts set first_due_date = first_due_date - 40 where id = $1", [
        id,
      ]);
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    const res = await call(owner.orgToken, "POST", `/v1/org/payments/${all.id}/reverse`, {
      reason: "wrong_amount",
    });
    expect(res.statusCode, res.body).toBe(200);
    const row = await contractRow(id);
    expect(row.status).toBe("active");
    expect(Number(row.overdue_amount)).toBeGreaterThan(0);
  });

  it("п. 2: сторно и приём одновременно — приём ложится по свежему графику (FIFO)", async () => {
    const { owner, id, card } = await activeContract();
    const first = card.schedule[0].amountKop as number;
    const p1 = (await accept(owner.orgToken, id, first)).json().payment;
    await shiftScheduleBack(id, 40);
    const cashier = await member(owner.orgId, "cashier");
    const [rev, acc] = await Promise.all([
      call(owner.orgToken, "POST", `/v1/org/payments/${p1.id}/reverse`, { reason: "duplicate" }),
      accept(cashier.orgToken, id, first),
    ]);
    expect([rev.statusCode, acc.statusCode]).toEqual([200, 200]);
    const list = (await call(owner.orgToken, "GET", `/v1/org/contracts/${id}/payments`)).json()
      .items;
    const fresh = list.find((p: { id: string }) => p.id === acc.json().payment.id);
    expect(fresh.allocations).toEqual([{ seq: 1, amountKop: first }]);
    expect(Number((await contractRow(id)).overdue_amount)).toBe(0);
  });

  it("п. 3: два платежа одновременно — в чеке настоящий остаток", async () => {
    const { owner, id, card } = await activeContract();
    const before = sms.sent.length;
    await Promise.all([accept(owner.orgToken, id, 100_000), accept(owner.orgToken, id, 100_000)]);
    const texts = sms.sent.slice(before).map((m) => m.text);
    const left = Number((await contractRow(id)).remaining_total);
    expect(card.remainingKop - left).toBe(200_000);
    // Последний чек — с остатком после обоих платежей.
    const rub = new Intl.NumberFormat("ru-RU").format(left / 100).replace(/\s/g, "\u00a0");
    expect(texts.some((x) => x.includes(rub))).toBe(true);
  });

  it("п. 4: «я оплатил» задним числом — нельзя старше срока; подтверждённое — в кассе дня подтверждения", async () => {
    const { owner, id, personId, phone } = await activeContract();
    const buyer = await buyerToken(personId, phone);
    const old = await call(
      buyer,
      "POST",
      `/v1/me/contracts/${id}/payment-claims`,
      { amountKop: 100_000, method: "card_transfer", paidOn: "2001-01-01" },
      key(),
    );
    expect(old.statusCode).toBe(400);
    const ok = await call(
      buyer,
      "POST",
      `/v1/me/contracts/${id}/payment-claims`,
      { amountKop: 100_000, method: "card_transfer", paidOn: mskToday() },
      key(),
    );
    expect(ok.statusCode, ok.body).toBe(200);
    const cashier = await member(owner.orgId, "cashier");
    const decided = await call(
      cashier.orgToken,
      "POST",
      `/v1/org/payments/${ok.json().paymentId}/claim`,
      {
        decision: "confirm",
      },
    );
    expect(decided.statusCode, decided.body).toBe(200);
    expect(decided.json().payment.canReverse).toBe(true);
    const cash = (await call(cashier.orgToken, "GET", "/v1/org/cash")).json();
    expect(cash.totalKop).toBe(100_000);
  });

  it("п. 5: скриншот к чужому договору не попадает в хранилище", async () => {
    const mine = await activeContract();
    const foreign = await activeContract();
    const buyer = await buyerToken(mine.personId, mine.phone);
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const files = storage.files.size;
    const res = await call(
      buyer,
      "POST",
      `/v1/me/contracts/${foreign.id}/payment-claims`,
      { amountKop: 100, method: "card_transfer", paidOn: mskToday(), screenshot: png },
      key(),
    );
    expect(res.statusCode).toBe(404);
    expect(storage.files.size).toBe(files);
  });

  it("п. 9: приостановленный магазин принимает, но не сторнирует", async () => {
    const { owner, id } = await activeContract();
    const p = (await accept(owner.orgToken, id, 100_000)).json().payment;
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    expect((await accept(owner.orgToken, id, 100_000)).statusCode).toBe(200);
    const rev = await call(owner.orgToken, "POST", `/v1/org/payments/${p.id}/reverse`, {
      reason: "duplicate",
    });
    expect(rev.statusCode).toBe(403);
  });
});
