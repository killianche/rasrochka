// «От X ₽ в месяц» у товара (D-053, D-054): среди включённых условий магазина,
// в чьи границы цены попадает товар, — самый маленький обычный платёж при
// минимальном взносе. Рядом всегда срок, взнос и наценка того же варианта.
import {
  type LowestMonthly,
  lowestMonthly,
  type Quote,
  quoteTariff,
  tariffFromKop,
} from "@rasrochka/core";
import type { TariffDto } from "@/api/adapter";

export interface FromPayment {
  tariffName: string;
  quote: Quote;
}

/**
 * Условия, подходящие товару (включённые, по цене). Товар выбран в особых
 * условиях — считаются только они, общие к нему не применяются (D-068);
 * иначе — все условия «для всех товаров». Без товара (калькулятор по цене) —
 * только общие.
 */
export function applicableTariffs(
  tariffs: TariffDto[],
  priceKop: number,
  productTariffIds: readonly string[] = [],
): TariffDto[] {
  const active = tariffs.filter((t) => t.isActive);
  const special = active.filter(
    (t) => t.appliesTo === "selected" && productTariffIds.includes(t.id),
  );
  const pool = special.length > 0 ? special : active.filter((t) => t.appliesTo !== "selected");
  return pool.filter((t) => priceKop >= t.priceMinKop && priceKop <= t.priceMaxKop);
}

export function fromPayment(
  tariffs: TariffDto[],
  priceKop: number,
  productTariffIds: readonly string[] = [],
): FromPayment | null {
  const price = BigInt(priceKop);
  let best: { tariff: TariffDto; low: LowestMonthly } | null = null;
  for (const tariff of applicableTariffs(tariffs, priceKop, productTariffIds)) {
    const low = lowestMonthly(tariffFromKop(tariff), price);
    if (low !== null && (best === null || low.regular < best.low.regular)) best = { tariff, low };
  }
  if (best === null) return null;
  const quote = quoteTariff(tariffFromKop(best.tariff), {
    price,
    termMonths: best.low.termMonths,
    down: best.low.down,
  });
  return { tariffName: best.tariff.name, quote };
}
