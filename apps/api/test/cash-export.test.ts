// Выгрузка для бухгалтера и справка «Долга нет» (цикл 11, этап 3, Д-8).
// Выгрузка: итоги за месяц = «Касса» каждого дня; строки платежей и сторно
// сходятся с итогами; без паспорта и чужого магазина; право cash.export и журнал.
// Справка: по незакрытому договору — отказ; одна на договор; проверка по коду
// без имени и сумм; покупатель — только своя; чужой магазин — 404.
import { randomBytes } from "node:crypto";
import { addDays, businessToday, PAYOFF_CERTIFICATE } from "@rasrochka/rules";
import { t as T } from "@rasrochka/texts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { App } from "../src/app";
import { type CapturedCodes, startApp } from "./support/business";
import { contractFlow, key } from "./support/contract-flow";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let codes: CapturedCodes;
let app: App;
let flow: ReturnType<typeof contractFlow>;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t, {
    env: {
      CABINET_URL: "https://kabinet.example.test",
      DATA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      PASSPORT_HMAC_KEY: Buffer.alloc(32, 5).toString("base64"),
    },
  }));
  flow = contractFlow(app, codes, t);
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

const month = () => businessToday().slice(0, 7);

/** Книга из ответа API: лист → строки как массивы значений. */
function book(contentBase64: string) {
  const wb = XLSX.read(Buffer.from(contentBase64, "base64"), { type: "buffer" });
  const rows = (name: string) =>
    XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name] as XLSX.WorkSheet, { header: 1 });
  return { wb, rows };
}

/** Рубли в ячейке → копейки (значение — Number точной строки rubDecimal). */
const kop = (v: unknown) => Math.round(Number(v) * 100);

describe("выгрузка для бухгалтера", () => {
  it("итоги по дням = «Касса» каждого дня; строки платежей и сторно сходятся с итогами", async () => {
    const { owner, id } = await flow.activeContract();
    const p = (
      await flow.call(
        owner.orgToken,
        "POST",
        `/v1/org/contracts/${id}/payments`,
        { amountKop: 300_000, method: "card_transfer" },
        key(),
      )
    ).json().payment;
    await flow.call(
      owner.orgToken,
      "POST",
      `/v1/org/contracts/${id}/payments`,
      {
        amountKop: 200_000,
        method: "cash",
      },
      key(),
    );
    const rev = await flow.call(owner.orgToken, "POST", `/v1/org/payments/${p.id}/reverse`, {
      reason: "wrong_contract",
    });
    expect(rev.statusCode, rev.body).toBe(200);

    const res = await flow.call(owner.orgToken, "GET", `/v1/org/cash/export?month=${month()}`);
    expect(res.statusCode, res.body).toBe(200);
    const file = res.json();
    expect(file.fileName).toMatch(new RegExp(`${month()}\\.xlsx$`));
    const { wb, rows } = book(file.contentBase64);
    expect(wb.SheetNames).toEqual(["Итоги по дням", "Платежи", "Сторно", "Списания", "Договоры"]);

    const days = rows("Итоги по дням").slice(1, -1);
    const first = `${month()}-01`;
    const expectedDays: string[] = [];
    for (let d = first; d <= businessToday(); d = addDays(d, 1)) expectedDays.push(d);
    expect(days).toHaveLength(expectedDays.length);
    let accepted = 0;
    let reversed = 0;
    for (const [i, d] of expectedDays.entries()) {
      const cash = (await flow.call(owner.orgToken, "GET", `/v1/org/cash?date=${d}`)).json();
      const row = days[i] as unknown[];
      expect(kop(row[1]), d).toBe(cash.totalKop);
      expect(row[2], d).toBe(cash.count);
      expect(kop(row[3]), d).toBe(cash.reversedKop);
      expect(row[4], d).toBe(cash.reversedCount);
      expect(kop(row[5]), d).toBe(cash.netKop);
      accepted += cash.totalKop;
      reversed += cash.reversedKop;
    }
    // Взнос + два платежа приняты; один сторнирован — сторно сегодня.
    expect(accepted).toBe(1_000_000 + 300_000 + 200_000);
    expect(reversed).toBe(300_000);
    const total = rows("Итоги по дням").at(-1) as unknown[];
    expect(total[0]).toBe("Итого");
    expect(kop(total[1])).toBe(accepted);
    expect(kop(total[5])).toBe(accepted - reversed);

    const pays = rows("Платежи").slice(1, -1) as unknown[][];
    expect(pays).toHaveLength(3);
    expect(pays.reduce((s, r) => s + kop(r[4]), 0)).toBe(accepted);
    expect(pays.map((r) => r[8]).sort()).toEqual(["принят", "принят", "сторнирован"]);
    const revs = rows("Сторно").slice(1, -1) as unknown[][];
    expect(revs).toHaveLength(1);
    expect(kop(revs[0]?.[4])).toBe(reversed);
    expect(revs[0]?.[5]).toBe(T.payments.reverse.reasons.wrong_contract);

    const deals = rows("Договоры").slice(1) as unknown[][];
    expect(deals).toHaveLength(1);
    expect(deals[0]?.[2]).toBe("Аушев Мурад");

    const { rows: audit } = await t.adminPool.query(
      "select meta from audit_log where action = 'cash.export' and actor_org_id = $1",
      [owner.orgId],
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].meta).toEqual({ from: first, to: businessToday() });
  });

  it("без паспорта и без чужого магазина; кассиру и продавцу — нельзя; месяц из будущего — отказ", async () => {
    const mine = await flow.activeContract();
    const other = await flow.activeContract();
    const res = await flow.call(mine.owner.orgToken, "GET", `/v1/org/cash/export?month=${month()}`);
    expect(res.statusCode, res.body).toBe(200);
    const { wb } = book(res.json().contentBase64);
    const all = wb.SheetNames.map((n) =>
      XLSX.utils.sheet_to_csv(wb.Sheets[n] as XLSX.WorkSheet),
    ).join("\n");
    // Договоры — только свои: столько строк, сколько у магазина действующих.
    const { rows: own } = await t.adminPool.query<{ n: number }>(
      "select count(*)::int as n from contracts where org_id = $1 and activated_at is not null",
      [mine.owner.orgId],
    );
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Договоры"] as XLSX.WorkSheet)).toHaveLength(
      own[0]?.n ?? -1,
    );
    // Чужие деньги не попали: принято за месяц — только взнос этого договора.
    const days = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets["Итоги по дням"] as XLSX.WorkSheet, {
      header: 1,
    });
    expect(kop((days.at(-1) as unknown[])[1])).toBe(1_000_000);
    expect(other.owner.orgId).not.toBe(mine.owner.orgId);
    // Паспорта нет: ни слова, ни последних цифр.
    const { rows } = await t.adminPool.query<{ tail: string }>(
      "select passport_tail as tail from persons where id = $1",
      [mine.personId],
    );
    expect(all).not.toMatch(/паспорт/i);
    const cells = all.split(/[\n,]/).map((c) => c.replace(/"/g, "").trim());
    expect(cells).not.toContain(String(rows[0]?.tail));

    for (const role of ["cashier", "manager"] as const) {
      const m = await flow.member(mine.owner.orgId, role);
      const denied = await flow.call(m.orgToken, "GET", `/v1/org/cash/export?month=${month()}`);
      expect(denied.statusCode, role).toBe(403);
    }
    const viewer = await flow.member(mine.owner.orgId, "viewer");
    expect(
      (await flow.call(viewer.orgToken, "GET", `/v1/org/cash/export?month=${month()}`)).statusCode,
    ).toBe(200);
    const next = addDays(`${month()}-28`, 7).slice(0, 7);
    const future = await flow.call(mine.owner.orgToken, "GET", `/v1/org/cash/export?month=${next}`);
    expect(future.statusCode, future.body).toBe(422);
  });
});

