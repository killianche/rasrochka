// Screen — экран с прокруткой на canvas. Отступ от чёлки и полосы «домой»
// держит сам (контракт xtrud: ни один экран не рисует под часами), от краёв —
// 16 pt (09 §4).

import { size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { ScrollView, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";

export interface ScreenProps {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Screen({ children, contentStyle, testID }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      testID={testID}
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[
        {
          width: "100%",
          maxWidth: size.phoneColumn,
          alignSelf: "center",
          paddingTop: insets.top + space.sm,
          paddingBottom: insets.bottom + space.xxl,
          paddingLeft: insets.left + space.lg,
          paddingRight: insets.right + space.lg,
        },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
