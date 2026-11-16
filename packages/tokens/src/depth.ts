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
    // «Сейф · день» (D-152): пара тёмной — белая карта над каменным холстом. Вместо светлого
    // волоска ночи — тонкий тёплый контур, короткая тень у края и глубокая мягкая вниз.
    seyfDay:
      "0px 0px 0px 1px rgba(28,26,22,0.05), 0px 1px 2px rgba(28,26,22,0.06), 0px 14px 30px -16px rgba(40,30,14,0.26)",
  },
  /** Выбранный сегмент, активный пункт меню, плавающая панель. */
  raised: {
    nebo: "0px 1px 2px rgba(16,28,40,0.06), 0px 4px 12px -4px rgba(16,28,40,0.12)",
    tetrad: `2px 2px 0px 0px ${colors.tetrad.line}`,
    seyf: "inset 0px 1px 0px 0px rgba(255,255,255,0.07), 0px 2px 8px -2px rgba(0,0,0,0.6)",
    seyfDay:
      "0px 0px 0px 1px rgba(28,26,22,0.05), 0px 1px 2px rgba(28,26,22,0.08), 0px 4px 12px -4px rgba(40,30,14,0.18)",
  },
  /** Главная и мягкая кнопка: в «Небе» без тени. */
  button: {
    nebo: "",
    tetrad: `3px 3px 0px 0px ${colors.tetrad.line}`,
    // Латунная кнопка: блик сверху и тёплое свечение вниз.
    seyf: "inset 0px 1px 0px 0px rgba(255,255,255,0.35), 0px 8px 18px -8px rgba(220,187,130,0.45)",
    // Золотая кнопка (D-152), как латунь ночью: светлый блик по верху, мягкий свет к середине
    // и тёплая тень вниз — металл, а не плоская охра.
    seyfDay:
      "inset 0px 1px 0px 0px rgba(255,238,200,0.5), inset 0px 14px 18px -12px rgba(255,226,160,0.28), 0px 8px 18px -8px rgba(126,90,12,0.5)",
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
      "0px -8px 16px -10px rgba(40,30,14,0.16), 0px 14px 30px -16px rgba(40,30,14,0.28), inset 0px 1px 0px 0px rgba(255,255,255,0.85)",
  },
};

/** Толщина контура `line` у карточек, кнопок и аватаров: 0 — контура нет. */
export const edge: Readonly<Record<WebThemeName, number>> = {
  nebo: 0,
  tetrad: 1.5,
  seyf: 0,
  seyfDay: 0,
};
