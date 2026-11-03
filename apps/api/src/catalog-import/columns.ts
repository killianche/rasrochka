// Колонки файла → поля товара (research/05 §3.2). Заголовки узнаём по
// синонимам без учёта регистра, пробелов и «ё». Строка заголовков — первая,
// где узнаны хотя бы две колонки (шапка «Прайс-лист ООО …» над таблицей не
// мешает). Несколько похожих на цену колонок — не выбираем сами: «закупка» и
// «опт» отбрасываем, а если и после этого цен больше одной — спросим человека.
import type { ImportField } from "@rasrochka/contracts";
import type { Cell } from "./sheet";

const SYNONYMS: Record<ImportField, string[]> = {
  title: [
    "название",
    "наименование",
    "наименованиетовара",
    "названиетовара",
    "товар",
    "номенклатура",
    "модель",
    "name",
    "title",
    "model",
    "productname",
  ],
  price: [
    "цена",
    "ценапродажи",
    "розничнаяцена",
    "ценарозничная",
    "ценарозница",
    "розница",
    "стоимость",
    "price",
    "retailprice",
  ],
  sku: [
    "артикул",
    "код",
    "кодтовара",
    "артикултовара",
    "sku",
    "vendorcode",
    "offerid",
    "id",
    "art",
    "article",
  ],
  barcode: ["штрихкод", "штрихкоды", "штрих-код", "ean", "ean13", "barcode", "gtin"],
  stock: ["наличие", "остаток", "остатки", "количество", "колво", "stock", "available", "qty"],
  installment: ["рассрочка", "можноврассрочку", "installment"],
  description: ["описание", "описаниетовара", "description", "характеристики"],
  photos: [
    "фото",
    "фотографии",
    "изображение",
    "изображения",
    "картинка",
    "картинки",
    "ссылканафото",
    "image",
    "images",
    "picture",
    "photo",
    "photos",
  ],
};

/** Не цена продажи — в выбор по умолчанию не попадают. */
const NOT_SALE_PRICE =
  /закуп|опт|себестоим|входн|поставщ|старая|зачерк|purchase|cost|wholesale|old/;
/** Явно цена продажи — лучше простой «цены». */
const SALE_PRICE = /розни|продаж|retail/;

export function normHeader(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\s.,:;()«»"'*_/\\-]+/g, "")
    .replace(/(руб|₽)$/, "");
}

/** Поле по заголовку: точное совпадение синонима или начало («цена, руб.» → цена). */
export function fieldFor(header: string): ImportField | null {
  const key = normHeader(header);
  if (key === "") return null;
  for (const [field, words] of Object.entries(SYNONYMS) as Array<[ImportField, string[]]>) {
    if (words.includes(key)) return field;
  }
  if (key.startsWith("цена") || key.startsWith("price") || key.includes("цена")) return "price";
  if (key.startsWith("штрихкод") || key.startsWith("штрих")) return "barcode";
  if (key.startsWith("артикул")) return "sku";
  if (key.startsWith("наименование") || key.startsWith("название")) return "title";
  if (key.startsWith("фото") || key.startsWith("изображ") || key.startsWith("картин"))
    return "photos";
  if (key.startsWith("описание")) return "description";
  if (key.startsWith("остат") || key.startsWith("налич")) return "stock";
  return null;
}

export interface ColumnGuess {
  /** Строка заголовков (индекс в rows). */
  headerIndex: number;
  /** Поле для каждой колонки; null — не загружать. */
  fields: Array<ImportField | null>;
  /** Цена не выбрана однозначно (несколько колонок продажи). */
  priceAmbiguous: boolean;
}

/** Найти строку заголовков в первых 30 строках и угадать поля. */
export function guessColumns(rows: Cell[][]): ColumnGuess {
  const limit = Math.min(rows.length, 30);
  for (let r = 0; r < limit; r++) {
    const headers = (rows[r] ?? []).map((cell) => cell.text);
    const found = headers.map(fieldFor).filter((f) => f !== null).length;
    if (found >= 2) return { headerIndex: r, ...assign(headers) };
  }
  // Заголовков не узнали — первая непустая строка, поля выберет человек.
  const first = rows.findIndex((row) => row.some((cell) => cell.text !== ""));
  const headerIndex = Math.max(0, first);
  const width = rows[headerIndex]?.length ?? 0;
  return { headerIndex, fields: Array(width).fill(null), priceAmbiguous: false };
}

/** Каждое поле — не больше одной колонки; цена — по правилам выше. */
function assign(headers: string[]): Omit<ColumnGuess, "headerIndex"> {
  const raw = headers.map(fieldFor);
  const fields: Array<ImportField | null> = raw.map(() => null);
  const taken = new Set<ImportField>();
  const prices = raw
    .map((field, index) => ({ field, index, key: normHeader(headers[index] ?? "") }))
    .filter((c) => c.field === "price" && !NOT_SALE_PRICE.test(c.key));
  const sale = prices.filter((c) => SALE_PRICE.test(c.key));
  const pool = sale.length > 0 ? sale : prices;
  const priceAmbiguous = pool.length > 1;
  if (pool[0] !== undefined && !priceAmbiguous) {
    fields[pool[0].index] = "price";
    taken.add("price");
  }
  raw.forEach((field, index) => {
    if (field === null || field === "price" || taken.has(field)) return;
    fields[index] = field;
    taken.add(field);
  });
  return { fields, priceAmbiguous };
}

/** Подпись набора заголовков — чтобы запомнить сопоставление магазина. */
export function headerSignature(headers: string[]): string {
  return headers.map(normHeader).join("|");
}
