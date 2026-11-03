// Тариф магазина целиком (04 §3, 03 US-03, D-043): котировка в границах
// тарифа, таблица калькулятора по всем срокам, честное «от X ₽/мес» и
// проверка тарифа перед сохранением. Суммы — копейки, доли — базисные пункты.

import { CoreError, type CoreErrorCode } from "../errors";
import { formatRub } from "../format";
import { RUB } from "../money";
import type { MarkupBase, MarkupRule, PriceRange } from "./markup";
import { downRange, type Quote, quote } from "./quote";

/**
 * Условия тарифа, нужные для расчёта. Режим «fixed» (сумма вручную) — свойство
 * договора, а не тарифа: по нему нельзя посчитать заранее, поэтому здесь его нет.
 */
export interface Tariff {
  /** Границы цены товара, копейки. */
  priceMin: bigint;
  priceMax: bigint;
  /** Разрешённые сроки, месяцев. */
  terms: readonly number[];
  rule: Exclude<MarkupRule, { mode: "fixed" }>;
  base: MarkupBase;
  /** Минимальная наценка, копейки, в целых рублях. */
  minMarkup: bigint;
  /** Первый взнос, bp от цены. */
  minDownBp: number;
  maxDownBp: number;
  allowZeroDown: boolean;
  /** Кратность платежа: 1, 10, 50 или 100 ₽ (в копейках). */
  paymentRound: bigint;
  equalPayments: boolean;
}

/** D-030: минимум 3 ежемесячных платежа; 60 месяцев — разумный предел сверху. */
export const TERM_MIN = 3;
export const TERM_MAX = 60;
/** Первый взнос — не больше 99 % цены: что-то должно остаться на рассрочку. */
export const DOWN_BP_MAX = 9_900;
/** Наценка за весь срок — не больше ×11 цены (100 000 bp): защита от опечатки. */
export const MARKUP_BP_MAX = 100_000;
/** Наценка в месяц — не больше 100 % (10 000 bp), как ограничивает база. */
const PER_MONTH_BP_MAX = 10_000;
export const PAYMENT_ROUNDS: readonly bigint[] = [RUB, 10n * RUB, 50n * RUB, 100n * RUB];

export interface TariffQuoteRequest {
  price: bigint;
  termMonths: number;
  /** Не задан — минимальный взнос по тарифу. */
  down?: bigint;
}

/** Котировка по тарифу: цена в его границах, срок из его списка. */
export function quoteTariff(tariff: Tariff, request: TariffQuoteRequest): Quote {
  const { price, termMonths } = request;
  if (price < tariff.priceMin || price > tariff.priceMax) {
    throw new CoreError(
      "price_out_of_tariff",
      `Цена ${formatRub(price)} вне условий: от ${formatRub(tariff.priceMin)} до ${formatRub(tariff.priceMax)}`,
    );
  }
  if (!tariff.terms.includes(termMonths)) {
    throw new CoreError("term_not_in_tariff", `Срока ${termMonths} мес. нет в условиях`);
  }
  const bounds = {
    price,
    minDownBp: tariff.minDownBp,
    maxDownBp: tariff.maxDownBp,
    allowZeroDown: tariff.allowZeroDown,
  };
  return quote({
    ...tariff.rule,
    ...bounds,
    base: tariff.base,
    termMonths,
    minMarkup: tariff.minMarkup,
    down: request.down ?? downRange(bounds).minDown,
    paymentRound: tariff.paymentRound,
    equalPayments: tariff.equalPayments,
  });
}

export type TermOption =
  | { termMonths: number; ok: true; quote: Quote }
  | { termMonths: number; ok: false; code: CoreErrorCode; message: string };

/**
 * Таблица калькулятора: котировка по каждому сроку тарифа (по возрастанию).
 * Срок, по которому посчитать нельзя, приходит с причиной — остальные считаются.
 */
