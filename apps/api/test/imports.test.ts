// Загрузка товаров из Excel и выгрузка (этап 3 плана каталога): маршруты
// /v1/org/imports, шаблон, выгрузка, фото по ссылкам — на живом PostgreSQL 17.
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { App } from "../src/app";
import { PhotoFetchError, type PhotoFetcher } from "../src/catalog-import/photo-fetch";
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

/** Фото «из интернета» без сети: по адресу — картинка, ошибка или не фото. */
class FakeFetcher implements PhotoFetcher {
  readonly asked: string[] = [];
  constructor(private readonly png: Buffer) {}
  async fetch(url: string): Promise<Buffer> {
    this.asked.push(url);
    if (url.includes("404")) throw new PhotoFetchError("Фото по ссылке не найдено (404)");
    if (url.includes("html")) return Buffer.from("<html>не фото</html>");
    return this.png;
  }
}

let t: TestDatabase;
let app: App;
let codes: CapturedCodes;
let fetcher: FakeFetcher;

beforeAll(async () => {
  t = await createTestDatabase();
  const png = await sharp({
    create: { width: 2400, height: 1800, channels: 3, background: "#1e5aa0" },
  })
    .png()
    .toBuffer();
  fetcher = new FakeFetcher(png);
  ({ app, codes } = await startApp(t, { photoFetcher: fetcher }));
});

afterAll(async () => {
  await app.close();
  await t.drop();
});

function call(token: string, method: "GET" | "POST" | "PUT", url: string, payload?: object) {
  return app.inject({
    method,
    url,
    headers: bearer(token),
    ...(payload === undefined ? {} : { payload }),
  });
}

function xlsx(rows: unknown[][]): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Товары");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

interface Preview {
  id: string;
  status: string;
  needsMapping: boolean;
  headerRow: number;
  columns: Array<{ index: number; header: string; field: string | null; samples: string[] }>;
  stats: Record<string, number>;
  issues: Array<{ code: string; level: string; text: string; rows: number[]; count: number }>;
  result: { created: number; updated: number; skipped: number } | null;
  photos: { total: number; done: number; failed: number };
  undoUntil: string | null;
  undoneAt: string | null;
}

async function upload(token: string, bytes: Buffer, fileName = "товары.xlsx") {
  const res = await call(token, "POST", "/v1/org/imports", {
    fileName,
    contentBase64: bytes.toString("base64"),
  });
  return res;
}

async function uploadOk(token: string, bytes: Buffer, fileName?: string): Promise<Preview> {
  const res = await upload(token, bytes, fileName);
  expect(res.statusCode, res.body).toBe(201);
  return res.json<Preview>();
}

async function apply(token: string, id: string, options: object = {}): Promise<Preview> {
  const res = await call(token, "POST", `/v1/org/imports/${id}/apply`, options);
  expect(res.statusCode, res.body).toBe(200);
  return res.json<Preview>();
}

const products = async (orgId: string) =>
  (
    await t.adminPool.query(
      `select title, price, sku, barcode, stock_status, installment_enabled, archived_at is not null as archived, source
         from products where org_id = $1 order by sku`,
      [orgId],
    )
  ).rows;

async function staff(orgId: string, role: "manager" | "cashier"): Promise<string> {
  const person: Session = await login(app, codes);
  await t.adminPool.query(
    "insert into org_members (org_id, user_id, role, status) values ($1, $2, $3, 'active')",
    [orgId, person.userId, role],
  );
  return switchOrg(app, person, orgId);
}

