// Файлы Excel, которые отдаёт кабинет (research/05 §3.1, §3.7, D-056):
// образец для заполнения, выгрузка товаров магазина (поправить и загрузить
// обратно — по артикулу обновятся те же товары) и строки с ошибками с
// колонкой «Что исправить» первой.
import { t } from "@rasrochka/texts";
import * as XLSX from "xlsx";

/** Колонки шаблона и выгрузки — в этом порядке. Обязательны две первые. */
const X = t.api.excel;

export const TEMPLATE_COLUMNS = [
  { header: X.header.title, hint: X.required, width: 44 },
  { header: X.header.price, hint: X.required, width: 12 },
  { header: X.header.sku, hint: X.optional, width: 16 },
  { header: X.header.stock, hint: X.optional, width: 14 },
  { header: X.header.installment, hint: X.optional, width: 12 },
  { header: X.header.barcode, hint: X.optional, width: 16 },
  { header: X.header.description, hint: X.optional, width: 40 },
  { header: X.header.photos, hint: X.optional, width: 40 },
] as const;

const HOW_TO: string[][] = [
  [X.howTo.title],
  [""],
  [...X.howTo.columns],
  [X.header.title, X.howTo.title_, X.howTo.titleExample],
  [X.header.price, X.howTo.price, "45990"],
  [X.header.sku, X.howTo.sku, "SM-A556-BL"],
  [X.header.stock, X.howTo.stock, X.stock.in_stock],
  [X.header.installment, X.howTo.installment, X.yes],
  [X.header.barcode, X.howTo.barcode, "4601234567890"],
  [X.header.description, X.howTo.description, X.howTo.descriptionExample],
  [X.header.photos, X.howTo.photos(), "https://example.ru/a55.jpg"],
  [""],
  [X.howTo.hintRow],
  [X.howTo.noMarkup],
];

function book(sheets: Array<{ name: string; sheet: XLSX.WorkSheet }>): Buffer {
  const wb = XLSX.utils.book_new();
  for (const { name, sheet } of sheets) XLSX.utils.book_append_sheet(wb, sheet, name);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}

const widths = (list: number[]) => list.map((wch) => ({ wch }));

/** Образец: заголовки, строка подсказок и лист «Как заполнить». */
export function templateWorkbook(): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    TEMPLATE_COLUMNS.map((c) => c.header),
    TEMPLATE_COLUMNS.map((c) => c.hint),
  ]);
  sheet["!cols"] = widths(TEMPLATE_COLUMNS.map((c) => c.width));
  // Артикул и штрихкод — текстом: Excel не съест ведущие нули и не сделает «4,6E+12».
  for (const col of [2, 5]) {
    for (let r = 2; r < 1000; r++) {
      sheet[XLSX.utils.encode_cell({ r, c: col })] = { t: "s", v: "", z: "@" };
    }
  }
  sheet["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: 999, c: TEMPLATE_COLUMNS.length - 1 },
  });
  const how = XLSX.utils.aoa_to_sheet(HOW_TO);
  how["!cols"] = widths([14, 80, 32]);
  return book([
    { name: X.sheetProducts, sheet },
    { name: X.sheetHowTo, sheet: how },
  ]);
}

export interface ExportProduct {
  title: string;
  priceKop: number;
  sku: string;
  stockStatus: "in_stock" | "on_order" | "out";
  installmentEnabled: boolean;
  barcode: string | null;
  description: string | null;
}

const STOCK_WORD = X.stock;

/** Выгрузка: те же колонки, что в шаблоне (без фото — их не меняем), цена числом. */
export function exportWorkbook(products: ExportProduct[]): Buffer {
  const columns = TEMPLATE_COLUMNS.filter((c) => c.header !== X.header.photos);
  const rows: XLSX.CellObject[][] = products.map((p) => [
    { t: "s", v: p.title },
    { t: "n", v: p.priceKop / 100, z: p.priceKop % 100 === 0 ? "#,##0" : "#,##0.00" },
    { t: "s", v: p.sku, z: "@" },
    { t: "s", v: STOCK_WORD[p.stockStatus] },
    { t: "s", v: p.installmentEnabled ? X.yes : X.no },
    { t: "s", v: p.barcode ?? "", z: "@" },
    { t: "s", v: p.description ?? "" },
  ]);
  const sheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.header), ...rows]);
  sheet["!cols"] = widths(columns.map((c) => c.width));
  return book([{ name: X.sheetProducts, sheet }]);
}

/** Строки с ошибками: «Что исправить», затем ячейки строки как были. */
export function errorsWorkbook(
  headers: string[],
  rows: Array<{ fix: string; raw: string[] }>,
): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    [X.fixColumn, ...headers],
    ...rows.map((row) => [row.fix, ...row.raw]),
  ]);
  sheet["!cols"] = widths([60, ...headers.map(() => 18)]);
  return book([{ name: X.sheetProducts, sheet }]);
}