describe("справка «Долга нет»", () => {
  async function closed() {
    const c = await flow.activeContract();
    const card = (await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`)).json();
    const res = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/early-payoff`,
      {
        kind: "early_payoff",
        discountKop: 0,
        method: "cash",
        expectedRemainingKop: card.remainingKop,
      },
      key(),
    );
    expect(res.statusCode, res.body).toBe(200);
    return c;
  }

  it("по действующему договору — отказ, справки нет", async () => {
    const c = await flow.activeContract();
    const res = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/payoff-certificate`,
    );
    expect(res.statusCode, res.body).toBe(422);
    expect(res.json().error.code).toBe("contract.payoff_not_closed");
    const { rows } = await t.adminPool.query(
      "select 1 from contract_documents where contract_id = $1 and kind = 'payoff_certificate'",
      [c.id],
    );
    expect(rows).toHaveLength(0);
  });

  it("по закрытому — одна справка с кодом; повтор — та же; PDF открывается; проверка по коду без имени", async () => {
    const c = await closed();
    const url = `/v1/org/contracts/${c.id}/payoff-certificate`;
    const first = await flow.call(c.owner.orgToken, "POST", url);
    expect(first.statusCode, first.body).toBe(200);
    const cert = first.json();
    expect(cert.verifyCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
    expect(cert.number).toMatch(/-С$/);
    const again = (await flow.call(c.owner.orgToken, "POST", url)).json();
    expect(again.documentId).toBe(cert.documentId);
    expect(again.verifyCode).toBe(cert.verifyCode);

    const pdf = await app.inject({ method: "GET", url: cert.url });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");

    // Код вводят руками: строчные буквы и без дефисов — тоже находится.
    const typed = cert.verifyCode.replace(/-/g, "").toLowerCase();
    const check = await app.inject({ method: "GET", url: `/v1/payoff-certificates/${typed}` });
    expect(check.statusCode, check.body).toBe(200);
    const body = check.json();
    expect(Object.keys(body).sort()).toEqual(["closedOn", "issuedOn", "number", "store"]);
    expect(check.body).not.toContain("Аушев");
    const wrong = await app.inject({
      method: "GET",
      url: "/v1/payoff-certificates/0000-0000-0000-0000",
    });
    expect(wrong.statusCode).toBe(404);

    const { rows } = await t.adminPool.query(
      "select action from audit_log where entity_id = $1 and action like 'contract.payoff%'",
      [c.id],
    );
    // Повторная ссылка — тоже в журнал: в справке ФИО и суммы.
    expect(rows.map((r) => r.action)).toEqual([
      "contract.payoff_certificate",
      "contract.payoff_certificate_link",
    ]);
    // Карточка договора с выданной справкой открывается, справка — в документах.
    const card = await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`);
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json().documents.map((d: { kind: string }) => d.kind)).toContain(
      "payoff_certificate",
    );
  });

  it("сторно после справки — проверка «недействительна»; закрыли снова — новая справка с другим кодом", async () => {
    const c = await closed();
    const url = `/v1/org/contracts/${c.id}/payoff-certificate`;
    const first = (await flow.call(c.owner.orgToken, "POST", url)).json();
    const pays = (
      await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}/payments`)
    ).json().items as { id: string; kind: string; status: string }[];
    const last = pays.find((p) => p.kind === "regular" && p.status === "confirmed");
    const rev = await flow.call(c.owner.orgToken, "POST", `/v1/org/payments/${last?.id}/reverse`, {
      reason: "wrong_contract",
    });
    expect(rev.statusCode, rev.body).toBe(200);
    const check = await app.inject({
      method: "GET",
      url: `/v1/payoff-certificates/${first.verifyCode}`,
    });
    expect(check.statusCode, check.body).toBe(410);
    expect(check.json().error.code).toBe("contract.payoff_revoked");
    expect((await flow.call(c.owner.orgToken, "POST", url)).statusCode).toBe(422);

    const card = (await flow.call(c.owner.orgToken, "GET", `/v1/org/contracts/${c.id}`)).json();
    const again = await flow.call(
      c.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/early-payoff`,
      {
        kind: "early_payoff",
        discountKop: 0,
        method: "cash",
        expectedRemainingKop: card.remainingKop,
      },
      key(),
    );
    expect(again.statusCode, again.body).toBe(200);
    const second = (await flow.call(c.owner.orgToken, "POST", url)).json();
    expect(second.documentId).not.toBe(first.documentId);
    expect(second.verifyCode).not.toBe(first.verifyCode);
    expect(
      (await app.inject({ method: "GET", url: `/v1/payoff-certificates/${second.verifyCode}` }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: "GET", url: `/v1/payoff-certificates/${first.verifyCode}` }))
        .statusCode,
    ).toBe(410);
  });

  it("покупатель — своя справка (та же, что у магазина); чужой магазин и чужой покупатель — 404", async () => {
    const c = await closed();
    const buyer = await flow.buyerLogin(c.personId, c.phone);
    const mine = await flow.call(buyer, "POST", `/v1/me/contracts/${c.id}/payoff-certificate`);
    expect(mine.statusCode, mine.body).toBe(200);
    const shop = (
      await flow.call(c.owner.orgToken, "POST", `/v1/org/contracts/${c.id}/payoff-certificate`)
    ).json();
    expect(shop.documentId).toBe(mine.json().documentId);

    const stranger = await flow.activeContract();
    const foreignShop = await flow.call(
      stranger.owner.orgToken,
      "POST",
      `/v1/org/contracts/${c.id}/payoff-certificate`,
    );
    expect(foreignShop.statusCode).toBe(404);
    const otherBuyer = await flow.buyerLogin(stranger.personId, stranger.phone);
    const foreignBuyer = await flow.call(
      otherBuyer,
      "POST",
      `/v1/me/contracts/${c.id}/payoff-certificate`,
    );
    expect(foreignBuyer.statusCode).toBe(404);
    const { rows } = await t.adminPool.query(
      "select action from audit_log where entity_id = $1 and action like 'contract.payoff%' order by id",
      [c.id],
    );
    expect(rows.map((r) => r.action)).toEqual([
      "contract.payoff_certificate_client",
      "contract.payoff_certificate_link",
    ]);
  });
});

describe("проверка справки по коду: лимит частоты (цикл 12)", () => {
  it("с одного адреса — не больше checkPerMinute в минуту, дальше 429 и Retry-After; другой адрес — можно", async () => {
    const check = (ip: string) =>
      app.inject({
        method: "GET",
        url: "/v1/payoff-certificates/0000-0000-0000-0000",
        remoteAddress: ip,
      });
    for (let i = 0; i < PAYOFF_CERTIFICATE.checkPerMinute; i++) {
      expect((await check("203.0.113.7")).statusCode).toBe(404);
    }
    const blocked = await check("203.0.113.7");
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers["retry-after"]).toBe("60");
    expect(blocked.json().error.code).toBe("request.rate_limited");
    expect((await check("203.0.113.8")).statusCode).toBe(404);
  });
});
