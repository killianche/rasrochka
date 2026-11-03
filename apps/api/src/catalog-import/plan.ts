// Проверка строк файла до записи (research/05 §3.3, §3.6, §3.7, D-056, D-057):
// для каждой строки — что сделаем (новый товар, обновится, без изменений,
// ошибка), что запишем и что было. Ошибка мешает только своей строке;
// предупреждения не мешают, кроме двух защит: цена меняется больше чем вдвое
// и «такое название уже есть» — их загружаем только после подтверждения.
import type { ImportField, ImportIssue, ImportStats } from "@rasrochka/contracts";
import type { Cell } from "./sheet";
import {
  type Parsed,
  parseBarcode,
  parseDescription,
  parseInstallment,
  parsePhotos,
  parsePrice,
  parseSku,
  parseStock,
  parseTitle,
  type StockStatus,
} from "./values";

/** Товар магазина — то, что сверяем со строкой файла. */
export interface ExistingProduct {
  id: string;
  title: string;
  priceKop: number;
  sku: string;
  barcode: string | null;
  description: string | null;
  stockStatus: StockStatus;
  installmentEnabled: boolean;
  archived: boolean;
}

/** Что запишем: у нового — все поля, у существующего — только изменившиеся. */
export interface RowAfter {
  title?: string;
  priceKop?: number;
  sku?: string | null;
  barcode?: string | null;
  description?: string | null;
  stockStatus?: StockStatus;
  installmentEnabled?: boolean;
  /** Товар был в архиве — вернётся. */
  restore?: boolean;
  /** Ссылки на фото (скачаются в фоне). */
  photos?: string[];
}

export type RowBefore = Omit<ExistingProduct, "id">;

export interface RowIssue {
  code: string;
  level: "error" | "warning" | "info";
  field: ImportField | null;
  /** Для этой строки: что не так и что сделать. */
  text: string;
}

export type RowAction = "create" | "update" | "unchanged" | "skip" | "error";

export interface PlannedRow {
  rowNo: number;
  action: RowAction;
  productId: string | null;
  raw: string[];
  after: RowAfter | null;
  before: RowBefore | null;
  issues: RowIssue[];
  /** Защиты: загрузится только после подтверждения. */
  priceJump: boolean;
  sameTitle: boolean;
}

/** Общий текст группы — в отчёте «что исправить» одинаковые ошибки не повторяются 59 раз. */
const GROUP_TEXT: Record<string, string> = {
  title_missing: "Нет названия. Впишите, как на ценнике: бренд, модель, цвет",
  title_long: "Название длиннее 200 символов. Сократите его",
  price_missing: "Нет цены. Для нового товара нужна цена при оплате сразу",
  price_invalid: "Цена не прочиталась. Оставьте только число, например 45990",
  sku_long: "Артикул длиннее 40 символов. Сократите его",
  sku_repeat: "Артикул повторяется в нескольких строках. Оставьте одну строку с этим артикулом",
  product_repeat: "Этот товар уже есть в файле выше (тот же штрихкод). Оставьте одну строку",
  barcode_invalid: "Штрихкод не прочитался: нужно от 8 до 14 цифр",
  stock_invalid: "Наличие не прочиталось: «в наличии», «под заказ» или «нет»",
  installment_invalid: "Рассрочка не прочиталась: «да» или «нет»",
  price_jump:
    "Цена изменится больше чем вдвое. Проверьте: возможно, указаны копейки или не та колонка. Загрузим, только если подтвердите",
  same_title:
    "Товар с таким же названием уже есть, а артикула в строке нет. Чтобы не было двойников, пропустим — или загрузите как новые",
  photo_link: "Часть ссылок на фото не подойдёт — эти фото не загрузятся",
  description_cut: "Описание длиннее 5 000 символов — обрежем",
  restore: "Эти товары были в архиве — вернутся с новыми данными",
  groups: "Строки без цены и артикула похожи на названия групп — пропустим их",
  hidden_rows: "В файле есть скрытые строки — они тоже загрузятся",
};

export interface Plan {
  rows: PlannedRow[];
  stats: ImportStats;
  issues: ImportIssue[];
}

const normTitle = (title: string) =>
  title.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
const normSku = (sku: string) => sku.toLowerCase();

/** Подсказка второй строки нашего шаблона — не товар. */
const HINT_ROW = /^(обязательно|можно оставить пустым|необязательно)$/i;

