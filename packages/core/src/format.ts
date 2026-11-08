// Показ денег. Вход — целые копейки (bigint), никаких float.
import { t } from "@rasrochka/texts";

const NBSP = " ";
const MINUS = "−";

/** Разряды через неразрывный пробел: 1200000 → «1 200 000». */
export function groupDigits(n: bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

function splitKop(kop: bigint): { negative: boolean; rub: bigint; rest: bigint } {
  const negative = kop < 0n;
  const abs = negative ? -kop : kop;
  return { negative, rub: abs / 100n, rest: abs % 100n };
}

/**
 * 5246800n → «52 468 ₽», 551880n → «5 518,80 ₽».
 * Копейки показываются, только если они есть; все пробелы неразрывные.
 */
export function formatRub(kop: bigint): string {
  const { negative, rub, rest } = splitKop(kop);
  const kopPart = rest === 0n ? "" : `,${rest.toString().padStart(2, "0")}`;
  return `${negative ? MINUS : ""}${groupDigits(rub)}${kopPart}${NBSP}₽`;
}

/**
 * Короткая сумма над столбиком и в плитке (цикл 11): до 10 000 ₽ — целыми
 * рублями («9 990 ₽»), до миллиона — тысячами («127 тыс ₽»), дальше —
 * миллионами с одной цифрой после запятой («1,2 млн ₽»). Округление к
 * ближайшему, только целые; полная сумма — в подписи для диктора.
 */
export function formatRubCompact(kop: bigint): string {
  const { negative, rub } = splitKop(kop + (kop < 0n ? -50n : 50n));
  const sign = negative ? MINUS : "";
  if (rub < 10_000n) return `${sign}${groupDigits(rub)}${NBSP}₽`;
  if (rub < 999_500n) {
    return `${sign}${groupDigits((rub + 500n) / 1000n)}${NBSP}${t.core.money.thousands}${NBSP}₽`;
  }
  const tenths = (rub + 50_000n) / 100_000n;
  const whole = tenths / 10n;
  const frac = tenths % 10n;
  const num = frac === 0n ? groupDigits(whole) : `${groupDigits(whole)},${frac}`;
  return `${sign}${num}${NBSP}${t.core.money.millions}${NBSP}₽`;
}

/**
 * Подпись для VoiceOver/TalkBack: число без разрядных пробелов, чтобы читалка
 * произнесла его целиком, и слово в нужной форме: «52468 рублей», «1 рубль 1 копейка».
 */
export function rubAccessibilityLabel(kop: bigint): string {
  const { negative, rub, rest } = splitKop(kop);
  const rubText = `${rub} ${t.core.money.rubles(rub)}`;
  const kopText = rest === 0n ? "" : ` ${rest} ${t.core.money.kopecks(rest)}`;
  return `${negative ? `${t.core.money.minus} ` : ""}${rubText}${kopText}`;
}

/**
 * Сумма, которую человек ввёл в поле: «7 100», «7100,50», «7 100 ₽» → копейки.
 * Пусто, ноль, больше 9 цифр рублей или мусор — null. Одна функция на кабинет
 * и приложение покупателя (раньше — apps/web/src/features/payments/money.ts).
 */
export function parseRubInput(text: string): bigint | null {
  const value = text.replace(/[\s  ₽]/g, "").replace(".", ",");
  const m = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(value);
  if (m === null) return null;
  const kop = BigInt(m[1] as string) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
  return kop > 0n ? kop : null;
}

/**
 * 12345678n → «123456.78», -5n → «-0.05» — рубли с копейками точкой для файла
 * Excel (выгрузка для бухгалтера, цикл 11): из целых копеек, без дробной
 * арифметики; ячейка получает Number этой строки — точное десятичное значение.
 */
export function rubDecimal(kop: bigint): string {
  const { negative, rub, rest } = splitKop(kop);
  return `${negative ? "-" : ""}${rub}.${rest.toString().padStart(2, "0")}`;
}

/** 710000n → «7 100», 710050n → «7 100,50» — значение поля суммы, без знака ₽. */
export function rubInputText(kop: bigint): string {
  const { rub, rest } = splitKop(kop);
  return rest === 0n ? groupDigits(rub) : `${groupDigits(rub)},${rest.toString().padStart(2, "0")}`;
}
