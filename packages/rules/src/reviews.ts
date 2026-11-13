// Отзывы в обе стороны, споры и модерация (E2.3, D-118; 05 §4.5 и §5, D-047).
// Числа — умолчания до ответа владельца. База читает их через
// app_rule('reviews.…') (sqlRules), веб и приложения — отсюда же, подписи —
// t.reviews. Каждое умолчание меняется одной строкой:
//
//   «Магазин пишет отзыв с 90 дней просрочки»   → orgAfterOverdueDays: 90
//   «Править отзыв неделю»                      → editDays: 7
//   «Негатив уходит другим через 10 дней»       → othersAfterDays: 10
import { DELINQUENCY } from "./delinquency";

/** Сторона отзыва — reviews.direction. */
export const REVIEW_DIRECTIONS = ["org_to_person", "person_to_org"] as const;
export type ReviewDirection = (typeof REVIEW_DIRECTIONS)[number];

/**
 * Метки (05 §5): хорошие и плохие по стороне. Плохая метка делает отзыв
 * негативным так же, как 1–2 звезды (D-047).
 */
export const REVIEW_TAGS = {
  org_to_person: {
    good: ["onTime", "earlyPayoff"],
    bad: ["late", "reminded", "noContact"],
  },
  person_to_org: {
    good: ["fairTerms", "fast", "polite"],
    bad: ["pushy", "rude", "hiddenTerms"],
  },
} as const satisfies Record<ReviewDirection, { good: readonly string[]; bad: readonly string[] }>;

export type ReviewTag =
  | (typeof REVIEW_TAGS)[ReviewDirection]["good"][number]
  | (typeof REVIEW_TAGS)[ReviewDirection]["bad"][number];

/** Решение по спору (отзыв и «злостная»): upheld — остаётся, removed — снимается. */
export const DISPUTE_DECISIONS = ["upheld", "removed"] as const;
export type DisputeDecision = (typeof DISPUTE_DECISIONS)[number];

/** Состояние спора — review_disputes.status, delinquency_disputes.status. */
export const DISPUTE_STATUSES = ["open", ...DISPUTE_DECISIONS] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const REVIEWS = {
  stars: { min: 1, max: 5 },
  /** Звёзд не больше — негатив (D-047: «1–2★»). */
  negativeMaxStars: 2,
  /** Меток в отзыве — не больше. */
  tagsMax: 3,
  /** Текст отзыва и ответа, символов (необязателен у отзыва, обязателен у ответа). */
  bodyMax: 500,
  replyMin: 2,
  /** Причина спора и обоснование магазина, символов. */
  reason: { min: 5, max: 500 },
  /** Автор правит отзыв столько дней после создания (05 §5). */
  editDays: 14,
  /** Негатив уходит другим магазинам и в рейтинг через столько дней (D-047). */
  othersAfterDays: DELINQUENCY.othersAfterDays,
  /** Спор решается за столько дней (D-047). */
  disputeDays: 14,
  /** Магазин пишет о покупателе по действующему договору с такой просрочки (05 §5). */
  orgAfterOverdueDays: 60,
  /** Статусы договора, по которым магазин пишет отзыв о покупателе. */
  orgContractStatuses: ["completed", "written_off"],
  /** Статусы договора, по которым покупатель пишет отзыв о магазине. */
  personContractStatuses: ["active", "completed", "written_off", "returned"],
  /** Вес отзыва в рейтинге: полураспад, месяцев (05 §5). */
  halfLifeMonths: 12,
  /** Админка: новые отзывы с текстом за столько дней — на просмотр. */
  adminRecentDays: 30,
  /**
   * Чего не должно быть в тексте (05 §5, D-049): телефон, почта, ссылка.
   * Шаблоны — общие для JS (RegExp, флаг i) и PostgreSQL (оператор ~*).
   */
  forbidden: ["([0-9][ ()+-]*){7,}", "[^ @]+@[^ @]+[.][^ @]+", "(https?://|www[.])"],
} as const;

/** Негатив ли отзыв: 1–2 звезды или плохая метка (D-047). */
export function reviewIsNegative(
  direction: ReviewDirection,
  stars: number,
  tags: readonly string[],
): boolean {
  const bad: readonly string[] = REVIEW_TAGS[direction].bad;
  return stars <= REVIEWS.negativeMaxStars || tags.some((tag) => bad.includes(tag));
}

/** Текст без телефонов, почты и ссылок (то же проверяет база). */
export function reviewTextOk(text: string): boolean {
  return !REVIEWS.forbidden.some((p) => new RegExp(p, "i").test(text));
}

/** Метка подходит стороне. */
export function reviewTagAllowed(direction: ReviewDirection, tag: string): boolean {
  const all: readonly string[] = [...REVIEW_TAGS[direction].good, ...REVIEW_TAGS[direction].bad];
  return all.includes(tag);
}
