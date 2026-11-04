// Форма «Условия рассрочки»: черновик в словах магазина и перевод в тело API.
// Наценку магазин вводит как «+18 ₽ с каждых 100 ₽, которые клиент
// выплачивает частями» (без слова «процент», D-054) или коэффициентом ×1,18.
// Правила тарифа целиком проверяет ядро (validateTariff), расчёт примера —
// тоже ядро (quoteAllTerms): в браузере и на сервере считается одинаково.
import {
  quoteAllTerms,
  TERM_MAX,
  TERM_MIN,
  type TermOption,
  tariffFromKop,
  validateTariff,
} from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import type { TariffBody, TariffDto } from "@/api/adapter";

export type MarkupMode = "table" | "per_month" | "linear" | "price_ranges";
export type TableInput = "per100" | "coef";

/** Сроки кнопками: чаще всего у магазинов региона (research/01 §6.3). */
export const TERM_CHOICES = [3, 4, 6, 9, 10, 12, 18, 24] as const;
export const PAYMENT_ROUNDS = [100, 1000, 5000, 10000] as const;
export type PaymentRound = (typeof PAYMENT_ROUNDS)[number];

export interface RangeDraft {
  /** Рубли, как ввёл человек. */
  from: string;
  to: string;
  /** Срок → наценка в рублях. */
  amounts: Record<number, string>;
}

export interface TariffDraft {
  name: string;
  terms: number[];
  mode: MarkupMode;
  tableInput: TableInput;
  /** table: срок → «18» (₽ с каждых 100 ₽) или «1,18» (коэффициент). */
  table: Record<number, string>;
  perMonth: string;
  linearBase: string;
  linearPerMonth: string;
  ranges: RangeDraft[];
  markupBase: "financed" | "price";
  /** Первый взнос: ₽ с каждых 100 ₽ цены. */
  downMin: string;
  downMax: string;
  allowZeroDown: boolean;
  paymentRound: PaymentRound;
  equalPayments: boolean;
  priceMin: string;
  priceMax: string;
  minMarkup: string;
  guarantors: number;
  graceDays: number;
  allocationOrder: "fifo" | "from_end";
  isActive: boolean;
  /** «Для всех товаров» или «только для выбранных» (D-068). */
  appliesTo: "all" | "selected";
}

/** Готовые «Основные условия»: магазину остаётся проверить и сохранить. */
export const PRESET: TariffDraft = {
  name: t.tariffs.form.presetName,
  terms: [3, 6, 10, 12],
  mode: "table",
  tableInput: "per100",
  table: { 3: "10", 6: "18", 10: "26", 12: "30" },
  perMonth: "3",
  linearBase: "9",
  linearPerMonth: "3",
  ranges: [{ from: "1 000", to: "1 000 000", amounts: {} }],
  markupBase: "financed",
  downMin: "20",
  downMax: "80",
  allowZeroDown: false,
  paymentRound: 5000,
  equalPayments: false,
  priceMin: "1 000",
  priceMax: "1 000 000",
  minMarkup: "0",
  guarantors: 0,
  graceDays: 3,
  allocationOrder: "fifo",
  isActive: true,
  appliesTo: "all",
};

// ------------------------------------------------------------------ числа

const clean = (text: string) => text.replace(/[\s  ]/g, "").replace(",", ".");

/** «18», «18,01» → 1801 bp (до 2 знаков после запятой). null — не число. */
export function parsePer100(text: string): number | null {
  const value = clean(text);
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(value)) return null;
  const [whole = "0", frac = ""] = value.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** 1801 bp → «18,01»; 1800 → «18». */
