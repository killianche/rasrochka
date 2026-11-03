// Card — карточка-группа на surface (09 §4): без теней и рамок, глубина только
// сменой поверхности. `list` — для списков строк: отступ сверху и снизу меньше,
// воздух дают сами строки.

import { radius, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

export interface CardProps {
  children: ReactNode;
  variant?: "padded" | "list";
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, variant = "padded", style }: CardProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          paddingHorizontal: space.lg,
          paddingVertical: variant === "list" ? space.xxs : space.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
