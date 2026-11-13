// Рейтинг на платформе (E2.2, D-117; 05 §4): счёт в базе = ядро (разностный
// тест), факты — только подтверждённые договоры, отсрочка не наказывается,
// порог 500 ₽ (D-047), возвраты не входят; пересчёт триггером и ночью,
// история изменений; покупатель видит свой рейтинг, магазин — только уровень
// в сводке E2.1 при согласии; роль API таблиц не читает.
import { type RatingFacts, rate } from "@rasrochka/core";
import { HISTORY, RATING } from "@rasrochka/rules";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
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

/** Мимо заморозки графика и мимо триггеров — только в тесте. */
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

interface Stored {
  score: number | null;
  tier: string;
  reasons: { code: string }[];
  formula_version: number;
}

async function recompute(personId: string): Promise<Stored> {
  await t.adminPool.query(`select public.app_rating_recompute($1, 'event')`, [personId]);
  return stored(personId) as Promise<Stored>;
}

async function stored(personId: string): Promise<Stored | undefined> {
  const { rows } = await t.adminPool.query<Stored>(
    `select score, tier, reasons, formula_version from person_scores where person_id = $1`,
    [personId],
  );
  return rows[0];
}

async function historyOf(personId: string) {
  const { rows } = await t.adminPool.query<{ tier: string; score: number | null; cause: string }>(
    `select tier, score, cause from person_score_history where person_id = $1 order by created_at, id`,
    [personId],
  );
  return rows;
}

async function facts(personId: string) {
  const { rows } = await t.adminPool.query<{ f: RatingFacts }>(
    `select public.app_rating_facts($1) as f`,
    [personId],
  );
  return rows[0]?.f as RatingFacts;
}

/** Первая строка графика просрочена на `days` дней (после срока), без оплаты. */
const overdueFirst = (id: string, days: number) =>
  raw(
    `update installments set due_date = public.app_business_today() - $2::int where contract_id = $1 and seq = 1`,
    [id, days],
  );

describe("счёт в базе = ядро", () => {
  const days = fc.oneof(
    { arbitrary: fc.constant(0), weight: 4 },
    { arbitrary: fc.integer({ min: 1, max: 40 }), weight: 3 },
    { arbitrary: fc.integer({ min: 41, max: 400 }), weight: 1 },
  );
  const factsArb: fc.Arbitrary<RatingFacts> = fc.record({
    matured: fc.array(fc.oneof(days, fc.record({ late: days, old: fc.boolean() })), {
      maxLength: 40,
    }),
    maxLate12m: days,
    closed: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 10 })),
    activeOverdueDays: days,
    procrastinator: fc.oneof(
      { arbitrary: fc.constant(0), weight: 5 },
      fc.integer({ min: 1, max: 3 }),
    ),
    badDebts: fc.oneof({ arbitrary: fc.constant(0), weight: 5 }, fc.integer({ min: 1, max: 3 })),
    // Отзывы магазинов (E2.3, D-118): звёзды и вес (свежесть) 0..1.
    reviews: fc.oneof(
      { arbitrary: fc.constant([]), weight: 2 },
      fc.array(
        fc.record({
          stars: fc.integer({ min: 1, max: 5 }),
          weight: fc.double({ min: 0.001, max: 1, noNaN: true }),
        }),
        { minLength: 1, maxLength: 6 },
      ),
    ),
  });

  it("баллы, уровень и причины кодами совпадают на случайных фактах", async () => {
    const samples = fc.sample(factsArb, { numRuns: 400, seed: 117 });
    samples.push(
      {
        matured: [],
        maxLate12m: 0,
        closed: 0,
        activeOverdueDays: 0,
        procrastinator: 0,
        badDebts: 0,
        reviews: [],
      },
      {
        matured: [],
        maxLate12m: 0,
        closed: 2,
        activeOverdueDays: 0,
        procrastinator: 0,
        badDebts: 0,
        reviews: [],
      },
      {
        matured: [...Array(16).fill(0), 2, 15],
        maxLate12m: 15,
        closed: 2,
        activeOverdueDays: 15,
        procrastinator: 0,
        badDebts: 0,
        reviews: [],
      },
    );
    const { rows } = await t.adminPool.query<{ r: unknown }>(
      `select public.app_rating_score(x) as r from jsonb_array_elements($1::jsonb) with ordinality as a(x, n) order by n`,
      [JSON.stringify(samples)],
    );
    expect(rows.map((r) => r.r)).toEqual(samples.map((f) => rate(f)));
  });
});

