// Договоры (E1.4, D-075): от черновика до «действует» звонком (код у
// провайдера в тестах) и бумагой; цена и график — ядро до копейки; повтор
// взноса с тем же ключом не создаёт второй платёж; подписанный договор не
// меняется; чужой магазин не видит; права ролей по матрице; номера без дыр при
// гонке; золото и валюта, клиент с просрочкой, паспорт; PDF без запрещённых слов.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { quoteTariff, schedule, tariffFromKop } from "@rasrochka/core";
import { findForbiddenWords } from "@rasrochka/rules";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  type MemoryStorage,
  ownerWithStore,
  randomPhone,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { expectPgError } from "./support/pg-error";

const KEYS = {
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
  PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
};

let t: TestDatabase;
let codes: CapturedCodes;
let storage: MemoryStorage;
let app: App;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes, storage } = await startApp(t, { env: KEYS }));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const mobile = () => randomPhone().replace("+7928", "+7938");
let passportSeq = 200_000;

type Method = "GET" | "POST" | "PUT" | "DELETE";
const call = (token: string, method: Method, url: string, payload?: object, headers = {}) =>
  app.inject({
    method,
    url,
    headers: { ...bearer(token), ...headers },
    ...(payload ? { payload } : {}),
  });

const TARIFF = {
  name: "Стандарт",
  description: null,
  isActive: true,
  priceMinKop: 100_000,
  priceMaxKop: 100_000_000,
  terms: [3, 6, 12],
  markup: { mode: "table" as const, table: { "3": 1000, "6": 1800, "12": 3000 } },
  markupBase: "financed" as const,
  minMarkupKop: 0,
  downMinBp: 2000,
  downMaxBp: 8000,
  allowZeroDown: false,
  paymentRoundKop: 5000 as const,
  equalPayments: false,
  graceDays: 3,
  allocationOrder: "fifo",
  guarantorsRequired: 0,
  appliesTo: "all" as const,
};

/** Работающий магазин, условия рассрочки и клиент с паспортом. */
async function shop() {
  const owner = await ownerWithStore(app, codes);
  await t.adminPool.query(
    `update orgs set status = 'active', showcase_trusted = true where id = $1`,
    [owner.orgId],
  );
  const tariff = await call(owner.orgToken, "POST", "/v1/org/tariffs", TARIFF);
  expect(tariff.statusCode, tariff.body).toBe(201);
  const client = await newClient(owner.orgToken);
  return { owner, tariffId: tariff.json().id as string, client };
}

async function newClient(token: string, withPassport = true) {
  const passport = { series: "0000", number: String(passportSeq++) };
  const res = await call(token, "POST", "/v1/org/clients", {
    lastName: "Барахоев",
    firstName: "Тимур",
    middleName: "Ахмедович",
    birthDate: "1990-05-12",
    phone: mobile(),
    ...(withPassport ? { passport } : {}),
  });
  expect(res.statusCode, res.body).toBe(201);
  return { ...(res.json().client as { id: string; phone: string }), passport };
}

async function member(orgId: string, role: "manager" | "cashier" | "viewer") {
  const s = await login(app, codes);
  await t.adminPool.query(
    `insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')`,
    [orgId, s.userId, role],
  );
  return switchOrg(app, s, orgId);
}

/** Первый платёж — 5-е число следующего месяца. */
function nextFifth(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 5));
  return d.toISOString().slice(0, 10);
}

const draftBody = (personId: string, tariffId: string, extra: object = {}) => ({
  personId,
  tariffId,
  items: [
    {
      name: "Samsung Galaxy A55 8/256",
      serial: "356789012345678",
      qty: 1,
      unitPriceKop: 4_599_000,
    },
  ],
  termMonths: 6,
  downKop: 1_000_000,
  firstDueDate: nextFifth(),
  clauses: [],
  ...extra,
});

