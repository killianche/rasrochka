// Сравнение ядра (bigint) с эталоном (number) для разностных тестов.
import { expect } from "vitest";
import { CoreError, type CoreErrorCode } from "../src/index";

/** bigint → number по всей структуре; точность проверяется, а не предполагается. */
export function plain(value: unknown): unknown {
  if (typeof value === "bigint") {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw new Error(`сумма не помещается в number: ${value}`);
    return n;
  }
  if (Array.isArray(value)) return value.map(plain);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  }
  return value;
}

/** Текст ошибки эталона → код ошибки ядра. */
const REFERENCE_ERRORS: [RegExp, CoreErrorCode][] = [
  [/^срок рассрочки — не меньше 3/, "term_too_short"],
  [/^первый взнос вне диапазона/, "down_out_of_range"],
  [/^нет наценки для срока/, "no_markup_for_term"],
  [/^цена вне диапазонов тарифа/, "price_out_of_ranges"],
  [/^unknown mode/, "unknown_markup_mode"],
  [/^не удалось разделить остаток/, "split_failed"],
  [/^день платежа 1–28/, "due_day_out_of_range"],
  [/^сумма графика .* != остатку/, "schedule_sum_mismatch"],
  [/^сумма платежа > 0/, "amount_not_positive"],
  [/^платёж .* больше остатка/, "amount_exceeds_remaining"],
  [/^реструктуризация увеличила долг/, "debt_increase_forbidden"],
  [/^отсрочка приблизила платежи/, "restructure_earlier_forbidden"],
  [/^график полностью оплачен/, "nothing_to_pay"],
  [/^скидка — от 0 и меньше остатка/, "discount_out_of_range"],
  [/^сумма > 0/, "amount_not_positive"],
  [/^сумма больше остатка/, "amount_exceeds_remaining"],
  [/^взнос не отрицательный/, "invalid_argument"],
];

export function codeForReferenceError(error: Error): CoreErrorCode {
  const found = REFERENCE_ERRORS.find(([pattern]) => pattern.test(error.message));
  if (!found) throw new Error(`неизвестная ошибка эталона: ${error.message}`);
  return found[1];
}

export type Outcome = "same" | "both_threw";

/**
 * Эталон и ядро на одном входе: либо одинаковый результат, либо оба бросили, и код
 * ошибки ядра соответствует ошибке эталона. Где ядро говорит точнее эталона
 * (например, «нечего переносить» вместо «не удалось разделить»), код уточняет `expectedCode`.
 */
export function sameAsReference(
  runRef: () => unknown,
  runCore: () => unknown,
  expectedCode: (refError: Error) => CoreErrorCode = codeForReferenceError,
): Outcome {
  let refResult: unknown;
  let refError: unknown;
  try {
    refResult = runRef();
  } catch (e) {
    refError = e;
  }
  if (refError !== undefined) {
    // TypeError и т. п. означали бы, что генератор дал эталону вход не по контракту.
    expect((refError as Error).constructor).toBe(Error);
    let coreError: unknown;
    try {
      runCore();
    } catch (e) {
      coreError = e;
    }
    expect(coreError).toBeInstanceOf(CoreError);
    expect((coreError as CoreError).code).toBe(expectedCode(refError as Error));
    return "both_threw";
  }
  expect(plain(runCore())).toEqual(refResult);
  return "same";
}