export function quoteAllTerms(tariff: Tariff, price: bigint, down?: bigint): TermOption[] {
  return [...tariff.terms]
    .sort((a, b) => a - b)
    .map((termMonths): TermOption => {
      try {
        const request = down === undefined ? { price, termMonths } : { price, termMonths, down };
        return { termMonths, ok: true, quote: quoteTariff(tariff, request) };
      } catch (error) {
        if (!(error instanceof CoreError)) throw error;
        return { termMonths, ok: false, code: error.code, message: error.message };
      }
    });
}

export interface LowestMonthly {
  termMonths: number;
  down: bigint;
  regular: bigint;
}

/**
 * «от X ₽/мес»: наименьший обычный платёж при минимальном взносе — вместе со
 * сроком и взносом, чтобы показать честно. При равном платеже — короче срок.
 * null — цена вне условий: «от X» не показываем.
 */
export function lowestMonthly(tariff: Tariff, price: bigint): LowestMonthly | null {
  let best: LowestMonthly | null = null;
  for (const option of quoteAllTerms(tariff, price)) {
    if (!option.ok) continue;
    const { regular, down } = option.quote;
    if (best === null || regular < best.regular) {
      best = { termMonths: option.termMonths, down, regular };
    }
  }
  return best;
}

export interface SuggestedOption {
  termMonths: number;
  quote: Quote;
}

/**
 * «Подобрать под платёж» (04 §4.4): клиент может платить не больше desired в
 * месяц. Для каждого срока — наименьший первый взнос (в целых рублях, в
 * границах тарифа), при котором обычный платёж не больше desired. Платёж не
 * растёт при большем взносе (наценка не растёт с меньшим остатком), поэтому
 * взнос ищется делением пополам — 30 котировок на срок, мгновенно на
 * устройстве. Варианты: сначала с меньшим взносом, при равном — короче срок;
 * не больше limit. Пусто — цена вне условий или даже наибольший взнос не
 * помогает.
 */
export function suggestOptions(
  tariff: Tariff,
  price: bigint,
  desired: bigint,
  limit = 3,
): SuggestedOption[] {
  if (desired <= 0n)
    throw new CoreError("invalid_argument", "Желаемый платёж должен быть больше нуля");
  if (price < tariff.priceMin || price > tariff.priceMax) return [];
  const { minDown, maxDown } = downRange({
    price,
    minDownBp: tariff.minDownBp,
    maxDownBp: tariff.maxDownBp,
    allowZeroDown: tariff.allowZeroDown,
  });
  const options: SuggestedOption[] = [];
  for (const termMonths of [...tariff.terms].sort((a, b) => a - b)) {
    const at = (rubles: bigint) => quoteTariff(tariff, { price, termMonths, down: rubles * RUB });
    let lo = minDown / RUB;
    // Взнос, равный цене, — уже не рассрочка (старые условия «до 100 %»).
    const below = price / RUB - 1n;
    // biome-ignore lint/complexity/useMathMinMax: bigint — Math.min с ним не работает
    let hi = maxDown / RUB < below ? maxDown / RUB : below;
    try {
      if (lo > hi || at(hi).regular > desired) continue;
      while (lo < hi) {
        const mid = (lo + hi) / 2n;
        if (at(mid).regular <= desired) hi = mid;
        else lo = mid + 1n;
      }
      options.push({ termMonths, quote: at(lo) });
    } catch (error) {
      // По этому сроку посчитать нельзя (нет наценки для цены) — остальные считаются.
      if (!(error instanceof CoreError)) throw error;
    }
  }
  // Разница взносов — копейки до 10¹¹: в number точна.
  return options
    .sort((a, b) => Number(a.quote.down - b.quote.down) || a.termMonths - b.termMonths)
    .slice(0, limit);
}

