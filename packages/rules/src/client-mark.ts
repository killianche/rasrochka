// Буква клиента и «Не оформлять» (цикл 10, D-090, D-091). Одна таблица на API,
// базу (app_rule('clientMark.…')) и экраны. Правило буквы — packages/core
// (rating/letter.ts), подписи — t.clientMark, цвета — тона packages/tokens.
//
//   «Б — уже с одного опоздания из пяти»          → CLIENT_LETTER.regularLate.minShare: 0.2
//   «Б — только если опаздывал хотя бы трижды»    → CLIENT_LETTER.regularLate.minCount: 3
//   «В — просрочка больше двух недель»            → CLIENT_LETTER.heavyOverdueDays: 14
//   «Добавить причину „не оформлять“»             → CLIENT_STOP.reasons + t.clientMark.stopReasons

/** Буквы: А — легко, Б — бывают задержки, В — тяжело, Н — истории ещё нет. */
export const CLIENT_LETTERS = ["A", "B", "V", "N"] as const;
export type ClientLetter = (typeof CLIENT_LETTERS)[number];

/** Порядок «сначала проблемные»: сортировка списка клиентов по букве. */
export const CLIENT_LETTER_ORDER: Readonly<Record<ClientLetter, number>> = {
  V: 0,
  B: 1,
  N: 2,
  A: 3,
};

export const CLIENT_LETTER = {
  /**
   * Б: опоздания регулярны — не меньше minCount опоздавших платежей и не меньше
   * minShare от наступивших за последние 12 месяцев (старые не считаются:
   * давность, 05 §4.2). Один случай — ещё не «бывают задержки».
   */
  regularLate: { minCount: 2, minShare: 0.2 },
  /** В: текущая просрочка дольше стольких дней (после льготных). */
  heavyOverdueDays: 30,
  /** Уровни рейтинга, которые сами дают букву (05 §4.2). */
  tierB: ["weak"] as const,
  tierV: ["risky"] as const,
  /** Причин у буквы — не больше (короткое пояснение по касанию). */
  reasonsMax: 3,
} as const;

/**
 * «Не оформлять» — личная отметка магазина о человеке (не общий список, 05 §4.4,
 * D-047): видна только сотрудникам этого магазина, в рейтинг, сводку, другие
 * магазины и покупателю не уходит. Ставит и снимает — clients.stop, оформить
 * договор такому клиенту — contracts.overrideStop (оба — владелец).
 */
export const CLIENT_STOP = {
  reasons: ["unpaid", "fraud", "documents", "conduct", "other"] as const,
  /** Причина, для которой комментарий обязателен. */
  commentRequired: ["other"] as const,
  commentMax: 300,
} as const;
export type ClientStopReason = (typeof CLIENT_STOP.reasons)[number];

export function stopNeedsComment(reason: ClientStopReason): boolean {
  return (CLIENT_STOP.commentRequired as readonly string[]).includes(reason);
}
