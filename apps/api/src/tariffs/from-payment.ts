// «от X ₽/мес» у товара витрины (фаза 3, docs/07): среди включённых условий
// магазина, в чьи границы цены попадает товар, — самый маленький обычный
// платёж при минимальном взносе. Расчёт — ядро (lowestMonthly, tariffFromKop),
// выбор условий — то же правило D-068, что у кабинета
// (apps/web/src/features/products/from-payment.ts): товар в особых условиях —
// считаются только они, иначе — условия «для всех товаров».
import { lowestMonthly, type TariffKop, tariffFromKop } from "@rasrochka/core";

/** Условия магазина из базы (app_catalog_tariff, 0050). */
export interface CatalogTariff extends TariffKop {
  id: string;
  orgId: string;
  appliesTo: "all" | "selected";
}

export interface FromMonthly {
  monthlyKop: number;
  termMonths: number;
  downKop: number;
}

export function fromMonthly(
  tariffs: readonly CatalogTariff[],
  priceKop: number,
  productTariffIds: readonly string[],
): FromMonthly | null {
  const special = tariffs.filter(
    (t) => t.appliesTo === "selected" && productTariffIds.includes(t.id),
  );
  // Товар в особых условиях (только включённые, 0051), но все они — с наценкой
  // фиксированной суммой: витрина их не считает, а общие к товару не применяются
  // (D-068) — честнее «уточните в магазине», чем чужая цифра.
  if (productTariffIds.length > 0 && special.length === 0) return null;
  const pool = special.length > 0 ? special : tariffs.filter((t) => t.appliesTo !== "selected");
  const price = BigInt(priceKop);
  let best: FromMonthly | null = null;
  for (const tariff of pool) {
    if (priceKop < tariff.priceMinKop || priceKop > tariff.priceMaxKop) continue;
    const low = lowestMonthly(tariffFromKop(tariff), price);
    if (low !== null && (best === null || Number(low.regular) < best.monthlyKop)) {
      best = {
        monthlyKop: Number(low.regular),
        termMonths: low.termMonths,
        downKop: Number(low.down),
      };
    }
  }
  return best;
}