export type TariffIssueCode =
  | "terms_empty"
  | "markup_unknown_term"
  | "ranges_gap"
  | "term_invalid"
  | "term_too_short"
  | "term_too_long"
  | "term_duplicate"
  | "no_markup_for_term"
  | "markup_out_of_range"
  | "ranges_empty"
  | "range_invalid"
  | "ranges_overlap"
  | "amount_not_whole_rubles"
  | "price_bounds_invalid"
  | "down_bounds_invalid"
  | "min_markup_invalid"
  | "payment_round_invalid";

export type TariffField =
  | "terms"
  | "markup"
  | "priceMin"
  | "priceMax"
  | "down"
  | "minMarkup"
  | "paymentRound";

export interface TariffIssue {
  field: TariffField;
  code: TariffIssueCode;
  /** Текст для человека: что не так и что сделать. */
  message: string;
}

const isBp = (bp: number, max: number) => Number.isSafeInteger(bp) && bp >= 0 && bp <= max;
const isWholeRubles = (kop: bigint) => kop >= 0n && kop % RUB === 0n;

function termIssues(terms: readonly number[]): TariffIssue[] {
  const issue = (code: TariffIssueCode, message: string): TariffIssue => ({
    field: "terms",
    code,
    message,
  });
  if (terms.length === 0) return [issue("terms_empty", "Добавьте хотя бы один срок")];
  const issues: TariffIssue[] = [];
  if (terms.some((t) => !Number.isSafeInteger(t))) {
    issues.push(issue("term_invalid", "Срок — целое число месяцев"));
  }
  if (terms.some((t) => t < TERM_MIN)) {
    issues.push(issue("term_too_short", `Срок — не меньше ${TERM_MIN} месяцев`));
  }
  if (terms.some((t) => t > TERM_MAX)) {
    issues.push(issue("term_too_long", `Срок — не больше ${TERM_MAX} месяцев`));
  }
  if (new Set(terms).size !== terms.length) {
    issues.push(issue("term_duplicate", "Каждый срок — один раз"));
  }
  return issues;
}

const markupIssue = (code: TariffIssueCode, message: string): TariffIssue => ({
  field: "markup",
  code,
  message,
});

const missingTerms = (terms: readonly number[], has: (term: number) => boolean) =>
  terms.filter((term) => !has(term));

function missingMarkup(missing: number[]): TariffIssue[] {
  if (missing.length === 0) return [];
  return [
    markupIssue("no_markup_for_term", `Укажите наценку для срока: ${missing.join(", ")} мес.`),
  ];
}

/** Наценка слишком большая — скорее всего лишняя цифра (предел ×11 цены, D-064). */
const TOO_BIG = "Наценка получается слишком большой — проверьте, нет ли лишней цифры";

function rangeIssues(tariff: Tariff, ranges: readonly PriceRange[]): TariffIssue[] {
  const { terms } = tariff;
  if (ranges.length === 0) {
    return [markupIssue("ranges_empty", "Добавьте хотя бы один диапазон цены")];
  }
  const issues: TariffIssue[] = [];
  const invalid = ranges.some((r) => r.from <= 0n || r.from > r.to);
  if (invalid) {
    issues.push(markupIssue("range_invalid", "В диапазоне цена «от» больше нуля и не больше «до»"));
  }
  const sorted = [...ranges].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  if (sorted.some((r, i) => i > 0 && r.from <= (sorted[i - 1] as PriceRange).to)) {
    issues.push(markupIssue("ranges_overlap", "Диапазоны цены не должны пересекаться"));
  } else if (
    // Пропуски ищем, когда сами диапазоны верны: сначала — исправить их.
    !invalid &&
    ((sorted[0] as PriceRange).from > tariff.priceMin ||
      (sorted[sorted.length - 1] as PriceRange).to < tariff.priceMax ||
      sorted.some((r, i) => i > 0 && r.from > (sorted[i - 1] as PriceRange).to + RUB))
  ) {
    // 04 §4.1: любая цена в границах тарифа попадает ровно в один диапазон.
    issues.push(
      markupIssue(
        "ranges_gap",
        "Диапазоны должны идти подряд, без пропусков, от наименьшей до наибольшей цены товара",
      ),
    );
  }
  if (ranges.some((r) => Object.values(r.amounts).some((a) => a > r.to * 10n))) {
    issues.push(markupIssue("markup_out_of_range", TOO_BIG));
  }
  if (ranges.some((r) => Object.values(r.amounts).some((a) => !isWholeRubles(a)))) {
    issues.push(
      markupIssue(
        "amount_not_whole_rubles",
        "Наценка в диапазоне — в целых рублях, не меньше нуля",
      ),
    );
  }
  const missing = new Set<number>();
  for (const r of ranges) {
    for (const term of missingTerms(terms, (t) => r.amounts[t] !== undefined)) missing.add(term);
  }
  return [
    ...issues,
    ...missingMarkup([...missing].sort((a, b) => a - b)),
    ...unknownTerms(
      ranges.flatMap((r) => Object.keys(r.amounts).map(Number)),
      terms,
    ),
  ];
}

