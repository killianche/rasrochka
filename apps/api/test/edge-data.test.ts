// Пустые и необычные данные (цикл 6, разбор 2026-11-05-store-first-day, угол 2в):
// одна единица без взноса, наибольший срок, остаток с копейками, длинные
// названия товара и магазина, ФИО с «Ӏ», 200 договоров у магазина. Только
// одноразовая база теста — демо не трогаем.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONTRACTS, findForbiddenWords } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import { type CapturedCodes, ownerWithStore, randomPhone, startApp } from "./support/business";
import { contractFlow, key, nextFifth, TARIFF } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;
let passport = 700_000;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, { env: KEYS }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** Магазин с условиями `tariff` и клиентом; договор — до взноса включительно. */
async function signed(
  storeName: string,
  tariff: object,
  client: { lastName: string; firstName: string; middleName?: string },
  draft: { name: string; unitPriceKop: number; termMonths: number; downKop: number },
) {
  const owner = await ownerWithStore(app, codes, storeName);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  const tr = await flow.call(owner.orgToken, "POST", "/v1/org/tariffs", { ...TARIFF, ...tariff });
  expect(tr.statusCode, tr.body).toBe(201);
  const phone = randomPhone().replace("+7928", "+7938");
  const cl = await flow.call(owner.orgToken, "POST", "/v1/org/clients", {
    ...client,
    birthDate: "1990-05-12",
    phone,
    passport: { series: "0000", number: String(passport++) },
  });
  expect(cl.statusCode, cl.body).toBe(201);
  const d = await flow.call(owner.orgToken, "POST", "/v1/org/contracts", {
    personId: cl.json().client.id,
    tariffId: tr.json().id,
    items: [{ name: draft.name, qty: 1, unitPriceKop: draft.unitPriceKop }],
    termMonths: draft.termMonths,
    downKop: draft.downKop,
    firstDueDate: nextFifth(),
    clauses: [],
  });
  expect(d.statusCode, d.body).toBe(201);
  const id = d.json().id as string;
  await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/goods-inspected`);
  const sign = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/sign/start`);
  expect(sign.statusCode, sign.body).toBe(200);
  const start = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/start`);
  const verify = await flow.call(owner.orgToken, "POST", `/v1/org/contracts/${id}/confirm/verify`, {
    otpId: start.json().otpId,
    code: codes.codeFor(phone),
  });
  expect(verify.statusCode, verify.body).toBe(200);
  const act = await flow.call(
    owner.orgToken,
    "POST",
    `/v1/org/contracts/${id}/activate`,
    draft.downKop > 0 ? { downPaymentMethod: "cash" } : {},
    key(),
  );
  expect(act.statusCode, act.body).toBe(200);
  return { owner, id, card: act.json() };
}

/** Текст первой страницы PDF договора. */
async function pdfText(token: string, contractId: string, docId: string): Promise<string> {
  const link = await flow.call(token, "GET", `/v1/org/contracts/${contractId}/documents/${docId}`);
  const file = await app.inject({ method: "GET", url: link.json().url });
  const dir = mkdtempSync(join(tmpdir(), "edge-pdf-"));
  writeFileSync(join(dir, "c.pdf"), file.rawPayload);
  return execFileSync("pdftotext", ["-layout", join(dir, "c.pdf"), "-"]).toString("utf8");
}

const sum = (rows: { amountKop: number }[]) => rows.reduce((s, r) => s + r.amountKop, 0);

describe("необычные договоры", () => {
  it("одна единица без взноса, остаток с копейками, кратность 1 ₽: график = остаток до копейки", async () => {
    const { owner, id, card } = await signed(
      "Чайная лавка",
      {
        allowZeroDown: true,
        downMinBp: 0,
        paymentRoundKop: 100,
        markup: { mode: "table", table: { "3": 777, "6": 1800, "12": 3000 } },
      },
      { lastName: "ГӀалаев", firstName: "Ӏса", middleName: "Мусаевич" },
      { name: "Чайник", unitPriceKop: 1_000_001, termMonths: 3, downKop: 0 },
    );
    expect(card.downPaymentKop ?? card.totals?.downKop ?? 0).toBe(0);
    expect(sum(card.schedule)).toBe(card.remainingKop);
    expect(card.remainingKop % 100).not.toBe(0); // копейки в остатке
    const text = await pdfText(owner.orgToken, id, card.documents[0].id);
    expect(text).toContain("ГӀалаев Ӏса Мусаевич");
    expect(text).not.toContain("%");
    expect(findForbiddenWords(text)).toEqual([]);
  });

  it("наибольший срок (60 мес.), название товара и магазина на пределе длины", async () => {
    const store = "М".repeat(120);
    const goods = `Кондиционер ${"Я".repeat(CONTRACTS.itemNameMax - 12)}`;
    expect([...goods].length).toBe(CONTRACTS.itemNameMax);
    const { owner, id, card } = await signed(
      store,
      { terms: [3, 60], markup: { mode: "per_month", perMonthBp: 100 } },
      { lastName: "Евлоева", firstName: "Зарема" },
      { name: goods, unitPriceKop: 99_999_99, termMonths: 60, downKop: 2_000_000 },
    );
    expect(card.schedule).toHaveLength(60);
    expect(sum(card.schedule)).toBe(card.remainingKop);
    // Все 60 дат — то же число, 5 лет вперёд.
    const days = new Set(card.schedule.map((r: { dueDate: string }) => r.dueDate.slice(8)));
    expect(days.size).toBe(1);
    const text = await pdfText(owner.orgToken, id, card.documents[0].id);
    // Длинное слово PDF переносит по строкам — буквы на месте все.
    expect(text).toContain("Кондиционер");
    expect((text.match(/Я/g) ?? []).length).toBeGreaterThanOrEqual(CONTRACTS.itemNameMax - 12);
    expect((text.match(/М/g) ?? []).length).toBeGreaterThanOrEqual(120);
    expect(text).not.toContain("%");
  });
});

describe("200 договоров у магазина", () => {
  it("список договоров и «Сегодня» отвечают быстро", async () => {
    const { owner, id } = await flow.activeContract();
    // 199 копий действующего договора с графиком — мимо функций, только в тесте.
    const c = await t.adminPool.connect();
    try {
      await c.query("set session_replication_role = replica");
      await c.query(
        `with src as (select * from contracts where id = $1),
              ins as (
                insert into contracts
                select (jsonb_populate_record(null::contracts,
                         to_jsonb(src) || jsonb_build_object('id', gen_random_uuid(),
                           'number', 'Т-' || lpad(g::text, 6, '0')))).*
                  from src, generate_series(2, 200) g
                returning id)
         insert into installments (contract_id, seq, due_date, amount, paid_amount, waived_amount, status, is_active)
         select ins.id, i.seq, i.due_date - (random() * 40)::int, i.amount, i.paid_amount, i.waived_amount, i.status, i.is_active
           from ins cross join installments i where i.contract_id = $1`,
        [id],
      );
    } finally {
      await c.query("set session_replication_role = origin");
      c.release();
    }
    await t.adminPool.query("select public.app_overdue_nightly()");
    const timed = async (url: string) => {
      const started = performance.now();
      const res = await flow.call(owner.orgToken, "GET", url);
      const ms = Math.round(performance.now() - started);
      expect(res.statusCode, res.body).toBe(200);
      return { ms, body: res.json() };
    };
    const list = await timed("/v1/org/contracts");
    const overdue = await timed("/v1/org/contracts?overdue=1");
    const today = await timed("/v1/org/today");
    console.log(
      `200 договоров: список ${list.ms} мс, с просрочкой ${overdue.ms} мс, «Сегодня» ${today.ms} мс`,
    );
    expect(list.body.total ?? list.body.items.length).toBeGreaterThanOrEqual(200);
    expect(today.body.overdue.length + today.body.dueToday.length).toBeGreaterThan(0);
    for (const ms of [list.ms, overdue.ms, today.ms]) expect(ms).toBeLessThan(1500);
  });
});
