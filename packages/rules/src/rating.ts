// Рейтинг человека на платформе (E2.2, D-117; 05 §4). Счёт — packages/core
// (rating/score.ts) и база (0062, app_rating_score) одной формулой; здесь —
// версия и числа фактов, которые база читает через app_rule('rating.…').
// Окно 36 мес. и порог 500 ₽ — общие со сводкой E2.1 (HISTORY.windowMonths,
// HISTORY.minOverdueKop): рейтинг и сводка видят одни и те же договоры.
//
//   «Давность — с 18 месяцев»              → oldMonths: 18
//   «Показывать покупателю 10 изменений»    → historyMax: 10

/** Уровни (05 §4.2): «new» — истории ещё нет, это не минус. */
export const RATING_TIERS = ["new", "excellent", "good", "fair", "weak", "risky"] as const;
export type RatingTierId = (typeof RATING_TIERS)[number];

export const RATING = {
  /**
   * Версия формулы — хранится с результатом (person_scores.formula_version).
   * 3 = счёт v2 + порог существенности в фактах (D-047), только подтверждённые
   * договоры; 4 = + видимая другим «злостная», «не вернул долг» и отзывы
   * магазинов (E2.3, D-118).
   */
  formulaVersion: 4,
  /** Строки графика старше — «старые» (вес 0,5, 05 §4.2), месяцев. */
  oldMonths: 12,
  /** Изменений в «Как менялся» у покупателя — не больше. */
  historyMax: 12,
} as const;
