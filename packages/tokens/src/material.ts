// Главная плашка под главной суммой (09 §2.3). Цвета — в палитре темы
// (`material*` в colors.ts), здесь — геометрия и глубина по темам. «Строгий»
// (14.11.2026): ровная графитовая плашка без градиента, блика и тени; в тёмной
// теме — волосок по краю, чтобы плашка отделялась от фона.

import { radius, space } from "./scales";

/** Пустая тень: «0 0 #0000», а не none — none в составном box-shadow сбрасывает всё объявление. */
export const NO_SHADOW = "0px 0px 0px 0px rgba(0,0,0,0)";

export const material = {
  /** Угол линейного градиента, как в CSS (0° — вверх, 90° — вправо). Цвета начала и конца равны. */
  angle: 145,
  /** Радиальный блик `materialGlow` из правого верхнего угла гаснет к этой доле радиуса. */
  glowStop: 0.6,
  radius: radius.hero,
  padding: space.lg,
  /** Толщина края `materialEdge`: в светлой края нет, в тёмной — волосок. */
  edgeWidth: { light: 0, dark: 1 },
  /** `boxShadow` по теме (для CSS и React Native): плашка без тени. */
  depth: { light: NO_SHADOW, dark: NO_SHADOW },
  /** Шторка у нижнего края: лёгкая тень вверх. */
  sheetDepth: {
    light: "0px -12px 32px -16px rgba(15,20,25,0.18)",
    dark: "0px -12px 32px -16px rgba(0,0,0,0.6)",
  },
} as const;