export function planRows(input: {
  rows: Cell[][];
  headerIndex: number;
  fields: Array<ImportField | null>;
  existing: ExistingProduct[];
  hiddenRows: number;
}): Plan {
  const { rows, headerIndex, fields } = input;
  const col = (field: ImportField) => fields.indexOf(field);
  const at = (row: Cell[], field: ImportField): Cell | null => {
    const index = col(field);
    return index < 0 ? null : (row[index] ?? { text: "", num: null, error: false });
  };
  const bySku = new Map<string, ExistingProduct>();
  const byBarcode = new Map<string, ExistingProduct[]>();
  const byTitle = new Set<string>();
  for (const p of input.existing) {
    bySku.set(normSku(p.sku), p);
    if (p.barcode) byBarcode.set(p.barcode, [...(byBarcode.get(p.barcode) ?? []), p]);
    if (!p.archived) byTitle.add(normTitle(p.title));
  }

  // Повторы артикула в самом файле — ни одна из этих строк не грузится.
  const skuRows = new Map<string, number[]>();
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const cell = at(rows[r] ?? [], "sku");
    const sku = cell ? parseSku(cell) : null;
    if (sku?.ok && sku.value) {
      const key = normSku(sku.value);
      skuRows.set(key, [...(skuRows.get(key) ?? []), r + 1]);
    }
  }

  const planned: PlannedRow[] = [];
  const seenProducts = new Map<string, number>();
  // Строки-группы не грузим, а показываем номера — человек проверит.
  const groups: number[] = [];
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const rowNo = r + 1;
    if (!row.some((cell) => cell.text !== "")) continue;
    const titleCell = at(row, "title");
    if (titleCell && HINT_ROW.test(titleCell.text.trim())) continue;
    const priceCell = at(row, "price");
    const skuCell = at(row, "sku");
    const barcodeCell = at(row, "barcode");
    // Строка-группа прайса из 1С: название без цены, артикула и штрихкода.
    if (
      priceCell !== null &&
      priceCell.text === "" &&
      (skuCell?.text ?? "") === "" &&
      (barcodeCell?.text ?? "") === "" &&
      (titleCell?.text ?? "") !== ""
    ) {
      groups.push(rowNo);
      continue;
    }
    planned.push(planRow(row, rowNo));
  }

  function planRow(row: Cell[], rowNo: number): PlannedRow {
    const issues: RowIssue[] = [];
    const raw = fields.map((_, i) => row[i]?.text ?? "");
    const err = (code: string, field: ImportField | null, text: string) =>
      issues.push({ code, level: "error", field, text });
    const warn = (
      code: string,
      field: ImportField | null,
      text: string,
      level: "warning" | "info" = "warning",
    ) => issues.push({ code, level, field, text });
    const take = <T>(
      field: ImportField,
      parse: (cell: Cell) => Parsed<T>,
      code: string,
    ): T | undefined => {
      const cell = at(row, field);
      if (cell === null) return undefined;
      const parsed = parse(cell);
      if (parsed.ok) return parsed.value;
      err(code, field, parsed.text);
      return undefined;
    };

    const sku = take("sku", parseSku, "sku_long");
    const barcode = take("barcode", parseBarcode, "barcode_invalid");
    const stock = take("stock", parseStock, "stock_invalid");
    const installment = take("installment", parseInstallment, "installment_invalid");
    const titleCell = at(row, "title");
    const priceCell = at(row, "price");
    const title =
      titleCell === null || titleCell.text === ""
        ? undefined
        : take("title", parseTitle, "title_long");
    const price =
      priceCell === null || (priceCell.text === "" && priceCell.num === null)
        ? undefined
        : take("price", parsePrice, "price_invalid");
    let description: string | null | undefined;
    const descriptionCell = at(row, "description");
    if (descriptionCell !== null) {
      const parsed = parseDescription(descriptionCell);
      description = parsed.value;
      if (parsed.cut)
        warn("description_cut", "description", "Описание длиннее 5 000 символов — обрежем");
    }
    let photos: string[] | undefined;
    const photoCell = at(row, "photos");
    if (photoCell !== null && photoCell.text !== "") {
      const parsed = parsePhotos(photoCell);
      photos = parsed.urls;
      for (const problem of new Set(parsed.problems)) warn("photo_link", "photos", problem);
    }

    if (sku) {
      const repeated = skuRows.get(normSku(sku)) ?? [];
      if (repeated.length > 1) {
        err(
          "sku_repeat",
          "sku",
          `Артикул ${sku} повторяется в строках ${repeated.join(", ")}. Оставьте одну строку`,
        );
      }
    }

    // Кого обновляем: артикул → штрихкод (если такой товар один) → новый.
    let match: ExistingProduct | undefined;
    if (sku) match = bySku.get(normSku(sku));
    else if (barcode) {
      const found = byBarcode.get(barcode) ?? [];
      if (found.length === 1) match = found[0];
    }
    if (match) {
      const first = seenProducts.get(match.id);
      if (first !== undefined && !issues.some((i) => i.code === "sku_repeat")) {
        err("product_repeat", null, `Этот товар уже есть в строке ${first}. Оставьте одну строку`);
      } else seenProducts.set(match.id, rowNo);
    }

    const base = {
      rowNo,
      raw,
      productId: match?.id ?? null,
      issues,
      priceJump: false,
      sameTitle: false,
    };
    if (issues.some((i) => i.level === "error")) {
      return { ...base, action: "error", after: null, before: null };
    }

    if (match === undefined) {
      if (title === undefined)
        err("title_missing", "title", "Нет названия. Впишите, как на ценнике: бренд, модель, цвет");
      if (price === undefined)
        err("price_missing", "price", "Нет цены. Для нового товара нужна цена при оплате сразу");
      if (title === undefined || price === undefined) {
        return { ...base, action: "error", after: null, before: null };
      }
      const sameTitle = !sku && !barcode && byTitle.has(normTitle(title));
      if (sameTitle) {
        warn(
          "same_title",
          "title",
          "Товар с таким же названием уже есть. Без подтверждения пропустим, чтобы не было двойника",
        );
      }
      return {
        ...base,
        action: "create",
        after: {
          title,
          priceKop: price,
          sku: sku ?? null,
          barcode: barcode ?? null,
          description: description ?? null,
          stockStatus: stock ?? "in_stock",
          installmentEnabled: installment ?? true,
          ...(photos?.length ? { photos } : {}),
        },
        before: null,
        sameTitle,
      };
    }

    // Обновление: только то, что в файле есть и отличается.
    const after: RowAfter = {};
    if (title !== undefined && title !== match.title) after.title = title;
    if (price !== undefined && price !== match.priceKop) after.priceKop = price;
    if (barcode !== undefined && barcode !== null && barcode !== match.barcode)
      after.barcode = barcode;
    if (description !== undefined && description !== null && description !== match.description) {
      after.description = description;
    }
    if (stock !== undefined && stock !== null && stock !== match.stockStatus)
      after.stockStatus = stock;
    if (
      installment !== undefined &&
      installment !== null &&
      installment !== match.installmentEnabled
    ) {
      after.installmentEnabled = installment;
    }
    if (match.archived) {
      after.restore = true;
      warn("restore", null, "Товар был в архиве — вернётся", "info");
    }
    if (photos?.length) after.photos = photos;
    const { id: _id, ...before } = match;
    const changes = Object.keys(after).filter((k) => k !== "photos").length;
    if (changes === 0 && !after.photos) {
      return { ...base, action: "unchanged", after: null, before };
    }
    const priceJump =
      after.priceKop !== undefined &&
      (after.priceKop >= match.priceKop * 2 || after.priceKop * 2 <= match.priceKop);
    if (priceJump) {
      warn(
        "price_jump",
        "price",
        `Цена ${rub(match.priceKop)} → ${rub(after.priceKop as number)}: больше чем вдвое. Проверьте, не указаны ли копейки`,
      );
    }
    return { ...base, action: "update", after, before, priceJump };
  }

  const stats: ImportStats = {
    total: planned.length,
    create: planned.filter((p) => p.action === "create").length,
    update: planned.filter((p) => p.action === "update").length,
    unchanged: planned.filter((p) => p.action === "unchanged").length,
    errors: planned.filter((p) => p.action === "error").length,
    priceJumps: planned.filter((p) => p.priceJump).length,
    sameTitle: planned.filter((p) => p.sameTitle).length,
    photoLinks: planned.reduce((n, p) => n + (p.after?.photos?.length ?? 0), 0),
  };
  return { rows: planned, stats, issues: groupIssues(planned, groups, input.hiddenRows) };
}

