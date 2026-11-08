// Операции над договором после подписи (E1.9, D-083): досрочка со скидкой,
// отсрочка, прощение, возврат, отмена по сроку; права ролей; повтор; «договор
// изменился»; покупатель видит новый график и историю; база не даёт увеличить
// долг ни роли API, ни владельцу схемы.
import { businessToday, findForbiddenWords } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import type { SmsResult, SmsSender } from "../src/notify/sms";
import { type CapturedCodes, type MemoryStorage, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

class MemorySms implements SmsSender {
  readonly name = "test";
  sent: { phone: string; text: string }[] = [];
  /** Провайдер отказал (Р-14): SMS не ушло. */
  fail = false;
  async send(phone: string, text: string): Promise<SmsResult> {
    if (this.fail) return { ok: false, error: "provider_down" };
    this.sent.push({ phone, text });
    return { ok: true, providerId: `sms-${this.sent.length}` };
  }
}

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let storage: MemoryStorage;
const sms = new MemorySms();
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes, storage } = await startApp(t, { env: KEYS, sms }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** Первая дата отсрочки: 10-е через месяц от бизнес-дня (в пределах 90 дней). */
function firstDueIn(months = 1): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 10))
    .toISOString()
    .slice(0, 10);
}

async function cardOf(token: string, id: string) {
  const res = await flow.call(token, "GET", `/v1/org/contracts/${id}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
}

async function preview(token: string, id: string, body: object) {
  return flow.call(token, "POST", `/v1/org/contracts/${id}/operations/preview`, body);
}

async function applyOp(
  token: string,
  id: string,
  path: string,
  body: object,
  headers: Record<string, string> = key(),
) {
  return flow.call(token, "POST", `/v1/org/contracts/${id}/${path}`, body, headers);
}

const scheduleSum = (rows: { amountKop: number }[]) => rows.reduce((s, r) => s + r.amountKop, 0);

describe("отсрочка", () => {
  it("частично оплаченный платёж: оплаченная часть на месте, долг тот же, старая версия — в истории", async () => {
    const { owner, id, card } = await flow.activeContract();
    const total = scheduleSum(card.schedule);
    const pay = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: 300_000, method: "cash", confirmUnusual: true },
      key(),
    );
    expect(pay.statusCode, pay.body).toBe(200);
    const before = await cardOf(owner.orgToken, id);
    const body = {
      kind: "restructure",
      fromSeq: 1,
      payments: 8,
      firstDueDate: firstDueIn(2),
      reason: "hardship",
    };
    const p = await preview(owner.orgToken, id, body);
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json()).toMatchObject({ debtDecreaseKop: 0, closes: false });
    expect(p.json().after.remainingKop).toBe(before.remainingKop);
    expect(p.json().afterRows[0]).toMatchObject({ seq: 1, amountKop: 300_000, paidKop: 300_000 });

    const res = await applyOp(owner.orgToken, id, "restructure", {
      ...body,
      expectedRemainingKop: before.remainingKop,
    });
    expect(res.statusCode, res.body).toBe(200);
    const after = res.json().card;
    expect(res.json().result).toMatchObject({ kind: "restructure", amountKop: 0, replay: false });
    expect(after.remainingKop).toBe(before.remainingKop);
    expect(scheduleSum(after.schedule)).toBe(total);
    expect(after.schedule.filter((r: { seq: number }) => r.seq > 6)).toHaveLength(8);
    expect(after.operations).toEqual([
      expect.objectContaining({ kind: "restructure", amountKop: 0, reasonCode: "hardship" }),
    ]);
    expect(after.events.at(-1).type).toBe("contract.restructure");
    expect(after.documents.at(-1).kind).toBe("schedule_pdf");
    const doc = await t.adminPool.query(
      "select f.key from contract_documents d join files f on f.id = d.file_id where d.id = $1",
      [res.json().result.documentId],
    );
    const pdf = await storage.get(String(doc.rows[0]?.key));
    expect(pdf?.subarray(0, 5).toString()).toBe("%PDF-");
    const versions = await t.adminPool.query(
      "select version, is_active, count(*)::int as n from installments where contract_id = $1 group by 1, 2 order by 1",
      [id],
    );
    expect(versions.rows).toEqual([
      { version: 1, is_active: false, n: 6 },
      { version: 2, is_active: true, n: 9 },
    ]);
    const text = sms.sent.at(-1)?.text ?? "";
    expect(text).toContain("Сумма долга не изменилась");
    expect(findForbiddenWords(text)).toEqual([]);
  });

  it("повтор с тем же ключом — тот же ответ; другой сотрудник принял платёж — «договор изменился»", async () => {
    const { owner, id, card } = await flow.activeContract();
    const body = {
      kind: "restructure",
      fromSeq: 1,
      payments: 8,
      firstDueDate: firstDueIn(2),
      reason: "client_request",
      expectedRemainingKop: card.remainingKop,
    };
    const headers = key();
    const first = await applyOp(owner.orgToken, id, "restructure", body, headers);
    expect(first.statusCode, first.body).toBe(200);
    const again = await applyOp(owner.orgToken, id, "restructure", body, headers);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json().result).toMatchObject({
      adjustmentId: first.json().result.adjustmentId,
      replay: true,
    });
    const ops = await t.adminPool.query(
      "select count(*)::int as n from contract_adjustments where contract_id = $1",
      [id],
    );
    expect(ops.rows[0].n).toBe(1);
    // Ключ этой операции — к другой операции нельзя.
    const other = await applyOp(
      owner.orgToken,
      id,
      "forgive",
      {
        kind: "forgive",
        amountKop: 100_000,
        reason: "goodwill",
        expectedRemainingKop: card.remainingKop,
      },
      headers,
    );
    expect(other.statusCode).toBe(409);
    expect(other.json().error.code).toBe("operation.key_reused");
    // Между предпросмотром и «Перенести» приняли платёж.
    await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: 100_000, method: "cash", confirmUnusual: true },
      key(),
    );
    const stale = await applyOp(owner.orgToken, id, "restructure", body);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("operation.changed");
  });

  it("пределы правил: первая дата дальше 90 дней, оплаченный платёж, больше 36 платежей", async () => {
    const { owner, id, card } = await flow.activeContract();
    const base = { kind: "restructure", fromSeq: 1, payments: 3, reason: "hardship" };
    const far = await preview(owner.orgToken, id, { ...base, firstDueDate: firstDueIn(4) });
    expect(far.statusCode).toBe(422);
    const day29 = firstDueIn(1).replace(/-10$/, "-29");
    expect((await preview(owner.orgToken, id, { ...base, firstDueDate: day29 })).statusCode).toBe(
      422,
    );
    expect(
      (await preview(owner.orgToken, id, { ...base, payments: 37, firstDueDate: firstDueIn(1) }))
        .statusCode,
    ).toBe(400);
    const other = await preview(owner.orgToken, id, {
      ...base,
      reason: "other",
      firstDueDate: firstDueIn(1),
    });
    expect(other.statusCode).toBe(400);
    expect(other.json().error.code).toBe("operation.reason");
    expect(card.remainingKop).toBeGreaterThan(0);
  });
});

describe("ревью цикла 7: отсрочка не ускоряет, закрытый договор не сторнируется", () => {
  /** Ближайший день после сегодня с числом ≤ 28 — раньше первого платежа графика. */
  function soonDay(): string {
    const d = new Date(`${businessToday()}T00:00:00Z`);
    do d.setUTCDate(d.getUTCDate() + 1);
    while (d.getUTCDate() > 28);
    return d.toISOString().slice(0, 10);
  }

  it("весь долг одним платежом раньше прежнего срока — отказ в API и в базе", async () => {
    const { owner, id, card } = await flow.activeContract();
    const first = soonDay();
    expect(first < card.schedule[0].dueDate).toBe(true);
    const body = {
      kind: "restructure",
      fromSeq: 1,
      payments: 1,
      firstDueDate: first,
      reason: "hardship",
    };
    const p = await preview(owner.orgToken, id, body);
    expect(p.statusCode, p.body).toBe(422);
    expect(p.json().error.details[0].code).toBe("restructure_earlier_forbidden");
    const res = await applyOp(owner.orgToken, id, "restructure", {
      ...body,
      expectedRemainingKop: card.remainingKop,
    });
    expect(res.statusCode).toBe(422);
    // В обход API — функцией базы под ролью API: тот же отказ.
    const total = scheduleSum(card.schedule);
    const nextSeq = Math.max(...card.schedule.map((r: { seq: number }) => r.seq)) + 1;
    await expectPgError(
      (async () => {
        const c = await t.adminPool.connect();
        try {
          await c.query("begin");
          await c.query("set local role app_api");
          await c.query(
            `select set_config('app.user_id', $1, true), set_config('app.org_id', $2, true),
                    set_config('app.surface', 'business', true)`,
            [owner.userId, owner.orgId],
          );
          await c.query(
            "select public.contract_restructure($1, gen_random_uuid(), $2, $3::jsonb, 'hardship', null, null, null)",
            [id, card.remainingKop, JSON.stringify([{ seq: nextSeq, due: first, amount: total }])],
          );
        } finally {
          await c.query("rollback").catch(() => undefined);
          c.release();
        }
      })(),
      "RSO03",
    );
  });

  it("позже прежнего графика и на больше платежей — можно", async () => {
    const { owner, id, card } = await flow.activeContract();
    const p = await preview(owner.orgToken, id, {
      kind: "restructure",
      fromSeq: 1,
      payments: card.schedule.length + 2,
      firstDueDate: card.schedule[0].dueDate.replace(/-\d{2}$/, "-28"),
      reason: "hardship",
    });
    expect(p.statusCode, p.body).toBe(200);
  });

  it("«я оплатил» ждёт проверки — операция отказывает и в предпросмотре, и при применении", async () => {
    const { owner, id, card, personId, phone } = await flow.activeContract();
    const buyer = await flow.buyerLogin(personId, phone);
    const claim = await flow.call(
      buyer,
      "POST",
      `/v1/me/contracts/${id}/payment-claims`,
      { amountKop: 710_000, method: "card_transfer", paidOn: businessToday() },
      key(),
    );
    expect(claim.statusCode, claim.body).toBe(200);
    const body = { kind: "early_payoff", discountKop: 0, method: "cash" };
    const p = await preview(owner.orgToken, id, body);
    expect(p.statusCode).toBe(409);
    expect(p.json().error.code).toBe("operation.pending_claim");
    const res = await applyOp(owner.orgToken, id, "early-payoff", {
      ...body,
      expectedRemainingKop: card.remainingKop,
    });
    expect(res.statusCode).toBe(409);
    expect((await cardOf(owner.orgToken, id)).status).toBe("active");
  });

  it("тот же ключ повтора с другой суммой — отказ, а не старый ответ; ключ платежа — отказ, не 500", async () => {
    const { owner, id, card } = await flow.activeContract();
    const k = key();
    const once = await applyOp(
      owner.orgToken,
      id,
      "forgive",
      {
        kind: "forgive",
        amountKop: 100_000,
        reason: "goodwill",
        expectedRemainingKop: card.remainingKop,
      },
      k,
    );
    expect(once.statusCode, once.body).toBe(200);
    const same = await applyOp(
      owner.orgToken,
      id,
      "forgive",
      {
        kind: "forgive",
        amountKop: 100_000,
        reason: "goodwill",
        expectedRemainingKop: card.remainingKop,
      },
      k,
    );
    expect(same.json().result.replay).toBe(true);
    const other = await applyOp(
      owner.orgToken,
      id,
      "forgive",
      {
        kind: "forgive",
        amountKop: 500_000,
        reason: "goodwill",
        expectedRemainingKop: card.remainingKop,
      },
      k,
    );
    expect(other.statusCode).toBe(409);
    expect(other.json().error.code).toBe("operation.key_reused");
    // Ключ, уже занятый платежом.
    const pk = key();
    const pay = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: 100_000, method: "cash", confirmUnusual: true },
      pk,
    );
    expect(pay.statusCode, pay.body).toBe(200);
    const left = (await cardOf(owner.orgToken, id)).remainingKop;
    const payoff = await applyOp(
      owner.orgToken,
      id,
      "early-payoff",
      { kind: "early_payoff", discountKop: 0, method: "cash", expectedRemainingKop: left },
      pk,
    );
    expect(payoff.statusCode, payoff.body).toBe(409);
  });

  for (const [title, path, body] of [
    ["возврат товара", "return", { kind: "return_full", reason: "defect" }],
    ["прощение всего остатка", "forgive", { kind: "forgive", reason: "goodwill" }],
  ] as const) {
    it(`после «${title}» сторно платежа — отказ, кнопки сторно нет`, async () => {
      const { owner, id, card } = await flow.activeContract();
      const paid = card.schedule[0].amountKop;
      const pay = await flow.call(
        owner.orgToken,
        "POST",
        `/v1/org/contracts/${id}/payments`,
        { amountKop: paid, method: "cash", confirmUnusual: true },
        key(),
      );
      expect(pay.statusCode, pay.body).toBe(200);
      const left = card.remainingKop - paid;
      const done = await applyOp(owner.orgToken, id, path, {
        ...body,
        ...(path === "forgive" ? { amountKop: left } : {}),
        expectedRemainingKop: left,
      });
      expect(done.statusCode, done.body).toBe(200);
      const list = await flow.call(owner.orgToken, "GET", `/v1/org/contracts/${id}/payments`);
      const payment = list
        .json()
        .items.find(
          (x: { kind: string; amountKop: number }) => x.kind === "regular" && x.amountKop === paid,
        );
      expect(payment.canReverse).toBe(false);
      const reversed = await flow.call(
        owner.orgToken,
        "POST",
        `/v1/org/payments/${payment.id}/reverse`,
        {
          reason: "not_received",
        },
      );
      expect(reversed.statusCode, reversed.body).toBe(409);
      expect(reversed.json().error.code).toBe("payment.contract_closed");
      const after = await cardOf(owner.orgToken, id);
      expect(after.remainingKop).toBe(0);
    });
  }
});

describe("досрочное погашение", () => {
  it("скидка владельца — с последних платежей, договор закрыт; сторно после — долг = платёж, скидка остаётся", async () => {
    const { owner, id, card } = await flow.activeContract();
    const discount = 200_000;
    const p = await preview(owner.orgToken, id, {
      kind: "early_payoff",
      discountKop: discount,
      method: "cash",
      reason: "regular_client",
    });
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json()).toMatchObject({
      payKop: card.remainingKop - discount,
      debtDecreaseKop: discount,
      closes: true,
    });
    const res = await applyOp(owner.orgToken, id, "early-payoff", {
      kind: "early_payoff",
      discountKop: discount,
      method: "cash",
      reason: "regular_client",
      expectedRemainingKop: card.remainingKop,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().card).toMatchObject({ status: "completed", remainingKop: 0 });
    expect(res.json().result).toMatchObject({
      payKop: card.remainingKop - discount,
      amountKop: discount,
    });
    const last = res.json().card.schedule.at(-1);
    expect(last.status).toBe("paid");
    const paymentId = res
      .json()
      .card.payments.find(
        (x: { kind: string; amountKop: number }) =>
          x.kind === "regular" && x.amountKop === card.remainingKop - discount,
      ).id;
    const reversed = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/payments/${paymentId}/reverse`,
      {
        reason: "not_received",
      },
    );
    expect(reversed.statusCode, reversed.body).toBe(200);
    const after = await cardOf(owner.orgToken, id);
    expect(after).toMatchObject({ status: "active", remainingKop: card.remainingKop - discount });
    const w = await t.adminPool.query(
      "select waived_total::int as w from contracts where id = $1",
      [id],
    );
    expect(w.rows[0].w).toBe(discount);
  });

  it("скидку даёт только владелец; кассир принимает весь остаток без скидки", async () => {
    const { owner, id, card } = await flow.activeContract();
    const cashier = await flow.member(owner.orgId, "cashier");
    const seller = await flow.member(owner.orgId, "manager");
    const withDiscount = {
      kind: "early_payoff",
      discountKop: 100_000,
      method: "cash",
      reason: "goodwill",
      expectedRemainingKop: card.remainingKop,
    };
    expect((await applyOp(seller.orgToken, id, "early-payoff", withDiscount)).statusCode).toBe(403);
    expect((await applyOp(cashier.orgToken, id, "early-payoff", withDiscount)).statusCode).toBe(
      403,
    );
    const plain = await applyOp(cashier.orgToken, id, "early-payoff", {
      kind: "early_payoff",
      method: "cash",
      expectedRemainingKop: card.remainingKop,
    });
    expect(plain.statusCode, plain.body).toBe(200);
    expect(plain.json().card.status).toBe("completed");
  });
});

