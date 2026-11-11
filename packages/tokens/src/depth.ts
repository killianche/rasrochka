// Глубина карточек (редизайн 10.11.2026, docs/reviews/2026-11-10-redesign.md §3):
// в светлой теме — поверхность и одна мягкая тень, в тёмной — поверхность и край.

import type { ThemeName } from "./colors";

export const depth: Readonly<Record<"card" | "raised", Readonly<Record<ThemeName, string>>>> = {
  /** Карточка на холсте. */
  card: {
    light: "0px 1px 2px rgba(16,28,40,0.04), 0px 10px 28px -14px rgba(16,28,40,0.18)",
    dark: "inset 0px 0px 0px 1px rgba(255,255,255,0.08)",
  },
  /** Выбранный сегмент, активный пункт меню, плавающая панель. */
  raised: {
    light: "0px 1px 2px rgba(16,28,40,0.06), 0px 4px 12px -4px rgba(16,28,40,0.12)",
    dark: "inset 0px 0px 0px 1px rgba(255,255,255,0.12)",
  },
};
