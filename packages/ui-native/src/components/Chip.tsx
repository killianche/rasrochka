// Chip — пилюля ≥ 44 pt (09 §4): мягкая на surface или контурная. Выбранная —
// фон brand-soft, текст brand-soft-ink, край 2 px brand. `toggle` — для
// переключателей «вкл/выкл» (роль switch).

import { radius, size, space } from "@rasrochka/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export interface ChipProps {
  label: string;
  onPress?: () => void;
  variant?: "soft" | "outline";
  selected?: boolean;
  /** Переключатель: читалка услышит «вкл/выкл». */
  toggle?: boolean;
  icon?: LucideIcon;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  onPress,
  variant = "soft",
  selected = false,
  toggle = false,
  icon,
  accessibilityLabel,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const edge = selected ? size.selectedEdge : variant === "outline" ? size.hairline : 0;
  const ink = selected ? "brandSoftInk" : "ink";

  return (
    <PressableScale
      role={toggle ? "switch" : "button"}
      aria-label={accessibilityLabel ?? label}
      {...(toggle ? { "aria-checked": selected } : { "aria-selected": selected })}
      onPress={onPress}
      style={style}
      faceStyle={(pressed) => ({
        minHeight: size.touch,
        paddingHorizontal: space.lg - edge,
        paddingVertical: space.xs,
        borderRadius: radius.full,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.xs,
        borderWidth: edge,
        borderColor: selected ? colors.brand : colors.outline,
        backgroundColor: selected
          ? colors.brandSoft
          : pressed
            ? colors.surfacePressed
            : variant === "outline"
              ? colors.canvas
              : colors.surface,
      })}
    >
      {icon ? <Icon icon={icon} tone={ink} size={size.iconSmall} /> : null}
      <AppText variant="smallStrong" tone={ink} align="center" style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </PressableScale>
  );
}
