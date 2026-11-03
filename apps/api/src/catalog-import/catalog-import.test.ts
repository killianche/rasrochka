// Разбор файлов магазина без базы: кодировки, разделители, цены, штрихкоды,
// заголовки и план строк (research/05 §3.6 — подводные камни).

import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { fieldFor, guessColumns } from "./columns";
import { isPublicAddress, SafePhotoFetcher } from "./photo-fetch";
import { type ExistingProduct, planRows } from "./plan";
import {
  type Cell,
  decodeText,
  detectDelimiter,
  parseDelimited,
  readSheet,
  unzippedSize,
} from "./sheet";
import { parseBarcode, parseDescription, parsePhotos, parsePrice, parseStock } from "./values";

const text = (value: string): Cell => ({ text: value, num: null, error: false });
const num = (value: number, shown = String(value)): Cell => ({
  text: shown,
  num: value,
  error: false,
});

/** Кириллица → Windows-1251 (как сохраняет русский Excel «CSV (разделители — точки с запятой)»). */
function cp1251(value: string): Buffer {
  const bytes: number[] = [];
  for (const ch of value) {
    const code = ch.codePointAt(0) as number;
    if (code < 0x80) bytes.push(code);
    else if (code >= 0x410 && code <= 0x44f) bytes.push(code - 0x410 + 0xc0);
    else if (code === 0x401) bytes.push(0xa8);
    else if (code === 0x451) bytes.push(0xb8);
    else if (code === 0xa0) bytes.push(0xa0);
    else throw new Error(`нет в 1251: ${ch}`);
  }
  return Buffer.from(bytes);
}

function xlsx(rows: unknown[][], tweak?: (sheet: XLSX.WorkSheet) => void): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  tweak?.(sheet);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Лист1");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("цена", () => {
  it.each([
    ["45 990", 4_599_000],
    ["45 990,00 ₽", 4_599_000],
    ["45990.00", 4_599_000],
    ["45 990 руб.", 4_599_000],
    ["45\u00a0990", 4_599_000],
    ["45\u202f990,50", 4_599_050],
    ["9990р", 999_000],
  ])("«%s» → %i коп.", (value, kop) => {
    expect(parsePrice(text(value))).toEqual({ ok: true, value: kop });
  });

  it("число из Excel, в т. ч. с хвостом формулы 45989.9999999", () => {
    expect(parsePrice(num(45_990))).toEqual({ ok: true, value: 4_599_000 });
    expect(parsePrice(num(45_989.999_999_9))).toEqual({ ok: true, value: 4_599_000 });
    expect(parsePrice(num(45_990.123)).ok).toBe(false);
  });

  it("неоднозначное и мусор — понятная ошибка, а не догадка", () => {
    const ambiguous = parsePrice(text("45,990"));
    expect(ambiguous).toMatchObject({ ok: false });
    expect(ambiguous.ok === false && ambiguous.text).toMatch(/Не понятно.*45990/);
    expect(parsePrice(text("45 990 руб с НДС"))).toMatchObject({ ok: false });
    expect(parsePrice(text("0,50"))).toMatchObject({ ok: false });
    expect(parsePrice({ text: "#ЗНАЧ!", num: null, error: true })).toMatchObject({ ok: false });
  });
});

describe("штрихкод, наличие, описание, фото", () => {
  it("штрихкод: число из Excel — по значению; «4,6E+12» в тексте — просим текстовую колонку", () => {
    expect(parseBarcode(num(4_601_234_567_890, "4.60123E+12"))).toEqual({
      ok: true,
      value: "4601234567890",
    });
    const broken = parseBarcode(text("4,6E+12"));
    expect(broken.ok === false && broken.text).toMatch(/Excel испортил/);
    expect(parseBarcode(text("123"))).toMatchObject({ ok: false });
    // Ведущий ноль виден в ячейке — сохраняем его.
    expect(parseBarcode(num(123_456_789_012, "0123456789012"))).toEqual({
      ok: true,
      value: "0123456789012",
    });
    expect(parseBarcode(text(""))).toEqual({ ok: true, value: null });
  });

  it("наличие: слова и числа", () => {
    expect(parseStock(text("В наличии"))).toEqual({ ok: true, value: "in_stock" });
    expect(parseStock(text("под заказ"))).toEqual({ ok: true, value: "on_order" });
    expect(parseStock(text("нет"))).toEqual({ ok: true, value: "out" });
    expect(parseStock(num(5))).toEqual({ ok: true, value: "in_stock" });
    expect(parseStock(num(0))).toEqual({ ok: true, value: "out" });
    expect(parseStock(text(""))).toEqual({ ok: true, value: null });
    expect(parseStock(text("склад 2"))).toMatchObject({ ok: false });
  });

  it("описание без HTML, длинное — обрезается с отметкой", () => {
    expect(parseDescription(text("<p>6,6&nbsp;дюйма</p>50 Мп<br>")).value).toBe("6,6 дюйма\n50 Мп");
    const long = parseDescription(text("а".repeat(6000)));
    expect(long.cut).toBe(true);
    expect(long.value?.length).toBe(5000);
  });

  it("фото: ссылки через запятую и с новой строки; путь на компьютере — подсказка", () => {
    const parsed = parsePhotos(text("https://a.ru/1.jpg, https://a.ru/2.jpg\nC:\\Фото\\a55.jpg"));
    expect(parsed.urls).toEqual(["https://a.ru/1.jpg", "https://a.ru/2.jpg"]);
    expect(parsed.problems[0]).toMatch(/путь на вашем компьютере/);
  });
});

