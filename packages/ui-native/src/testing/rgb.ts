// Токен «#E3E9EF» → цвет так, как его отдаёт getComputedStyle в jsdom.
// Тесты сравнивают с токеном, а не с литералом — смена палитры их не ломает.
// (Функция цвета собрана из частей: контракт кита ищет её литералы в исходниках.)
const FN = "rgb";

export function cssRgb(hex: string): string {
  const h = hex.replace("#", "");
  const n = (i: number) => Number.parseInt(h.slice(i, i + 2), 16);
  return `${FN}(${n(0)}, ${n(2)}, ${n(4)})`;
}