export function formatPer100(bp: number): string {
  const whole = Math.floor(bp / 100);
  const frac = bp % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

/** «1,18», «1,1801» → 1800, 1801 bp (до 4 знаков). Меньше 1 — не наценка. */
export function parseCoef(text: string): number | null {
  const value = clean(text);
  if (!/^\d{1,2}(\.\d{1,4})?$/.test(value)) return null;
  const [whole = "0", frac = ""] = value.split(".");
  const bp = Number(whole) * 10_000 + Number(frac.padEnd(4, "0")) - 10_000;
  return bp < 0 ? null : bp;
}

/** 1801 bp → «1,1801»; 1800 → «1,18». */
export function formatCoef(bp: number): string {
  const total = 10_000 + bp;
  const whole = Math.floor(total / 10_000);
  const frac = String(total % 10_000)
    .padStart(4, "0")
    .replace(/0+$/, "");
  return frac === "" ? String(whole) : `${whole},${frac}`;
}

/** «45 990» → 4 599 000 копеек; целые рубли. null — не число. */
export function parseRubles(text: string): number | null {
  const value = clean(text);
  if (!/^\d{1,9}$/.test(value)) return null;
  return Number(value) * 100;
}

const rubText = (kop: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(kop / 100);

// ------------------------------------------------------------------ черновик ↔ API

export function draftFromDto(dto: TariffDto): TariffDraft {
  const base = { ...PRESET, table: {}, ranges: PRESET.ranges };
  const draft: TariffDraft = {
    ...base,
    name: dto.name,
    terms: [...dto.terms],
    mode: dto.markup.mode,
    markupBase: dto.markupBase,
    downMin: formatPer100(dto.downMinBp),
    downMax: formatPer100(dto.downMaxBp),
    allowZeroDown: dto.allowZeroDown,
    paymentRound: dto.paymentRoundKop,
    equalPayments: dto.equalPayments,
    priceMin: rubText(dto.priceMinKop),
    priceMax: rubText(dto.priceMaxKop),
    minMarkup: rubText(dto.minMarkupKop),
    guarantors: dto.guarantorsRequired,
    graceDays: dto.graceDays,
    allocationOrder: dto.allocationOrder,
    isActive: dto.isActive,
    appliesTo: dto.appliesTo,
  };
  const markup = dto.markup;
  switch (markup.mode) {
    case "table":
      draft.table = Object.fromEntries(
        Object.entries(markup.table).map(([term, bp]) => [Number(term), formatPer100(bp)]),
      );
      break;
    case "per_month":
      draft.perMonth = formatPer100(markup.perMonthBp);
      break;
    case "linear":
      draft.linearBase = formatPer100(markup.baseBp);
      draft.linearPerMonth = formatPer100(markup.perMonthBp);
      break;
    case "price_ranges":
      draft.ranges = markup.ranges.map((r) => ({
        from: rubText(r.fromKop),
        to: rubText(r.toKop),
        amounts: Object.fromEntries(
          Object.entries(r.amountsKop).map(([term, kop]) => [Number(term), rubText(kop)]),
        ),
      }));
      break;
  }
  return draft;
}

/** Поле формы с ошибкой: «markup.6» — наценка срока 6 мес, «range.1.from» — диапазон. */
export type FieldErrors = Record<string, string>;

const PER100_HINT = t.tariffs.form.per100Hint;
const COEF_HINT = t.tariffs.form.coefHint;
const RUB_HINT = t.tariffs.form.rubHint;

/** Невидимые символы (мягкий перенос из Word, U+200B…) — человек их не видит, убираем. */
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/gu;

/** Ключ общей ошибки (не у поля) — показывается внизу у «Сохранить». */
export const GENERAL = "_general";

/** Черновик → тело API; ошибки разбора — у полей. Правила тарифа — validateDraft. */
export function toBody(draft: TariffDraft): { body: TariffBody | null; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const need = <T>(value: T | null, field: string, message: string): T => {
    if (value === null) errors[field] = message;
    return value as T;
  };
  const per100 = draft.tableInput === "coef" ? parseCoef : parsePer100;
  const terms = [...draft.terms].sort((a, b) => a - b);

  let markup: TariffBody["markup"];
  switch (draft.mode) {
    case "table": {
      const table: Record<string, number> = {};
      for (const term of terms) {
        const text = draft.table[term] ?? "";
        const coef = draft.tableInput === "coef";
        const lessThanOne = coef && /^0([.,]\d+)?$/.test(text.trim());
        const bp = need(
          text.trim() === "" ? null : per100(text),
          `markup.${term}`,
          text.trim() === ""
            ? t.tariffs.form.markupRequired
            : lessThanOne
              ? t.tariffs.form.coefMin
              : coef
                ? COEF_HINT
                : PER100_HINT,
        );
        if (bp !== null) table[String(term)] = bp;
      }
      markup = { mode: "table", table };
      break;
    }
    case "per_month":
      markup = {
        mode: "per_month",
        perMonthBp: need(parsePer100(draft.perMonth), "perMonth", PER100_HINT),
      };
      break;
    case "linear":
      markup = {
        mode: "linear",
        baseBp: need(parsePer100(draft.linearBase), "linearBase", PER100_HINT),
        perMonthBp: need(parsePer100(draft.linearPerMonth), "linearPerMonth", PER100_HINT),
      };
      break;
    case "price_ranges":
      markup = {
        mode: "price_ranges",
        ranges: draft.ranges.map((r, i) => ({
          fromKop: need(parseRubles(r.from), `range.${i}.from`, t.tariffs.form.rangeFrom),
          toKop: need(parseRubles(r.to), `range.${i}.to`, t.tariffs.form.rangeTo),
          amountsKop: Object.fromEntries(
            terms.map((term) => [
              String(term),
              need(
                parseRubles(r.amounts[term] ?? ""),
                `range.${i}.${term}`,
                t.tariffs.form.rangeAmount(term),
              ),
            ]),
          ),
        })),
      };
      break;
  }

  const name = draft.name.replace(HIDDEN_CHARS, "").trim();
  if (name === "") errors.name = t.tariffs.form.nameRequired;
  const body: TariffBody = {
    name,
    description: null,
    terms,
    markup,
    markupBase: draft.markupBase,
    minMarkupKop: need(parseRubles(draft.minMarkup), "minMarkup", RUB_HINT),
    priceMinKop: need(parseRubles(draft.priceMin), "priceMin", RUB_HINT),
    priceMaxKop: need(parseRubles(draft.priceMax), "priceMax", RUB_HINT),
    downMinBp: need(parsePer100(draft.downMin), "downMin", t.tariffs.form.downMinHint),
    downMaxBp: need(parsePer100(draft.downMax), "downMax", t.tariffs.form.downMaxHint),
    allowZeroDown: draft.allowZeroDown,
    paymentRoundKop: draft.paymentRound,
    equalPayments: draft.equalPayments,
    graceDays: draft.graceDays,
    allocationOrder: draft.allocationOrder,
    guarantorsRequired: draft.guarantors,
    isActive: draft.isActive,
    appliesTo: draft.appliesTo,
  };
  return { body: Object.keys(errors).length === 0 ? body : null, errors };
}

/** Где показать замечание ядра (TariffField) в форме. */
const ISSUE_FIELD: Record<string, string> = {
  terms: "terms",
  markup: "markup",
  priceMin: "priceMin",
  priceMax: "priceMax",
  down: "downMin",
  minMarkup: "minMarkup",
  paymentRound: "paymentRound",
};

/** Где показать ошибку сервера: ключ тела запроса → поле формы. */
const BODY_FIELD: Record<string, string> = {
  name: "name",
  terms: "terms",
  markup: "markup",
  priceMinKop: "priceMin",
  priceMaxKop: "priceMax",
  downMinBp: "downMin",
  downMaxBp: "downMax",
  minMarkupKop: "minMarkup",
  paymentRoundKop: "paymentRound",
};

/** Ошибки разбора полей + правила тарифа целиком (ядро). */
export function validateDraft(draft: TariffDraft): {
  body: TariffBody | null;
  errors: FieldErrors;
} {
  const parsed = toBody(draft);
  if (parsed.body === null) return parsed;
  const errors: FieldErrors = {};
  for (const issue of validateTariff(tariffFromKop(parsed.body))) {
    const field = ISSUE_FIELD[issue.field] ?? issue.field;
    errors[field] ??= issue.message;
  }
  return { body: Object.keys(errors).length === 0 ? parsed.body : null, errors };
}

/** Если сервер отклонил форму поля (zod, текст по-английски) — что сказать человеку. */
const FIELD_HELP: Record<string, string> = {
  name: t.tariffs.form.nameHelp,
  terms: t.tariffs.form.termsHelp(TERM_MIN, TERM_MAX),
  markup: t.tariffs.form.markupHelp,
  priceMin: RUB_HINT,
  priceMax: RUB_HINT,
  downMin: t.tariffs.form.downMinHint,
  downMax: t.tariffs.form.downMaxHint,
  minMarkup: RUB_HINT,
  paymentRound: t.tariffs.form.paymentRoundHelp,
};

/**
 * Ошибки 400 сервера (details: [{ field: "body.priceMaxKop", message }]) — к полям
 * формы. Тексты правил (tariff.invalid) — от ядра, по-русски; отказ формы (zod) —
 * свой понятный текст. Поле, которого нет в форме, — общей ошибкой, не у чужого поля.
 */
export function serverErrors(details: unknown, code?: string | null): FieldErrors {
  if (!Array.isArray(details)) return {};
  const errors: FieldErrors = {};
  for (const item of details as Array<{ field?: unknown; message?: unknown }>) {
    if (typeof item.field !== "string") continue;
    const key = item.field.replace(/^body\./, "").split(".")[0] ?? "";
    const field = BODY_FIELD[key];
    if (field === undefined) {
      errors[GENERAL] ??= t.tariffs.form.saveFailed;
      continue;
    }
    const ruleText = code === "tariff.invalid" && typeof item.message === "string";
    errors[field] ??= ruleText
      ? (item.message as string)
      : (FIELD_HELP[field] ?? t.tariffs.form.checkValue);
  }
  return errors;
}

// ------------------------------------------------------------------ пример расчёта

export interface Example {
  priceKop: bigint;
  /** Взнос; не задан — минимальный по условиям. */
  downKop?: bigint;
}

export const EXAMPLE_PRICE = "45 990";

/** Расчёт по всем срокам для примера; null — условия пока не заполнены. */
export function previewOptions(draft: TariffDraft, example: Example): TermOption[] | null {
  const { body } = validateDraft(draft);
  if (body === null) return null;
  return quoteAllTerms(tariffFromKop(body), example.priceKop, example.downKop);
}

/** «+6 478 ₽»: наценка срока для примера (для строки срока в форме). */
export function markupForTerm(options: TermOption[] | null, term: number): bigint | null {
  const option = options?.find((o) => o.termMonths === term);
  return option?.ok ? option.quote.markup : null;
}
