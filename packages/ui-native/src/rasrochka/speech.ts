// Текст для читалки. На экране суммы написаны как `7 100 ₽` (разряды через
// неразрывный пробел), а VoiceOver/TalkBack читают это «семь сто знак рубля».
// Поэтому в подписях для читалки суммы заменяются словами из @rasrochka/core
// («7100 рублей»), а прочие числа с разрядами пишутся слитно.

import { rubAccessibilityLabel } from "@rasrochka/core";

const NB = " ";
const MINUS = "−";

// [−]12 345[,67] ₽ — ровно так, как пишет formatRub.
const RUB = new RegExp(`(${MINUS})?(\\d{1,3}(?:${NB}\\d{3})*)(?:,(\\d{2}))?${NB}₽`, "g");
const GROUPED = new RegExp(`\\d{1,3}(?:${NB}\\d{3})+`, "g");

export function speakable(text: string): string {
  return text
    .replace(RUB, (_match, minus: string | undefined, rub: string, kop: string | undefined) => {
      const abs = BigInt(rub.replaceAll(NB, "")) * 100n + BigInt(kop ?? "0");
      return rubAccessibilityLabel(minus ? -abs : abs);
    })
    .replace(GROUPED, (digits) => digits.replaceAll(NB, ""));
}
