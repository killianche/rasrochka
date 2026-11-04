// Тариф в двух видах: строка базы (snake_case в JSON-столбцах, bigint) и тело
// API (camelCase, копейки числом). В ядро тело переводит tariffFromKop
// (@rasrochka/core) — тот же перевод, что в браузере.

import type { MarkupDto, QuoteDto, TariffBody, TariffDto } from "@rasrochka/contracts";
import type { Quote } from "@rasrochka/core";
import type { tariffs } from "../db/schema";

export type TariffRow = typeof tariffs.$inferSelect;
export type TariffInsert = typeof tariffs.$inferInsert;

const big = (value: number) => BigInt(value);

/** Тело API → столбцы базы (без org_id, id и sort). */
export function rowValues(body: TariffBody) {
  const markup = body.markup;
  return {
    name: body.name,
    description: body.description,
    isActive: body.isActive,
    priceMin: big(body.priceMinKop),
    priceMax: big(body.priceMaxKop),
    terms: [...body.terms].sort((a, b) => a - b),
    markupMode: markup.mode,
    markupTable: markup.mode === "table" ? markup.table : null,
    markupPerMonthBp: markup.mode === "per_month" ? markup.perMonthBp : null,
    markupLinear:
      markup.mode === "linear" ? { base_bp: markup.baseBp, per_month_bp: markup.perMonthBp } : null,
    markupRanges:
      markup.mode === "price_ranges"
        ? markup.ranges.map((r) => ({ from: r.fromKop, to: r.toKop, amounts: r.amountsKop }))
        : null,
    minMarkup: big(body.minMarkupKop),
    markupBase: body.markupBase,
    downMinBp: body.downMinBp,
    downMaxBp: body.downMaxBp,
    allowZeroDown: body.allowZeroDown,
    paymentRound: big(body.paymentRoundKop),
    equalPayments: body.equalPayments,
    graceDays: body.graceDays,
    allocationOrder: body.allocationOrder,
    guarantorsRequired: body.guarantorsRequired,
    appliesTo: body.appliesTo,
  } satisfies Partial<TariffInsert>;
}

/**
 * Строка базы → тело API. null — режим «fixed» (сумма вручную при оформлении):
 * такой тариф заранее не посчитать, в редактор и калькулятор он не попадает.
 */
export function toDto(row: TariffRow, productCount = 0): TariffDto | null {
  const markup = dtoMarkup(row);
  if (markup === null) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    sort: row.sort,
    terms: row.terms,
    markup,
    markupBase: row.markupBase,
    minMarkupKop: Number(row.minMarkup),
    priceMinKop: Number(row.priceMin),
    priceMaxKop: Number(row.priceMax),
    downMinBp: row.downMinBp,
    downMaxBp: row.downMaxBp,
    allowZeroDown: row.allowZeroDown,
    paymentRoundKop: Number(row.paymentRound) as TariffDto["paymentRoundKop"],
    equalPayments: row.equalPayments,
    graceDays: row.graceDays,
    allocationOrder: row.allocationOrder,
    guarantorsRequired: row.guarantorsRequired,
    appliesTo: row.appliesTo,
    productCount,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function dtoMarkup(row: TariffRow): MarkupDto | null {
  switch (row.markupMode) {
    case "table":
      return { mode: "table", table: row.markupTable ?? {} };
    case "per_month":
      return { mode: "per_month", perMonthBp: row.markupPerMonthBp ?? 0 };
    case "linear":
      return {
        mode: "linear",
        baseBp: row.markupLinear?.base_bp ?? 0,
        perMonthBp: row.markupLinear?.per_month_bp ?? 0,
      };
    case "price_ranges":
      return {
        mode: "price_ranges",
        ranges: (row.markupRanges ?? []).map((r) => ({
          fromKop: r.from,
          toKop: r.to,
          amountsKop: r.amounts,
        })),
      };
    case "fixed":
      return null;
  }
}

/** Котировка ядра → тело API. */
export function quoteDto(q: Quote): QuoteDto {
  return {
    priceKop: Number(q.price),
    downKop: Number(q.down),
    financedKop: Number(q.financed),
    markupKop: Number(q.markup),
    totalKop: Number(q.total),
    remainingKop: Number(q.remaining),
    regularKop: Number(q.regular),
    lastKop: Number(q.last),
    termMonths: q.termMonths,
    minDownKop: Number(q.minDown),
    maxDownKop: Number(q.maxDown),
  };
}
