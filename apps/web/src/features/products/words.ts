// Слова при числах для товаров: «у 1 товара», «у 21 товара», «у 5 товаров».

/** Родительный падеж после «у», «из»: товара / товаров. */
export function productsGenitive(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? "товара" : "товаров";
}

/** Именительный: «1 товар», «3 товара», «5 товаров». */
export function productsWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "товар";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "товара";
  return "товаров";
}

/** «1 файл», «3 файла», «5 файлов». */
export function filesWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "файл";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "файла";
  return "файлов";
}

/** После «для»: «для 1 файла», «для 5 файлов». */
export function filesGenitive(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? "файла" : "файлов";
}
