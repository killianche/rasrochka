// Цена и график договора — ядром (packages/core), по снимку условий рассрочки:
// тот же расчёт, что в калькуляторе. База потом сверяет арифметику и сумму
// графика (0015, app_contract_check), но формулу знает только ядро.

import type { ContractDraftBody, TariffDto } from "@rasrochka/contracts";
import {
  CoreError,
  checkDumChr2026,
  type InstallmentRow,
  type Quote,
  quoteTariff,
  schedule,
  tariffFromKop,
} from "@rasrochka/core";

export interface ContractPricing {
  price: bigint;
  quote: Quote;
  rows: InstallmentRow[];
}

/** Цена договора — сумма товаров. */
export function itemsTotal(items: ContractDraftBody["items"]): bigint {
  return items.reduce((sum, item) => sum + BigInt(item.unitPriceKop) * BigInt(item.qty), 0n);
}

/** Котировка и график по условиям; CoreError — условия не подходят (срок, взнос, цена). */
export function priceContract(tariff: TariffDto, body: ContractDraftBody): ContractPricing {
  const price = itemsTotal(body.items);
  const quote = quoteTariff(tariffFromKop(tariff), {
    price,
    termMonths: body.termMonths,
    down: BigInt(body.downKop),
  });
  return { price, quote, rows: schedule(quote, body.firstDueDate) };
}

/** Доля наценки от цены, bp — для строки «= X % от цены товара» (ДУМ ЧР 2026). */
export function markupShareBp(price: bigint, markup: bigint, termMonths: number): number {
  return checkDumChr2026({ price, markup, termMonths }).shareOfPriceBp;
}

export { CoreError };

/** Для базы: условия, товары и график черновика (функции 0015). */
export function draftPayload(tariff: TariffDto, body: ContractDraftBody, p: ContractPricing) {
  const day = Number(body.firstDueDate.slice(8, 10));
  return {
    terms: {
      tariffId: tariff.id,
      tariffSnapshot: tariff,
      cashPrice: p.price.toString(),
      downPayment: p.quote.down.toString(),
      markupAmount: p.quote.markup.toString(),
      termMonths: body.termMonths,
      paymentDay: day,
      firstDueDate: body.firstDueDate,
      clauses: Object.fromEntries(body.clauses.map((key) => [key, true])),
    },
    items: body.items.map((item) => ({
      productId: item.productId ?? null,
      name: item.name,
      serial: item.serial ?? null,
      qty: item.qty,
      unitPrice: String(item.unitPriceKop),
    })),
    schedule: p.rows.map((r) => ({ seq: r.seq, due: r.due, amount: r.amount.toString() })),
  };
}