async function draft(token: string, personId: string, tariffId: string, extra: object = {}) {
  const res = await call(token, "POST", "/v1/org/contracts", draftBody(personId, tariffId, extra));
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

/** Черновик → «видел товар» → условия зафиксированы (PDF). */
async function frozen(token: string, personId: string, tariffId: string) {
  const c = await draft(token, personId, tariffId);
  expect((await call(token, "POST", `/v1/org/contracts/${c.id}/goods-inspected`)).statusCode).toBe(
    200,
  );
  const started = await call(token, "POST", `/v1/org/contracts/${c.id}/sign/start`);
  expect(started.statusCode, started.body).toBe(200);
  return started.json();
}

async function confirmByCode(token: string, id: string, phone: string) {
  const start = await call(token, "POST", `/v1/org/contracts/${id}/confirm/start`);
  expect(start.statusCode, start.body).toBe(200);
  const { otpId } = start.json();
  const res = await call(token, "POST", `/v1/org/contracts/${id}/confirm/verify`, {
    otpId,
    code: codes.codeFor(phone),
  });
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
}

// Крошечный PNG 1×1 — «фото подписи».
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("оформление от черновика до «действует»", () => {
  it("звонок (код у тестового провайдера): цена и график — ядро до копейки, взнос — один платёж при повторе", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await draft(owner.orgToken, client.id, tariffId);
    expect(c.status).toBe("draft");
    expect(c.number).toBe("А-000001");

    // Тот же расчёт, что в калькуляторе.
    const q = quoteTariff(tariffFromKop(TARIFF), {
      price: 4_599_000n,
      termMonths: 6,
      down: 1_000_000n,
    });
    const rows = schedule(q, nextFifth());
    expect(c).toMatchObject({
      priceKop: 4_599_000,
      downKop: 1_000_000,
      markupKop: Number(q.markup),
      totalKop: Number(q.total),
      remainingKop: Number(q.remaining),
      termMonths: 6,
    });
    expect(
      c.schedule.map((r: { dueDate: string; amountKop: number }) => [r.dueDate, r.amountKop]),
    ).toEqual(rows.map((r) => [r.due, Number(r.amount)]));

    // Шафиитский профиль: без «клиент видел товар» условия не зафиксировать.
    const early = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/start`);
    expect(early.statusCode).toBe(428);
    expect(early.json().error.code).toBe("contract.goods_not_inspected");

    expect(
      (await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/goods-inspected`)).statusCode,
    ).toBe(200);
    const started = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/start`);
    expect(started.statusCode, started.body).toBe(200);
    expect(started.json().documents.map((d: { kind: string }) => d.kind)).toEqual(["contract_pdf"]);

    // После фиксации условия не меняются — ни через API, ни напрямую в базе.
    const edit = await call(
      owner.orgToken,
      "PUT",
      `/v1/org/contracts/${c.id}`,
      draftBody(client.id, tariffId, { termMonths: 12 }),
    );
    expect(edit.statusCode).toBe(412);
    await expectPgError(
      t.adminPool.query(
        "update installments set amount = amount + 100 where contract_id = $1 and seq = 1",
        [c.id],
      ),
      "RS412",
    );
    await expectPgError(
      t.adminPool.query(
        "update contracts set markup_amount = markup_amount - 100, total_price = total_price - 100, installments_total = installments_total - 100, remaining_total = remaining_total - 100 where id = $1",
        [c.id],
      ),
      "RS412",
    );
    await expectPgError(
      t.adminPool.query("update contracts set tariff_snapshot = '{}' where id = $1", [c.id]),
      "RS412",
    );
    await expectPgError(
      t.adminPool.query(
        "update contract_items set unit_price = unit_price - 1, amount = amount - 1 where contract_id = $1",
        [c.id],
      ),
      "RS412",
    );

    // Без подтверждения клиента договор не начать.
    const tooEarly = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": randomUUID() },
    );
    expect(tooEarly.statusCode).toBe(428);

    // Неверный код — отказ; верный — подпись под хешем PDF.
    const start = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/start`);
    expect(start.statusCode, start.body).toBe(200);
    expect(start.json()).toMatchObject({
      method: "code",
      clientPhoneMasked: `+7 ••• ••• ••-${client.phone.slice(-2)}`,
    });
    const wrong = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/verify`, {
      otpId: start.json().otpId,
      code: "000000" === codes.codeFor(client.phone) ? "111111" : "000000",
    });
    expect(wrong.statusCode).toBe(400);
    const ok = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/verify`, {
      otpId: start.json().otpId,
      code: codes.codeFor(client.phone),
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({
      confirmedByClient: true,
      confirmationMethod: "otp",
      status: "awaiting_signature",
    });
    // Код одноразовый.
    const again = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/verify`, {
      otpId: start.json().otpId,
      code: codes.codeFor(client.phone),
    });
    expect(again.statusCode).toBe(400);

    const { rows: sig } = await t.adminPool.query<{ sha: string; doc: string }>(
      `select s.document_sha256 as sha, d.sha256 as doc from contract_signatures s
         join contract_documents d on d.contract_id = s.contract_id and d.kind = 'contract_pdf'
        where s.contract_id = $1`,
      [c.id],
    );
    expect(sig).toHaveLength(1);
    expect(sig[0]?.sha).toBe(sig[0]?.doc);

    // Взнос: повтор с тем же ключом — тот же ответ, платёж один.
    const key = randomUUID();
    const first = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": key },
    );
    expect(first.statusCode, first.body).toBe(200);
    const repeat = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": key },
    );
    expect(repeat.statusCode, repeat.body).toBe(200);
    expect(repeat.json().status).toBe("active");
    expect(repeat.json().payments).toEqual([
      expect.objectContaining({
        amountKop: 1_000_000,
        kind: "down_payment",
        status: "confirmed",
        method: "cash",
      }),
    ]);
    const { rows: pays } = await t.adminPool.query(
      "select id from payments where contract_id = $1",
      [c.id],
    );
    expect(pays).toHaveLength(1);
    // Другой ключ — тоже не второй взнос: договор уже действует.
    const other = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": randomUUID() },
    );
    expect(other.statusCode).toBe(412);

    // Журнал — по порядку, цепочка хешей не рвётся.
    expect(repeat.json().events.map((e: { type: string }) => e.type)).toEqual([
      "contract.draft",
      "contract.goods_inspected",
      "contract.sign_started",
      "contract.confirm_started",
      "contract.client_confirmed",
      "contract.activated",
    ]);
  });

  it("подпись на бумаге: фото сохранено, в рейтинг не идёт, без взноса — сразу «действует»", async () => {
    const { owner, tariffId, client } = await shop();
    await t.adminPool.query(`update tariffs set allow_zero_down = true where id = $1`, [tariffId]);
    const c = await draft(owner.orgToken, client.id, tariffId, { downKop: 0 });
    await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/goods-inspected`);
    expect(
      (await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/start`)).statusCode,
    ).toBe(200);
    const notImage = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/paper`, {
      image: Buffer.from("<html>").toString("base64"),
    });
    expect(notImage.statusCode).toBe(400);
    const paper = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/paper`, {
      image: PNG.toString("base64"),
    });
    expect(paper.statusCode, paper.body).toBe(200);
    expect(paper.json()).toMatchObject({ confirmationMethod: "paper", confirmedByClient: false });
    const active = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      {},
      { "idempotency-key": randomUUID() },
    );
    expect(active.statusCode, active.body).toBe(200);
    expect(active.json()).toMatchObject({ status: "active", payments: [] });
    expect(
      active
        .json()
        .documents.map((d: { kind: string }) => d.kind)
        .sort(),
    ).toEqual(["contract_pdf", "signed_scan"]);
  });

  it("PDF: ссылка на 5 минут, без кэша, выдача — в журнал; в тексте нет запрещённых слов и знака процента", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    const doc = c.documents[0];
    const link = await call(owner.orgToken, "GET", `/v1/org/contracts/${c.id}/documents/${doc.id}`);
    expect(link.statusCode, link.body).toBe(200);
    expect(link.json().expiresInSec).toBe(300);
    const file = await app.inject({ method: "GET", url: link.json().url });
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("application/pdf");
    expect(file.headers["cache-control"]).toContain("no-store");
    expect(file.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
    // Подпись чужого документа не подходит.
    const forged = link.json().url.replace(doc.id, randomUUID());
    expect((await app.inject({ method: "GET", url: forged })).statusCode).toBe(404);
    const card = await call(owner.orgToken, "GET", `/v1/org/contracts/${c.id}`);
    expect(card.json().events.map((e: { type: string }) => e.type)).toContain("document.issued");

    // Текст PDF: суммы, паспорт, никаких «кредит», «процент», «пеня», «%».
    const dir = mkdtempSync(join(tmpdir(), "contract-pdf-"));
    const pdfPath = join(dir, "contract.pdf");
    writeFileSync(pdfPath, file.rawPayload);
    const text = execFileSync("pdftotext", ["-layout", pdfPath, "-"]).toString("utf8");
    expect(findForbiddenWords(text)).toEqual([]);
    expect(text).not.toContain("%");
    expect(text).toContain("А-000001");
    expect(text).toContain("45 990 ₽");
    expect(text).toContain("Барахоев Тимур Ахмедович");
    expect(text).toContain("356789012345678");
    expect(text).toMatch(/переходит в собственность покупателя в момент подписания/);
    expect(text).not.toMatch(/собственност[а-я]* продавца до|скидк|страхов|забер/i);
    // Первая страница — PNG: смотрим глазами. В docs/shots/phase-1/e1-4 — только
    // по UPDATE_SHOTS=1: в договоре случайный телефон, и каждый прогон тестов
    // менял снимок в рабочей копии (разбор цикла 6).
    const out =
      process.env.UPDATE_SHOTS === "1"
        ? resolve(__dirname, "../../../docs/shots/phase-1/e1-4")
        : mkdtempSync(join(tmpdir(), "contract-pdf-png-"));
    mkdirSync(out, { recursive: true });
    execFileSync("pdftoppm", [
      "-png",
      "-r",
      "80",
      "-f",
      "1",
      "-l",
      "2",
      pdfPath,
      join(out, "contract-pdf-page"),
    ]);
    expect(readFileSync(join(out, "contract-pdf-page-1.png")).subarray(1, 4).toString()).toBe(
      "PNG",
    );
    expect(storage.files.size).toBeGreaterThan(0);
  });
});

describe("правила договора в базе", () => {
  it("золото, валюта и сертификаты — нельзя; «золотой» цвет телефона — можно", async () => {
    const { owner, tariffId, client } = await shop();
    for (const name of [
      "Золото 585, кольцо",
      "Слиток серебра 100 г",
      "Подарочный сертификат",
      "Валюта: доллары США",
    ]) {
      const res = await call(
        owner.orgToken,
        "POST",
        "/v1/org/contracts",
        draftBody(client.id, tariffId, {
          items: [{ name, qty: 1, unitPriceKop: 4_599_000 }],
        }),
      );
      expect(res.statusCode, name).toBe(422);
      expect(res.json().error.code).toBe("contract.forbidden_goods");
    }
    await draft(owner.orgToken, client.id, tariffId, {
      items: [{ name: "iPhone 15 Pro, золотой", qty: 1, unitPriceKop: 4_599_000 }],
    });
  });

  it("без паспорта покупателя договор не оформить", async () => {
    const { owner, tariffId } = await shop();
    const noPassport = await newClient(owner.orgToken, false);
    const res = await call(
      owner.orgToken,
      "POST",
      "/v1/org/contracts",
      draftBody(noPassport.id, tariffId),
    );
    expect(res.statusCode).toBe(428);
    expect(res.json().error.code).toBe("contract.passport_required");
  });

  it("покупатель с просрочкой в этом магазине: продавцу — отказ, владельцу — только с причиной (HAL-61)", async () => {
    const { owner, tariffId, client } = await shop();
    // Старый договор из тетради (импорт): платёж 40 дней назад не оплачен. Договор
    // и его график — одной транзакцией (0015). Только тестовые данные.
    await t.adminPool.query(
      `begin;
       insert into contracts (id, org_id, number, person_id, created_by, tariff_snapshot, cash_price, down_payment,
         financed_amount, markup_amount, total_price, installments_total, term_months, payment_day,
         first_due_date, remaining_total, status, source, activated_at)
       values ('${randomUUID()}', '${owner.orgId}', 'И-1', '${client.id}', '${owner.userId}', '{}', 2000000, 0, 2000000,
         0, 2000000, 2000000, 1, 5, current_date - 40, 2000000, 'active', 'import', now() - interval '41 days');
       insert into installments (contract_id, seq, due_date, amount)
       select c.id, 1, current_date - 40, 2000000 from contracts c where c.number = 'И-1' and c.person_id = '${client.id}';
       commit;`,
    );
    const manager = await member(owner.orgId, "manager");
    const byManager = await call(
      manager,
      "POST",
      "/v1/org/contracts",
      draftBody(client.id, tariffId, { overrideReason: "другой товар" }),
    );
    expect(byManager.statusCode).toBe(409);
    expect(byManager.json().error.code).toBe("contract.client_overdue");
    const noReason = await call(
      owner.orgToken,
      "POST",
      "/v1/org/contracts",
      draftBody(client.id, tariffId),
    );
    expect(noReason.statusCode).toBe(409);
    const withReason = await call(
      owner.orgToken,
      "POST",
      "/v1/org/contracts",
      draftBody(client.id, tariffId, {
        overrideReason: "просрочка — ошибка, покупатель заплатил наличными",
      }),
    );
    expect(withReason.statusCode, withReason.body).toBe(201);
    expect(withReason.json().events.map((e: { type: string }) => e.type)).toContain(
      "contract.overdue_override",
    );
  });

  it("номера договоров при одновременном создании — разные и подряд, без дыр", async () => {
    const { owner, tariffId, client } = await shop();
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        call(owner.orgToken, "POST", "/v1/org/contracts", draftBody(client.id, tariffId)),
      ),
    );
    for (const r of results) expect(r.statusCode, r.body).toBe(201);
    const numbers = results.map((r) => r.json().number as string).sort();
    expect(numbers).toEqual(
      Array.from({ length: 8 }, (_, i) => `А-${String(i + 1).padStart(6, "0")}`),
    );
  });

  it("неудачный черновик не съедает номер", async () => {
    const { owner, tariffId, client } = await shop();
    const bad = await call(
      owner.orgToken,
      "POST",
      "/v1/org/contracts",
      draftBody(client.id, tariffId, {
        items: [{ name: "Золото 585", qty: 1, unitPriceKop: 4_599_000 }],
      }),
    );
    expect(bad.statusCode).toBe(422);
    expect((await draft(owner.orgToken, client.id, tariffId)).number).toBe("А-000001");
  });
});

describe("права и изоляция", () => {
  it("чужой магазин не видит договор ни в списке, ни по id, и не меняет его", async () => {
    const a = await shop();
    const b = await shop();
    const c = await draft(a.owner.orgToken, a.client.id, a.tariffId);
    expect((await call(b.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`)).statusCode).toBe(404);
    expect((await call(b.owner.orgToken, "GET", "/v1/org/contracts")).json().items).toEqual([]);
    expect(
      (
        await call(
          b.owner.orgToken,
          "PUT",
          `/v1/org/contracts/${c.id}`,
          draftBody(a.client.id, a.tariffId),
        )
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await call(b.owner.orgToken, "POST", `/v1/org/contracts/${c.id}/cancel`, {
          reason: "чужой",
        })
      ).statusCode,
    ).toBe(404);
  });

  it("поиск договора по серии и номеру паспорта покупателя — только целиком и только в своём магазине", async () => {
    const a = await shop();
    const b = await shop();
    const c = await draft(a.owner.orgToken, a.client.id, a.tariffId);
    const q = encodeURIComponent(`${a.client.passport.series} ${a.client.passport.number}`);
    const found = await call(a.owner.orgToken, "GET", `/v1/org/contracts?q=${q}`);
    expect(found.json().items.map((i: { id: string }) => i.id)).toEqual([c.id]);
    expect((await call(b.owner.orgToken, "GET", `/v1/org/contracts?q=${q}`)).json().items).toEqual(
      [],
    );
  });

  it("кассир и наблюдатель видят, но не оформляют; кассир не подтверждает; продавец отменяет только свой", async () => {
    const { owner, tariffId, client } = await shop();
    const cashier = await member(owner.orgId, "cashier");
    const viewer = await member(owner.orgId, "viewer");
    const manager = await member(owner.orgId, "manager");
    const c = await draft(owner.orgToken, client.id, tariffId);
    for (const token of [cashier, viewer]) {
      expect((await call(token, "GET", `/v1/org/contracts/${c.id}`)).statusCode).toBe(200);
      const res = await call(token, "POST", "/v1/org/contracts", draftBody(client.id, tariffId));
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe("org.role_forbidden");
    }
    expect(
      (await call(cashier, "POST", `/v1/org/contracts/${c.id}/confirm/start`)).statusCode,
    ).toBe(403);
    // Продавец: чужой (владельца) черновик не отменяет, свой — отменяет.
    const notOwn = await call(manager, "POST", `/v1/org/contracts/${c.id}/cancel`, {
      reason: "передумал",
    });
    expect(notOwn.statusCode).toBe(403);
    const own = await draft(manager, client.id, tariffId);
    const cancelled = await call(manager, "POST", `/v1/org/contracts/${own.id}/cancel`, {
      reason: "покупатель передумал",
    });
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(cancelled.json().status).toBe("cancelled");
  });

  it("отмена действующего в первые сутки сторнирует взнос; ключ повтора чужого договора не подходит", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    await confirmByCode(owner.orgToken, c.id, client.phone);
    const key = randomUUID();
    expect(
      (
        await call(
          owner.orgToken,
          "POST",
          `/v1/org/contracts/${c.id}/activate`,
          { downPaymentMethod: "card_transfer" },
          { "idempotency-key": key },
        )
      ).statusCode,
    ).toBe(200);

    const second = await frozen(owner.orgToken, client.id, tariffId);
    await confirmByCode(owner.orgToken, second.id, client.phone);
    const reused = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${second.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": key },
    );
    expect(reused.statusCode).toBe(409);

    const cancel = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/cancel`, {
      reason: "вернул товар в тот же день",
    });
    expect(cancel.statusCode, cancel.body).toBe(200);
    expect(cancel.json().status).toBe("cancelled");
    expect(cancel.json().payments[0]).toMatchObject({ kind: "down_payment", status: "reversed" });
  });

  it("приостановленный магазин договоры видит, но не оформляет и не начинает", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    await confirmByCode(owner.orgToken, c.id, client.phone);
    await t.adminPool.query(`update orgs set status = 'suspended' where id = $1`, [owner.orgId]);
    expect((await call(owner.orgToken, "GET", `/v1/org/contracts/${c.id}`)).statusCode).toBe(200);
    expect(
      (await call(owner.orgToken, "POST", "/v1/org/contracts", draftBody(client.id, tariffId)))
        .statusCode,
    ).toBe(403);
    const act = await call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/activate`,
      { downPaymentMethod: "cash" },
      { "idempotency-key": randomUUID() },
    );
    expect(act.statusCode).toBe(403);
  });
});

