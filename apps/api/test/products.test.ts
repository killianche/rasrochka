// Товары магазина (этап 2 плана каталога): маршруты /v1/org/products.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { App } from "../src/app";
import {
  bearer,
  type CapturedCodes,
  login,
  ownerWithStore,
  type Session,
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

const phone = { title: "Samsung Galaxy A55 8/256", priceKop: 4_599_000 };

function call(token: string, method: "GET" | "POST" | "PUT", url: string, payload?: object) {
  return app.inject({
    method,
    url,
    headers: bearer(token),
    ...(payload === undefined ? {} : { payload }),
  });
}

async function create(token: string, payload: object = phone) {
  const res = await call(token, "POST", "/v1/org/products", payload);
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string; sku: string; updatedAt: string }>();
}

/** Сотрудник магазина с ролью; токен — уже с магазином. */
async function staff(orgId: string, role: "manager" | "cashier"): Promise<string> {
  const person: Session = await login(app, codes);
  await t.adminPool.query(
    "insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')",
    [orgId, person.userId, role],
  );
  return switchOrg(app, person, orgId);
}

describe("добавить и изменить товар", () => {
  it("создаётся с артикулом «Т-000001», дальше по счётчику; поля по умолчанию", async () => {
    const owner = await ownerWithStore(app, codes);
    const first = await create(owner.orgToken);
    expect(first).toMatchObject({
      title: "Samsung Galaxy A55 8/256",
      priceKop: 4_599_000,
      sku: "Т-000001",
      barcode: null,
      stockStatus: "in_stock",
      status: "active",
      installmentEnabled: true,
      archived: false,
      photos: [],
    });
    expect((await create(owner.orgToken)).sku).toBe("Т-000002");
    const { rows } = await t.adminPool.query(
      "select created_by, source from products where id = $1",
      [first.id],
    );
    expect(rows).toEqual([{ created_by: owner.userId, source: "manual" }]);
  });

  it("занятый артикул (без учёта регистра) — 409 у поля, ничего не создано", async () => {
    const owner = await ownerWithStore(app, codes);
    await create(owner.orgToken, { ...phone, sku: "SM-A556" });
    const dup = await call(owner.orgToken, "POST", "/v1/org/products", {
      ...phone,
      sku: " sm-a556 ",
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error).toMatchObject({
      code: "product.sku_taken",
      details: [{ field: "body.sku" }],
    });
  });

  it("неверные поля — 400: цена меньше 1 ₽, штрихкод не цифры, пустое название", async () => {
    const owner = await ownerWithStore(app, codes);
    for (const bad of [
      { ...phone, priceKop: 50 },
      { ...phone, barcode: "12ab" },
      { ...phone, title: "  " },
      { ...phone, priceKop: 100_000_000_001 },
    ]) {
      const res = await call(owner.orgToken, "POST", "/v1/org/products", bad);
      expect({ bad, status: res.statusCode }).toEqual({ bad, status: 400 });
    }
  });

  it("замена целиком, архив и «Отменить»", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const put = await call(owner.orgToken, "PUT", `/v1/org/products/${id}`, {
      title: "Samsung A55",
      priceKop: 4_299_000,
      sku: "A55",
      barcode: "8806095467801",
      description: "Синий",
      stockStatus: "on_order",
      status: "hidden",
      installmentEnabled: false,
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ sku: "A55", stockStatus: "on_order", status: "hidden" });
    const partial = await call(owner.orgToken, "PUT", `/v1/org/products/${id}`, { title: "X" });
    expect(partial.statusCode).toBe(400);

    const archived = await call(owner.orgToken, "POST", `/v1/org/products/${id}/archive`);
    expect(archived.json().archived).toBe(true);
    const restored = await call(owner.orgToken, "POST", `/v1/org/products/${id}/restore`);
    expect(restored.json().archived).toBe(false);
  });
});

