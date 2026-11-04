// Текст ошибки денежного действия и подпись кнопки повтора — одни для приёма,
// сторно и решения по «я оплатил» (разбор цикла 6, В-10). Ключ повтора у окна
// один, поэтому «Повторить» не создаст второй платёж.
import { t } from "@rasrochka/texts";
import { ApiFailure, isUnknownOutcome } from "@/api/errors";

/** Что написать под кнопкой; сторно — свой текст повтора (не «второго платежа»). */
export function moneyErrorText(error: unknown, action: "payment" | "reverse" = "payment"): string {
  if (isUnknownOutcome(error)) {
    return action === "reverse" ? t.payments.unknownOutcomeReverse : t.payments.unknownOutcome;
  }
  return error instanceof ApiFailure ? error.message : t.common.somethingWrongRetry;
}

/** Кнопка после «не знаем, прошло ли»: «Повторить», иначе — своя подпись. */
export const retryLabel = (error: unknown, label: string): string =>
  isUnknownOutcome(error) ? t.common.retry : label;
