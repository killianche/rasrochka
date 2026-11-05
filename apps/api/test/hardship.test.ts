// «Мне сейчас трудно платить» и отметка просрочки (E1.10, D-085): заявление
// покупателя, «Просят отсрочку», отсрочка закрывает заявление в той же
// транзакции, отказ с причиной, закрытие договора, отметка по правам и дням,
// личное объяснение видит только свой магазин, прямая запись мимо функций
// невозможна, Р-13 (предел отсрочки от подписанного графика), property-тест
// «долг не растёт, отметка без причины невозможна».
import { businessToday, DELINQUENCY, HARDSHIP } from "@rasrochka/rules";
import fc from "fast-check";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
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

const q = async <T = Record<string, unknown>>(text: string, values: unknown[] = []) =>
  (await t.adminPool.query(text, values)).rows as T[];

/** Мимо заморозки договора — только в тесте: сдвиг дат графика в прошлое. */
async function raw(sqlText: string, values: unknown[]) {
  const c = await t.adminPool.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(sqlText, values);
  } finally {
    await c.query("set session_replication_role = origin");
    c.release();
  }
}

/** Первая строка графика просрочена на `days` дней; выводимые поля пересчитаны. */
async function overdueBy(id: string, days: number) {
  const [first] = await q<{ due: string }>(
    "select due_date::text as due from installments where contract_id = $1 and is_active order by seq limit 1",
    [id],
  );
  const shift =
    Math.round((Date.parse(first?.due ?? "") - Date.parse(businessToday())) / 86_400_000) + days;
  await raw("update installments set due_date = due_date - $2::int where contract_id = $1", [
    id,
    shift,
  ]);
  await q("select public.app_contract_recalc($1)", [id]);
}

/** Договор с просрочкой и вход покупателя. */
async function overdueContract(days = 40) {
  const c = await flow.activeContract();
  await overdueBy(c.id, days);
  const buyer = await flow.buyerLogin(c.personId, c.phone);
  return { ...c, buyer };
}

const ask = (token: string, id: string, body: object, headers: Record<string, string> = key()) =>
  flow.call(token, "POST", `/v1/me/contracts/${id}/hardship`, body, headers);
const mark = (token: string, id: string, body: object, headers: Record<string, string> = key()) =>
  flow.call(token, "POST", `/v1/org/contracts/${id}/delinquency`, body, headers);
const decline = (
  token: string,
  reqId: string,
  body: object,
  headers: Record<string, string> = key(),
) => flow.call(token, "POST", `/v1/org/hardship/${reqId}/decline`, body, headers);
const buyerCard = async (token: string, id: string) =>
  (await flow.call(token, "GET", `/v1/me/contracts/${id}`)).json();
const orgCard = async (token: string, id: string) =>
  (await flow.call(token, "GET", `/v1/org/contracts/${id}`)).json();

/** Под ролью API, как запрос из кабинета или приложения. */
async function asApi<T>(
  ctx: { user: string; org?: string; surface: "business" | "client" | "admin"; person?: string },
  fn: (c: pg.PoolClient) => Promise<T>,
) {
  const c = await t.adminPool.connect();
  try {
    await c.query("begin");
    await c.query("set local role app_api");
    await c.query(
      `select set_config('app.user_id', $1, true), set_config('app.org_id', $2, true),
              set_config('app.surface', $3, true), set_config('app.person_id', $4, true)`,
      [ctx.user, ctx.org ?? "", ctx.surface, ctx.person ?? ""],
    );
    return await fn(c);
  } finally {
    await c.query("rollback").catch(() => undefined);
    c.release();
  }
}