describe("загрузить, проверить, записать", () => {
  it("наш шаблон: проверка без записи, затем запись; подсказки шаблона пропущены", async () => {
    const owner = await ownerWithStore(app, codes);
    const template = await call(owner.orgToken, "GET", "/v1/org/products/template");
    expect(template.statusCode).toBe(200);
    const book = XLSX.read(Buffer.from(template.json().contentBase64, "base64"));
    const sheet = book.Sheets[book.SheetNames[0] as string] as XLSX.WorkSheet;
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
    expect(rows[0]).toEqual([
      "Название",
      "Цена",
      "Артикул",
      "Наличие",
      "Рассрочка",
      "Штрихкод",
      "Описание",
      "Фото",
    ]);
    XLSX.utils.sheet_add_aoa(
      sheet,
      [
        [
          "Samsung Galaxy A55 8/256",
          45_990,
          "SM-A556",
          "в наличии",
          "да",
          "4601234567890",
          "6,6 дюйма",
          "",
        ],
        ["Холодильник Атлант", "52 400", "", "под заказ", "", "", "", ""],
        ["Золотое кольцо", "15 000", "RING-1", "нет", "нет", "", "", ""],
      ],
      { origin: "A3" },
    );
    const filled = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const preview = await uploadOk(owner.orgToken, filled);
    expect(preview).toMatchObject({ status: "ready", needsMapping: false, headerRow: 1 });
    expect(preview.stats).toMatchObject({ total: 3, create: 3, update: 0, errors: 0 });
    expect(await products(owner.orgId)).toEqual([]);

    const done = await apply(owner.orgToken, preview.id);
    expect(done.status).toBe("done");
    expect(done.result).toEqual({ created: 3, updated: 0, skipped: 0 });
    expect(done.undoUntil).not.toBeNull();
    expect(await products(owner.orgId)).toEqual([
      {
        title: "Золотое кольцо",
        price: "1500000",
        sku: "RING-1",
        barcode: null,
        stock_status: "out",
        installment_enabled: false,
        archived: false,
        source: "import",
      },
      {
        title: "Samsung Galaxy A55 8/256",
        price: "4599000",
        sku: "SM-A556",
        barcode: "4601234567890",
        stock_status: "in_stock",
        installment_enabled: true,
        archived: false,
        source: "import",
      },
      {
        title: "Холодильник Атлант",
        price: "5240000",
        sku: "Т-000001",
        barcode: null,
        stock_status: "on_order",
        installment_enabled: true,
        archived: false,
        source: "import",
      },
    ]);
  });

  it("свой CSV в Windows-1251 с «;» и «45 990,00 руб.»; ошибки — у строк, хорошие грузятся", async () => {
    const owner = await ownerWithStore(app, codes);
    const text =
      "Прайс-лист ООО Ромашка\r\n\r\nНаименование;Цена розница;Цена закупки;Код\r\n" +
      'Чайник Bosch;"2 990,00 руб.";2000;B-1\r\n' +
      "Утюг Philips;abc;1500;P-1\r\n" +
      ";1990;1000;X-1\r\n" +
      "Пылесос;7 990;5000;B-1\r\n";
    const bytes = Buffer.from(
      [...text].map((ch) => {
        const code = ch.codePointAt(0) as number;
        if (code < 0x80) return code;
        if (code === 0x401) return 0xa8;
        if (code === 0x451) return 0xb8;
        return code - 0x410 + 0xc0;
      }),
    );
    const preview = await uploadOk(owner.orgToken, bytes, "прайс.csv");
    expect(preview.headerRow).toBe(3);
    expect(preview.columns.map((c) => c.field)).toEqual(["title", "price", null, "sku"]);
    expect(preview.stats).toMatchObject({ total: 4, create: 0, errors: 4 });
    // B-1 дважды — обе строки; «abc» — цена; пустое название у нового товара.
    const codesFound = preview.issues.map((i) => i.code).sort();
    expect(codesFound).toEqual(["price_invalid", "sku_repeat", "title_missing"]);
    const repeat = preview.issues.find((i) => i.code === "sku_repeat");
    expect(repeat?.rows).toEqual([4, 7]);

    const errors = await call(owner.orgToken, "GET", `/v1/org/imports/${preview.id}/errors`);
    expect(errors.statusCode).toBe(200);
    const book = XLSX.read(Buffer.from(errors.json().contentBase64, "base64"));
    const rows = XLSX.utils.sheet_to_json<string[]>(book.Sheets.Товары as XLSX.WorkSheet, {
      header: 1,
    });
    expect(rows[0]).toEqual([
      "Что исправить",
      "Наименование",
      "Цена розница",
      "Цена закупки",
      "Код",
    ]);
    expect(rows).toHaveLength(5);
    expect(rows[2]?.[0]).toMatch(/Не получилось прочитать цену «abc»/);
  });

  it("обновление по артикулу: только изменившееся; цена больше чем вдвое — только с подтверждением", async () => {
    const owner = await ownerWithStore(app, codes);
    const first = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул", "Наличие"],
        ["Samsung A55", 45_990, "SM-1", "в наличии"],
        ["iPhone 15", 89_990, "AP-15", "в наличии"],
        ["Xiaomi 14", 59_990, "XI-14", "в наличии"],
      ]),
    );
    await apply(owner.orgToken, first.id);
    const second = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Артикул", "Цена", "Наличие"],
        ["sm-1", 44_990, "в наличии"],
        ["AP-15", 8_999_000, "нет"],
        ["XI-14", 59_990, "в наличии"],
      ]),
    );
    expect(second.needsMapping).toBe(false);
    expect(second.stats).toMatchObject({ update: 2, unchanged: 1, priceJumps: 1, errors: 0 });
    const done = await apply(owner.orgToken, second.id);
    expect(done.result).toEqual({ created: 0, updated: 1, skipped: 2 });
    expect(await products(owner.orgId)).toMatchObject([
      { sku: "AP-15", price: "8999000", stock_status: "in_stock" },
      { sku: "SM-1", price: "4499000", title: "Samsung A55" },
      { sku: "XI-14", price: "5999000" },
    ]);

    const third = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Артикул", "Цена"],
        ["AP-15", 8_999_000],
      ]),
    );
    const confirmed = await apply(owner.orgToken, third.id, { includePriceJumps: true });
    expect(confirmed.result).toEqual({ created: 0, updated: 1, skipped: 0 });
    expect((await products(owner.orgId))[0]).toMatchObject({ sku: "AP-15", price: "899900000" });
  });

  it("отмена в течение суток: новые — в архив, прежние значения — назад, ручная правка после загрузки — остаётся", async () => {
    const owner = await ownerWithStore(app, codes);
    const base = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул"],
        ["Samsung A55", 45_990, "SM-1"],
        ["iPhone 15", 89_990, "AP-15"],
      ]),
    );
    await apply(owner.orgToken, base.id);
    const change = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул"],
        ["Samsung A55 новый", 44_990, "SM-1"],
        ["iPhone 15", 79_990, "AP-15"],
        ["Pixel 9", 69_990, "PX-9"],
      ]),
    );
    await apply(owner.orgToken, change.id);
    // После загрузки продавец сам поправил цену iPhone.
    await t.adminPool.query(
      "update products set price = 7500000 where org_id = $1 and sku = 'AP-15'",
      [owner.orgId],
    );
    const undone = await call(owner.orgToken, "POST", `/v1/org/imports/${change.id}/undo`);
    expect(undone.statusCode, undone.body).toBe(200);
    expect(undone.json().undoneAt).not.toBeNull();
    expect(await products(owner.orgId)).toMatchObject([
      { sku: "AP-15", price: "7500000", title: "iPhone 15", archived: false },
      { sku: "PX-9", archived: true },
      { sku: "SM-1", price: "4599000", title: "Samsung A55", archived: false },
    ]);
    const again = await call(owner.orgToken, "POST", `/v1/org/imports/${change.id}/undo`);
    expect(again.statusCode).toBe(409);
    // Через сутки — уже нельзя.
    await t.adminPool.query(
      "update imports set finished_at = now() - interval '25 hours' where id = $1",
      [base.id],
    );
    expect((await call(owner.orgToken, "POST", `/v1/org/imports/${base.id}/undo`)).statusCode).toBe(
      409,
    );
  });

  it("две цены продажи — спросим колонки; выбор запоминается для такого же файла", async () => {
    const owner = await ownerWithStore(app, codes);
    const file = xlsx([
      ["Товар", "Цена 1", "Цена 2", "Артикул"],
      ["Диван", 120_000, 99_000, "D-1"],
    ]);
    const preview = await uploadOk(owner.orgToken, file);
    expect(preview.needsMapping).toBe(true);
    expect(preview.stats.total).toBe(0);
    const applyEarly = await call(
      owner.orgToken,
      "POST",
      `/v1/org/imports/${preview.id}/apply`,
      {},
    );
    expect(applyEarly.statusCode).toBe(400);
    const repeat = await call(owner.orgToken, "PUT", `/v1/org/imports/${preview.id}/mapping`, {
      columns: [
        { index: 0, field: "title" },
        { index: 1, field: "price" },
        { index: 2, field: "price" },
      ],
    });
    expect(repeat.statusCode).toBe(400);
    const mapped = await call(owner.orgToken, "PUT", `/v1/org/imports/${preview.id}/mapping`, {
      columns: [
        { index: 0, field: "title" },
        { index: 1, field: null },
        { index: 2, field: "price" },
        { index: 3, field: "sku" },
      ],
    });
    expect(mapped.statusCode, mapped.body).toBe(200);
    expect(mapped.json<Preview>()).toMatchObject({ needsMapping: false, stats: { create: 1 } });
    await apply(owner.orgToken, preview.id);
    expect((await products(owner.orgId))[0]).toMatchObject({ sku: "D-1", price: "9900000" });
    const next = await uploadOk(owner.orgToken, file);
    expect(next.needsMapping).toBe(false);
    expect(next.columns.map((c) => c.field)).toEqual(["title", null, "price", "sku"]);
  });

  it("выгрузка → тот же файл обратно — ничего не меняется (по артикулу)", async () => {
    const owner = await ownerWithStore(app, codes);
    const first = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул", "Штрихкод", "Описание"],
        ["Samsung A55", 45_990.5, "", "04601234567890", "Синий"],
        ["Чайник", 2_990, "K-1", "", ""],
      ]),
    );
    await apply(owner.orgToken, first.id);
    const exported = await call(owner.orgToken, "GET", "/v1/org/products/export");
    expect(exported.statusCode).toBe(200);
    expect(exported.json().fileName).toMatch(/^Товары \d{4}-\d{2}-\d{2}\.xlsx$/);
    const back = await uploadOk(
      owner.orgToken,
      Buffer.from(exported.json().contentBase64, "base64"),
    );
    expect(back.stats).toMatchObject({ total: 2, unchanged: 2, create: 0, update: 0, errors: 0 });
  });

  it("одинаковое название без артикула — двойник: пропуск, пока не подтвердят", async () => {
    const owner = await ownerWithStore(app, codes);
    const file = xlsx([
      ["Название", "Цена"],
      ["Утюг Philips", 3_990],
    ]);
    await apply(owner.orgToken, (await uploadOk(owner.orgToken, file)).id);
    const again = await uploadOk(owner.orgToken, file);
    expect(again.stats).toMatchObject({ create: 1, sameTitle: 1 });
    expect((await apply(owner.orgToken, again.id)).result).toEqual({
      created: 0,
      updated: 0,
      skipped: 1,
    });
    expect(await products(owner.orgId)).toHaveLength(1);
  });

  it("плохой файл и слишком большой — понятный отказ", async () => {
    const owner = await ownerWithStore(app, codes);
    const bad = await upload(owner.orgToken, Buffer.from([0, 1, 2, 3, 4, 5]));
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toMatchObject({ code: "import.bad_file" });
    const rows = [
      ["Название", "Цена"],
      ...Array.from({ length: 10_001 }, (_, i) => [`Товар ${i}`, 100]),
    ];
    const many = await upload(owner.orgToken, xlsx(rows));
    expect(many.statusCode).toBe(400);
    expect(many.json().error.code).toBe("import.too_many_rows");
  });
});

