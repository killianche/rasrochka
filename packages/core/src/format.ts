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
 * Подпись для VoiceOver/TalkBack: число без разрядных пробелов, чтобы читалка
 * произнесла его целиком, и слово в нужной форме: «52468 рублей», «1 рубль 1 копейка».
 */
export function rubAccessibilityLabel(kop: bigint): string {
  const { negative, rub, rest } = splitKop(kop);
  const rubText = `${rub} ${t.core.money.rubles(rub)}`;
  const kopText = rest === 0n ? "" : ` ${rest} ${t.core.money.kopecks(rest)}`;
  return `${negative ? `${t.core.money.minus} ` : ""}${rubText}${kopText}`;
}
