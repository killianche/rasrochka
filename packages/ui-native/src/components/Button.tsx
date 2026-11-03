// Button (09 §4): главная — пилюля 48 pt цвета brand, текст on-brand;
// контурная — край 1 px outline на canvas; мягкая — surface. Нажатие:
// сжатие 0,97 и цвет нажатия. Высота — minHeight: при крупном шрифте кнопка
// растёт вместе с подписью и не режет её.

import { type ColorToken, radius, size, space } from "@rasrochka/tokens";
import { ActivityIndicator, type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export type ButtonVariant = "primary" | "outline" | "soft";

const FACE: Record<
  ButtonVariant,
  { background: ColorToken; pressed: ColorToken; ink: ColorToken; edge?: ColorToken }
> = {
  primary: { background: "brand", pressed: "brandPressed", ink: "onBrand" },
  outline: { background: "canvas", pressed: "surfacePressed", ink: "ink", edge: "outline" },
  soft: { background: "surface", pressed: "surfacePressed", ink: "ink" },
};

export interface ButtonProps {
  title: string;
  variant?: ButtonVariant;
  onPress?: () => void;
  disabled?: boolean;
  /** Идёт отправка: вместо подписи — индикатор, подпись остаётся для читалки. */
  loading?: boolean;
  icon?: LucideIcon;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  title,
  variant = "primary",
  onPress,
  disabled = false,
  loading = false,
  icon,
  accessibilityHint,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const face = FACE[variant];
  const inactive = disabled || loading;

  return (
    <PressableScale
      role="button"
      aria-label={title}
      aria-disabled={disabled}
      aria-busy={loading}
      accessibilityHint={accessibilityHint}
      disabled={inactive}
      onPress={onPress}
      style={[{ maxWidth: "100%" }, style]}
      faceTestID="button-face"
      faceStyle={(pressed) => ({
        minHeight: size.button,
        paddingHorizontal: space.xl,
        paddingVertical: space.sm,
        borderRadius: radius.full,
        borderCurve: "continuous",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        backgroundColor: colors[pressed && !inactive ? face.pressed : face.background],
        borderWidth: face.edge ? size.hairline : 0,
        borderColor: face.edge ? colors[face.edge] : undefined,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          // Подпись переносится, а не вылезает за края кнопки при крупном шрифте.
          flexShrink: 1,
          opacity: loading ? 0 : 1,
        }}
      >
        {icon ? <Icon icon={icon} tone={face.ink} size={size.iconMedium} /> : null}
        <AppText variant="bodyStrong" tone={face.ink} align="center" style={{ flexShrink: 1 }}>
          {title}
        </AppText>
      </View>
      {loading ? (
        <ActivityIndicator
          color={colors[face.ink]}
          style={{ position: "absolute", alignSelf: "center" }}
        />
      ) : null}
    </PressableScale>
  );
}
