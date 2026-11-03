// Файл магазина → таблица ячеек (research/05 §3.2, §3.6). Excel (xlsx, xls),
// OpenDocument (ods) — библиотекой SheetJS; CSV и TXT — своим разбором:
// кодировка (UTF-8, UTF-16, Windows-1251) и разделитель («;», «,», табуляция)
// определяются по самому файлу, значения остаются текстом как есть — никаких
// догадок «это дата» поверх «45 990,00».
//
// Ячейка — то, что человек видит в Excel (text), и число, если это число
// (num): по числу точнее читаются цена и штрихкод, испорченный в «4,6E+12».
import * as XLSX from "xlsx";

export interface Cell {
  text: string;
  num: number | null;
  /** Ошибка формулы (#ЗНАЧ!, #ДЕЛ/0!). */
  error: boolean;
}

export interface Sheet {
  /** Строки как в Excel: rows[0] — строка 1. */
  rows: Cell[][];
  /** Скрытых строк (загружаются как обычные — скажем об этом). */
  hiddenRows: number;
}

export class SheetError extends Error {
  override name = "SheetError";
}

/** Распакованный xlsx/ods не больше — защита от «архивной бомбы». */
const UNZIPPED_MAX = 100 * 1024 * 1024;
const ROWS_READ_MAX = 20_000;
/**
 * Колонок читаем не больше: одна ячейка в колонке XFD (16 384-я) иначе
 * растягивала бы каждую строку до 16 384 значений — гигабайты памяти.
 */
export const COLUMNS_MAX = 200;
/** Одна ячейка CSV не длиннее (описание — до 5 000 символов). */
const FIELD_MAX = 32 * 1024;

// Управляющие символы (кроме табуляции и переносов) — мусор из выгрузок; NUL
// к тому же не принимает jsonb в PostgreSQL.
// biome-ignore lint/suspicious/noControlCharactersInRegex: ищем именно управляющие символы
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const clean = (text: string) => text.replace(CONTROL, "").trim();

const EMPTY: Cell = { text: "", num: null, error: false };

export function readSheet(bytes: Buffer): Sheet {
  if (bytes.length === 0) throw new SheetError("Файл пустой");
  if (isZip(bytes)) {
    if (unzippedSize(bytes) > UNZIPPED_MAX) {
      throw new SheetError("Файл слишком большой внутри. Сохраните таблицу заново и повторите");
    }
    return readWorkbook(bytes);
  }
  if (isCfb(bytes)) return readWorkbook(bytes);
  return readText(bytes);
}

const isZip = (b: Buffer) => b.length >= 4 && b.readUInt32LE(0) === 0x04034b50;
const isCfb = (b: Buffer) =>
  b.length >= 8 && b.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));

/**
 * Сумма распакованных размеров по центральному каталогу ZIP. Каталог читаем
 * сами: так «бомба» отсекается до распаковки, а не после.
 */
export function unzippedSize(bytes: Buffer): number {
  const minEocd = 22;
  const from = Math.max(0, bytes.length - minEocd - 0xffff);
  let eocd = -1;
  for (let i = bytes.length - minEocd; i >= from; i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new SheetError("Файл повреждён: не получается открыть таблицу");
  const entries = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) {
      throw new SheetError("Файл повреждён: не получается открыть таблицу");
    }
    const size = bytes.readUInt32LE(offset + 24);
    // ZIP64 (0xFFFFFFFF) — таблица таких размеров нам не нужна.
    if (size === 0xffffffff) return Number.POSITIVE_INFINITY;
    total += size;
    offset +=
      46 +
      bytes.readUInt16LE(offset + 28) +
      bytes.readUInt16LE(offset + 30) +
      bytes.readUInt16LE(offset + 32);
  }
  return total;
}

function readWorkbook(bytes: Buffer): Sheet {
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(bytes, {
      type: "buffer",
      // Не dense: память — по заполненным ячейкам, а не по ширине листа.
      dense: false,
      cellDates: false,
      cellHTML: false,
      cellStyles: false,
      sheetRows: ROWS_READ_MAX,
      bookVBA: false,
    });
  } catch {
    throw new SheetError(
      "Не получилось открыть файл. Сохраните его в Excel как «Книга Excel (.xlsx)» и повторите",
    );
  }
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    if (sheet === undefined) continue;
    const rows = denseRows(sheet);
    if (rows.some((row) => row.some((cell) => cell.text !== ""))) {
      const hidden = (sheet["!rows"] ?? []).filter((r) => r?.hidden).length;
      return { rows, hiddenRows: hidden };
    }
  }
  throw new SheetError("В файле нет ни одной заполненной строки");
}