describe("заявление покупателя", () => {
  it("подать, повтор тем же ключом, второе — 409; в журнале нет объяснения", async () => {
    const { owner, id, buyer } = await overdueContract();
    const before = await orgCard(owner.orgToken, id);
    const headers = key();
    const body = { reasonCode: "health", message: "Лежу в больнице до 20-го" };
    const res = await ask(buyer, id, body, headers);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ status: "open", reasonCode: "health", replay: false });
    expect(res.json().message).toBe(body.message);
    const again = await ask(buyer, id, body, headers);
    expect(again.json()).toMatchObject({ id: res.json().id, replay: true });
    const second = await ask(buyer, id, { reasonCode: "income" });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("hardship.already_open");

    const card = await buyerCard(buyer, id);
    expect(card.hardship.block).toBe("open");
    // Х-12: главная знает то же — кнопку «трудно» не показывает.
    const list = (await flow.call(buyer, "GET", "/v1/me/contracts")).json();
    expect(list.contracts.find((c: { id: string }) => c.id === id)?.hardshipBlock).toBe("open");
    expect(card.hardship.requests[0]).toMatchObject({ status: "open", message: body.message });
    // Долг не изменился, журнал — без объяснения.
    const after = await orgCard(owner.orgToken, id);
    expect(after.remainingKop).toBe(before.remainingKop);
    const events = await q<{ payload: unknown }>(
      "select payload from contract_events where contract_id = $1 and type = 'contract.hardship_requested'",
      [id],
    );
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0]?.payload)).not.toContain("больнице");
  });

  it("«другое» без текста — 400; слишком длинное — 400; без ключа — 400", async () => {
    const { id, buyer } = await overdueContract();
    expect((await ask(buyer, id, { reasonCode: "other" })).statusCode).toBe(400);
    expect(
      (await ask(buyer, id, { reasonCode: "income", message: "я".repeat(HARDSHIP.messageMax + 1) }))
        .statusCode,
    ).toBe(400);
    expect((await ask(buyer, id, { reasonCode: "income" }, {})).statusCode).toBe(400);
  });

  it("чужой договор — 404, как несуществующий", async () => {
    const a = await overdueContract();
    const b = await overdueContract();
    const res = await ask(b.buyer, a.id, { reasonCode: "income" });
    expect(res.statusCode).toBe(404);
  });

  it("лимит за окно: после решения можно снова, но не больше max за окно", async () => {
    const { owner, id, buyer } = await overdueContract();
    for (let i = 0; i < HARDSHIP.perContractWindow.max; i += 1) {
      const r = await ask(buyer, id, { reasonCode: "income" });
      expect(r.statusCode, r.body).toBe(200);
      const d = await decline(owner.orgToken, r.json().id, { decisionCode: "call_store" });
      expect(d.statusCode, d.body).toBe(200);
    }
    const over = await ask(buyer, id, { reasonCode: "income" });
    expect(over.statusCode).toBe(429);
    expect((await buyerCard(buyer, id)).hardship.block).toBe("too_many");
  });
});

