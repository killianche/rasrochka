// Заявка в магазин (D-105): сроки магазина из карточки товара и строка
// пожелания «12 мес · без взноса» — общие у карточки, экрана заявки и «Моих заявок».
import { t } from "@rasrochka/texts";
import type { CatalogProduct, MyRequest } from "@/api/queries";
import { rub } from "@/format";

/** Сроки магазина для товара: из вариантов с взносом и без, по возрастанию. */
export function storeTerms(p: CatalogProduct): number[] {
  return [...new Set([...p.plans, ...p.zeroDownPlans].map((x) => x.termMonths))].sort(
    (a, b) => a - b,
  );
}

/** «Можно без взноса»: у магазина есть вариант с нулевым взносом. */
export function zeroDownAllowed(p: CatalogProduct): boolean {
  return p.zeroDownPlans.length > 0 || p.plans.some((x) => x.downKop === 0);
}

/** Удобный срок и взнос одной строкой: «12 мес · без взноса», «6 мес · внесу 10 000 ₽». */
export function wishText(r: Pick<MyRequest, "termMonths" | "downKind" | "downKop">): string {
  const W = t.requests.wish;
  const term = r.termMonths === null ? W.noTerm : W.term(r.termMonths);
  const down =
    r.downKind === "none" ? W.none : r.downKop === null ? W.part : W.partAmount(rub(r.downKop));
  return W.join(term, down);
}