function denseRows(sheet: XLSX.WorkSheet): Cell[][] {
  const rows: Cell[][] = [];
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    if (c >= COLUMNS_MAX || r >= ROWS_READ_MAX) continue;
    const cell = toCell(sheet[address] as XLSX.CellObject);
    if (cell.text === "" && cell.num === null) continue;
    const row = rows[r] ?? [];
    rows[r] = row;
    while (row.length < c) row.push(EMPTY);
    row[c] = cell;
  }
  for (let r = 0; r < rows.length; r++) rows[r] ??= [];
  // Объединение по вертикали (одна ячейка на несколько строк) — значение во все строки.
  for (const merge of sheet["!merges"] ?? []) {
    if (merge.s.c !== merge.e.c || merge.s.c >= COLUMNS_MAX) continue;
    const top = rows[merge.s.r]?.[merge.s.c];
    if (top === undefined || top.text === "") continue;
    for (let r = merge.s.r + 1; r <= Math.min(merge.e.r, ROWS_READ_MAX - 1); r++) {
      const row = rows[r] ?? [];
      rows[r] = row;
      while (row.length <= merge.s.c) row.push(EMPTY);
      row[merge.s.c] = top;
    }
  }
  return rows;
}

function toCell(cell: XLSX.CellObject | undefined): Cell {
  if (cell === undefined || cell.v === undefined || cell.v === null) return EMPTY;
  if (cell.t === "e") return { text: clean(String(cell.w ?? "#ОШИБКА")), num: null, error: true };
  if (cell.t === "n") {
    const num = typeof cell.v === "number" ? cell.v : Number(cell.v);
    return {
      text: clean(cell.w ?? String(num)),
      num: Number.isFinite(num) ? num : null,
      error: false,
    };
  }
  if (cell.t === "b") return { text: cell.v ? "да" : "нет", num: null, error: false };
  return { text: clean(String(cell.w ?? cell.v)), num: null, error: false };
}

// ------------------------------------------------------------------ CSV и TXT

/** Байты → текст: BOM, затем строгий UTF-8, иначе Windows-1251 (русский Excel). */
export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

/** Разбор CSV по RFC 4180: кавычки, «""» внутри, перенос строки внутри кавычек. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      // Колонки сверх COLUMNS_MAX не храним (строка «;;;;…» на 20 МБ).
      if (row.length < COLUMNS_MAX) row.push(field.slice(0, FIELD_MAX));
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      if (row.length < COLUMNS_MAX) row.push(field.slice(0, FIELD_MAX));
      rows.push(row);
      row = [];
      field = "";
      if (rows.length >= ROWS_READ_MAX) return rows;
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    if (row.length < COLUMNS_MAX) row.push(field.slice(0, FIELD_MAX));
    rows.push(row);
  }
  return rows;
}

/** Разделитель — тот, что даёт одинаковое число колонок (больше одной) в первых строках. */
export function detectDelimiter(text: string): string {
  const sample = text
    .slice(0, 64 * 1024)
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .slice(0, 20)
    .join("\n");
  let best = { delimiter: ";", score: -1 };
  for (const delimiter of [";", "\t", ","]) {
    const counts = parseDelimited(sample, delimiter).map((r) => r.length);
    if (counts.length === 0) continue;
    const top = mode(counts);
    if (top < 2) continue;
    const same = counts.filter((c) => c === top).length;
    const score = same * 100 + top;
    if (score > best.score) best = { delimiter, score };
  }
  return best.delimiter;
}

function mode(values: number[]): number {
  const seen = new Map<number, number>();
  for (const v of values) seen.set(v, (seen.get(v) ?? 0) + 1);
  let top = 0;
  let topCount = 0;
  for (const [value, count] of seen) {
    if (count > topCount || (count === topCount && value > top)) {
      top = value;
      topCount = count;
    }
  }
  return top;
}

function readText(bytes: Buffer): Sheet {
  const text = decodeText(bytes);
  // Двоичный мусор под видом текста (управляющие символы) — не таблица.
  if (
    [...text.slice(0, 4000)].some((ch) => {
      const c = ch.charCodeAt(0);
      return c < 9 || (c > 13 && c < 32);
    })
  ) {
    throw new SheetError("Это не таблица. Подойдут файлы Excel (.xlsx, .xls), .ods или .csv");
  }
  const rows = parseDelimited(text, detectDelimiter(text)).map((row) =>
    row.map((value): Cell => ({ text: clean(value), num: null, error: false })),
  );
  if (!rows.some((row) => row.some((cell) => cell.text !== ""))) {
    throw new SheetError("В файле нет ни одной заполненной строки");
  }
  return { rows, hiddenRows: 0 };
}
