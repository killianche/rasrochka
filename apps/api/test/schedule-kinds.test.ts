// Вид графика (D-139, база 0079): раз в 2 недели и свой график от черновика до
// «действует»; цена та же, что помесячно; база сама отказывает, если график не
// сходится (сумма, шаг 14 дней, число строк, 60 дней, предел срока), и не даёт
// поменять вид после подписи; покупатель видит вид графика и неровные суммы.
import { businessToday } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, startApp } from "./support/business";
import { contractFlow, nextFifth } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, {
    env: {
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
      PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
    },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** День ± n по календарю, YYYY-MM-DD. */
const plus = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

type Row = { seq: number; dueDate: string; amountKop: number };
const today = () => businessToday();
// Пример 2 (04 §4.5): 45 990 ₽, взнос 10 000 ₽, 6 мес — к оплате 42 468 ₽.
const R = 4_246_800;

const customRows = () => [
  { dueDate: plus(today(), 20), amountKop: 300_000 },
  { dueDate: plus(today(), 50), amountKop: 300_000 },
  { dueDate: plus(today(), 120), amountKop: 2_646_800 },
  { dueDate: plus(today(), 150), amountKop: 1_000_000 },
];

describe("раз в 2 недели", () => {
  it("12 платежей через 14 дней, цена как помесячно, договор начинается; вид после подписи не меняется", async () => {
    const monthly = await flow.activeContract();
    const first = plus(today(), 14);
    const { id, card } = await flow.activeContract("fifo", {
      scheduleKind: "biweekly",
      firstDueDate: first,
    });
    expect(card.status).toBe("active");
    expect(card.scheduleKind).toBe("biweekly");
    expect(card.totalKop).toBe(monthly.card.totalKop);
    expect(card.markupKop).toBe(monthly.card.markupKop);
    const rows = card.schedule as Row[];
    expect(rows).toHaveLength(12);
    rows.forEach((r, i) => expect(r.dueDate).toBe(plus(first, i * 14)));
    expect(rows.reduce((s, r) => s + r.amountKop, 0)).toBe(R);
    expect(card.paymentDay).toBe(Number(first.slice(8, 10)));

    await expectPgError(
      t.adminPool.query("update contracts set schedule_kind = 'monthly' where id = $1", [id]),
      "RS412",
    );
  });

  it("первая дата дальше 28 дней — отказ базы", async () => {
    const res = await draftOnly({ scheduleKind: "biweekly", firstDueDate: plus(today(), 29) });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("contract.invalid");
  });
});

describe("свой график", () => {
  it("неровные суммы и даты 29–31 — как ввёл продавец; покупатель видит вид и строки", async () => {
    const rows = customRows();
    const { id, card, personId, phone } = await flow.activeContract("fifo", {
      scheduleKind: "custom",
      firstDueDate: rows[0]?.dueDate,
      customSchedule: rows,
    });
    expect(card.status).toBe("active");
    expect(card.scheduleKind).toBe("custom");
    expect((card.schedule as Row[]).map((r) => [r.dueDate, r.amountKop])).toEqual(
      rows.map((r) => [r.dueDate, r.amountKop]),
    );
    const buyer = await flow.buyerLogin(personId, phone);
    const mine = await flow.call(buyer, "GET", `/v1/me/contracts/${id}`);
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().prices.scheduleKind).toBe("custom");
    expect(mine.json().schedule.map((r: Row) => r.amountKop)).toEqual(rows.map((r) => r.amountKop));
  });

  it("сумма мимо на копейку, даты не по порядку, 2 строки, 60 дней — отказ ядра с понятным текстом", async () => {
    const rows = customRows();
    const cases = [
      rows.map((r, i) => (i === 3 ? { ...r, amountKop: r.amountKop + 1 } : r)),
      [rows[0], rows[2], rows[1], rows[3]],
      rows
        .map((r) => ({
          ...r,
          dueDate: r.dueDate > plus(today(), 60) ? plus(today(), 59) : r.dueDate,
        }))
        .slice(0, 3),
    ];
    for (const custom of cases) {
      const res = await draftOnly({
        scheduleKind: "custom",
        firstDueDate: custom[0]?.dueDate,
        customSchedule: custom,
      });
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().error.code).toBe("contract.schedule_invalid");
    }
    const two = await draftOnly({
      scheduleKind: "custom",
      firstDueDate: rows[0]?.dueDate,
      customSchedule: rows.slice(0, 2),
    });
    expect(two.statusCode).toBe(400);
    const noRows = await draftOnly({ scheduleKind: "custom" });
    expect(noRows.statusCode).toBe(400);
    const rowsMonthly = await draftOnly({ customSchedule: rows });
    expect(rowsMonthly.statusCode).toBe(400);
  });

  it("база сама: сумма ≠ к оплате, шаг не 14 дней, последний платёж ближе 60 дней — не начать", async () => {
    const rows = customRows();
    const { owner, id } = await draftAwaiting({
      scheduleKind: "custom",
      firstDueDate: rows[0]?.dueDate,
      customSchedule: rows,
    });
    // Подменить строки в обход функций — нельзя (замок «на подписи»).
    await expectPgError(
      t.adminPool.query(
        "update installments set amount = amount + 1 where contract_id = $1 and seq = 4",
        [id],
      ),
      "RS412",
    );
    // Сверка при начале: последний платёж своего графика ближе 60 дней (черновик пролежал).
    await t.adminPool.query("alter table installments disable trigger user");
    await t.adminPool.query(
      "update installments set due_date = $2 where contract_id = $1 and seq = 4",
      [id, plus(today(), 59)],
    );
    await t.adminPool.query(
      "update installments set due_date = $2 where contract_id = $1 and seq = 3",
      [id, plus(today(), 58)],
    );
    await t.adminPool.query("alter table installments enable trigger user");
    await expectPgError(t.adminPool.query("select public.app_contract_check($1)", [id]), "RSC17");
    expect(owner.orgId).toBeTruthy();

    const bi = await draftAwaiting({ scheduleKind: "biweekly", firstDueDate: plus(today(), 14) });
    await t.adminPool.query("alter table installments disable trigger user");
    await t.adminPool.query(
      "update installments set due_date = due_date + 1 where contract_id = $1 and seq = 12",
      [bi.id],
    );
    await t.adminPool.query("alter table installments enable trigger user");
    await expectPgError(
      t.adminPool.query("select public.app_contract_check($1)", [bi.id]),
      "RS422",
    );
  });

  it("предел срока: последний платёж позже срока условий + 1 месяц — отказ", async () => {
    const rows = customRows();
    rows[3] = { dueDate: plus(today(), 250), amountKop: 1_000_000 };
    const res = await draftOnly({
      scheduleKind: "custom",
      firstDueDate: rows[0]?.dueDate,
      customSchedule: rows,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("contract.schedule_invalid");
  });
});

describe("помесячно — как было", () => {
  it("без вида графика — monthly, число 1–28", async () => {
    const res = await draftOnly({});
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ scheduleKind: "monthly", firstDueDate: nextFifth() });
  });
});

