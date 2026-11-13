// ToggleRow — строка «подпись — переключатель» ≥ 44 pt (фильтры витрины,
// D-114): дорожка brand, когда включено, иначе бегунок с краем fieldEdge
// (контраст ≥ 3:1); вся строка — одна
// кнопка. Читалка: switch с «вкл/выкл».

import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";

export interface ToggleRowProps {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  /** Для читалки — с пояснением. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const TRACK_W = size.touch;
const TRACK_H = size.icon + space.xs * 2;
const THUMB = size.icon;

export function ToggleRow({ label, value, onChange, accessibilityLabel, style }: ToggleRowProps) {
  const { colors } = useTheme();
  return (
    <PressableScale
      role="switch"
      aria-label={accessibilityLabel ?? label}
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={style}
      faceTestID="toggle-row"
      faceStyle={(pressed) => ({
        minHeight: size.touch,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        borderRadius: radius.sm,
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      <AppText style={{ flex: 1 }}>{label}</AppText>
      <View
        style={{
          width: TRACK_W,
          height: TRACK_H,
          borderRadius: radius.full,
          padding: space.xs - (value ? 0 : size.hairline),
          borderWidth: value ? 0 : size.hairline,
          borderColor: colors.fieldEdge,
          backgroundColor: value ? colors.brand : colors.surface2,
          alignItems: value ? "flex-end" : "flex-start",
        }}
      >
        <View
          style={{
            width: THUMB,
            height: THUMB,
            borderRadius: radius.full,
            backgroundColor: value ? colors.onBrand : colors.surface,
            borderWidth: value ? 0 : size.selectedEdge,
            borderColor: colors.fieldEdge,
          }}
        />
      </View>
    </PressableScale>
  );
}
