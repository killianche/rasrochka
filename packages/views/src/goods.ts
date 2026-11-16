// Короткое название товара для строк и стопок кабинета (5б «Сейфа», разбор
// docs/reviews/2026-11-15-seyf-data-audit.md): «iPhone 16 Pro, 256 ГБ» →
// «iPhone 16 Pro». Полное название — в договоре и каталоге. Отдельного поля
// «короткое название» в каталоге нет: режем по первой запятой, скобке или
// косой черте, длинное — по слову.

/** Сколько знаков помещается в строку стопки на телефоне рядом с суммой. */
export const GOODS_SHORT_MAX = 28;

const CUT = /\s*[,(/]|\s+[—–-]\s+/;

export function shortGoodsName(name: string): string {
  const full = name.trim();
  const head = full.split(CUT)[0]?.trim() ?? "";
  // Запятая в самом начале — резать нечего, оставляем как есть.
  const base = head === "" ? full : head;
  if (base.length <= GOODS_SHORT_MAX) return base;
  const room = base.slice(0, GOODS_SHORT_MAX);
  const space = room.lastIndexOf(" ");
  return `${(space > 0 ? room.slice(0, space) : room).trimEnd()}…`;
}
