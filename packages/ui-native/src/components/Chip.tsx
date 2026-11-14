// Chip — чип ≥ 44 pt («Строгий», 09 §4): радиус `chip` 6, мягкий — на surface-2,
// контурный — волосок outline. Выбранный — заливка brand, текст on-brand.
// `toggle` — для переключателей «вкл/выкл» (роль switch).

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
  const edge = !selected && variant === "outline" ? size.hairline : 0;
  const ink = selected ? "onBrand" : "ink";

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
        borderRadius: radius.chip,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.xs,
        borderWidth: edge,
        borderColor: selected ? colors.brand : colors.outline,
        backgroundColor: selected
          ? colors.brand
          : pressed
            ? colors.surfacePressed
            : variant === "outline"
              ? colors.surface
              : colors.surface2,
      })}
    >
      {icon ? <Icon icon={icon} tone={ink} size={size.iconSmall} /> : null}
      <AppText variant="smallStrong" tone={ink} align="center" style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </PressableScale>
  );
}