describe("прощение и возврат", () => {
  it("простить часть — с последних платежей; весь остаток — «прощён»; поручителю — меньше", async () => {
    const { owner, id, card } = await flow.activeContract();
    const part = await applyOp(owner.orgToken, id, "forgive", {
      kind: "forgive",
      amountKop: 150_000,
      reason: "hardship",
      expectedRemainingKop: card.remainingKop,
    });
    expect(part.statusCode, part.body).toBe(200);
    const c1 = part.json().card;
    expect(c1.remainingKop).toBe(card.remainingKop - 150_000);
    expect(c1.schedule[0].amountKop).toBe(card.schedule[0].amountKop);
    expect(c1.status).toBe("active");
    const all = await applyOp(owner.orgToken, id, "forgive", {
      kind: "forgive",
      amountKop: c1.remainingKop,
      reason: "death",
      expectedRemainingKop: c1.remainingKop,
    });
    expect(all.statusCode, all.body).toBe(200);
    expect(all.json().card).toMatchObject({ status: "written_off", remainingKop: 0 });
  });

  it("возврат после двух платежей: к возврату взнос и платежи, остаток аннулирован, акт", async () => {
    const { owner, id, card } = await flow.activeContract();
    const two = card.schedule[0].amountKop + card.schedule[1].amountKop;
    await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: two, method: "cash", confirmUnusual: true },
      key(),
    );
    const left = card.remainingKop - two;
    const p = await preview(owner.orgToken, id, { kind: "return_full", reason: "defect" });
    expect(p.json()).toMatchObject({
      refundKop: card.downKop + two,
      debtDecreaseKop: left,
      closes: true,
    });
    const res = await applyOp(owner.orgToken, id, "return", {
      kind: "return_full",
      reason: "defect",
      expectedRemainingKop: left,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().card).toMatchObject({ status: "returned", remainingKop: 0 });
    expect(res.json().result.refundKop).toBe(card.downKop + two);
    expect(res.json().card.documents.at(-1).kind).toBe("return_act");
    expect(
      res.json().card.schedule.every((r: { status: string }) => r.status === "cancelled"),
    ).toBe(true);
  });

  it("уменьшить цену (арш) — не больше остатка; продавцу, кассиру и наблюдателю — нельзя", async () => {
    const { owner, id, card } = await flow.activeContract();
    const body = {
      kind: "return_partial",
      amountKop: 300_000,
      reason: "defect",
      expectedRemainingKop: card.remainingKop,
    };
    for (const role of ["manager", "cashier", "viewer"] as const) {
      const m = await flow.member(owner.orgId, role);
      expect((await applyOp(m.orgToken, id, "return", body)).statusCode).toBe(403);
      expect(
        (await applyOp(m.orgToken, id, "forgive", { ...body, kind: "forgive" })).statusCode,
      ).toBe(403);
    }
    const over = await preview(owner.orgToken, id, { ...body, amountKop: card.remainingKop + 1 });
    expect(over.statusCode).toBe(422);
    const ok = await applyOp(owner.orgToken, id, "return", body);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().card.remainingKop).toBe(card.remainingKop - 300_000);
  });

  it("продавец переносит платежи, наблюдатель и кассир — нет; чужой магазин — 404", async () => {
    const { owner, id, card } = await flow.activeContract();
    const body = {
      kind: "restructure",
      fromSeq: 1,
      payments: 8,
      firstDueDate: firstDueIn(2),
      reason: "hardship",
      expectedRemainingKop: card.remainingKop,
    };
    for (const role of ["cashier", "viewer"] as const) {
      const m = await flow.member(owner.orgId, role);
      expect((await applyOp(m.orgToken, id, "restructure", body)).statusCode).toBe(403);
    }
    const stranger = await flow.activeContract();
    expect((await applyOp(stranger.owner.orgToken, id, "restructure", body)).statusCode).toBe(404);
    const seller = await flow.member(owner.orgId, "manager");
    expect((await applyOp(seller.orgToken, id, "restructure", body)).statusCode).toBe(200);
  });
});

