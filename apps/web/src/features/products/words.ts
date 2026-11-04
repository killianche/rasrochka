// Слова при числах для товаров: «у 1 товара», «у 21 товара», «у 5 товаров».
// Сами слова — в каталоге текстов (D-073); здесь — прежние имена для экранов.
import { t } from "@rasrochka/texts";

/** Родительный падеж после «у», «из»: товара / товаров. */
export const productsGenitive = (n: number): string => t.products.words.genitive(n);

/** Именительный: «1 товар», «3 товара», «5 товаров». */
export const productsWord = (n: number): string => t.products.words.nominative(n);

/** «1 файл», «3 файла», «5 файлов». */
export const filesWord = (n: number): string => t.photos.words.files(n);

/** После «для»: «для 1 файла», «для 5 файлов». */
export const filesGenitive = (n: number): string => t.photos.words.filesGenitive(n);
