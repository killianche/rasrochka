// Значения ячеек → поля товара (research/05 §3.6). Каждая функция возвращает
// либо значение, либо понятный текст «что не так и что сделать» — не догадку.
import { MONEY_MAX_KOP } from "@rasrochka/contracts";
import type { Cell } from "./sheet";

export type Parsed<T> = { ok: true; value: T } | { ok: false; text: string };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = (text: string): Parsed<never> => ({ ok: false, text });

/** Невидимые и управляющие символы (как в register_org, 0002) — убираем. */
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;
/** Все виды пробелов, в т. ч. неразрывные U+00A0 и узкие U+202F. */
const SPACES = /[\s\u00a0\u2007\u202f]+/g;

/** Текст ячейки: без невидимых символов, пробелы подряд — одним. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(HIDDEN, (ch) => (ch === "\n" ? ch : ""))
    .replace(/[ \u00a0\u2007\u202f]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

/**
 * Цена: «45 990», «45 990,00 ₽», «45990.00», «45 990 руб.», число из Excel.
 * Запятая или точка с ровно двумя цифрами в конце — копейки; «45,990» —
 * неоднозначно: ошибка, а не догадка.
 */
export function parsePrice(cell: Cell): Parsed<number> {
  if (cell.error) return fail("В ячейке ошибка формулы. Впишите цену числом, например 45990");
  let kop: number;
  if (cell.num !== null) {
    kop = Math.round(cell.num * 100);
    // 45989.999999 из формулы — до копейки; больше двух знаков по смыслу — ошибка.
    if (Math.abs(cell.num * 100 - kop) > 0.1) {
      return fail(
        "В цене больше двух знаков после запятой. Оставьте рубли и копейки, например 45990,50",
      );
    }
  } else {
    const text = cell.text
      .toLowerCase()
      .replace(SPACES, "")
      .replace(/(₽|руб\.?|р\.|р$|rub)/g, "");
    if (text === "") return fail("Нет цены. Впишите цену при оплате сразу, например 45990");
    const money = /^(\d+)(?:[.,](\d{2}))?$/.exec(text);
    if (money === null) {
      if (/^\d{1,3}([.,]\d{3})+$/.test(text)) {
        return fail(
          `Не понятно, сколько это: «${cell.text}». Напишите цену без точек и запятых, например 45990`,
        );
      }
      return fail(
        `Не получилось прочитать цену «${cell.text}». Оставьте только число, например 45990`,
      );
    }
    kop = Number(money[1]) * 100 + Number(money[2] ?? 0);
  }
  if (kop < 100) return fail("Цена меньше 1 ₽. Проверьте: впишите цену в рублях");
  if (kop > MONEY_MAX_KOP) return fail("Цена больше 1 млрд ₽. Проверьте цену");
  return ok(kop);
}

/**
 * Штрихкод: 8–14 цифр. Число из Excel читаем по значению (14 цифр double
 * держит точно); «4,6E+12» в тексте — Excel испортил: просим сделать колонку
 * текстовой.
 */
export function parseBarcode(cell: Cell): Parsed<string | null> {
  // Показанный текст — первым: в нём сохраняются ведущие нули (0123456789012).
  const shown = cell.text.replace(SPACES, "");
  if (/^\d{8,14}$/.test(shown)) return ok(shown);
  if (cell.num !== null && Number.isInteger(cell.num) && cell.num > 0) {
    const digits = String(cell.num);
    if (/^\d{8,14}$/.test(digits)) return ok(digits);
  }
  const text = cell.text.replace(SPACES, "");
  if (text === "") return ok(null);
  if (/e\+?\d+$/i.test(text)) {
    return fail("Excel испортил штрихкод (4,6E+12). Сделайте колонку текстовой и загрузите снова");
  }
  if (!/^\d{8,14}$/.test(text))
    return fail("Штрихкод — от 8 до 14 цифр, как под полосками на коробке");
  return ok(text);
}