/** Наценка для срока, которого нет в списке: старое значение всплыло бы потом. */
function unknownTerms(keys: number[], terms: readonly number[]): TariffIssue[] {
  // Сроков нет вовсе — об этом уже сказано («Добавьте хотя бы один срок»).
  if (terms.length === 0) return [];
  const extra = [...new Set(keys.filter((t) => !terms.includes(t)))].sort((a, b) => a - b);
  if (extra.length === 0) return [];
  return [
    markupIssue(
      "markup_unknown_term",
      `Уберите наценку для сроков, которых нет в списке: ${extra.join(", ")} мес.`,
    ),
  ];
}

function ruleIssues(tariff: Tariff): TariffIssue[] {
  const { rule, terms } = tariff;
  const outOfRange = () => [markupIssue("markup_out_of_range", TOO_BIG)];
  // Предел ×11 цены — за весь срок, в каждом режиме (D-064): по самому длинному сроку.
  const longest = Math.max(0, ...terms.filter(Number.isSafeInteger));
  switch (rule.mode) {
    case "table": {
      const values = Object.values(rule.table);
      if (values.some((bp) => !isBp(bp, MARKUP_BP_MAX))) return outOfRange();
      return [
        ...missingMarkup(missingTerms(terms, (t) => rule.table[t] !== undefined)),
        ...unknownTerms(Object.keys(rule.table).map(Number), terms),
      ];
    }
    case "per_month":
      return isBp(rule.perMonthBp, PER_MONTH_BP_MAX) && rule.perMonthBp * longest <= MARKUP_BP_MAX
        ? []
        : outOfRange();
    case "linear": {
      const { baseBp, perMonthBp } = rule.linear;
      return isBp(baseBp, MARKUP_BP_MAX) &&
        isBp(perMonthBp, PER_MONTH_BP_MAX) &&
        baseBp + perMonthBp * longest <= MARKUP_BP_MAX
        ? []
        : outOfRange();
    }
    case "price_ranges":
      return rangeIssues(tariff, rule.ranges);
  }
}