describe("файл", () => {
  it("CSV в Windows-1251 с «;» и ценой «45 990,00 руб.»", () => {
    const bytes = cp1251(
      'Наименование;Цена;Артикул\r\nХолодильник Атлант;"45 990,00 руб.";ATL-1\r\n',
    );
    const sheet = readSheet(bytes);
    expect(sheet.rows[0]?.map((c) => c.text)).toEqual(["Наименование", "Цена", "Артикул"]);
    expect(sheet.rows[1]?.map((c) => c.text)).toEqual([
      "Холодильник Атлант",
      "45 990,00 руб.",
      "ATL-1",
    ]);
    expect(parsePrice(sheet.rows[1]?.[1] as Cell)).toEqual({ ok: true, value: 4_599_000 });
  });

  it("CSV в UTF-8 с BOM и запятыми; кавычки и перенос внутри поля", () => {
    const bytes = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from('Название,Цена\n"Диван ""Мадрид"", угловой",120000\n"Две\nстроки",500\n'),
    ]);
    const sheet = readSheet(bytes);
    expect(sheet.rows[1]?.[0]?.text).toBe('Диван "Мадрид", угловой');
    expect(sheet.rows[2]?.[0]?.text).toBe("Две\nстроки");
  });

  it("кодировка и разделитель определяются сами", () => {
    expect(decodeText(cp1251("Цена"))).toBe("Цена");
    expect(decodeText(Buffer.from("Цена"))).toBe("Цена");
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t");
    expect(detectDelimiter("a,b\n1,2")).toBe(",");
    expect(parseDelimited("a;b\n", ";")).toEqual([["a", "b"]]);
  });

  it("xlsx: числа с текстом, объединённые по вертикали ячейки, шапка над таблицей", () => {
    const bytes = xlsx(
      [
        ["Прайс-лист ООО «Электроника»"],
        [],
        ["Наименование", "Цена розница", "Цена закупки", "Код товара"],
        ["Samsung A55", 45_990, 39_000, "SM-1"],
        ["", 46_990, 40_000, "SM-2"],
      ],
      (sheet) => {
        sheet["!merges"] = [{ s: { r: 3, c: 0 }, e: { r: 4, c: 0 } }];
      },
    );
    const sheet = readSheet(bytes);
    expect(sheet.rows[4]?.[0]?.text).toBe("Samsung A55");
    expect(sheet.rows[3]?.[1]?.num).toBe(45_990);
    const guess = guessColumns(sheet.rows);
    expect(guess.headerIndex).toBe(2);
    expect(guess.fields).toEqual(["title", "price", null, "sku"]);
    expect(guess.priceAmbiguous).toBe(false);
  });

  it("не таблица и пустой файл — понятный отказ", () => {
    expect(() => readSheet(Buffer.alloc(0))).toThrow(/пустой/);
    expect(() => readSheet(Buffer.from([0x00, 0x01, 0x02, 0x03, 0x41]))).toThrow(/не таблица/);
  });

  it("распакованный размер xlsx считается до распаковки; поддельный каталог — отказ", () => {
    const bytes = xlsx([["Название", "Цена"]]);
    expect(unzippedSize(bytes)).toBeGreaterThan(0);
    expect(unzippedSize(bytes)).toBeLessThan(100_000);
    const fake = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40)]);
    expect(() => readSheet(fake)).toThrow(/повреждён/);
  });
});

describe("колонки", () => {
  it("синонимы без учёта регистра, пробелов и «ё»", () => {
    expect(fieldFor("Наименование")).toBe("title");
    expect(fieldFor("ЦЕНА, руб.")).toBe("price");
    expect(fieldFor("Штрих-код")).toBe("barcode");
    expect(fieldFor("Кол-во")).toBe("stock");
    expect(fieldFor("Товар")).toBe("title");
    expect(fieldFor("Изображения")).toBe("photos");
    expect(fieldFor("Комментарий")).toBeNull();
  });

  it("две цены продажи — не выбираем сами; закупку и опт — не берём", () => {
    const rows = [[text("Название"), text("Цена 1"), text("Цена 2")]];
    expect(guessColumns(rows).priceAmbiguous).toBe(true);
    const sale = [[text("Название"), text("Цена опт"), text("Цена")]];
    expect(guessColumns(sale).fields).toEqual(["title", null, "price"]);
  });
});