describe("магазин отвечает", () => {
  it("«Просят отсрочку»: суммы и метка в очереди; кассиру — нет; карточка кассира без объяснения", async () => {
    const { owner, id, buyer } = await overdueContract();
    await ask(buyer, id, { reasonCode: "family", message: "Свадьба брата" });
    const list = await flow.call(owner.orgToken, "GET", "/v1/org/hardship");
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json()).toMatchObject({ count: 1, lateCount: 0 });
    expect(list.json().items[0]).toMatchObject({
      contractId: id,
      message: "Свадьба брата",
      restructures: 0,
    });
    expect(list.json().overdueKop).toBeGreaterThan(0);
    const today = (await flow.call(owner.orgToken, "GET", "/v1/org/today")).json();
    expect(
      today.overdue.find((r: { contractId: string }) => r.contractId === id).hardshipOpen,
    ).toBe(true);

    const cashier = await flow.member(owner.orgId, "cashier");
    expect((await flow.call(cashier.orgToken, "GET", "/v1/org/hardship")).statusCode).toBe(403);
    const card = await orgCard(cashier.orgToken, id);
    expect(card.hardship.requests[0]).toMatchObject({ status: "open", message: null });
    expect(
      (await decline(cashier.orgToken, list.json().items[0].id, { decisionCode: "call_store" }))
        .statusCode,
    ).toBe(403);
  });

  it("отсрочка закрывает заявление в той же транзакции; покупатель видит «перенёс», долг тот же", async () => {
    const { owner, id, buyer } = await overdueContract();
    const req = (await ask(buyer, id, { reasonCode: "income" })).json();
    const card = await orgCard(owner.orgToken, id);
    const due = new Date();
    const first = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 10))
      .toISOString()
      .slice(0, 10);
    const res = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/restructure`,
      {
        kind: "restructure",
        fromSeq: 1,
        payments: 8,
        firstDueDate: first,
        reason: "hardship",
        expectedRemainingKop: card.remainingKop,
      },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    const after = await buyerCard(buyer, id);
    expect(after.remainingKop).toBe(card.remainingKop);
    expect(after.hardship.requests[0]).toMatchObject({
      id: req.id,
      status: "granted",
      decisionCode: "restructured",
      adjustmentId: res.json().result.adjustmentId,
    });
    expect(after.hardship.block).toBeNull();
    expect((await flow.call(owner.orgToken, "GET", "/v1/org/hardship")).json().count).toBe(0);
  });

  it("отказ с причиной: покупатель видит ответ; повторный отказ — 409; «другое» без текста — 400", async () => {
    const { owner, id, buyer } = await overdueContract();
    const req = (await ask(buyer, id, { reasonCode: "income" })).json();
    expect((await decline(owner.orgToken, req.id, { decisionCode: "other" })).statusCode).toBe(400);
    const headers = key();
    const d = await decline(
      owner.orgToken,
      req.id,
      { decisionCode: "call_store", note: "Позвоните Ибрагиму" },
      headers,
    );
    expect(d.statusCode, d.body).toBe(200);
    expect(
      (await decline(owner.orgToken, req.id, { decisionCode: "call_store" }, headers)).json()
        .replay,
    ).toBe(true);
    expect((await decline(owner.orgToken, req.id, { decisionCode: "paid_soon" })).statusCode).toBe(
      409,
    );
    const card = await buyerCard(buyer, id);
    expect(card.hardship.requests[0]).toMatchObject({
      status: "declined",
      decisionCode: "call_store",
      decisionNote: "Позвоните Ибрагиму",
    });
  });

  it("чужой магазин не видит и не решает чужое заявление", async () => {
    const { id, buyer } = await overdueContract();
    const req = (await ask(buyer, id, { reasonCode: "income" })).json();
    const other = await ownerWithStore(app, codes);
    await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [other.orgId]);
    expect((await decline(other.orgToken, req.id, { decisionCode: "call_store" })).statusCode).toBe(
      404,
    );
    expect((await flow.call(other.orgToken, "GET", "/v1/org/hardship")).json().count).toBe(0);
    expect(
      (await mark(other.orgToken, id, { status: "hardship", reason: "Проверка чужого" }))
        .statusCode,
    ).toBe(404);
  });

  it("договор закрыли досрочкой, пока заявление открыто — заявление закрыто, «договор закрыт»", async () => {
    const { owner, id, buyer } = await overdueContract();
    await ask(buyer, id, { reasonCode: "income" });
    const card = await orgCard(owner.orgToken, id);
    const res = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/early-payoff`,
      {
        kind: "early_payoff",
        discountKop: 0,
        method: "cash",
        expectedRemainingKop: card.remainingKop,
      },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    const after = await buyerCard(buyer, id);
    expect(after.hardship.requests[0]).toMatchObject({
      status: "declined",
      decisionCode: "contract_closed",
    });
    expect(after.hardship.block).toBe("not_active");
    expect((await ask(buyer, id, { reasonCode: "income" })).statusCode).toBe(412);
  });
});