describe("список", () => {
  it("свежие сверху; курсор проходит всё без повторов и пропусков", async () => {
    const owner = await ownerWithStore(app, codes);
    const made: string[] = [];
    for (let i = 0; i < 7; i++)
      made.push((await create(owner.orgToken, { ...phone, title: `Товар ${i}` })).id);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `/v1/org/products?limit=3${cursor ? `&cursor=${cursor}` : ""}`;
      const page = (await call(owner.orgToken, "GET", url)).json();
      seen.push(...page.items.map((p: { id: string }) => p.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual([...made].reverse());
  });

  it("поиск: артикул точно, штрихкод точно, название по части без регистра", async () => {
    const owner = await ownerWithStore(app, codes);
    const a55 = await create(owner.orgToken, {
      ...phone,
      sku: "SM-A556",
      barcode: "8806095467801",
    });
    const fridge = await create(owner.orgToken, {
      title: "Холодильник Atlant ХМ-4021",
      priceKop: 3_499_000,
    });
    const ids = async (q: string) =>
      (await call(owner.orgToken, "GET", `/v1/org/products?q=${encodeURIComponent(q)}`))
        .json()
        .items.map((p: { id: string }) => p.id);
    expect(await ids("sm-a556")).toEqual([a55.id]);
    expect(await ids("8806095467801")).toEqual([a55.id]);
    expect(await ids("galaxy")).toEqual([a55.id]);
    expect(await ids("атлант")).toEqual([]);
    expect(await ids("atlant")).toEqual([fridge.id]);
    expect(await ids("хм-40")).toEqual([fridge.id]);
    // Спецсимволы LIKE ищутся как текст, а не как шаблон.
    expect(await ids("%")).toEqual([]);
  });

  it("фильтры: скрытые, архив, без фото", async () => {
    const owner = await ownerWithStore(app, codes);
    const shown = await create(owner.orgToken);
    const hidden = await create(owner.orgToken, { ...phone, status: "hidden" });
    const gone = await create(owner.orgToken);
    await call(owner.orgToken, "POST", `/v1/org/products/${gone.id}/archive`);
    const ids = async (filter: string) =>
      (await call(owner.orgToken, "GET", `/v1/org/products?filter=${filter}`))
        .json()
        .items.map((p: { id: string }) => p.id)
        .sort();
    expect(await ids("all")).toEqual([shown.id, hidden.id].sort());
    expect(await ids("hidden")).toEqual([hidden.id]);
    expect(await ids("archived")).toEqual([gone.id]);
    expect(await ids("no_photo")).toEqual([shown.id, hidden.id].sort());
  });

  it("неверный курсор — 400, а не 500", async () => {
    const owner = await ownerWithStore(app, codes);
    const res = await call(owner.orgToken, "GET", "/v1/org/products?cursor=bm9wZQ");
    expect(res.statusCode).toBe(400);
  });
});

describe("сразу для многих", () => {
  it("скрыть, цена ±%, ±₽ с границами; чужие товары не трогаются", async () => {
    const owner = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const a = await create(owner.orgToken, { ...phone, priceKop: 4_599_000 });
    const b = await create(owner.orgToken, { ...phone, priceKop: 100_000 });
    const foreign = await create(other.orgToken);
    const bulk = (action: object, ids = [a.id, b.id, foreign.id]) =>
      call(owner.orgToken, "POST", "/v1/org/products/bulk", { ids, action });

    expect((await bulk({ kind: "hide" })).json()).toEqual({ updated: 2, clamped: 0 });
    expect((await bulk({ kind: "price_percent", deltaBp: 1000 })).json()).toEqual({
      updated: 2,
      clamped: 0,
    });
    const price = async (id: string) =>
      (await t.adminPool.query("select price from products where id = $1", [id])).rows[0].price;
    expect(await price(a.id)).toBe("5058900"); // 45 990 + 10 % = 50 589 ₽
    expect(await price(b.id)).toBe("110000");
    await bulk({ kind: "price_add", deltaKop: -500_000 });
    expect(await price(b.id)).toBe("100"); // не дешевле 1 ₽
    expect(await price(foreign.id)).toBe("4599000");
  });

  it("наличие и рассрочка — сразу у многих", async () => {
    const owner = await ownerWithStore(app, codes);
    const a = await create(owner.orgToken);
    const b = await create(owner.orgToken);
    const bulk = (action: object) =>
      call(owner.orgToken, "POST", "/v1/org/products/bulk", { ids: [a.id, b.id], action });
    expect((await bulk({ kind: "stock", stockStatus: "on_order" })).json()).toEqual({
      updated: 2,
      clamped: 0,
    });
    expect((await bulk({ kind: "installment", enabled: false })).json().updated).toBe(2);
    const { rows } = await t.adminPool.query(
      "select stock_status, installment_enabled from products where id = any($1)",
      [[a.id, b.id]],
    );
    expect(rows).toEqual([
      { stock_status: "on_order", installment_enabled: false },
      { stock_status: "on_order", installment_enabled: false },
    ]);
    expect((await bulk({ kind: "stock", stockStatus: "sold" })).statusCode).toBe(400);
  });
});

describe("права и изоляция", () => {
  it("кассир смотрит, но не меняет; продавец меняет", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const cashier = await staff(owner.orgId, "cashier");
    expect((await call(cashier, "GET", "/v1/org/products")).json().items).toHaveLength(1);
    const denied = await call(cashier, "POST", "/v1/org/products", phone);
    expect(denied.statusCode).toBe(403);
    expect(denied.json().error.code).toBe("org.role_forbidden");
    expect((await call(cashier, "POST", `/v1/org/products/${id}/archive`)).statusCode).toBe(403);
    const manager = await staff(owner.orgId, "manager");
    expect((await call(manager, "POST", "/v1/org/products", phone)).statusCode).toBe(201);
  });

  it("чужой товар — 404 и не в списке", async () => {
    const mine = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const foreign = await create(other.orgToken);
    expect((await call(mine.orgToken, "GET", `/v1/org/products/${foreign.id}`)).statusCode).toBe(
      404,
    );
    expect(
      (await call(mine.orgToken, "POST", `/v1/org/products/${foreign.id}/archive`)).statusCode,
    ).toBe(404);
    expect((await call(mine.orgToken, "GET", "/v1/org/products")).json().items).toEqual([]);
  });
});

describe("скорость на 5 000 товаров (D-063)", () => {
  it("первая страница и поиск быстрее бюджета", async () => {
    const owner = await ownerWithStore(app, codes);
    await t.adminPool.query(
      `insert into products (org_id, title, price, sku, barcode)
       select $1, 'Товар ' || n || ' модель SM-' || n, 100000 + n * 100, 'SKU-' || n,
              lpad(n::text, 13, '0')
         from generate_series(1, 5000) n`,
      [owner.orgId],
    );
    await t.adminPool.query("analyze products");
    const timed = async (url: string) => {
      const started = performance.now();
      const res = await call(owner.orgToken, "GET", url);
      expect(res.statusCode).toBe(200);
      return performance.now() - started;
    };
    await timed("/v1/org/products"); // прогрев
    const page = await timed("/v1/org/products?limit=50");
    const bySku = await timed("/v1/org/products?q=sku-4321");
    const byTitle = await timed("/v1/org/products?q=sm-432");
    // Бюджеты D-063: первая страница ≤ 1 с на экране (API — с запасом ≤ 300 мс), поиск ≤ 300 мс.
    expect({ page, bySku, byTitle }).toEqual({
      page: expect.any(Number),
      bySku: expect.any(Number),
      byTitle: expect.any(Number),
    });
    console.log(
      `5000 товаров: страница ${page.toFixed(0)} мс, артикул ${bySku.toFixed(0)} мс, название ${byTitle.toFixed(0)} мс`,
    );
    expect(page).toBeLessThan(300);
    expect(bySku).toBeLessThan(300);
    expect(byTitle).toBeLessThan(300);
  });
});

describe("фото", () => {
  /** 1×1 PNG и «WebP» — достаточно сигнатуры, сервер не перекодирует. */
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  const WEBP = Buffer.from("RIFF\0\0\0\0WEBPVP8 small", "latin1");
  const upload = (token: string, id: string, image = PNG, thumb = WEBP) =>
    call(token, "POST", `/v1/org/products/${id}/photos`, {
      image: image.toString("base64"),
      thumb: thumb.toString("base64"),
    });

  it("загрузка → у товара фото с подписанными ссылками; по ссылке — те же байты", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const res = await upload(owner.orgToken, id);
    expect(res.statusCode).toBe(201);
    const [photo] = res.json().photos;
    expect(photo.url).toMatch(/^\/v1\/files\/[0-9a-f-]{36}\?exp=\d+&sig=/);
    const file = await app.inject({ method: "GET", url: photo.url });
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("image/png");
    expect(file.headers["x-content-type-options"]).toBe("nosniff");
    expect(file.rawPayload.equals(PNG)).toBe(true);
    const thumb = await app.inject({ method: "GET", url: photo.thumbUrl });
    expect(thumb.headers["content-type"]).toBe("image/webp");
    // Подделанная подпись и чужой id с той же подписью — «нет файла».
    // Первый знак подписи меняется на другой: замена на постоянный «Z» не
    // портила подпись, которая сама начиналась с «Z» (1 из 64 — тест мигал).
    const forged = photo.url.replace(
      /sig=(.)/,
      (_: string, c: string) => `sig=${c === "Z" ? "Y" : "Z"}`,
    );
    expect(forged).not.toBe(photo.url);
    expect((await app.inject({ method: "GET", url: forged })).statusCode).toBe(404);
    const otherId = photo.thumbUrl.split("?")[0];
    expect(
      (await app.inject({ method: "GET", url: `${otherId}?${photo.url.split("?")[1]}` }))
        .statusCode,
    ).toBe(404);
  });

  it("не картинка под видом картинки — 400, ничего не сохранено", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const res = await upload(owner.orgToken, id, Buffer.from("<svg onload=alert(1)>"));
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("photo.not_image");
    expect((await call(owner.orgToken, "GET", `/v1/org/products/${id}`)).json().photos).toEqual([]);
  });

  it("не больше 10 фото — 409 с понятным текстом; удаление и порядок", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    for (let i = 0; i < 10; i++) expect((await upload(owner.orgToken, id)).statusCode).toBe(201);
    const extra = await upload(owner.orgToken, id);
    expect(extra.statusCode).toBe(409);
    expect(extra.json().error.code).toBe("photo.limit");

    const photos = (await call(owner.orgToken, "GET", `/v1/org/products/${id}`)).json().photos;
    const reversed = photos.map((p: { fileId: string }) => p.fileId).reverse();
    const ordered = await call(owner.orgToken, "PUT", `/v1/org/products/${id}/photos/order`, {
      fileIds: reversed,
    });
    expect(ordered.json().photos.map((p: { fileId: string }) => p.fileId)).toEqual(reversed);

    const removed = await app.inject({
      method: "DELETE",
      url: `/v1/org/products/${id}/photos/${reversed[0]}`,
      headers: bearer(owner.orgToken),
    });
    expect(removed.json().photos).toHaveLength(9);
    // Удалённый файл по старой ссылке больше не отдаётся.
    expect(
      (await app.inject({ method: "GET", url: photos[photos.length - 1].url })).statusCode,
    ).toBe(404);
  });

  it("кассир фото не добавляет; к чужому товару — 404", async () => {
    const owner = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const { id } = await create(owner.orgToken);
    const foreign = await create(other.orgToken);
    const cashier = await staff(owner.orgId, "cashier");
    expect((await upload(cashier, id)).statusCode).toBe(403);
    expect((await upload(owner.orgToken, foreign.id)).statusCode).toBe(404);
  });
});

