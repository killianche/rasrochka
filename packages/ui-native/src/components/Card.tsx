// Card — карточка-группа (редизайн 10.11.2026): белая поверхность на холсте
// canvas с мягкой тенью в светлой теме, тёмная поверхность с краем hairline в тёмной
// (theme/depth.ts). Вложенных карточек нет: внутренние плитки — на surface2.
// `list` — для списков строк: сверху и снизу отступ меньше, воздух дают строки.

import { radius, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useDepth } from "../theme/depth";
import { useTheme } from "../theme/ThemeProvider";

export interface CardProps {
  children: ReactNode;
  variant?: "padded" | "list";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Card({ children, variant = "padded", style, testID }: CardProps) {
  const { colors } = useTheme();
  const depth = useDepth("card");
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          paddingHorizontal: space.lg,
          paddingVertical: variant === "list" ? space.xxs : space.lg,
        },
        depth,
        style,
      ]}
    >
      {children}
    </View>
  );
}