describe("отметка просрочки", () => {
  it("без просрочки — рано; продавец ставит «трудности», «злостную» — нет; владелец — после ответа на заявление", async () => {
    const fresh = await flow.activeContract();
    const early = await mark(fresh.owner.orgToken, fresh.id, {
      status: "hardship",
      reason: "Потерял работу",
    });
    expect(early.statusCode).toBe(422);

    const { owner, id, buyer } = await overdueContract(
      DELINQUENCY.minOverdueDays.procrastinator + 5,
    );
    const seller = await flow.member(owner.orgId, "manager");
    const ok = await mark(seller.orgToken, id, {
      status: "hardship",
      reason: "Потерял работу, ищет",
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ status: "hardship", replay: false });
    expect(
      (
        await mark(seller.orgToken, id, {
          status: "procrastinator",
          reason: "Не берёт трубку месяц",
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (await mark(seller.orgToken, id, { status: "hardship", reason: "Потерял работу, ищет" }))
        .statusCode,
    ).toBe(409);
    // Без причины — 400 (схема), и в базе — тоже отказ.
    expect(
      (await mark(owner.orgToken, id, { status: "procrastinator", reason: "" })).statusCode,
    ).toBe(400);

    const req = (await ask(buyer, id, { reasonCode: "income" })).json();
    const blocked = await mark(owner.orgToken, id, {
      status: "procrastinator",
      reason: "Не берёт трубку месяц",
    });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error.code).toBe("delinquency.blocked");
    await decline(owner.orgToken, req.id, { decisionCode: "call_store" });
    const p = await mark(owner.orgToken, id, {
      status: "procrastinator",
      reason: "Не берёт трубку месяц",
    });
    expect(p.statusCode, p.body).toBe(200);
    // Покупатель видит отметку (сообщение D-047), магазин — кто и почему.
    expect((await buyerCard(buyer, id)).hardship.delinquency.status).toBe("procrastinator");
    const card = await orgCard(owner.orgToken, id);
    expect(card.hardship.delinquency).toMatchObject({
      status: "procrastinator",
      reason: "Не берёт трубку месяц",
    });
    // Снять «злостную» продавцу нельзя (по текущей отметке), владельцу — с причиной.
    expect(
      (await mark(seller.orgToken, id, { status: "none", reason: "Договорились" })).statusCode,
    ).toBe(403);
    const clear = await mark(owner.orgToken, id, {
      status: "none",
      reason: "Договорились по телефону",
    });
    expect(clear.statusCode, clear.body).toBe(200);
    expect((await orgCard(owner.orgToken, id)).hardship.delinquency.status).toBe("none");
    const audit = await q(
      "select 1 from audit_log where action = 'contract.delinquency' and entity_id = $1",
      [id],
    );
    expect(audit.length).toBe(3);
  });

  it("«злостная» раньше порога — 422", async () => {
    const { owner, id } = await overdueContract(DELINQUENCY.minOverdueDays.procrastinator - 10);
    const res = await mark(owner.orgToken, id, {
      status: "procrastinator",
      reason: "Не платит и не звонит",
    });
    expect(res.statusCode).toBe(422);
  });
});

describe("ревью цикла 8", () => {
  it("продавец не заменяет «злостную» владельца на «трудности» (снять её он не вправе)", async () => {
    const { owner, id } = await overdueContract(DELINQUENCY.minOverdueDays.procrastinator + 5);
    const seller = await flow.member(owner.orgId, "manager");
    expect(
      (
        await mark(owner.orgToken, id, {
          status: "procrastinator",
          reason: "Не платит и не звонит",
        })
      ).statusCode,
    ).toBe(200);
    const swap = await mark(seller.orgToken, id, {
      status: "hardship",
      reason: "Договорился со мной",
    });
    expect(swap.statusCode).toBe(403);
    expect((await orgCard(owner.orgToken, id)).hardship.delinquency.status).toBe("procrastinator");
  });

  it("договор закрыт — отметку можно снять; в журнал не пишется текст причины", async () => {
    const { owner, id } = await overdueContract(DELINQUENCY.minOverdueDays.procrastinator + 5);
    expect(
      (
        await mark(owner.orgToken, id, {
          status: "procrastinator",
          reason: "Болеет, операция у мамы",
        })
      ).statusCode,
    ).toBe(200);
    const card = await orgCard(owner.orgToken, id);
    const pay = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/early-payoff`,
      {
        kind: "early_payoff",
        discountKop: 0,
        method: "cash",
        expectedRemainingKop: card.remainingKop,
      },
      key(),
    );
    expect(pay.statusCode, pay.body).toBe(200);
    const clear = await mark(owner.orgToken, id, {
      status: "none",
      reason: "Долг погашен полностью",
    });
    expect(clear.statusCode, clear.body).toBe(200);
    expect(clear.json().status).toBe("none");
    const events = await q<{ payload: unknown }>(
      "select payload from contract_events where contract_id = $1 and type like 'contract.delinquency%'",
      [id],
    );
    expect(JSON.stringify(events)).not.toContain("операция у мамы");
  });

  it("объяснение в две строки принимается", async () => {
    const { id, buyer } = await overdueContract();
    const res = await ask(buyer, id, {
      reasonCode: "other",
      message: "Задержали зарплату.\nОплачу 20-го.",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().message).toBe("Задержали зарплату.\nОплачу 20-го.");
  });

  it("роль фоновых задач не читает объяснение", async () => {
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      await c.query("set local role app_system");
      await expect(c.query("select message from hardship_requests")).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await c.query("rollback").catch(() => undefined);
      c.release();
    }
  });
});

describe("база: только функциями", () => {
  it("роль API не пишет и не читает hardship_requests и не меняет delinquency_status; владелец схемы — тоже нет", async () => {
    const { owner, id, personId } = await overdueContract();
    const ctx = { user: owner.userId, org: owner.orgId, surface: "business" as const };
    await expectPgError(
      asApi(ctx, (c) =>
        c.query("insert into hardship_requests (contract_id, person_id) values ($1, $2)", [
          id,
          personId,
        ]),
      ),
      "42501",
    );
    await expectPgError(
      asApi(ctx, (c) => c.query("select * from hardship_requests")),
      "42501",
    );
    await expectPgError(
      asApi(ctx, (c) => c.query("update hardship_requests set status = 'granted'")),
      "42501",
    );
    await expectPgError(
      asApi(ctx, (c) =>
        c.query(
          "update contracts set delinquency_status = 'procrastinator', delinquency_reason = 'x', delinquency_set_at = now() where id = $1",
          [id],
        ),
      ),
      "42501",
    );
    // Админка видит факт, но не текст: таблицу не прочитать и с поверхности админа.
    await expectPgError(
      asApi({ user: owner.userId, surface: "admin" }, (c) =>
        c.query("select message from hardship_requests"),
      ),
      "42501",
    );
    // Владелец схемы мимо функции — страж-триггер.
    await expectPgError(
      q("insert into hardship_requests (contract_id, person_id) values ($1, $2)", [id, personId]),
      "RSD05",
    );
    await expectPgError(
      q(
        "update contracts set delinquency_status = 'procrastinator', delinquency_reason = 'x', delinquency_set_at = now() where id = $1",
        [id],
      ),
      "RSD05",
    );
    // Функцией базы под ролью API без причины — отказ.
    await expectPgError(
      asApi(ctx, (c) =>
        c.query("select public.contract_delinquency_set($1, gen_random_uuid(), 'hardship', '  ')", [
          id,
        ]),
      ),
      "RSD01",
    );
  });

  it("объяснение стирается через messageKeepDays после решения", async () => {
    const { owner, id, buyer } = await overdueContract();
    const req = (await ask(buyer, id, { reasonCode: "health", message: "Операция у мамы" })).json();
    await decline(owner.orgToken, req.id, { decisionCode: "call_store" });
    await raw(
      "update hardship_requests set decided_at = now() - make_interval(days => $2) where id = $1",
      [req.id, HARDSHIP.messageKeepDays + 1],
    );
    await q("select public.app_overdue_nightly()");
    const card = await buyerCard(buyer, id);
    expect(card.hardship.requests[0]).toMatchObject({ message: null, messageErased: true });
  });
});

describe("Р-13: предел отсрочки — от подписанного графика", () => {
  it("вторая отсрочка не добавляет ещё extendMonthsMax к уже продлённому графику", async () => {
    const { owner, id } = await flow.activeContract();
    const now = new Date();
    const dueIn = (m: number) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + m, 10))
        .toISOString()
        .slice(0, 10);
    const restructure = async (payments: number, firstDueDate: string) => {
      const card = await orgCard(owner.orgToken, id);
      const fromSeq = card.schedule.find(
        (r: { amountKop: number; paidKop: number; waivedKop: number }) =>
          r.amountKop - r.paidKop - r.waivedKop > 0,
      ).seq;
      return flow.call(
        owner.orgToken,
        "POST",
        `/v1/org/contracts/${id}/restructure`,
        {
          kind: "restructure",
          fromSeq,
          payments,
          firstDueDate,
          reason: "client_request",
          expectedRemainingKop: card.remainingKop,
        },
        key(),
      );
    };
    const first = await restructure(12, dueIn(1));
    expect(first.statusCode, first.body).toBe(200);
    // Последняя дата: +21 месяц — дальше подписанной последней + 12, но ближе текущей + 12.
    const second = await restructure(20, dueIn(2));
    expect(second.statusCode, second.body).toBe(422);
  });
});

describe("property: заявления, решения и отметки", () => {
  it("при любой последовательности долг не растёт, отметка без причины невозможна", async () => {
    const { owner, id, buyer } = await overdueContract(
      DELINQUENCY.minOverdueDays.procrastinator + 5,
    );
    const seller = await flow.member(owner.orgId, "manager");
    const step = fc.oneof(
      fc.record({
        k: fc.constant("ask" as const),
        reason: fc.constantFrom("income", "health", "family", "other"),
        text: fc.option(fc.string({ maxLength: 20 })),
      }),
      fc.record({
        k: fc.constant("decline" as const),
        code: fc.constantFrom("paid_soon", "call_store", "other"),
        text: fc.option(fc.string({ maxLength: 20 })),
      }),
      fc.record({
        k: fc.constant("mark" as const),
        who: fc.constantFrom("owner", "seller"),
        status: fc.constantFrom("none", "hardship", "force_majeure", "procrastinator"),
        reason: fc.string({ maxLength: 12 }),
      }),
    );
    const [row] = await q<{ total: string }>(
      "select installments_total::text as total from contracts where id = $1",
      [id],
    );
    const total = row?.total;
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 5 }), async (steps) => {
        for (const s of steps) {
          const [before] = await q<{ remaining: string }>(
            "select remaining_total::text as remaining from contracts where id = $1",
            [id],
          );
          if (s.k === "ask") {
            await ask(buyer, id, { reasonCode: s.reason, message: s.text });
          } else if (s.k === "decline") {
            const open = (await flow.call(owner.orgToken, "GET", "/v1/org/hardship")).json()
              .items[0];
            if (open)
              await decline(owner.orgToken, open.id, { decisionCode: s.code, note: s.text });
          } else {
            const token = s.who === "owner" ? owner.orgToken : seller.orgToken;
            const res = await mark(token, id, { status: s.status, reason: s.reason });
            if (s.reason.trim().length < DELINQUENCY.reason.min)
              expect(res.statusCode).not.toBe(200);
          }
          const [after] = await q<{
            remaining: string;
            total: string;
            status: string;
            reason: string | null;
          }>(
            "select remaining_total::text as remaining, installments_total::text as total, delinquency_status as status, delinquency_reason as reason from contracts where id = $1",
            [id],
          );
          expect(BigInt(after?.remaining ?? "0")).toBeLessThanOrEqual(
            BigInt(before?.remaining ?? "0"),
          );
          expect(after?.total).toBe(total);
          if (after?.status !== "none") {
            expect((after?.reason ?? "").trim().length).toBeGreaterThanOrEqual(
              DELINQUENCY.reason.min,
            );
          }
        }
      }),
      { numRuns: 12 },
    );
  }, 120_000);
});