describe("факты рейтинга (версия 3)", () => {
  it("нет договоров и новый договор без наступивших платежей — «Новый клиент»", async () => {
    const { owner, personId } = await flow.activeContract();
    const lonely = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
      lastName: "Евлоев",
      firstName: "Адам",
      birthDate: "1991-02-03",
      phone: "+79380001117",
      passport: { series: "0000", number: "117117" },
    });
    expect(lonely.statusCode, lonely.body).toBe(201);
    const none = await recompute(lonely.json().client.id);
    expect(none).toMatchObject({
      tier: "new",
      score: null,
      formula_version: RATING.formulaVersion,
    });
    expect(none.reasons).toEqual([{ code: "noHistory" }]);
    expect(await recompute(personId)).toMatchObject({ tier: "new", score: null });
  });

  it("только бумажный договор (не подтверждён клиентом) — не в рейтинге", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 45);
    expect((await recompute(personId)).tier).not.toBe("new");
    await raw(
      `update contracts set confirmed_by_client = false, client_confirmed_at = null, confirmation_method = 'paper' where id = $1`,
      [id],
    );
    expect(await recompute(personId)).toMatchObject({ tier: "new", score: null });
  });

  it("опоздание: выше порога — опоздание и потолок; ниже 500 ₽ — не считается", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 20);
    const f = await facts(personId);
    // 20 дней после срока минус 3 льготных.
    expect(f).toMatchObject({
      matured: [{ late: 17, old: false }],
      activeOverdueDays: 17,
      closed: 0,
    });
    const bad = await recompute(personId);
    expect(bad.score).toBeLessThanOrEqual(45);
    expect(bad.reasons[0]).toEqual({ code: "overdueNow", days: 17 });

    // Недоплата меньше порога — ни опоздания, ни текущей просрочки.
    await raw(
      `update installments set paid_amount = amount - $2 where contract_id = $1 and seq = 1`,
      [id, HISTORY.minOverdueKop - 1],
    );
    expect(await facts(personId)).toMatchObject({ matured: [{ late: 0 }], activeOverdueDays: 0 });
    // Ровно порог — уже опоздание.
    await raw(
      `update installments set paid_amount = amount - $2 where contract_id = $1 and seq = 1`,
      [id, HISTORY.minOverdueKop],
    );
    expect(await facts(personId)).toMatchObject({ matured: [{ late: 17 }], activeOverdueDays: 17 });
  });

  it("порог — по договору: мелкие опоздания вместе от 500 ₽ — опоздания; прощённая строка не входит", async () => {
    const { id, personId } = await flow.activeContract();
    const half = Math.ceil(HISTORY.minOverdueKop / 2);
    await raw(
      `update installments set due_date = public.app_business_today() - (60 - seq * 20),
                               paid_amount = amount - $2
        where contract_id = $1 and seq in (1, 2)`,
      [id, half],
    );
    // Два долга по половине порога: вместе — порог, оба опоздания и текущая просрочка.
    const f = await facts(personId);
    expect(f.matured).toEqual([
      { late: 37, old: false },
      { late: 17, old: false },
    ]);
    expect(f.activeOverdueDays).toBe(37);
    // Строка 1 прощена целиком — её нет; строка 2 одна ниже порога — не опоздание.
    await raw(
      `update installments set paid_amount = 0, waived_amount = amount where contract_id = $1 and seq = 1`,
      [id],
    );
    expect(await facts(personId)).toMatchObject({
      matured: [{ late: 0, old: false }],
      activeOverdueDays: 0,
    });
  });

  it("в льготные дни — не опоздание", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 2);
    // Срок прошёл, льготные 3 дня идут — строка ещё не наступила.
    expect((await facts(personId)).matured).toEqual([]);
  });

  it("отсрочка: заменённая строка (is_active = false) не входит — штрафа нет (D-040)", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 45);
    expect((await facts(personId)).activeOverdueDays).toBe(42);
    await raw(`update installments set is_active = false where contract_id = $1 and seq = 1`, [id]);
    expect(await facts(personId)).toMatchObject({
      matured: [],
      activeOverdueDays: 0,
      maxLate12m: 0,
    });
    expect((await recompute(personId)).tier).toBe("new");
    // Назад: иначе сумма графика не сойдётся с подписанной у ночного пересчёта.
    await raw(`update installments set is_active = true where contract_id = $1 and seq = 1`, [id]);
  });

  it("возврат не входит; старше 12 месяцев — «старая» строка", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 400);
    const f = await facts(personId);
    expect(f.matured).toEqual([{ late: 397, old: true }]);
    expect(f.maxLate12m).toBe(0);
    await raw(`update contracts set status = 'returned' where id = $1`, [id]);
    expect(await recompute(personId)).toMatchObject({ tier: "new" });
  });

  it("умерший — рейтинга нет", async () => {
    const { personId } = await flow.activeContract();
    await recompute(personId);
    await t.adminPool.query(`update persons set status = 'deceased' where id = $1`, [personId]);
    await t.adminPool.query(`select public.app_rating_recompute($1, 'event')`, [personId]);
    expect(await stored(personId)).toBeUndefined();
    await t.adminPool.query(`update persons set status = 'active' where id = $1`, [personId]);
  });
});

