// Глубина карточек и кнопок по темам (D-104, 12.11.2026). «Небо» — поверхность и
// одна мягкая тень, контура нет. «Тетрадь» — графитовый контур `line` и тень,
// сдвинутая вправо-вниз без размытия (как заливка у рисунков «Рисунок»).

import { colors, type ThemeName } from "./colors";

type ByTheme = Readonly<Record<ThemeName, string>>;

export const depth: Readonly<Record<"card" | "raised" | "button", ByTheme>> = {
  /** Карточка на холсте. */
  card: {
    nebo: "0px 1px 1px rgba(16,28,40,0.03), 0px 14px 34px -20px rgba(16,28,40,0.2)",
    tetrad: `3px 3px 0px 0px ${colors.tetrad.offset}`,
  },
  /** Выбранный сегмент, активный пункт меню, плавающая панель. */
  raised: {
    nebo: "0px 1px 2px rgba(16,28,40,0.06), 0px 4px 12px -4px rgba(16,28,40,0.12)",
    tetrad: `2px 2px 0px 0px ${colors.tetrad.line}`,
  },
  /** Главная и мягкая кнопка: в «Небе» без тени. */
  button: {
    nebo: "",
    tetrad: `3px 3px 0px 0px ${colors.tetrad.line}`,
  },
};

/** Толщина контура `line` у карточек, кнопок и аватаров: 0 — контура нет. */
export const edge: Readonly<Record<ThemeName, number>> = { nebo: 0, tetrad: 1.5 };