const rub = (kop: number) =>
  `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(kop / 100)} ₽`;

const LEVEL_ORDER = { error: 0, warning: 1, info: 2 } as const;

/** Одинаковые ошибки — одной группой с номерами строк (до 200). */
export function groupIssues(
  rows: PlannedRow[],
  groups: number[],
  hiddenRows: number,
): ImportIssue[] {
  const byCode = new Map<string, { level: RowIssue["level"]; rows: number[] }>();
  for (const row of rows) {
    for (const issue of row.issues) {
      const entry = byCode.get(issue.code) ?? { level: issue.level, rows: [] };
      if (entry.rows[entry.rows.length - 1] !== row.rowNo) entry.rows.push(row.rowNo);
      byCode.set(issue.code, entry);
    }
  }
  if (groups.length > 0) byCode.set("groups", { level: "info", rows: groups });
  const out: ImportIssue[] = [...byCode.entries()].map(([code, entry]) => ({
    code,
    level: entry.level,
    text: GROUP_TEXT[code] ?? code,
    rows: entry.rows.slice(0, 200),
    count: entry.rows.length,
  }));
  if (hiddenRows > 0) {
    out.push({
      code: "hidden_rows",
      level: "info",
      text: GROUP_TEXT.hidden_rows as string,
      rows: [],
      count: hiddenRows,
    });
  }
  return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.count - a.count);
}