describe("пересчёт и история", () => {
  it("платёж пересчитывает сам (триггер) и пишет историю; без изменений — без строки", async () => {
    const { owner, id, personId } = await flow.activeContract();
    await overdueFirst(id, 20);
    const before = await recompute(personId);
    expect(before.reasons[0]).toEqual({ code: "overdueNow", days: 17 });
    const h1 = await historyOf(personId);
    await recompute(personId);
    expect(await historyOf(personId)).toHaveLength(h1.length);

    const { rows } = await t.adminPool.query<{ open: string }>(
      `select amount - paid_amount - waived_amount as open from installments where contract_id = $1 and seq = 1`,
      [id],
    );
    const paid = await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      { amountKop: Number(rows[0]?.open), method: "cash", confirmUnusual: true },
      key(),
    );
    expect(paid.statusCode, paid.body).toBe(200);
    const after = (await stored(personId)) as Stored;
    // Просрочки больше нет: потолок снят, остаётся само опоздание.
    expect(after.reasons.map((r) => r.code)).not.toContain("overdueNow");
    expect(after.score).toBeGreaterThan(before.score ?? 0);
    // Оплачено позже срока — строка закрыта с опозданием по дню платежа.
    expect((await facts(personId)).matured).toEqual([{ late: 17, old: false }]);
    const h2 = await historyOf(personId);
    expect(h2).toHaveLength(h1.length + 1);
    expect(h2.at(-1)).toMatchObject({ cause: "event", score: after.score });
  });

  it("ночной пересчёт считает всех с подтверждёнными договорами", async () => {
    const { id, personId } = await flow.activeContract();
    await overdueFirst(id, 45);
    await t.adminPool.query(`delete from person_scores where person_id = $1`, [personId]);
    await t.adminPool.query(`delete from app_clock`);
    await t.adminPool.query(`select public.app_overdue_nightly()`);
    expect(await stored(personId)).toMatchObject({ formula_version: RATING.formulaVersion });
    expect((await historyOf(personId)).at(-1)).toMatchObject({ cause: "nightly" });
  });
});

describe("ночной пересчёт и замки", () => {
  it("ночь не копит замки до конца транзакции: после каждого человека — отпущен", async () => {
    await flow.activeContract();
    await flow.activeContract();
    const c = await t.adminPool.connect();
    try {
      await c.query("begin");
      await c.query("delete from app_clock");
      await c.query("select public.app_overdue_nightly()");
      const { rows } = await c.query<{ n: number }>(
        `select count(*)::int as n from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()`,
      );
      expect(rows[0]?.n).toBe(0);
    } finally {
      await c.query("rollback");
      c.release();
    }
  });
});

describe("доступ", () => {
  it("покупатель видит свой рейтинг с причинами и историей; магазину /me/trust закрыт", async () => {
    const { owner, id, personId, phone } = await flow.activeContract();
    await overdueFirst(id, 20);
    await recompute(personId);
    const buyer = await flow.buyerLogin(personId, phone);
    const mine = await flow.call(buyer, "GET", "/v1/me/trust");
    expect(mine.statusCode, mine.body).toBe(200);
    const body = mine.json();
    expect(body).toMatchObject({ tier: expect.any(String), formulaVersion: RATING.formulaVersion });
    expect(body.reasons[0]).toBe("Сейчас просрочка 17 дн.");
    expect(body.history.length).toBeGreaterThan(0);

    // Другой покупатель — только свой («Новый клиент»).
    const other = await flow.activeContract();
    const otherBuyer = await flow.buyerLogin(other.personId, other.phone);
    const theirs = (await flow.call(otherBuyer, "GET", "/v1/me/trust")).json();
    expect(theirs).toMatchObject({ tier: "new", score: null });

    expect((await flow.call(owner.orgToken, "GET", "/v1/me/trust")).statusCode).toBe(403);
  });

  it("магазин: уровень — только в сводке при согласии, без баллов и причин", async () => {
    const { id, personId, phone } = await flow.activeContract();
    await overdueFirst(id, 20);
    await recompute(personId);
    const buyer = await flow.buyerLogin(personId, phone);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    await t.adminPool.query(`update orgs set status = 'active' where id = $1`, [other.orgId]);
    await t.adminPool.query(
      `insert into org_clients (org_id, person_id, phone) values ($1, $2, $3)`,
      [other.orgId, personId, phone],
    );
    const url = `/v1/org/clients/${personId}/history`;
    expect((await flow.call(other.orgToken, "GET", `${url}/summary`)).statusCode).toBe(403);
    await flow.call(other.orgToken, "POST", url, { method: "app" });
    const lid = (await flow.call(buyer, "GET", "/v1/me/lookups")).json().pending[0].id as string;
    await flow.call(buyer, "POST", `/v1/me/lookups/${lid}/approve`);
    const sum = await flow.call(other.orgToken, "GET", `${url}/summary`);
    expect(sum.statusCode, sum.body).toBe(200);
    const s = await stored(personId);
    expect(sum.json().ratingTier).toBe(s?.tier);
    expect(Object.keys(sum.json()).filter((k) => /score|reason/i.test(k))).toEqual([]);
  });

  it("роль API не читает person_scores и person_score_history", async () => {
    await expect(t.appPool.query(`select * from person_scores`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.appPool.query(`select * from person_score_history`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.appPool.query(`select public.app_rating_recompute(gen_random_uuid(), 'event')`),
    ).rejects.toThrow(/permission denied/);
  });
});