describe("ревью 03.11: тяжёлые и испорченные файлы, зависшие загрузки", () => {
  it("одна ячейка в колонке XFD не растягивает таблицу на 16 384 колонки", async () => {
    const owner = await ownerWithStore(app, codes);
    const rows: unknown[][] = [["Название", "Цена"]];
    for (let i = 0; i < 2000; i++) rows.push([`Товар ${i}`, 100 + i]);
    // dense — иначе сам XLSX.write в тесте идёт по всему диапазону (30 с).
    const sheet = XLSX.utils.aoa_to_sheet(rows, { dense: true });
    ((sheet["!data"] as XLSX.CellObject[][])[1] as XLSX.CellObject[])[16383] = { t: "s", v: "x" };
    sheet["!ref"] = "A1:XFD2001";
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Т");
    const bytes = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const t0 = performance.now();
    const preview = await uploadOk(owner.orgToken, bytes);
    expect(performance.now() - t0).toBeLessThan(5_000);
    expect(preview.columns).toHaveLength(2);
    expect(preview.stats.create).toBe(2000);
  });

  it("нулевой байт и управляющие символы в CSV — не 500, а очищенный текст", async () => {
    const owner = await ownerWithStore(app, codes);
    const lines = [
      "Название;Цена",
      ...Array.from({ length: 300 }, (_, i) => `Товар ${i};100`),
      "Плохой\u0000товар;500",
    ];
    const preview = await uploadOk(owner.orgToken, Buffer.from(lines.join("\n")), "nul.csv");
    expect(preview.stats.create).toBe(301);
    await apply(owner.orgToken, preview.id);
    expect((await products(owner.orgId)).some((p) => p.title === "Плохойтовар")).toBe(true);
  });

  it("зависшая больше 10 минут загрузка не держит новые; прервавшуюся можно отменить", async () => {
    const owner = await ownerWithStore(app, codes);
    const stuck = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул"],
        ["Диван", 50_000, "D-1"],
      ]),
    );
    await apply(owner.orgToken, stuck.id);
    await t.adminPool.query(
      "update imports set status = 'importing', started_at = now() - interval '11 minutes', finished_at = null where id = $1",
      [stuck.id],
    );
    const next = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул"],
        ["Кресло", 20_000, "K-1"],
      ]),
    );
    expect((await apply(owner.orgToken, next.id)).status).toBe("done");
    const { rows } = await t.adminPool.query("select status from imports where id = $1", [
      stuck.id,
    ]);
    expect(rows[0].status).toBe("failed");
    const view = (await call(owner.orgToken, "GET", `/v1/org/imports/${stuck.id}`)).json<Preview>();
    expect(view.status).toBe("failed");
    const undo = await call(owner.orgToken, "POST", `/v1/org/imports/${stuck.id}/undo`);
    expect(undo.statusCode, undo.body).toBe(200);
    expect(await products(owner.orgId)).toMatchObject([
      { sku: "D-1", archived: true },
      { sku: "K-1", archived: false },
    ]);
  });
});

