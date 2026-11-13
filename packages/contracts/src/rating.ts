// Рейтинг на платформе (E2.2, D-117; 05 §4): «Мой рейтинг» покупателя.
// Магазину — только уровень, полем ratingTier сводки истории (history.ts).
import { RATING_TIERS } from "@rasrochka/rules";
import { z } from "zod";

export const ratingTierSchema = z.enum(RATING_TIERS);

export const myTrustSchema = z.object({
  tier: ratingTierSchema,
  /** 0–100; null — «Новый клиент» (истории ещё нет). */
  score: z.int().min(0).max(100).nullable(),
  /** Причины текстом, главное первым (05 §4.1 п. 5). */
  reasons: z.array(z.string()),
  formulaVersion: z.int().min(1),
  computedAt: z.iso.datetime(),
  /** «Как менялся»: новые сверху, не больше RATING.historyMax. */
  history: z.array(
    z.object({
      at: z.iso.datetime(),
      tier: ratingTierSchema,
      score: z.int().min(0).max(100).nullable(),
    }),
  ),
});

export type MyTrust = z.infer<typeof myTrustSchema>;
