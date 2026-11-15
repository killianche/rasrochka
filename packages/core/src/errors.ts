// Ошибки ядра. Код — для программы (API отдаёт его клиенту), текст — для человека.

export type CoreErrorCode =
  | "invalid_argument"
  | "term_too_short"
  | "down_out_of_range"
  | "no_markup_for_term"
  | "price_out_of_ranges"
  | "price_out_of_tariff"
  | "term_not_in_tariff"
  | "unknown_markup_mode"
  | "split_failed"
  | "invalid_date"
  | "due_day_out_of_range"
  | "schedule_sum_mismatch"
  | "amount_not_positive"
  | "nothing_to_pay"
  | "amount_exceeds_remaining"
  | "nothing_to_restructure"
  | "debt_increase_forbidden"
  | "restructure_earlier_forbidden"
  | "discount_out_of_range"
  | "schedule_rows_count"
  | "schedule_dates_order"
  | "schedule_first_due"
  | "schedule_too_short"
  | "schedule_too_long"
  | "schedule_amount_min";

export class CoreError extends Error {
  override readonly name = "CoreError";
  readonly code: CoreErrorCode;

  constructor(code: CoreErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Вход вне контракта функции (суммы ≤ 0, доли вне 0–10 000 bp и т. п.). */
export const invalidArgument = (message: string): CoreError =>
  new CoreError("invalid_argument", message);
