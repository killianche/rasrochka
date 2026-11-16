// Глубина карточек и кнопок по темам (D-104, 12.11.2026). «Небо» — поверхность и
// одна мягкая тень, контура нет. «Тетрадь» — графитовый контур `line` и тень,
// сдвинутая вправо-вниз без размытия (как заливка у рисунков «Рисунок»).

import { colors, type WebThemeName } from "./colors";

type ByTheme = Readonly<Record<WebThemeName, string>>;

export const depth: Readonly<Record<"card" | "raised" | "button" | "stack", ByTheme>> = {
  /** Карточка на холсте. */
  card: {
    nebo: "0px 1px 1px rgba(16,28,40,0.03), 0px 14px 34px -20px rgba(16,28,40,0.2)",
    tetrad: `3px 3px 0px 0px ${colors.tetrad.offset}`,
    // «Сейф» (D-144): на тёмном тень почти не видна — карточку отделяет светлый
    // волосок по верхнему краю и глубокая тень вниз, как у карт в прототипе.
    seyf: "inset 0px 1px 0px 0px rgba(255,255,255,0.06), 0px 18px 36px -18px rgba(0,0,0,0.8)",
    // «Сейф · день» (D-149 → D-151): белая карта на белом холсте, как в Revolut — короткая тень у
    // края и широкая мягкая вниз, нейтральные чёрные, без контура.
    seyfDay: "0px 1px 3px rgba(0,0,0,0.06), 0px 6px 20px rgba(0,0,0,0.06)",
  },
  /** Выбранный сегмент, активный пункт меню, плавающая панель. */
  raised: {
    nebo: "0px 1px 2px rgba(16,28,40,0.06), 0px 4px 12px -4px rgba(16,28,40,0.12)",
    tetrad: `2px 2px 0px 0px ${colors.tetrad.line}`,
    seyf: "inset 0px 1px 0px 0px rgba(255,255,255,0.07), 0px 2px 8px -2px rgba(0,0,0,0.6)",
    seyfDay: "0px 1px 2px rgba(0,0,0,0.06), 0px 3px 10px rgba(0,0,0,0.08)",
  },
  /** Главная и мягкая кнопка: в «Небе» без тени. */
  button: {
    nebo: "",
    tetrad: `3px 3px 0px 0px ${colors.tetrad.line}`,
    // Латунная кнопка: блик сверху и тёплое свечение вниз.
    seyf: "inset 0px 1px 0px 0px rgba(255,255,255,0.35), 0px 8px 18px -8px rgba(220,187,130,0.45)",
    // Чёрная кнопка (D-150, D-151 — цвет action): тонкий блик сверху, короткая мягкая тень вниз.
    seyfDay: "inset 0px 1px 0px 0px rgba(255,255,255,0.12), 0px 4px 12px -4px rgba(0,0,0,0.32)",
  },
  /**
   * Карточка стопки (как в Apple Wallet): тень вверх отделяет её от карточки под
   * ней, тень вниз — от холста, волосок света по верхнему краю. В «Тетради» —
   * только контур line (его рисует компонент), без сдвинутой тени: в стопке она
   * легла бы на соседнюю карточку.
   */
  stack: {
    nebo: "0px -8px 18px -12px rgba(16,28,40,0.22), 0px 14px 30px -20px rgba(16,28,40,0.24), inset 0px 1px 0px 0px rgba(255,255,255,0.7)",
    tetrad: "0px -6px 12px -10px rgba(16,28,40,0.14)",
    seyf: "0px -10px 22px -10px rgba(0,0,0,0.75), 0px 18px 36px -18px rgba(0,0,0,0.8), inset 0px 1px 0px 0px rgba(255,255,255,0.09)",
    seyfDay:
      "0px -4px 12px -8px rgba(0,0,0,0.1), 0px 8px 24px -12px rgba(0,0,0,0.14), inset 0px 1px 0px 0px rgba(255,255,255,0.8)",
  },
};

/** Толщина контура `line` у карточек, кнопок и аватаров: 0 — контура нет. */
export const edge: Readonly<Record<WebThemeName, number>> = {
  nebo: 0,
  tetrad: 1.5,
  seyf: 0,
  seyfDay: 0,
};
