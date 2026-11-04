// Слова при числах: «3 месяца», «6 месяцев», «21 месяц».
import { t } from "@rasrochka/texts";

export const monthsWord = (n: number): string => t.tariffs.monthWord(n);
