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

/** Условия, подходящие товару по цене (включённые). */
export function applicableTariffs(tariffs: TariffDto[], priceKop: number): TariffDto[] {
  return tariffs.filter(
    (t) => t.isActive && priceKop >= t.priceMinKop && priceKop <= t.priceMaxKop,
  );
}

export function fromPayment(tariffs: TariffDto[], priceKop: number): FromPayment | null {
  const price = BigInt(priceKop);
  let best: { tariff: TariffDto; low: LowestMonthly } | null = null;
  for (const tariff of applicableTariffs(tariffs, priceKop)) {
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
