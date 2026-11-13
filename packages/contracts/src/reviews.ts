// Отзывы в обе стороны, споры и модерация (E2.3, D-118; 05 §4.5 и §5).
// Время — ISO UTC, деньги — копейки целым числом. Названий других магазинов
// и текста отзывов в сводке нет (history.ts): только своему магазину, автору
// и тому, о ком отзыв.
import { DISPUTE_DECISIONS, DISPUTE_STATUSES, REVIEW_DIRECTIONS, REVIEWS } from "@rasrochka/rules";
import { z } from "zod";

const tag = z.string().min(1).max(40);

export const reviewBodySchema = z.object({
  stars: z.int().min(REVIEWS.stars.min).max(REVIEWS.stars.max),
  tags: z.array(tag).max(REVIEWS.tagsMax),
  body: z.string().max(REVIEWS.bodyMax).nullable().optional(),
});

export const reviewReplyBodySchema = z.object({
  body: z.string().min(REVIEWS.replyMin).max(REVIEWS.bodyMax),
});

export const disputeReasonBodySchema = z.object({
  reason: z.string().min(REVIEWS.reason.min).max(REVIEWS.reason.max),
});

export const disputeNoteBodySchema = z.object({
  note: z.string().min(REVIEWS.reason.min).max(REVIEWS.reason.max),
});

export const reviewDisputeSchema = z.object({
  id: z.uuid(),
  status: z.enum(DISPUTE_STATUSES),
  createdAt: z.iso.datetime(),
  dueAt: z.iso.datetime(),
});

export const reviewSchema = z.object({
  id: z.uuid(),
  contractId: z.uuid(),
  direction: z.enum(REVIEW_DIRECTIONS),
  stars: z.int().min(1).max(5),
  tags: z.array(z.string()),
  body: z.string().nullable(),
  createdAt: z.iso.datetime(),
  /** Смотрит автор: до когда можно изменить (null — нельзя). */
  editableUntil: z.iso.datetime().nullable(),
  /** Негатив о человеке: с этого времени видят другие магазины (D-047). */
  othersFrom: z.iso.datetime().nullable(),
  hidden: z.boolean(),
  reply: z.object({ body: z.string(), at: z.iso.datetime() }).nullable(),
  dispute: reviewDisputeSchema.nullable(),
  /** Негатив по договору, который оплачен — «Долг погашен» (D-047). */
  debtPaid: z.boolean(),
});

export const disputeOpenedSchema = z.object({
  id: z.uuid(),
  status: z.enum(DISPUTE_STATUSES),
  dueAt: z.iso.datetime(),
});

/** Карточка клиента: свои договоры с ним и свой отзыв по каждому. */
export const orgClientReviewsSchema = z.object({
  contracts: z.array(
    z.object({
      contractId: z.uuid(),
      number: z.string(),
      status: z.string(),
      confirmed: z.boolean(),
      canWrite: z.boolean(),
      review: reviewSchema.nullable(),
    }),
  ),
});

export const orgReviewSchema = reviewSchema.extend({
  /** «Имя Ф.» покупателя (D-049). */
  author: z.string(),
  number: z.string(),
});

export const orgReviewsSchema = z.object({
  count: z.int().min(0),
  /** Средняя оценка, один знак (null — отзывов нет). */
  average: z.number().nullable(),
  reviews: z.array(orgReviewSchema),
  /** Открытые споры покупателей по отметкам «злостная» этого магазина. */
  disputes: z.array(
    z.object({
      id: z.uuid(),
      contractId: z.uuid(),
      number: z.string(),
      client: z.string(),
      reason: z.string(),
      createdAt: z.iso.datetime(),
      dueAt: z.iso.datetime(),
      storeNote: z.string().nullable(),
    }),
  ),
});

export const myReviewsSchema = z.object({
  /** Отзывы магазинов обо мне — с названием магазина. */
  aboutMe: z.array(reviewSchema.extend({ store: z.string() })),
  /** Мои договоры, по которым можно оставить отзыв, и мой отзыв. */
  mine: z.array(
    z.object({
      contractId: z.uuid(),
      store: z.string(),
      status: z.string(),
      canWrite: z.boolean(),
      review: reviewSchema.nullable(),
    }),
  ),
  /** Отметки «злостная просрочка» и спор по ним (D-047). */
  marks: z.array(
    z.object({
      contractId: z.uuid(),
      store: z.string(),
      setAt: z.iso.datetime(),
      othersFrom: z.iso.datetime(),
      contractStatus: z.string(),
      canDispute: z.boolean(),
      dispute: reviewDisputeSchema.nullable(),
    }),
  ),
  /** Свежий негатив и отметки без спора, которые ещё не видят другие. */
  fresh: z.int().min(0),
});

export const adminDisputeSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["review", "mark"]),
  side: z.enum(["org", "person"]).nullable(),
  reason: z.string(),
  createdAt: z.iso.datetime(),
  dueAt: z.iso.datetime(),
  store: z.string(),
  orgId: z.uuid(),
  personId: z.uuid(),
  client: z.string(),
  number: z.string(),
  contractStatus: z.string(),
  paidKop: z.int(),
  totalKop: z.int(),
  overdueDays: z.int(),
  review: reviewSchema.nullable(),
  storeNote: z.string().nullable(),
  mark: z.object({ reason: z.string().nullable(), setAt: z.iso.datetime().nullable() }).nullable(),
});

export const adminReviewsSchema = z.object({
  disputes: z.array(adminDisputeSchema),
  recent: z.array(
    reviewSchema.extend({
      store: z.string(),
      orgId: z.uuid(),
      personId: z.uuid(),
      client: z.string(),
      hiddenReason: z.string().nullable(),
    }),
  ),
});

export const adminDecideBodySchema = z.object({
  decision: z.enum(DISPUTE_DECISIONS),
  note: z.string().min(REVIEWS.reason.min).max(REVIEWS.reason.max),
});

export const adminReviewVisibilityBodySchema = z.object({
  hidden: z.boolean(),
  reason: z.string().min(REVIEWS.reason.min).max(REVIEWS.reason.max),
});

/** Сводка истории (history.ts): отзывы без текста и названий магазинов. */
export const historyReviewsSchema = z.object({
  count: z.int().min(0),
  average: z.number().nullable(),
  tags: z.array(z.object({ tag: z.string(), n: z.int().min(1) })),
  debtPaid: z.int().min(0),
});

export type Review = z.infer<typeof reviewSchema>;
export type OrgClientReviews = z.infer<typeof orgClientReviewsSchema>;
export type OrgReviews = z.infer<typeof orgReviewsSchema>;
export type MyReviews = z.infer<typeof myReviewsSchema>;
export type AdminReviews = z.infer<typeof adminReviewsSchema>;
export type AdminDispute = z.infer<typeof adminDisputeSchema>;
export type HistoryReviews = z.infer<typeof historyReviewsSchema>;
