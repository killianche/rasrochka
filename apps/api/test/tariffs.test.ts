// Условия рассрочки (E1.2, 03 US-03, docs/12 §3.1): тарифы магазина и расчёт.
// Числа — эталон 04 §4.5 (пример 2: 45 990 ₽, взнос 10 000, 6 мес, 18 %).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  startApp,
  switchOrg,
} from "./support/business";
import { createTestDatabase, type TestDatabase } from "./support/database";

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;

beforeAll(async () => {
  t = await createTestDatabase();
  ({ app, codes } = await startApp(t));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

/** «Стандарт»: 3/6/10 мес, 10/18/26 % за весь срок, взнос 20–80 %, кратность 50 ₽. */
const standard = {
  name: "Стандарт",
  terms: [3, 6, 10],
  markup: { mode: "table", table: { "3": 1000, "6": 1800, "10": 2600 } },
  priceMinKop: 100_000,
  priceMaxKop: 100_000_000,
  downMinBp: 2000,
  downMaxBp: 8000,
};

/** Все поля условий — для замены целиком (PUT). */
const full = {
  ...standard,
  description: null,
  markupBase: "financed",
  minMarkupKop: 0,
  allowZeroDown: false,
  paymentRoundKop: 5000,
  equalPayments: false,
  graceDays: 3,
  allocationOrder: "fifo",
  guarantorsRequired: 0,
  isActive: true,
  appliesTo: "all",
};

function post(token: string, url: string, payload: object) {
  return app.inject({ method: "POST", url, headers: bearer(token), payload });
}

async function createStandard(token: string, payload: object = standard) {
  const res = await post(token, "/v1/org/tariffs", payload);
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string }>().id;
}

describe("владелец настраивает условия", () => {
  it("создаёт тариф: умолчания заполнены, тариф в списке и по id", async () => {
    const owner = await ownerWithStore(app, codes);
    const res = await post(owner.orgToken, "/v1/org/tariffs", standard);
    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(created).toMatchObject({
      name: "Стандарт",
      description: null,
      isActive: true,
      sort: 1,
      terms: [3, 6, 10],
      markupBase: "financed",
      minMarkupKop: 0,
      paymentRoundKop: 5000,
      equalPayments: false,
      graceDays: 3,
      allocationOrder: "fifo",
      guarantorsRequired: 0,
    });

    const list = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(owner.orgToken),
    });
    expect(list.json().items.map((x: { id: string }) => x.id)).toEqual([created.id]);
    const one = await app.inject({
      method: "GET",
      url: `/v1/org/tariffs/${created.id}`,
      headers: bearer(owner.orgToken),
    });
    expect(one.json()).toEqual(created);
  });

  it("все формы наценки сохраняются и читаются без потерь", async () => {
    const owner = await ownerWithStore(app, codes);
    const markups = [
      { mode: "per_month", perMonthBp: 600 },
      { mode: "linear", baseBp: 900, perMonthBp: 300 },
      {
        mode: "price_ranges",
        ranges: [
          {
            fromKop: 100_000,
            toKop: 2_000_000,
            amountsKop: { "3": 200_000, "6": 300_000, "10": 400_000 },
          },
          {
            fromKop: 2_000_100,
            toKop: 100_000_000,
            amountsKop: { "3": 300_000, "6": 500_000, "10": 700_000 },
          },
        ],
      },
    ];
    for (const markup of markups) {
      const res = await post(owner.orgToken, "/v1/org/tariffs", { ...standard, markup });
      expect({ markup, status: res.statusCode }).toEqual({ markup, status: 201 });
      expect(res.json().markup).toEqual(markup);
    }
  });

  it("замена целиком: без поля — 400, а не тихий сброс к умолчанию", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await createStandard(owner.orgToken, {
      ...standard,
      description: "Без поручителей",
      markupBase: "price",
      minMarkupKop: 50_000,
      isActive: false,
    });
    const partial = await app.inject({
      method: "PUT",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(owner.orgToken),
      payload: { ...standard, name: "Только название" },
    });
    expect(partial.statusCode).toBe(400);
    const kept = await app.inject({
      method: "GET",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(owner.orgToken),
    });
    expect(kept.json()).toMatchObject({
      name: "Стандарт",
      description: "Без поручителей",
      markupBase: "price",
      minMarkupKop: 50_000,
      isActive: false,
    });
  });

  it("неоднозначные и лишние ключи сроков, слишком большие суммы — отказ", async () => {
    const owner = await ownerWithStore(app, codes);
    const leadingZero = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      markup: { mode: "table", table: { "3": 1000, "03": 5000, "6": 1800, "10": 2600 } },
    });
    expect(leadingZero.statusCode).toBe(400);
    expect(leadingZero.json().error.code).toBe("request.invalid");
    const extra = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      markup: { mode: "table", table: { "3": 1000, "6": 1800, "10": 2600, "12": 3000 } },
    });
    expect(extra.json().error).toMatchObject({
      code: "tariff.invalid",
      details: [expect.objectContaining({ code: "markup_unknown_term" })],
    });
    const huge = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      priceMaxKop: 9_000_000_000_000_000,
    });
    expect(huge.statusCode).toBe(400);
    const gap = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      markup: {
        mode: "price_ranges",
        ranges: [
          {
            fromKop: 100_000,
            toKop: 2_000_000,
            amountsKop: { "3": 200_000, "6": 300_000, "10": 400_000 },
          },
        ],
      },
    });
    expect(gap.json().error.details).toEqual([
      expect.objectContaining({ field: "body.markup", code: "ranges_gap" }),
    ]);
  });

  it("пустое описание — «описания нет»", async () => {
    const owner = await ownerWithStore(app, codes);
    const res = await post(owner.orgToken, "/v1/org/tariffs", { ...standard, description: "  " });
    expect(res.json().description).toBeNull();
  });

  it("изменяет условия целиком и выключает их; порядок сроков — по возрастанию", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await createStandard(owner.orgToken);
    const res = await app.inject({
      method: "PUT",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(owner.orgToken),
      payload: {
        ...full,
        name: "Экспресс",
        terms: [6, 3],
        markup: { mode: "table", table: { "3": 1801, "6": 2400 } },
        isActive: false,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      name: "Экспресс",
      terms: [3, 6],
      markup: { mode: "table", table: { "3": 1801, "6": 2400 } },
      isActive: false,
    });
  });

  it("нельзя сохранить неверные условия — ошибка у поля, с текстом для человека", async () => {
    const owner = await ownerWithStore(app, codes);
    const short = await post(owner.orgToken, "/v1/org/tariffs", { ...standard, terms: [2, 6] });
    expect(short.statusCode).toBe(400);
    expect(short.json().error.code).toBe("request.invalid");

    const missing = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      terms: [3, 6, 10, 12],
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toMatchObject({
      code: "tariff.invalid",
      details: [
        {
          field: "body.markup",
          code: "no_markup_for_term",
          message: "Укажите наценку для срока: 12 мес.",
        },
      ],
    });

    const overlap = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      markup: {
        mode: "price_ranges",
        ranges: [
          { fromKop: 100_000, toKop: 2_000_000, amountsKop: { "3": 1, "6": 1, "10": 1 } },
          { fromKop: 1_500_000, toKop: 3_000_000, amountsKop: { "3": 100, "6": 100, "10": 100 } },
        ],
      },
    });
    expect(
      overlap
        .json()
        .error.details.map((d: { code: string }) => d.code)
        .sort(),
    ).toEqual(["amount_not_whole_rubles", "ranges_overlap"]);

    const bounds = await post(owner.orgToken, "/v1/org/tariffs", {
      ...standard,
      downMinBp: 9000,
      priceMaxKop: 50_000,
    });
    expect(
      bounds
        .json()
        .error.details.map((d: { field: string }) => d.field)
        .sort(),
    ).toEqual(["body.downMinBp", "body.priceMaxKop"]);
  });
});

