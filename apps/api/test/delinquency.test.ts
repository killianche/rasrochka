// Отметка просрочки (E1.10; 04 §12.3): по правам и дням, снятие, закрытый
// договор, прямая запись мимо функций невозможна, property-тест «долг не
// растёт, отметка без причины невозможна». Заявление «Мне сейчас трудно
// платить» убрано (D-097): старые записи таблицы не мешают отметке, база
// новых не примет, объяснения в старых стираются ночью.
import { businessToday, DELINQUENCY, sqlRules } from "@rasrochka/rules";
import fc from "fast-check";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

/** Срок хранения объяснения в старых записях — то, что правила отдают базе. */
const LEGACY_KEEP_DAYS = (sqlRules().hardship as { messageKeepDays: number }).messageKeepDays;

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

const mark = (token: string, id: string, body: object, headers: Record<string, string> = key()) =>
  flow.call(token, "POST", `/v1/org/contracts/${id}/delinquency`, body, headers);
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

/**
 * Старое заявление «трудно платить» (до D-097) — прямо в таблицу, мимо стража:
 * так в базе лежат записи из прежней версии.
 */
async function legacyRequest(
  id: string,
  personId: string,
  status: "open" | "declined",
  decidedDaysAgo = 0,
) {
  await raw(
    `insert into hardship_requests (contract_id, person_id, idempotency_key, status, reason_code,
                                    message, decision_code, decision_note, decided_at)
     select c.id, $2, gen_random_uuid(), $3, 'health', 'Операция у мамы',
            case when $3 = 'open' then null else 'call_store' end,
            case when $3 = 'open' then null else 'Позвоните' end,
            case when $3 = 'open' then null else now() - make_interval(days => $4) end
       from contracts c where c.id = $1`,
    [id, personId, status, decidedDaysAgo],
  );
}

describe("отметка просрочки", () => {
  it("без просрочки — рано; продавец ставит «трудности», «злостную» — нет; владелец — да", async () => {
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

    const p = await mark(owner.orgToken, id, {
      status: "procrastinator",
      reason: "Не берёт трубку месяц",
    });
    expect(p.statusCode, p.body).toBe(200);
    // Покупатель видит отметку (сообщение D-047), магазин — кто и почему.
    expect((await buyerCard(buyer, id)).delinquency.status).toBe("procrastinator");
    const card = await orgCard(owner.orgToken, id);
    expect(card.delinquency).toMatchObject({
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
    expect((await orgCard(owner.orgToken, id)).delinquency.status).toBe("none");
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
    expect((await orgCard(owner.orgToken, id)).delinquency.status).toBe("procrastinator");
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

  it("объяснение в старой записи стирается через messageKeepDays после решения", async () => {
    const { id, personId } = await overdueContract();
    await legacyRequest(id, personId, "declined", LEGACY_KEEP_DAYS + 1);
    await q("select public.app_overdue_nightly()");
    const [row] = await q<{ message: string | null; note: string | null; erased: string | null }>(
      "select message, decision_note as note, message_erased_at::text as erased from hardship_requests where contract_id = $1",
      [id],
    );
    expect(row).toMatchObject({ message: null, note: null });
    expect(row?.erased).not.toBeNull();
  });
});

describe("заявление «трудно платить» убрано (D-097)", () => {
  it("старое открытое заявление не мешает «злостной»; договор покупателя открывается", async () => {
    const { owner, id, personId, buyer } = await overdueContract(
      DELINQUENCY.minOverdueDays.procrastinator + 5,
    );
    await legacyRequest(id, personId, "open");
    const p = await mark(owner.orgToken, id, {
      status: "procrastinator",
      reason: "Не берёт трубку месяц",
    });
    expect(p.statusCode, p.body).toBe(200);
    const list = await flow.call(buyer, "GET", "/v1/me/contracts");
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().contracts[0]).not.toHaveProperty("hardshipBlock");
    const card = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json()).not.toHaveProperty("hardship");
    expect(card.json().delinquency.status).toBe("procrastinator");
  });

  it("правила выключают заявление в базе: любой договор — «not_active»", async () => {
    const { id } = await overdueContract();
    const [row] = await q<{ block: string | null }>(
      "select public.app_hardship_block(c) as block from contracts c where c.id = $1",
      [id],
    );
    expect(row?.block).toBe("not_active");
  });

  it("маршрутов заявления больше нет", async () => {
    const { owner, id, buyer } = await overdueContract();
    expect(
      (
        await flow.call(
          buyer,
          "POST",
          `/v1/me/contracts/${id}/hardship`,
          { reasonCode: "income" },
          key(),
        )
      ).statusCode,
    ).toBe(404);
    expect((await flow.call(owner.orgToken, "GET", "/v1/org/hardship")).statusCode).toBe(404);
  });
});

describe("property: отметки", () => {
  it("при любой последовательности отметок долг не растёт, отметка без причины невозможна", async () => {
    const { owner, id } = await overdueContract(DELINQUENCY.minOverdueDays.procrastinator + 5);
    const seller = await flow.member(owner.orgId, "manager");
    const step = fc.record({
      who: fc.constantFrom("owner", "seller"),
      status: fc.constantFrom("none", "hardship", "force_majeure", "procrastinator"),
      reason: fc.string({ maxLength: 12 }),
    });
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
          const token = s.who === "owner" ? owner.orgToken : seller.orgToken;
          const res = await mark(token, id, { status: s.status, reason: s.reason });
          if (s.reason.trim().length < DELINQUENCY.reason.min) expect(res.statusCode).not.toBe(200);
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