describe("права и изоляция", () => {
  it("загружает только владелец; выгружают владелец и продавец; шаблон — все", async () => {
    const owner = await ownerWithStore(app, codes);
    const manager = await staff(owner.orgId, "manager");
    const cashier = await staff(owner.orgId, "cashier");
    const file = xlsx([
      ["Название", "Цена"],
      ["Чайник", 2_990],
    ]);
    expect((await upload(manager, file)).statusCode).toBe(403);
    expect((await upload(cashier, file)).statusCode).toBe(403);
    expect((await call(manager, "GET", "/v1/org/products/export")).statusCode).toBe(200);
    expect((await call(cashier, "GET", "/v1/org/products/export")).statusCode).toBe(403);
    expect((await call(cashier, "GET", "/v1/org/products/template")).statusCode).toBe(200);
  });

  it("чужая загрузка — 404: не посмотреть, не записать, не отменить", async () => {
    const mine = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    const preview = await uploadOk(
      other.orgToken,
      xlsx([
        ["Название", "Цена"],
        ["Диван", 50_000],
      ]),
    );
    for (const [method, path] of [
      ["GET", ""],
      ["POST", "/apply"],
      ["POST", "/undo"],
      ["GET", "/errors"],
    ] as const) {
      const res = await call(
        mine.orgToken,
        method,
        `/v1/org/imports/${preview.id}${path}`,
        method === "POST" ? {} : undefined,
      );
      expect(res.statusCode, `${method} ${path}`).toBe(404);
    }
    expect(await products(other.orgId)).toEqual([]);
  });

  it("товары по артикулам — только свои", async () => {
    const mine = await ownerWithStore(app, codes);
    const other = await ownerWithStore(app, codes, "Мебель Магас");
    await apply(
      other.orgToken,
      (
        await uploadOk(
          other.orgToken,
          xlsx([
            ["Название", "Цена", "Артикул"],
            ["Диван", 50_000, "D-1"],
          ]),
        )
      ).id,
    );
    await apply(
      mine.orgToken,
      (
        await uploadOk(
          mine.orgToken,
          xlsx([
            ["Название", "Цена", "Артикул"],
            ["Чайник", 2_990, "K-1"],
          ]),
        )
      ).id,
    );
    const res = await call(mine.orgToken, "POST", "/v1/org/products/lookup", {
      skus: ["k-1", "D-1"],
    });
    expect(res.json().items).toEqual([{ sku: "K-1", id: expect.any(String), photos: 0 }]);
  });
});