describe("план строк", () => {
  const fields = ["title", "price", "sku"] as const;
  const existing: ExistingProduct[] = [
    {
      id: "00000000-0000-0000-0000-000000000001",
      title: "Samsung A55",
      priceKop: 4_599_000,
      sku: "SM-1",
      barcode: null,
      description: null,
      stockStatus: "in_stock",
      installmentEnabled: true,
      archived: false,
    },
    {
      id: "00000000-0000-0000-0000-000000000002",
      title: "Старый чайник",
      priceKop: 199_000,
      sku: "OLD-1",
      barcode: null,
      description: null,
      stockStatus: "in_stock",
      installmentEnabled: true,
      archived: true,
    },
  ];
  const plan = (rows: string[][]) =>
    planRows({
      rows: [["Название", "Цена", "Артикул"], ...rows].map((r) => r.map(text)),
      headerIndex: 0,
      fields: [...fields],
      existing,
      hiddenRows: 0,
    });

  it("новый, обновится, без изменений, из архива, ошибки — каждое у своей строки", () => {
    const result = plan([
      ["iPhone 15", "89 990", ""],
      ["Samsung A55", "44 990", "sm-1"],
      ["Чайник", "1990", "OLD-1"],
      ["", "100", ""],
      ["Без цены", "abc", "X-1"],
    ]);
    expect(result.rows.map((r) => [r.rowNo, r.action])).toEqual([
      [2, "create"],
      [3, "update"],
      [4, "update"],
      [5, "error"],
      [6, "error"],
    ]);
    expect(result.rows[1]?.after).toEqual({ priceKop: 4_499_000 });
    expect(result.rows[2]?.after).toMatchObject({ restore: true, title: "Чайник" });
    expect(result.stats).toMatchObject({ total: 5, create: 1, update: 2, errors: 2 });
    expect(result.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(["title_missing", "price_invalid", "restore"]),
    );
  });

  it("тот же артикул в двух строках — обе с ошибкой; цена ×100 — предупреждение", () => {
    const result = plan([
      ["A", "100", "dup"],
      ["B", "200", "DUP"],
      ["Samsung A55", "4 599 000", "SM-1"],
      ["Samsung A55", "4 599 000", "SM-1"],
    ]);
    expect(result.rows.slice(0, 2).every((r) => r.action === "error")).toBe(true);
    expect(result.rows[0]?.issues[0]?.text).toMatch(/повторяется в строках 2, 3/);
    expect(result.stats.errors).toBe(4);
  });

  it("цена больше чем вдвое — нужна отметка; то же название без артикула — двойник", () => {
    const result = plan([
      ["Samsung A55", "4 599 000", "SM-1"],
      ["samsung  a55", "45 990", ""],
    ]);
    expect(result.rows[0]).toMatchObject({ action: "update", priceJump: true });
    expect(result.rows[1]).toMatchObject({ action: "create", sameTitle: true });
    expect(result.stats).toMatchObject({ priceJumps: 1, sameTitle: 1 });
  });

  it("без изменений — «unchanged»; строки-группы и подсказка шаблона — пропуск", () => {
    const result = plan([
      ["обязательно", "обязательно", "можно оставить пустым"],
      ["Смартфоны", "", ""],
      ["Samsung A55", "45990", "SM-1"],
    ]);
    expect(result.rows.map((r) => r.action)).toEqual(["unchanged"]);
    expect(result.issues.find((i) => i.code === "groups")).toMatchObject({
      rows: [3],
      level: "info",
    });
  });
});

describe("фото по ссылке: только интернет", () => {
  it.each([
    ["127.0.0.1", false],
    ["10.1.2.3", false],
    ["172.16.0.1", false],
    ["192.168.1.1", false],
    ["169.254.169.254", false],
    ["100.64.0.1", false],
    ["0.0.0.0", false],
    ["::1", false],
    ["fd00::1", false],
    ["fe80::1", false],
    ["::ffff:10.0.0.1", false],
    ["::127.0.0.1", false],
    ["fec0::1", false],
    ["2001::1", false],
    ["8.8.8.8", true],
    ["93.184.216.34", true],
    ["2a00:1450:4010:c05::64", true],
  ])("%s → %s", (address, publicAddress) => {
    expect(isPublicAddress(address)).toBe(publicAddress);
  });

  it("имя, разрешённое во внутренний адрес, — отказ до запроса", async () => {
    const fetcher = new SafePhotoFetcher(async () => [{ address: "10.0.0.5", family: 4 }]);
    await expect(fetcher.fetch("https://photos.example/a.jpg")).rejects.toThrow(/внутреннюю сеть/);
    await expect(new SafePhotoFetcher().fetch("http://127.0.0.1/a.jpg")).rejects.toThrow(
      /внутреннюю сеть/,
    );
    await expect(new SafePhotoFetcher().fetch("file:///etc/passwd")).rejects.toThrow(/https/);
    await expect(new SafePhotoFetcher().fetch("https://shop.example:8080/a.jpg")).rejects.toThrow(
      /порт/,
    );
  });
});
