// Иконка-плитка 36 у заголовка карточки (редизайн 10.11.2026, §2.6): карточка
// узнаётся без чтения. Нейтральная — на surface2, со смыслом — на мягком тоне.

import { radius, size, space, type Tone, toneColors } from "@rasrochka/tokens";
import { View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export const ICON_TILE = size.touch - space.sm;

export function IconTile({ icon, tone }: { icon: LucideIcon; tone?: Tone }) {
  const { colors } = useTheme();
  const look = tone ? toneColors[tone] : null;
  return (
    <View
      aria-hidden
      style={{
        width: ICON_TILE,
        height: ICON_TILE,
        borderRadius: tone ? radius.full : radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: look ? colors[look.soft] : colors.surface2,
        flexShrink: 0,
      }}
    >
      <Icon icon={icon} size={size.iconMedium} color={look ? colors[look.mark] : colors.ink} />
    </View>
  );
}