describe("покупатель видит изменения", () => {
  it("новый график и строка истории в приложении; закрытый досрочно — закрыт", async () => {
    const { owner, id, card, personId, phone } = await flow.activeContract();
    await applyOp(owner.orgToken, id, "restructure", {
      kind: "restructure",
      fromSeq: 1,
      payments: 8,
      firstDueDate: firstDueIn(2),
      reason: "hardship",
      expectedRemainingKop: card.remainingKop,
    });
    const token = await flow.buyerLogin(personId, phone);
    const mine = await flow.call(token, "GET", `/v1/me/contracts/${id}`);
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().operations).toEqual([
      expect.objectContaining({ kind: "restructure", amountKop: 0, reasonCode: null }),
    ]);
    expect(mine.json().schedule.filter((r: { seq: number }) => r.seq > 6)).toHaveLength(8);
    const now = await cardOf(owner.orgToken, id);
    await applyOp(owner.orgToken, id, "early-payoff", {
      kind: "early_payoff",
      method: "cash",
      expectedRemainingKop: now.remainingKop,
    });
    const list = await flow.call(token, "GET", "/v1/me/contracts");
    const row = list.json().contracts.find((c: { id: string }) => c.id === id);
    expect(row.status).toBe("completed");
  });
});

describe("покупатель видит отменённый договор", () => {
  it("отменили после отправки на подтверждение — «Отменён» в списке покупателя", async () => {
    const { owner, id, personId, phone } = await flow.awaitingContract();
    const res = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/cancel`, {
      reason: "Клиент передумал",
    });
    expect(res.statusCode, res.body).toBe(200);
    const token = await flow.buyerLogin(personId, phone);
    const list = await flow.call(token, "GET", "/v1/me/contracts");
    const row = list.json().contracts.find((c: { id: string }) => c.id === id);
    expect(row?.status).toBe("cancelled");
    expect(list.json().summary.remainingKop).toBe(0);
  });
});

describe("отмена по сроку (23 ч 59 мин и 24 ч 01 мин)", () => {
  it("срок — с сервера; в 23:59 отменяется, в 24:01 — нет и срока в карточке нет", async () => {
    const early = await flow.activeContract();
    await t.adminPool.query(
      "update contracts set activated_at = now() - interval '23 hours 59 minutes' where id = $1",
      [early.id],
    );
    const c1 = await cardOf(early.owner.orgToken, early.id);
    expect(c1.cancelUntil).not.toBeNull();
    const ok = await flow.call(
      early.owner.orgToken,
      "POST",
      `/v1/org/contracts/${early.id}/cancel`,
      {
        reason: "Клиент передумал",
      },
    );
    expect(ok.statusCode, ok.body).toBe(200);
    const late = await flow.activeContract();
    await t.adminPool.query(
      "update contracts set activated_at = now() - interval '24 hours 1 minute' where id = $1",
      [late.id],
    );
    expect((await cardOf(late.owner.orgToken, late.id)).cancelUntil).toBeNull();
    const no = await flow.call(late.owner.orgToken, "POST", `/v1/org/contracts/${late.id}/cancel`, {
      reason: "Клиент передумал",
    });
    expect(no.statusCode).toBe(412);
    expect(no.json().error.code).toBe("contract.cancel_too_late");
  });
});

describe("база: долг после подписи не растёт ни для кого (К-1, К-2, В-1, В-2)", () => {
  const inTx = async (fn: (c: import("pg").PoolClient) => Promise<unknown>) => {
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      await fn(c);
      await c.query("commit");
    } catch (e) {
      await c.query("rollback").catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  };

  it("прощённое не вернуть в долг: ни у строки, ни у договора", async () => {
    const { owner, id, card } = await flow.activeContract();
    await applyOp(owner.orgToken, id, "forgive", {
      kind: "forgive",
      amountKop: 100_000,
      reason: "goodwill",
      expectedRemainingKop: card.remainingKop,
    });
    await expectPgError(
      inTx((c) =>
        c.query("update installments set waived_amount = 0 where contract_id = $1 and is_active", [
          id,
        ]),
      ),
      "RSO05",
    );
    await expectPgError(
      inTx((c) =>
        c.query(
          "update contracts set waived_total = 0, remaining_total = installments_total - paid_total where id = $1",
          [id],
        ),
      ),
      "RSO05",
    );
  });

  it("новая версия графика с большей суммой — отказ на коммите", async () => {
    const { id } = await flow.activeContract();
    await expectPgError(
      inTx(async (c) => {
        await c.query(
          "update installments set is_active = false where contract_id = $1 and is_active",
          [id],
        );
        await c.query(
          `insert into installments (contract_id, seq, version, due_date, amount)
           select contract_id, seq, 2, due_date, amount + 100 from installments where contract_id = $1`,
          [id],
        );
      }),
      "RSO05",
      "не равна подписанной",
    );
  });

  it("строку старой версии не вставить; погашенную не вернуть; поля договора не подделать", async () => {
    const { id } = await flow.activeContract();
    await expectPgError(
      inTx((c) =>
        c.query(
          "insert into installments (contract_id, seq, version, due_date, amount) values ($1, 7, 1, '2027-06-05', 100)",
          [id],
        ),
      ),
      "RS412",
    );
    await expectPgError(
      inTx((c) =>
        c.query(
          "update contracts set remaining_total = remaining_total + 100, installments_total = installments_total where id = $1",
          [id],
        ),
      ),
      "23514",
    );
  });

  it("списание без операции и прямая запись операции — отказ", async () => {
    const { id, owner } = await flow.activeContract();
    await expectPgError(
      inTx(async (c) => {
        await c.query(
          "update installments set waived_amount = 100 where contract_id = $1 and seq = 6 and is_active",
          [id],
        );
        await c.query("select public.app_contract_recalc($1)", [id]);
      }),
      "RSO05",
      "без операции",
    );
    // Роль API напрямую в contract_adjustments не пишет (В-1).
    await expectPgError(
      inTx(async (c) => {
        await c.query("set local role app_api");
        await c.query(
          "insert into contract_adjustments (contract_id, kind, amount, reason, created_by) values ($1, 'forgiveness', 1, 'x', $2)",
          [id, owner.userId],
        );
      }),
      "42501",
    );
  });
});

describe("SMS покупателю об операции (Р-14)", () => {
  it("провайдер отказал — ни ответ, ни повтор с тем же ключом не говорят «SMS отправлено»", async () => {
    const { owner, id } = await flow.activeContract();
    const before = await cardOf(owner.orgToken, id);
    const body = {
      kind: "forgive",
      amountKop: 100_000,
      reason: "goodwill",
      expectedRemainingKop: before.remainingKop,
    };
    const headers = key();
    sms.fail = true;
    try {
      const first = await applyOp(owner.orgToken, id, "forgive", body, headers);
      expect(first.statusCode, first.body).toBe(200);
      expect(first.json().result.noticeSent).toBe(false);
      const again = await applyOp(owner.orgToken, id, "forgive", body, headers);
      expect(again.json().result).toMatchObject({ replay: true, noticeSent: false });
    } finally {
      sms.fail = false;
    }
  });
});