/** Замечания к тарифу; пустой список — можно сохранять. */
export function validateTariff(tariff: Tariff): TariffIssue[] {
  const issues = [...termIssues(tariff.terms), ...ruleIssues(tariff)];
  if (tariff.priceMin <= 0n) {
    issues.push({
      field: "priceMin",
      code: "price_bounds_invalid",
      message: "Цена «от» — больше нуля",
    });
  } else if (tariff.priceMax < tariff.priceMin) {
    issues.push({
      field: "priceMax",
      code: "price_bounds_invalid",
      message: "Цена «до» — не меньше цены «от»",
    });
  }
  const { minDownBp, maxDownBp } = tariff;
  if (!isBp(minDownBp, 10_000) || !isBp(maxDownBp, 10_000) || minDownBp > maxDownBp) {
    issues.push({
      field: "down",
      code: "down_bounds_invalid",
      message: "Первый взнос: «от» не больше «до», обе границы — от 0 до всей цены",
    });
  } else if (maxDownBp > DOWN_BP_MAX) {
    // Взнос «до 100 %» оставляет на рассрочку 0 ₽: калькулятор показал бы
    // такой вариант, а посчитать его нельзя.
    issues.push({
      field: "down",
      code: "down_bounds_invalid",
      message: "Первый взнос — не больше 99 % цены, иначе платить частями нечего",
    });
  }
  if (!isWholeRubles(tariff.minMarkup)) {
    issues.push({
      field: "minMarkup",
      code: "min_markup_invalid",
      message: "Минимальная наценка — в целых рублях, не меньше нуля",
    });
  }
  if (!PAYMENT_ROUNDS.includes(tariff.paymentRound)) {
    issues.push({
      field: "paymentRound",
      code: "payment_round_invalid",
      message: "Платёж округляем до 1, 10, 50 или 100 ₽",
    });
  }
  return issues;
}

// ------------------------------------------------------------------ из API

/** Наценка в виде API: ключи сроков — строки JSON, суммы — копейки числом. */
export type MarkupKop =
  | { mode: "table"; table: Readonly<Record<string, number>> }
  | { mode: "per_month"; perMonthBp: number }
  | { mode: "linear"; baseBp: number; perMonthBp: number }
  | {
      mode: "price_ranges";
      ranges: ReadonlyArray<{
        fromKop: number;
        toKop: number;
        amountsKop: Readonly<Record<string, number>>;
      }>;
    };

/** Условия в виде API (копейки — числа ≤ 2^53); необязательное — по умолчанию тарифа. */
export interface TariffKop {
  priceMinKop: number;
  priceMaxKop: number;
  terms: readonly number[];
  markup: MarkupKop;
  markupBase?: MarkupBase;
  minMarkupKop?: number;
  downMinBp: number;
  downMaxBp: number;
  allowZeroDown?: boolean;
  paymentRoundKop?: number;
  equalPayments?: boolean;
}

const byTerm = <T, U>(record: Readonly<Record<string, T>>, map: (value: T) => U) => {
  const out: Record<number, U> = {};
  for (const [term, value] of Object.entries(record)) out[Number(term)] = map(value);
  return out;
};

function ruleFromKop(markup: MarkupKop): Tariff["rule"] {
  switch (markup.mode) {
    case "table":
      return { mode: "table", table: byTerm(markup.table, (bp) => bp) };
    case "per_month":
      return { mode: "per_month", perMonthBp: markup.perMonthBp };
    case "linear":
      return { mode: "linear", linear: { baseBp: markup.baseBp, perMonthBp: markup.perMonthBp } };
    case "price_ranges":
      return {
        mode: "price_ranges",
        ranges: markup.ranges.map((r) => ({
          from: BigInt(r.fromKop),
          to: BigInt(r.toKop),
          amounts: byTerm(r.amountsKop, BigInt),
        })),
      };
  }
}

/** Условия из API (сервер и браузер) → тариф ядра: один перевод на всех. */
export function tariffFromKop(input: TariffKop): Tariff {
  return {
    priceMin: BigInt(input.priceMinKop),
    priceMax: BigInt(input.priceMaxKop),
    terms: input.terms,
    rule: ruleFromKop(input.markup),
    base: input.markupBase ?? "financed",
    minMarkup: BigInt(input.minMarkupKop ?? 0),
    minDownBp: input.downMinBp,
    maxDownBp: input.downMaxBp,
    allowZeroDown: input.allowZeroDown ?? false,
    paymentRound: BigInt(input.paymentRoundKop ?? 5_000),
    equalPayments: input.equalPayments ?? false,
  };
}
