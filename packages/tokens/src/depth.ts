// Глубина карточек и кнопок по темам. «Строгий» (14.11.2026): тонкие линии вместо
// теней — карточка обведена волоском `line` 1 pt, тени нет; у выбранного сегмента
// и плавающей панели — едва заметная тень. Кнопки и сегменты — без контура.

import type { ThemeName } from "./colors";

type ByTheme = Readonly<Record<ThemeName, string>>;

export const depth: Readonly<Record<"card" | "raised" | "button", ByTheme>> = {
  /** Карточка на холсте: тени нет, только контур `line`. */
  card: { light: "", dark: "" },
  /** Выбранный сегмент, активный пункт меню, плавающая панель. */
  raised: {
    light: "0px 1px 3px rgba(15,20,25,0.08)",
    dark: "0px 1px 3px rgba(0,0,0,0.5)",
  },
  /** Главная и мягкая кнопка: без тени. */
  button: { light: "", dark: "" },
};

/** Толщина контура `line` у карточек и плиток: 0 — контура нет. */
export const edge: Readonly<Record<ThemeName, number>> = { light: 1, dark: 1 };

/** Толщина контура `line` у кнопок, сегментов, шторки и нижней панели: в «Строгом» его нет. */
export const controlEdge: Readonly<Record<ThemeName, number>> = { light: 0, dark: 0 };
