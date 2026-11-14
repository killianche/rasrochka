// «от X ₽/мес» у товара витрины (фаза 3, docs/07): среди включённых условий
// магазина, в чьи границы цены попадает товар, — самый маленький обычный
// платёж при минимальном взносе. Расчёт — ядро (lowestMonthly, tariffFromKop),
// выбор условий — то же правило D-068, что у кабинета
// (apps/web/src/features/products/from-payment.ts): товар в особых условиях —
// считаются только они, иначе — условия «для всех товаров».
import { quoteAllTerms, type TariffKop, tariffFromKop } from "@rasrochka/core";

/** Условия магазина из базы (app_catalog_tariff, 0050). */
export interface CatalogTariff extends TariffKop {
  id: string;
  orgId: string;
  appliesTo: "all" | "selected";
  /** Сколько поручителей просят условия (0 — без поручителя, D-125). */
  guarantorsRequired?: number;
}

export interface FromMonthly {
  monthlyKop: number;
  termMonths: number;
  downKop: number;
}

/**
 * Условия, которые витрина считает для товара (D-068): товар в особых
 * условиях — только они, иначе — «для всех товаров»; цена в границах.
 * null — товар в особых условиях, но все они с наценкой фиксированной суммой:
 * витрина их не считает, а общие к товару не применяются — честнее «уточните
 * в магазине», чем чужая цифра. zeroDown — только условия, где первый взнос
 * может быть нулевым, noGuarantor — только без поручителя (как фильтры в
 * базе, app_catalog_tariff_fits 0069).
 */
function catalogPool(
  tariffs: readonly CatalogTariff[],
  priceKop: number,
  productTariffIds: readonly string[],
  zeroDown: boolean,
  noGuarantor: boolean,
): CatalogTariff[] | null {
  const special = tariffs.filter(
    (t) => t.appliesTo === "selected" && productTariffIds.includes(t.id),
  );
  if (productTariffIds.length > 0 && special.length === 0) return null;
  const pool = special.length > 0 ? special : tariffs.filter((t) => t.appliesTo !== "selected");
  return pool.filter(
    (t) =>
      priceKop >= t.priceMinKop &&
      priceKop <= t.priceMaxKop &&
      (!zeroDown || t.allowZeroDown || t.downMinBp === 0) &&
      (!noGuarantor || (t.guarantorsRequired ?? 0) === 0),
  );
}

export interface CatalogPlan extends FromMonthly {
  /** Последний платёж: без «равных платежей» бывает меньше обычного. */
  lastKop: number;
  totalKop: number;
}

/**
 * Калькулятор товара: для каждого срока — вариант при наименьшем взносе
 * (ядро, quoteAllTerms) по лучшему из условий: меньше платёж в месяц, при
 * равном — меньше взнос, затем меньше всего за товар. Сроки по возрастанию.
 */
export function catalogPlans(
  tariffs: readonly CatalogTariff[],
  priceKop: number,
  productTariffIds: readonly string[],
  zeroDown = false,
  noGuarantor = false,
): CatalogPlan[] {
  const pool = catalogPool(tariffs, priceKop, productTariffIds, zeroDown, noGuarantor);
  if (pool === null) return [];
  const price = BigInt(priceKop);
  const byTerm = new Map<number, CatalogPlan>();
  const better = (a: CatalogPlan, b: CatalogPlan) =>
    a.monthlyKop !== b.monthlyKop
      ? a.monthlyKop < b.monthlyKop
      : a.downKop !== b.downKop
        ? a.downKop < b.downKop
        : a.totalKop < b.totalKop;
  for (const tariff of pool) {
    for (const option of quoteAllTerms(tariffFromKop(tariff), price)) {
      if (!option.ok) continue;
      const { regular, last, down, total } = option.quote;
      const plan: CatalogPlan = {
        termMonths: option.termMonths,
        monthlyKop: Number(regular),
        lastKop: Number(last),
        downKop: Number(down),
        totalKop: Number(total),
      };
      const was = byTerm.get(plan.termMonths);
      if (was === undefined || better(plan, was)) byTerm.set(plan.termMonths, plan);
    }
  }
  return [...byTerm.values()].sort((a, b) => a.termMonths - b.termMonths);
}

/**
 * «от X ₽/мес» — самый маленький платёж среди вариантов калькулятора: число
 * на карточке всегда совпадает с одним из сроков в товаре.
 */
export function fromMonthly(
  tariffs: readonly CatalogTariff[],
  priceKop: number,
  productTariffIds: readonly string[],
  zeroDown = false,
  noGuarantor = false,
): FromMonthly | null {
  let best: CatalogPlan | null = null;
  for (const plan of catalogPlans(tariffs, priceKop, productTariffIds, zeroDown, noGuarantor)) {
    if (best === null || plan.monthlyKop < best.monthlyKop) best = plan;
  }
  return best === null
    ? null
    : { monthlyKop: best.monthlyKop, termMonths: best.termMonths, downKop: best.downKop };
}
