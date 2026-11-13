// Уровень рейтинга (E2.2, D-117; 05 §4.2 «Цвет»): слово и тон — одно место
// для сводки магазина и окна «Мой рейтинг» покупателя. Новый клиент — серый:
// истории нет — это не минус.
import type { RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";

export type RatingTone = "good" | "neutral" | "warning" | "danger";

const TONE: Readonly<Record<RatingTierId, RatingTone>> = {
  new: "neutral",
  excellent: "good",
  good: "good",
  fair: "neutral",
  weak: "warning",
  risky: "danger",
};

export interface RatingTierView {
  label: string;
  tone: RatingTone;
}

export function ratingTierView(tier: RatingTierId): RatingTierView {
  return { label: t.rating.tiers[tier], tone: TONE[tier] };
}
