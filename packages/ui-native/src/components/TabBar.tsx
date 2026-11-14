// TabBar — нижняя панель веб-версии приложений («Строгий», 14.11.2026): на
// телефоне панель рисует система (NativeTabs), в браузере — ровная полоса на всю
// ширину цвета tabbar с волоском hairline сверху, без тени и таблеток; активная
// вкладка — значок и подпись цветом бренда, остальные — mute. Подпись не больше
// 16 pt даже при крупном шрифте — как у системной панели.

import { radius, size, space, typography } from "@rasrochka/tokens";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PressableScale } from "../motion/PressableScale";
import { useTextScale, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export interface TabBarItem {
  key: string;
  label: string;
  icon: LucideIcon;
  focused: boolean;
  onPress: () => void;
}

/** Подпись вкладки не крупнее 16 pt (iOS: крупная подпись — по долгому нажатию). */
const LABEL_CAP = size.iconSmall / typography.caption.fontSize;

export function TabBar({ items }: { items: readonly TabBarItem[] }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const labelScale = Math.min(useTextScale(), LABEL_CAP);
  return (
    <View
      style={{
        backgroundColor: colors.tabbar,
        borderTopWidth: size.hairline,
        borderTopColor: colors.hairline,
        paddingHorizontal: space.sm,
        paddingTop: space.xxs,
        paddingBottom: Math.max(insets.bottom, space.sm),
      }}
    >
      <View
        role="tablist"
        style={{
          flexDirection: "row",
          maxWidth: size.phoneColumn,
          width: "100%",
          alignSelf: "center",
        }}
      >
        {items.map((item) => (
          <PressableScale
            key={item.key}
            role="tab"
            aria-selected={item.focused}
            aria-label={item.label}
            onPress={item.onPress}
            style={{ flex: 1 }}
            faceStyle={(pressed) => ({
              minHeight: size.input,
              borderRadius: radius.control,
              alignItems: "center",
              justifyContent: "center",
              gap: size.selectedEdge,
              backgroundColor: pressed ? colors.surfacePressed : "transparent",
            })}
          >
            <Icon
              icon={item.icon}
              size={size.iconMedium + size.selectedEdge}
              color={item.focused ? colors.brand : colors.mute}
            />
            <AppText
              variant="caption"
              tone={item.focused ? "brand" : "mute"}
              allowFontScaling={false}
              numberOfLines={1}
              style={{
                fontSize: typography.caption.fontSize * labelScale,
                lineHeight: typography.caption.lineHeight * labelScale,
              }}
            >
              {item.label}
            </AppText>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}
