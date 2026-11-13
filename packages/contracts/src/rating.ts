// Рейтинг на платформе (E2.2, D-117; 05 §4). Самому человеку рейтинг не
// показываем (D-119); магазину — только уровень, полем ratingTier сводки
// истории (history.ts).
import { RATING_TIERS } from "@rasrochka/rules";
import { z } from "zod";

export const ratingTierSchema = z.enum(RATING_TIERS);
