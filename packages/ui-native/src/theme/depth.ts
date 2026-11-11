// Глубина поверхностей (редизайн 10.11.2026, docs/reviews/2026-11-10-redesign.md
// §2.3): светлая тема — поверхность и одна мягкая тень, тёмная — поверхность и
// край 1 px `hairline`. Тень — строка `boxShadow` из токенов (depth.card/raised):
// её понимают и React Native (новая архитектура, iOS и Android), и веб-версия
// демо; отдельные shadow*/elevation не нужны и дали бы две разные тени.
// В тёмной теме край — обычная рамка: `inset`-тень на Android рисуется не везде.

import { depth, size } from "@rasrochka/tokens";
import type { ViewStyle } from "react-native";
import { useTheme } from "./ThemeProvider";

export type DepthKind = keyof typeof depth;

export function useDepth(kind: DepthKind = "card"): ViewStyle {
  const { scheme, colors } = useTheme();
  return scheme === "light"
    ? { boxShadow: depth[kind].light }
    : { borderWidth: size.hairline, borderColor: colors.hairline };
}
