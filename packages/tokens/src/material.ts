// Материальная карточка под главной суммой (09 §2.3). Цвета — в палитре темы
// (`material*` в colors.ts), здесь — геометрия и глубина по темам (D-104):
// «Небо» — синий градиент с голубым бликом и мягкой тенью, «Тетрадь» — светлая
// голубая плашка с графитовым контуром и сдвинутой тенью цвета бренда.

import { colors } from "./colors";
import { radius, space } from "./scales";

export const material = {
  /** Угол линейного градиента, как в CSS (0° — вверх, 90° — вправо). */
  angle: 145,
  /** Радиальный блик `materialGlow` из правого верхнего угла гаснет к этой доле радиуса. */
  glowStop: 0.6,
  radius: radius.hero,
  padding: space.lg,
  /** Толщина края `materialEdge`: в «Небе» — волосок поверх градиента, в «Тетради» — контур. */
  edgeWidth: { nebo: 1, tetrad: 1.5, seyf: 1, seyfDay: 1 },
  /** `boxShadow` по теме (для CSS и React Native). */
  depth: {
    nebo: "0px 24px 48px -24px rgba(18,90,142,0.55)",
    tetrad: `5px 5px 0px 0px ${colors.tetrad.brand}`,
    // «Сейф» (D-144): тёмная плашка с латунным бликом, глубокая тень вниз.
    seyf: "0px 24px 44px -18px rgba(0,0,0,0.85)",
    // «Сейф · день» (D-152): светлая шампань с золотым краем — тёплая глубокая тень вниз.
    seyfDay: "0px 1px 2px rgba(28,26,22,0.06), 0px 24px 44px -22px rgba(70,52,16,0.36)",
  },
  /** Шторка у нижнего края: тень вверх. */
  sheetDepth: {
    nebo: "0px -16px 40px -16px rgba(15,90,136,0.3)",
    tetrad: "0px -12px 32px -16px rgba(43,53,66,0.22)",
    seyf: "0px -16px 40px -16px rgba(0,0,0,0.7)",
    seyfDay: "0px -10px 32px -12px rgba(40,30,14,0.2)",
  },
} as const;
