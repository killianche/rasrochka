// Сумма из поля и значение поля — ядро (@rasrochka/core: parseRubInput,
// rubInputText), одно на кабинет и приложение покупателя. Здесь — числа
// копеек для форм кабинета.
import { parseRubInput, rubInputText } from "@rasrochka/core";

/** «7 100», «7100,50», «7 100 ₽» → копейки. null — не сумма. */
export function parseMoneyKop(text: string): number | null {
  const kop = parseRubInput(text);
  return kop === null ? null : Number(kop);
}

/** 710000 → «7 100», 710050 → «7 100,50» — значение поля без знака ₽. */
export const moneyText = (kop: number): string => rubInputText(BigInt(kop));
