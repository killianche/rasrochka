// TabBar — плавающая нижняя панель веб-версии приложений (редизайн 10.11.2026,
// §4 «Панель приложений»): на телефоне панель рисует система (NativeTabs, iOS 26
// — «жидкое стекло»), в браузере — её силуэт: таблетка на всю ширину с полем 16,
// полупрозрачный tabbar (expo-blur в проекте нет — без размытия), край
// hairline, тень raised; активная вкладка — таблетка brand-soft. Подпись не
// больше 16 pt даже при крупном шрифте — как у системной панели.

import { edge, radius, size, space, typography } from "@rasrochka/tokens";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PressableScale } from "../motion/PressableScale";
import { useDepth } from "../theme/depth";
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
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const raised = useDepth("raised");
  const labelScale = Math.min(useTextScale(), LABEL_CAP);
  return (
    <View
      style={{
        backgroundColor: colors.canvas,
        paddingHorizontal: items.length > 3 ? space.lg : space.xxxl - space.sm,
        paddingTop: space.xs,
        paddingBottom: Math.max(insets.bottom, space.lg) + space.xs,
      }}
    >
      <View
        role="tablist"
        style={[
          {
            flexDirection: "row",
            padding: space.xxs,
            borderRadius: radius.full,
            backgroundColor: colors.tabbar,
            maxWidth: size.phoneColumn,
            width: "100%",
            alignSelf: "center",
          },
          raised,
          // Свой волосок — только без контура темы: в «Тетради» край даёт raised (line).
          edge[scheme] ? null : { borderWidth: size.hairline, borderColor: colors.hairline },
        ]}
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
              minHeight: size.input + space.xxs,
              borderRadius: radius.full,
              alignItems: "center",
              justifyContent: "center",
              gap: size.selectedEdge,
              backgroundColor: item.focused
                ? colors.brandSoft
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <Icon
              icon={item.icon}
              size={size.iconMedium + size.selectedEdge}
              color={item.focused ? colors.brandSoftInk : colors.mute}
            />
            <AppText
              variant="caption"
              tone={item.focused ? "brandSoftInk" : "mute"}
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