// ---------------------------------------------------------------- помощники

let shopCache: { orgToken: string; orgId: string; tariffId: string; personId: string } | null =
  null;

/** Один магазин и клиент на все черновики-отказы (без подписи). */
async function shop() {
  if (shopCache) return shopCache;
  const a = await flow.awaitingContract();
  const { rows } = await t.adminPool.query<{ tariff_id: string }>(
    "select tariff_id from contracts where id = $1",
    [a.id],
  );
  shopCache = {
    orgToken: a.owner.orgToken,
    orgId: a.owner.orgId,
    tariffId: rows[0]?.tariff_id as string,
    personId: a.personId,
  };
  return shopCache;
}

async function draftOnly(extra: object) {
  const s = await shop();
  return flow.call(s.orgToken, "POST", "/v1/org/contracts", {
    personId: s.personId,
    tariffId: s.tariffId,
    items: [{ name: "Samsung Galaxy A55 8/256", qty: 1, unitPriceKop: 4_599_000 }],
    termMonths: 6,
    downKop: 1_000_000,
    firstDueDate: nextFifth(),
    clauses: [],
    ...extra,
  });
}

/** Черновик → видел товар → «на подписи». */
async function draftAwaiting(extra: object) {
  const s = await shop();
  const res = await draftOnly(extra);
  expect(res.statusCode, res.body).toBe(201);
  const id = res.json().id as string;
  expect(
    (await flow.call(s.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`)).statusCode,
  ).toBe(200);
  const signed = await flow.call(s.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
  expect(signed.statusCode, signed.body).toBe(200);
  return { owner: { orgId: s.orgId }, id };
}