// Находки независимого ревью E1.4а (разбор 2026-11-04, раздел «Ревью»): каждая
// закрыта, тест держит исправление.
describe("ревью E1.4а: регрессии", () => {
  it("п. 1: фиксация условий берёт договор под замок — правка черновика ждёт и получает 412", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await draft(owner.orgToken, client.id, tariffId);
    await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/goods-inspected`);
    const a = await t.appPool.connect();
    try {
      await a.query("begin");
      await a.query(
        `select set_config('app.user_id', $1, true), set_config('app.org_id', $2, true),
                set_config('app.surface', 'business', true)`,
        [owner.userId, owner.orgId],
      );
      const { rows } = await a.query(
        "select public.org_contract_pdf_data($1::uuid, '127.0.0.1') as data",
        [c.id],
      );
      const edit = call(
        owner.orgToken,
        "PUT",
        `/v1/org/contracts/${c.id}`,
        draftBody(client.id, tariffId, { termMonths: 12 }),
      );
      const early = await Promise.race([
        edit.then(() => "done"),
        new Promise((r) => setTimeout(() => r("waiting"), 700)),
      ]);
      expect(early).toBe("waiting");
      await a.query(
        `select public.contract_sign_start($1::uuid, $2::timestamptz, $3::uuid, 'contracts/x.pdf', 100, $4, '127.0.0.1')`,
        [c.id, rows[0].data.updatedAt, randomUUID(), "a".repeat(64)],
      );
      await a.query("commit");
      expect((await edit).statusCode).toBe(412);
      const { rows: after } = await t.adminPool.query(
        "select term_months from contracts where id = $1",
        [c.id],
      );
      expect(after[0].term_months).toBe(6);
    } finally {
      await a.query("rollback").catch(() => undefined);
      a.release();
    }
  });

  it("п. 2: товар каталога из категории «золото» и украшения по названию — отказ", async () => {
    const { owner, tariffId, client } = await shop();
    const product = randomUUID();
    await t.adminPool.query(
      `insert into products (id, org_id, title, price, status, category_id)
       select $1, $2, 'Серьги 585', 4599000, 'active', id from categories where slug = 'jewelry-gold'`,
      [product, owner.orgId],
    );
    const byCategory = await call(
      owner.orgToken,
      "POST",
      "/v1/org/contracts",
      draftBody(client.id, tariffId, {
        items: [{ productId: product, name: "Подарок жене", qty: 1, unitPriceKop: 4_599_000 }],
      }),
    );
    expect(byCategory.statusCode).toBe(422);
    for (const name of ["Золотые серьги 585", "Монета Au 999", "Евро 100", "Кольцо золотое"]) {
      const res = await call(
        owner.orgToken,
        "POST",
        "/v1/org/contracts",
        draftBody(client.id, tariffId, {
          items: [{ name, qty: 1, unitPriceKop: 4_599_000 }],
        }),
      );
      expect(res.statusCode, name).toBe(422);
    }
  });

  it("п. 3: PDF с паспортом открывают только те, кому можно видеть паспорт; выдача — в аудит", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    const doc = c.documents[0].id;
    for (const role of ["viewer", "cashier"] as const) {
      const token = await member(owner.orgId, role);
      expect(
        (await call(token, "GET", `/v1/org/contracts/${c.id}/documents/${doc}`)).statusCode,
        role,
      ).toBe(403);
    }
    const manager = await member(owner.orgId, "manager");
    expect(
      (await call(manager, "GET", `/v1/org/contracts/${c.id}/documents/${doc}`)).statusCode,
    ).toBe(200);
    const { rows } = await t.adminPool.query(
      "select count(*)::int as n from audit_log where action = 'contract.document_issued' and entity_id = $1",
      [c.id],
    );
    expect(rows[0].n).toBe(1);
  });

  it("п. 4: файл подписанного PDF не переписать и не спрятать — ни роли API, ни владельцу схемы", async () => {
    const { owner, tariffId, client } = await shop();
    await frozen(owner.orgToken, client.id, tariffId);
    const { rows } = await t.adminPool.query(
      "select id from files where bucket = 'contracts' and org_id = $1",
      [owner.orgId],
    );
    const file = rows[0].id as string;
    const a = await t.appPool.connect();
    try {
      await a.query("begin");
      await a.query(
        `select set_config('app.user_id', $1, true), set_config('app.org_id', $2, true),
                set_config('app.surface', 'business', true)`,
        [owner.userId, owner.orgId],
      );
      await expectPgError(
        a.query("update files set key = 'contracts/other.pdf' where id = $1", [file]),
        "RS412",
      );
    } finally {
      await a.query("rollback").catch(() => undefined);
      a.release();
    }
    await expectPgError(
      t.adminPool.query("update files set deleted_at = now() where id = $1", [file]),
      "RS412",
    );
    await expectPgError(
      t.adminPool.query("update files set sha256 = repeat('b', 64) where id = $1", [file]),
      "RS412",
    );
  });

  it("п. 5: замена товара при той же цене снимает «покупатель видел товар»", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await draft(owner.orgToken, client.id, tariffId);
    await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/goods-inspected`);
    const same = await call(
      owner.orgToken,
      "PUT",
      `/v1/org/contracts/${c.id}`,
      draftBody(client.id, tariffId),
    );
    expect(same.json().goodsInspectedAt).not.toBeNull();
    const other = await call(
      owner.orgToken,
      "PUT",
      `/v1/org/contracts/${c.id}`,
      draftBody(client.id, tariffId, {
        items: [{ name: "iPhone 13 б/у", qty: 1, unitPriceKop: 4_599_000 }],
      }),
    );
    expect(other.statusCode, other.body).toBe(200);
    expect(other.json().goodsInspectedAt).toBeNull();
  });

  it("п. 6: первый платёж уже наступил — условия не зафиксировать", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await draft(owner.orgToken, client.id, tariffId);
    await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/goods-inspected`);
    // Черновик пролежал: даты сдвигаем в прошлое (черновик базе можно менять).
    await t.adminPool.query(
      `begin;
       update contracts set first_due_date = first_due_date - interval '60 days' where id = '${c.id}';
       update installments set due_date = due_date - interval '60 days' where contract_id = '${c.id}';
       commit;`,
    );
    const res = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/start`);
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe("contract.first_due_past");
  });

  it("п. 7: параллельные неверные коды упираются в лимит попыток; верный потом не проходит", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    const start = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/start`);
    const { otpId } = start.json();
    const right = codes.codeFor(client.phone);
    const wrong = right === "000000" ? "111111" : "000000";
    await Promise.all(
      Array.from({ length: 20 }, () =>
        call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/verify`, {
          otpId,
          code: wrong,
        }),
      ),
    );
    const { rows } = await t.adminPool.query(
      "select attempts, consumed_at from otp_codes where id = $1",
      [otpId],
    );
    expect(rows[0].attempts).toBe(5);
    expect(rows[0].consumed_at).not.toBeNull();
    const late = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/confirm/verify`, {
      otpId,
      code: right,
    });
    expect(late.statusCode).toBe(400);
  });

  it("п. 8: после подтверждения покупателем бумажной подписи уже нет", async () => {
    const { owner, tariffId, client } = await shop();
    const c = await frozen(owner.orgToken, client.id, tariffId);
    await confirmByCode(owner.orgToken, c.id, client.phone);
    const paper = await call(owner.orgToken, "POST", `/v1/org/contracts/${c.id}/sign/paper`, {
      image: PNG.toString("base64"),
    });
    expect(paper.statusCode).toBe(412);
  });

  it("п. 10: «ДУМ ЧР 2026» — в PDF строка «наценка = X% от цены товара», других «%» нет", async () => {
    const { owner, tariffId, client } = await shop();
    await t.adminPool.query(`update orgs set sharia_profile = 'dum_chr_2026' where id = $1`, [
      owner.orgId,
    ]);
    const c = await frozen(owner.orgToken, client.id, tariffId);
    expect(c.markupShareBp).toBeGreaterThan(0);
    const link = await call(
      owner.orgToken,
      "GET",
      `/v1/org/contracts/${c.id}/documents/${c.documents[0].id}`,
    );
    const file = await app.inject({ method: "GET", url: link.json().url });
    const dir = mkdtempSync(join(tmpdir(), "contract-dum-"));
    writeFileSync(join(dir, "c.pdf"), file.rawPayload);
    const text = execFileSync("pdftotext", [join(dir, "c.pdf"), "-"]).toString("utf8");
    expect(findForbiddenWords(text)).toEqual([]);
    const percents = text.split("\n").filter((l) => l.includes("%"));
    expect(percents).toHaveLength(1);
    expect(percents[0]).toMatch(/^Наценка = [\d,]+% от цены товара\.$/);
  });
});