describe("ревью 03.11: курсор, гонки, границы", () => {
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  const photo = { image: PNG.toString("base64"), thumb: PNG.toString("base64") };

  it("после массового действия (у всех одно время) страницы не теряют товары", async () => {
    const owner = await ownerWithStore(app, codes);
    const ids: string[] = [];
    for (let i = 0; i < 7; i++)
      ids.push((await create(owner.orgToken, { ...phone, title: `Т ${i}` })).id);
    await call(owner.orgToken, "POST", "/v1/org/products/bulk", { ids, action: { kind: "hide" } });
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `/v1/org/products?limit=3${cursor ? `&cursor=${cursor}` : ""}`;
      const page = (await call(owner.orgToken, "GET", url)).json();
      seen.push(...page.items.map((p: { id: string }) => p.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen.sort()).toEqual([...ids].sort());
  });

  it("подделанный курсор и нулевой символ в поиске — 400, а не 500", async () => {
    const owner = await ownerWithStore(app, codes);
    const forged = (text: string) => Buffer.from(text).toString("base64url");
    for (const cursor of [
      forged(`2026-11-03T10:00:00.000000Z|${"-".repeat(36)}`),
      forged("-271821-04-20T00:00:00.000000Z|0190a000-0000-7000-8000-0000000000e1"),
      forged("2026-11-03T10:00:00.000000Z|0190a000-0000-7000-8000-0000000000e1|x"),
    ]) {
      expect(
        (await call(owner.orgToken, "GET", `/v1/org/products?cursor=${cursor}`)).statusCode,
      ).toBe(400);
    }
    const nul = await call(
      owner.orgToken,
      "GET",
      `/v1/org/products?q=${encodeURIComponent("Сам\u0000")}`,
    );
    expect(nul.statusCode).toBe(400);
  });

  it("пустой артикул при замене — прежний, номер не тратится", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id, sku } = await create(owner.orgToken);
    for (const empty of [null, ""]) {
      const res = await call(owner.orgToken, "PUT", `/v1/org/products/${id}`, {
        ...phone,
        sku: empty,
        barcode: null,
        description: null,
        stockStatus: "in_stock",
        status: "active",
        installmentEnabled: true,
      });
      expect(res.json().sku).toBe(sku);
    }
  });

  it("одновременные загрузки фото — без 500; больше 10 не бывает", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        call(owner.orgToken, "POST", `/v1/org/products/${id}/photos`, photo),
      ),
    );
    const statuses = results.map((r) => r.statusCode);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(2);
    const final = (await call(owner.orgToken, "GET", `/v1/org/products/${id}`)).json().photos;
    expect(final.map((p: { sort: number }) => p.sort)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("цена, упёршаяся в границу, — в ответе видно, у скольких", async () => {
    const owner = await ownerWithStore(app, codes);
    const big = await create(owner.orgToken, { ...phone, priceKop: 99_000_000_000 });
    const small = await create(owner.orgToken, { ...phone, priceKop: 500_000 });
    const res = await call(owner.orgToken, "POST", "/v1/org/products/bulk", {
      ids: [big.id, small.id],
      action: { kind: "price_add", deltaKop: 2_000_000_000 },
    });
    expect(res.json()).toEqual({ updated: 2, clamped: 1 });
    const { rows } = await t.adminPool.query("select price from products where id = $1", [big.id]);
    expect(rows[0].price).toBe("100000000000");
  });

  it("файл отдаётся с запретом исполнения (CSP sandbox)", async () => {
    const owner = await ownerWithStore(app, codes);
    const { id } = await create(owner.orgToken);
    const up = await call(owner.orgToken, "POST", `/v1/org/products/${id}/photos`, photo);
    const file = await app.inject({ method: "GET", url: up.json().photos[0].url });
    expect(file.headers["content-security-policy"]).toBe("default-src 'none'; sandbox");
  });
});
