// Глубина поверхностей по теме (D-104): «Небо» — поверхность и одна мягкая тень,
// «Тетрадь» — графитовый контур `line` 1,5 pt и тень, сдвинутая без размытия.
// Тень — строка `boxShadow` из токенов (depth.card/raised/button): её понимают и
// React Native (новая архитектура, iOS и Android), и веб-версия демо.

import { depth, edge, linearColors } from "@rasrochka/tokens";
import type { ViewStyle } from "react-native";
import { useTheme } from "./ThemeProvider";

export type DepthKind = keyof typeof depth;

export function useDepth(kind: DepthKind = "card"): ViewStyle {
  const { scheme, colors } = useTheme();
  // The approved Linear screens use a hairline instead of the legacy offset shadow.
  if (colors === linearColors.light || colors === linearColors.dark) {
    return kind === "card"
      ? { borderWidth: 1, borderColor: colors.hairline, borderRadius: 14 }
      : {};
  }
  const shadow = depth[kind][scheme];
  return {
    ...(shadow ? { boxShadow: shadow } : null),
    ...(edge[scheme] ? { borderWidth: edge[scheme], borderColor: colors.line } : null),
  };
}
