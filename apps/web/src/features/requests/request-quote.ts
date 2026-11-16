// Сколько выйдет по заявке (этап 8 «Сейфа», FINANCE.md §5 «Заявки»): цена, взнос и
// срок покупателя → ядро считает по действующим тарифам магазина, как калькулятор,
// и берёт вариант с наименьшим платежом. Взнос покупателя не проходит по условиям
// (часто «без взноса», а условия требуют взнос) — считаем с наименьшим взносом
// условий и помечаем это: магазин сразу видит, сколько попросить. Срок не выбран
// или ни одни условия не подходят по цене и сроку — null.
import { CoreError, type Quote, quoteTariff, tariffFromKop } from "@rasrochka/core";
import type { OrgRequest, TariffDto } from "@/api/adapter";

export interface RequestQuote {
  quote: Quote;
  /** Взнос покупателя не подошёл — посчитано с наименьшим взносом условий. */
  downRaised: boolean;
}

type Ask = Pick<OrgRequest, "priceKop" | "termMonths" | "downKind" | "downKop">;

/**
 * Лучшие условия: со взносом покупателя — наименьший платёж; без него (взнос
 * наименьший по условиям) — наименьший взнос, при равенстве — платёж (ревью ed7eecb:
 * магазину надо просить как можно меньший взнос).
 */
function best(
  tariffs: readonly TariffDto[],
  price: bigint,
  termMonths: number,
  down: bigint | undefined,
): Quote | null {
  let top: Quote | null = null;
  for (const tariff of tariffs) {
    if (!tariff.isActive) continue;
    try {
      const q = quoteTariff(
        tariffFromKop(tariff),
        down === undefined ? { price, termMonths } : { price, termMonths, down },
      );
      const better =
        top === null ||
        (down === undefined && q.down !== top.down ? q.down < top.down : q.regular < top.regular);
      if (better) top = q;
    } catch (error) {
      // Цена вне условий, срока нет, взнос не по правилам — эти условия не подходят.
      if (!(error instanceof CoreError)) throw error;
    }
  }
  return top;
}

export function requestQuote(
  tariffs: readonly TariffDto[] | undefined,
  r: Ask,
): RequestQuote | null {
  if (!tariffs || r.priceKop === null || r.termMonths === null) return null;
  const price = BigInt(r.priceKop);
  const asked = r.downKind === "none" ? 0n : r.downKop === null ? undefined : BigInt(r.downKop);
  if (asked !== undefined) {
    const exact = best(tariffs, price, r.termMonths, asked);
    if (exact) return { quote: exact, downRaised: false };
  }
  // Взнос не указан или не подошёл — наименьший взнос условий.
  const least = best(tariffs, price, r.termMonths, undefined);
  return least ? { quote: least, downRaised: asked !== undefined } : null;
}
