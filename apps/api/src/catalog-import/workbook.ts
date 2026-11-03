// Файлы Excel, которые отдаёт кабинет (research/05 §3.1, §3.7, D-056):
// образец для заполнения, выгрузка товаров магазина (поправить и загрузить
// обратно — по артикулу обновятся те же товары) и строки с ошибками с
// колонкой «Что исправить» первой.
import * as XLSX from "xlsx";

/** Колонки шаблона и выгрузки — в этом порядке. Обязательны две первые. */
export const TEMPLATE_COLUMNS = [
  { header: "Название", hint: "обязательно", width: 44 },
  { header: "Цена", hint: "обязательно", width: 12 },
  { header: "Артикул", hint: "можно оставить пустым", width: 16 },
  { header: "Наличие", hint: "можно оставить пустым", width: 14 },
  { header: "Рассрочка", hint: "можно оставить пустым", width: 12 },
  { header: "Штрихкод", hint: "можно оставить пустым", width: 16 },
  { header: "Описание", hint: "можно оставить пустым", width: 40 },
  { header: "Фото", hint: "можно оставить пустым", width: 40 },
] as const;

const HOW_TO: string[][] = [
  ["Как заполнить лист «Товары»"],
  [""],
  ["Колонка", "Что писать", "Пример"],
  [
    "Название",
    "Обязательно. Как на ценнике: бренд, модель, память, цвет",
    "Samsung Galaxy A55 8/256, синий",
  ],
  ["Цена", "Обязательно. Цена при оплате сразу, в рублях", "45990"],
  [
    "Артикул",
    "Можно пусто — присвоим сами. По артикулу при следующей загрузке обновится тот же товар",
    "SM-A556-BL",
  ],
  ["Наличие", "«в наличии», «под заказ» или «нет». Пусто — в наличии", "в наличии"],
  ["Рассрочка", "«да» или «нет». Пусто — да", "да"],
  [
    "Штрихкод",
    "8–14 цифр с коробки. Сделайте колонку текстовой, чтобы Excel не испортил цифры",
    "4601234567890",
  ],
  ["Описание", "Что важно покупателю", "6,6 дюйма, 50 Мп"],
  [
    "Фото",
    "Ссылки на фото из интернета через запятую, до 10. Первая — главная",
    "https://example.ru/a55.jpg",
  ],
  [""],
  ["Вторую строку листа «Товары» (подсказки) можно не удалять — мы её пропустим."],
  ["Наценку и сроки писать не нужно: они берутся из ваших условий рассрочки."],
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
    { name: "Товары", sheet },
    { name: "Как заполнить", sheet: how },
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

const STOCK_WORD = { in_stock: "в наличии", on_order: "под заказ", out: "нет" } as const;

/** Выгрузка: те же колонки, что в шаблоне (без фото — их не меняем), цена числом. */
export function exportWorkbook(products: ExportProduct[]): Buffer {
  const columns = TEMPLATE_COLUMNS.filter((c) => c.header !== "Фото");
  const rows: XLSX.CellObject[][] = products.map((p) => [
    { t: "s", v: p.title },
    { t: "n", v: p.priceKop / 100, z: p.priceKop % 100 === 0 ? "#,##0" : "#,##0.00" },
    { t: "s", v: p.sku, z: "@" },
    { t: "s", v: STOCK_WORD[p.stockStatus] },
    { t: "s", v: p.installmentEnabled ? "да" : "нет" },
    { t: "s", v: p.barcode ?? "", z: "@" },
    { t: "s", v: p.description ?? "" },
  ]);
  const sheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.header), ...rows]);
  sheet["!cols"] = widths(columns.map((c) => c.width));
  return book([{ name: "Товары", sheet }]);
}

/** Строки с ошибками: «Что исправить», затем ячейки строки как были. */
export function errorsWorkbook(
  headers: string[],
  rows: Array<{ fix: string; raw: string[] }>,
): Buffer {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Что исправить", ...headers],
    ...rows.map((row) => [row.fix, ...row.raw]),
  ]);
  sheet["!cols"] = widths([60, ...headers.map(() => 18)]);
  return book([{ name: "Товары", sheet }]);
}