/** Артикул: как видно в ячейке, пробелы по краям и подряд — одним. */
export function parseSku(cell: Cell): Parsed<string | null> {
  // Длинный числовой артикул Excel показывает как «1,23457E+12» — берём само число.
  const exact =
    cell.num !== null && Number.isSafeInteger(cell.num) && /e[+-]?\d+$/i.test(cell.text)
      ? String(cell.num)
      : null;
  const text = exact ?? cleanText(cell.text).replace(/\n/g, " ");
  if (text === "") return ok(null);
  if ([...text].length > 40) return fail("Артикул длиннее 40 символов. Сократите его");
  return ok(text);
}

export function parseTitle(cell: Cell): Parsed<string> {
  const text = cleanText(cell.text).replace(/\n/g, " ");
  if (text === "") return fail("Нет названия. Впишите, как на ценнике: бренд, модель, цвет");
  if ([...text].length > 200) return fail("Название длиннее 200 символов. Сократите его");
  return ok(text);
}

/** Описание: без HTML (выгрузки с сайтов), до 5 000 символов (длиннее — обрезаем). */
export function parseDescription(cell: Cell): { value: string | null; cut: boolean } {
  const text = cleanText(
    cell.text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li)>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"'),
  ).replace(/\n{3,}/g, "\n\n");
  if (text === "") return { value: null, cut: false };
  const chars = [...text];
  return chars.length > 5000
    ? { value: chars.slice(0, 5000).join(""), cut: true }
    : { value: text, cut: false };
}

export type StockStatus = "in_stock" | "on_order" | "out";

const norm = (text: string) => text.toLowerCase().replace(/ё/g, "е").replace(SPACES, " ").trim();

/** Наличие: слова или число (больше 0 — в наличии, 0 — нет). Пусто — не меняем. */
export function parseStock(cell: Cell): Parsed<StockStatus | null> {
  if (cell.num !== null) return ok(cell.num > 0 ? "in_stock" : "out");
  const text = norm(cell.text);
  if (text === "") return ok(null);
  if (/^\d+([.,]\d+)?$/.test(text))
    return ok(Number(text.replace(",", ".")) > 0 ? "in_stock" : "out");
  if (/^(в наличии|есть|да|\+|в наличие|имеется|много|yes|in stock|true)$/.test(text))
    return ok("in_stock");
  if (/^(под заказ|на заказ|заказ|ожидается|предзаказ|on order|order)$/.test(text))
    return ok("on_order");
  if (/^(нет|нет в наличии|нету|-|—|0|отсутствует|no|out|false|out of stock)$/.test(text))
    return ok("out");
  return fail("Наличие — «в наличии», «под заказ» или «нет»");
}

/** Рассрочка: да / нет. Пусто — не меняем (у нового товара — да). */
export function parseInstallment(cell: Cell): Parsed<boolean | null> {
  const text = norm(cell.text);
  if (text === "") return ok(null);
  if (/^(да|\+|1|yes|true|можно|есть)$/.test(text)) return ok(true);
  if (/^(нет|-|—|0|no|false|нельзя)$/.test(text)) return ok(false);
  return fail("Рассрочка — «да» или «нет»");
}

/** Ссылки на фото: через запятую, «;», пробел или с новой строки; до 10. */
export function parsePhotos(cell: Cell): { urls: string[]; problems: string[] } {
  const parts = cell.text
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  const urls: string[] = [];
  const problems: string[] = [];
  for (const part of parts) {
    if (/^[a-z]:\\|^\\\\|^file:/i.test(part)) {
      problems.push(
        "Это путь на вашем компьютере, а нужна ссылка из интернета. Фото с компьютера добавьте архивом или папкой после загрузки",
      );
      continue;
    }
    let url: URL;
    try {
      url = new URL(part);
    } catch {
      problems.push(`Не ссылка: «${part.slice(0, 60)}». Нужна ссылка вида https://…`);
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      problems.push("Нужна ссылка вида https://…");
      continue;
    }
    if (part.length > 2000) {
      problems.push("Ссылка на фото слишком длинная");
      continue;
    }
    if (!urls.includes(url.href)) urls.push(url.href);
  }
  if (urls.length > 10) problems.push("Больше 10 фото — загрузим первые 10");
  return { urls: urls.slice(0, 10), problems };
}
