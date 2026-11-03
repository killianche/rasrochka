// Icon — Lucide (09 §9): одна линейная система, 24 pt, линия 2. Цвет — токен.
// По умолчанию иконка декоративная и скрыта от читалки: смысл несёт текст
// рядом. С `label` — самостоятельное изображение с подписью.

import { size as sizes } from "@rasrochka/tokens";
import { View } from "react-native";
import { type Theme, useTextScale, useTheme } from "../theme/ThemeProvider";
import type { LucideIcon } from "./icons";

export interface IconProps {
  icon: LucideIcon;
  tone?: keyof Theme["colors"];
  /** Цвет не из темы: например, белый на материальной карточке. */
  color?: string;
  size?: number;
  /** Подпись для читалки, если иконка несёт смысл одна. */
  label?: string;
}

/**
 * Иконки растут вместе с текстом (системный Dynamic Type и dev-множитель), как
 * символы iOS, но не больше чем в 1,5 раза.
 */
const ICON_SCALE_CAP = 1.5;

export function Icon({ icon: Glyph, tone = "ink", color, size = sizes.icon, label }: IconProps) {
  const { colors } = useTheme();
  const side = size * Math.min(useTextScale(), ICON_SCALE_CAP);
  return (
    <View
      {...(label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true })}
      // Рядом с длинным текстом при крупном шрифте иконка не сжимается в точку.
      style={{ width: side, height: side, flexShrink: 0 }}
    >
      <Glyph size={side} color={color ?? colors[tone]} strokeWidth={sizes.iconStroke} />
    </View>
  );
}
