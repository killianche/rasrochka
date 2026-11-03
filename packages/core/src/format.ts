// Показ денег. Вход — целые копейки (bigint), никаких float.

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

/** Форма слова после числа: 1 рубль, 2 рубля, 5 рублей. */
function plural(n: bigint, one: string, few: string, many: string): string {
  const mod100 = n % 100n;
  const mod10 = n % 10n;
  if (mod100 >= 11n && mod100 <= 14n) return many;
  if (mod10 === 1n) return one;
  if (mod10 >= 2n && mod10 <= 4n) return few;
  return many;
}

/**
 * Подпись для VoiceOver/TalkBack: число без разрядных пробелов, чтобы читалка
 * произнесла его целиком, и слово в нужной форме: «52468 рублей», «1 рубль 1 копейка».
 */
export function rubAccessibilityLabel(kop: bigint): string {
  const { negative, rub, rest } = splitKop(kop);
  const rubText = `${rub} ${plural(rub, "рубль", "рубля", "рублей")}`;
  const kopText = rest === 0n ? "" : ` ${rest} ${plural(rest, "копейка", "копейки", "копеек")}`;
  return `${negative ? "минус " : ""}${rubText}${kopText}`;
}
