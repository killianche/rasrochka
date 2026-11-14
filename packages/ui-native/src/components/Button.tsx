// Button (09 §4, «Строгий»): главная — 48 pt, радиус `control` 8, цвет brand,
// текст on-brand; контурная — край 1 px outline на surface; мягкая — brand-soft. Нажатие:
// сжатие 0,97 и цвет нажатия. Высота — minHeight: при крупном шрифте кнопка
// растёт вместе с подписью и не режет её.

import { type ColorToken, controlEdge, depth, radius, size, space } from "@rasrochka/tokens";
import { ActivityIndicator, type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { LucideIcon } from "./icons";

export type ButtonVariant = "primary" | "outline" | "soft" | "alert";

const FACE: Record<
  ButtonVariant,
  { background: ColorToken; pressed: ColorToken; ink: ColorToken; edge?: ColorToken }
> = {
  primary: { background: "brand", pressed: "brandPressed", ink: "onBrand" },
  // Редизайн 10.11.2026: контурная стоит на белых карточках — фон surface;
  // мягкая — тон бренда (brand-soft), а не серая плашка, которая терялась на белом.
  outline: { background: "surface", pressed: "surfacePressed", ink: "ink", edge: "outline" },
  soft: { background: "brandSoft", pressed: "badge", ink: "brandSoftInk" },
  // Главное действие на карточке долга (danger-soft, макет «А1» 12.11.2026).
  alert: { background: "dangerInk", pressed: "danger", ink: "onBrand", edge: "dangerInk" },
};

export interface ButtonProps {
  title: string;
  variant?: ButtonVariant;
  onPress?: () => void;
  disabled?: boolean;
  /** Идёт отправка: вместо подписи — индикатор, подпись остаётся для читалки. */
  loading?: boolean;
  icon?: LucideIcon;
  /** `small` — кнопка в строке списка («Принять»): 44 pt, подпись 14. */
  size?: "regular" | "small";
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
  size: kind = "regular",
  accessibilityHint,
  style,
}: ButtonProps) {
  const small = kind === "small";
  const { colors, scheme } = useTheme();
  const face = FACE[variant];
  // Контур line и тень у главной и мягкой кнопки — если тема их задаёт (в «Строгом» нет).
  const drawn = controlEdge[scheme] > 0 && !face.edge;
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
        minHeight: small ? size.touch : size.button,
        paddingHorizontal: small ? space.lg : space.xl,
        paddingVertical: space.sm,
        borderRadius: radius.control,
        borderCurve: "continuous",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        backgroundColor: colors[pressed && !inactive ? face.pressed : face.background],
        borderWidth: face.edge ? size.hairline : drawn ? controlEdge[scheme] : 0,
        borderColor: face.edge ? colors[face.edge] : drawn ? colors.line : undefined,
        ...(drawn && !inactive ? { boxShadow: depth.button[scheme] } : null),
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
        {icon ? (
          <Icon icon={icon} tone={face.ink} size={small ? size.iconSmall : size.iconMedium} />
        ) : null}
        <AppText
          variant={small ? "smallStrong" : "bodyStrong"}
          tone={face.ink}
          align="center"
          style={{ flexShrink: 1 }}
        >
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