describe("фото по ссылкам", () => {
  it("скачиваются в фоне, уменьшаются; ошибки — с причиной; одна ссылка дважды не качается", async () => {
    const owner = await ownerWithStore(app, codes);
    const preview = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Название", "Цена", "Артикул", "Фото"],
        [
          "Samsung A55",
          45_990,
          "SM-1",
          "https://shop.example/a55-1.jpg, https://shop.example/a55-2.jpg",
        ],
        [
          "iPhone 15",
          89_990,
          "AP-15",
          "https://shop.example/404.jpg; https://shop.example/page.html",
        ],
        ["Xiaomi", 9_990, "XI-1", "C:\\Фото\\xiaomi.jpg"],
      ]),
    );
    expect(preview.stats.photoLinks).toBe(4);
    expect(preview.issues.find((i) => i.code === "photo_link")?.rows).toEqual([4]);
    const done = await apply(owner.orgToken, preview.id);
    expect(done.photos).toEqual({ total: 4, done: 0, failed: 0 });
    await app.photoImporter.drain();
    const progress = (
      await call(owner.orgToken, "GET", `/v1/org/imports/${preview.id}`)
    ).json<Preview>();
    expect(progress.photos).toEqual({ total: 4, done: 2, failed: 2 });
    const { rows } = await t.adminPool.query(
      `select p.sku, pp.sort, f.mime, f.size_bytes::int as size, f.source_url
         from product_photos pp join products p on p.id = pp.product_id join files f on f.id = pp.file_id
        where p.org_id = $1 order by p.sku, pp.sort`,
      [owner.orgId],
    );
    expect(rows.map((r) => [r.sku, r.sort, r.mime, r.source_url])).toEqual([
      ["SM-1", 0, "image/webp", "https://shop.example/a55-1.jpg"],
      ["SM-1", 1, "image/webp", "https://shop.example/a55-2.jpg"],
    ]);
    const { rows: failed } = await t.adminPool.query(
      "select url, error from import_photos where import_id = $1 and status = 'failed' order by url",
      [preview.id],
    );
    expect(failed).toEqual([
      { url: "https://shop.example/404.jpg", error: "Фото по ссылке не найдено (404)" },
      {
        url: "https://shop.example/page.html",
        error: "По ссылке не фото. Подойдут JPEG, PNG или WebP",
      },
    ]);
    // Тот же файл ещё раз: фото уже есть — не качаем.
    const asked = fetcher.asked.length;
    const again = await uploadOk(
      owner.orgToken,
      xlsx([
        ["Артикул", "Цена", "Фото"],
        ["SM-1", 45_990, "https://shop.example/a55-1.jpg"],
      ]),
    );
    await apply(owner.orgToken, again.id);
    await app.photoImporter.drain();
    expect(fetcher.asked.length).toBe(asked);
  });
});

