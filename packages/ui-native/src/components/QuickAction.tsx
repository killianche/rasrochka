// QuickAction — круг 48 pt на surface с подписью caption под ним (09 §4):
// «Новая рассрочка», «Сканировать QR», «Позвонить».

import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export interface QuickActionProps {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function QuickAction({ icon, label, onPress, style }: QuickActionProps) {
  const { colors } = useTheme();
  return (
    <PressableScale
      role="button"
      aria-label={label}
      onPress={onPress}
      // В узком ряду (крупный шрифт) действие сжимается, подпись переносится.
      style={[{ flexShrink: 1, maxWidth: "100%" }, style]}
      faceStyle={() => ({
        minWidth: size.quickActionMinWidth,
        alignItems: "center",
        gap: space.xs,
      })}
    >
      {(pressed) => (
        <>
          <View
            style={{
              width: size.quickAction,
              height: size.quickAction,
              borderRadius: radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? colors.surfacePressed : colors.surface,
            }}
          >
            <Icon icon={icon} />
          </View>
          <AppText variant="caption" align="center">
            {label}
          </AppText>
        </>
      )}
    </PressableScale>
  );
}
