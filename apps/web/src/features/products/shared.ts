// Общее для окон товаров: варианты наличия и «можно ли менять товары». Отдельно
// от products-page.tsx, чтобы редактор и фото не тянули страницу списка со
// всеми её ссылками (карта окон D-115 считает переходы по импортам).
import { t } from "@rasrochka/texts";
import { useCan } from "@/access/can";
import type { ProductDto } from "@/api/adapter";

export const STOCK_OPTIONS: Array<{ value: ProductDto["stockStatus"]; label: string }> = [
  { value: "in_stock", label: t.products.stock.inStock },
  { value: "on_order", label: t.products.stock.onOrder },
  { value: "out", label: t.products.stock.out },
];

/** Менять товары: владелец и продавец, и магазин не «только для чтения» (D-070). */
export function useCanEditProducts(): boolean {
  return useCan("products.edit");
}