describe("скорость (D-063)", () => {
  it("5 000 строк: проверка ≤ 10 с, запись ≤ 15 с", { timeout: 60_000 }, async () => {
    const owner = await ownerWithStore(app, codes);
    const rows = [
      ["Название", "Цена", "Артикул", "Наличие", "Описание"],
      ...Array.from({ length: 5000 }, (_, i) => [
        `Товар ${i} модель SM-${i}`,
        10_000 + i,
        `SKU-${i}`,
        i % 3 === 0 ? "под заказ" : "в наличии",
        "Синтетика для проверки скорости",
      ]),
    ];
    let t0 = performance.now();
    const preview = await uploadOk(owner.orgToken, xlsx(rows));
    const checkMs = performance.now() - t0;
    expect(preview.stats).toMatchObject({ total: 5000, create: 5000, errors: 0 });
    t0 = performance.now();
    const done = await apply(owner.orgToken, preview.id);
    const writeMs = performance.now() - t0;
    expect(done.result?.created).toBe(5000);
    console.info(
      `5 000 строк: проверка ${Math.round(checkMs)} мс, запись ${Math.round(writeMs)} мс`,
    );
    expect(checkMs).toBeLessThan(10_000);
    expect(writeMs).toBeLessThan(15_000);

    // Повтор с новыми ценами — обновление 5 000.
    rows.forEach((row, i) => {
      if (i > 0) row[1] = (row[1] as number) + 10;
    });
    t0 = performance.now();
    const update = await uploadOk(owner.orgToken, xlsx(rows));
    const checkUpdateMs = performance.now() - t0;
    t0 = performance.now();
    const done2 = await apply(owner.orgToken, update.id);
    const updateMs = performance.now() - t0;
    expect(done2.result?.updated).toBe(5000);
    console.info(
      `5 000 обновлений: проверка ${Math.round(checkUpdateMs)} мс, запись ${Math.round(updateMs)} мс`,
    );
    expect(checkUpdateMs).toBeLessThan(10_000);
    expect(updateMs).toBeLessThan(15_000);
    t0 = performance.now();
    const undo = await call(owner.orgToken, "POST", `/v1/org/imports/${update.id}/undo`);
    expect(undo.statusCode).toBe(200);
    console.info(`отмена 5 000 обновлений: ${Math.round(performance.now() - t0)} мс`);
  });
});