describe("права и изоляция", () => {
  it("сотрудник считает и смотрит, но не меняет условия", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await createStandard(owner.orgToken);
    const manager = await login(app, codes);
    await t.adminPool.query(
      "insert into org_members (org_id, user_id, role, status) values ($1, $2, 'manager', 'active')",
      [owner.orgId, manager.userId],
    );
    const token = await switchOrg(app, manager, owner.orgId);

    const list = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(token),
    });
    expect(list.json().items).toHaveLength(1);
    const quote = await post(token, `/v1/org/tariffs/${id}/quote`, { priceKop: 4_599_000 });
    expect(quote.statusCode).toBe(200);

    const create = await post(token, "/v1/org/tariffs", standard);
    expect(create.statusCode).toBe(403);
    expect(create.json().error.code).toBe("org.role_forbidden");
    const patch = await app.inject({
      method: "PUT",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(token),
      payload: full,
    });
    expect(patch.statusCode).toBe(403);
  });

  it("чужие условия не видны и не меняются — 404", async () => {
    const mine = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const id = await createStandard(other.orgToken);
    const get = await app.inject({
      method: "GET",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(mine.orgToken),
    });
    expect(get.statusCode).toBe(404);
    const patch = await app.inject({
      method: "PUT",
      url: `/v1/org/tariffs/${id}`,
      headers: bearer(mine.orgToken),
      payload: full,
    });
    expect(patch.statusCode).toBe(404);
    const quote = await post(mine.orgToken, `/v1/org/tariffs/${id}/quote`, { priceKop: 4_599_000 });
    expect(quote.statusCode).toBe(404);
    const list = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(mine.orgToken),
    });
    expect(list.json().items).toEqual([]);
  });

  it("без выбранного магазина и из клиентского приложения — 403", async () => {
    const noOrg = await login(app, codes);
    const res = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(noOrg.accessToken),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("org.required");
    const client = await login(app, codes, "client");
    const fromClient = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(client.accessToken),
    });
    expect(fromClient.statusCode).toBe(403);
  });

  it("условия «сумма вручную» (fixed) в редактор не попадают", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, down_min_bp, down_max_bp)
       values ($1, 'Вручную', 100000, 100000000, '{3,6}', 'fixed', 0, 8000)`,
      [owner.orgId],
    );
    const list = await app.inject({
      method: "GET",
      url: "/v1/org/tariffs",
      headers: bearer(owner.orgToken),
    });
    expect(list.json().items).toEqual([]);
  });

  it("одновременные создания у предела не дают 51-й вариант и одинаковый порядок", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `insert into tariffs (org_id, name, sort, price_min, price_max, terms, markup_mode, markup_per_month_bp, down_min_bp, down_max_bp)
       select $1, 'Т' || n, n, 100000, 100000000, '{3}', 'per_month', 500, 0, 8000 from generate_series(1, 47) n`,
      [owner.orgId],
    );
    const results = await Promise.all(
      Array.from({ length: 6 }, () => post(owner.orgToken, "/v1/org/tariffs", standard)),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 201, 201, 409, 409, 409]);
    const { rows } = await t.adminPool.query(
      "select count(*)::int as n, count(distinct sort)::int as sorts from tariffs where org_id = $1",
      [owner.orgId],
    );
    expect(rows[0]).toEqual({ n: 50, sorts: 50 });
  });

  it("не больше 50 вариантов условий у магазина", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `insert into tariffs (org_id, name, price_min, price_max, terms, markup_mode, markup_per_month_bp, down_min_bp, down_max_bp)
       select $1, 'Т' || n, 100000, 100000000, '{3}', 'per_month', 500, 0, 8000 from generate_series(1, 50) n`,
      [owner.orgId],
    );
    const res = await post(owner.orgToken, "/v1/org/tariffs", standard);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("tariff.too_many");
  });
});

describe("расчёт", () => {
  it("пример 2: 45 990 ₽, взнос 10 000, 6 мес — 7 100 × 5 + 6 968", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await createStandard(owner.orgToken);
    const res = await post(owner.orgToken, `/v1/org/tariffs/${id}/quote`, {
      priceKop: 4_599_000,
      termMonths: 6,
      downKop: 1_000_000,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      options: [
        {
          termMonths: 6,
          ok: true,
          quote: {
            priceKop: 4_599_000,
            downKop: 1_000_000,
            financedKop: 3_599_000,
            markupKop: 647_800,
            totalKop: 5_246_800,
            remainingKop: 4_246_800,
            regularKop: 710_000,
            lastKop: 696_800,
            termMonths: 6,
            minDownKop: 919_800,
            maxDownKop: 3_679_200,
          },
        },
      ],
      warnings: [],
    });
  });

  it("без срока — все сроки при минимальном взносе; что посчитать нельзя — с причиной", async () => {
    const owner = await ownerWithStore(app, codes);
    const id = await createStandard(owner.orgToken);
    const all = await post(owner.orgToken, `/v1/org/tariffs/${id}/quote`, { priceKop: 4_599_000 });
    const options = all.json().options;
    expect(options.map((o: { termMonths: number }) => o.termMonths)).toEqual([3, 6, 10]);
    expect(options.map((o: { quote: { regularKop: number } }) => o.quote.regularKop)).toEqual([
      1_350_000, 725_000, 465_000,
    ]);

    const cheap = await post(owner.orgToken, `/v1/org/tariffs/${id}/quote`, { priceKop: 50_000 });
    expect(cheap.json().options[0]).toMatchObject({ ok: false, code: "price_out_of_tariff" });
    const term = await post(owner.orgToken, `/v1/org/tariffs/${id}/quote`, {
      priceKop: 4_599_000,
      termMonths: 12,
    });
    expect(term.json().options).toEqual([
      expect.objectContaining({ termMonths: 12, ok: false, code: "term_not_in_tariff" }),
    ]);
  });

  it("профиль «ДУМ ЧР 2026» — предупреждение о наценке сверх рекомендаций", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query("update orgs set sharia_profile = 'dum_chr_2026' where id = $1", [
      owner.orgId,
    ]);
    const id = await createStandard(owner.orgToken);
    const res = await post(owner.orgToken, `/v1/org/tariffs/${id}/quote`, {
      priceKop: 4_599_000,
      termMonths: 6,
      downKop: 1_000_000,
    });
    expect(res.json().warnings).toEqual([
      expect.objectContaining({ termMonths: 6, code: "dum_chr_cap" }),
    ]);
  });
});
