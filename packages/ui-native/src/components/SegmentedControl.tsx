// SegmentedControl — выбор одного из 2–4 вариантов (09 §4): сегменты-пилюли
// на surface, выбранный — brand-soft с краем 2 px brand. При крупном шрифте
// сегменты переносятся по два в ряд, а не сжимают подписи в столбик букв.

import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";

export interface SegmentItem<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  items: readonly SegmentItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Подпись группы для читалки: «Тема оформления», «Срок». */
  label: string;
  /** `equal` — сегменты одной ширины (срок, тариф); `content` — по длине подписи. */
  sizing?: "equal" | "content";
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  label,
  sizing = "equal",
  style,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  const wrap = useLargeTextLayout() && items.length > 2;

  return (
    <View
      role="radiogroup"
      aria-label={label}
      style={[{ flexDirection: "row", flexWrap: wrap ? "wrap" : "nowrap", gap: space.sm }, style]}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <PressableScale
            key={item.value}
            role="radio"
            aria-label={item.label}
            aria-checked={selected}
            onPress={() => onChange(item.value)}
            style={
              wrap
                ? { flexGrow: 1, flexBasis: "40%" }
                : sizing === "content"
                  ? { flexGrow: 1, flexShrink: 1, flexBasis: "auto" }
                  : { flex: 1 }
            }
            faceStyle={(pressed) => ({
              minHeight: size.touch,
              paddingHorizontal: space.sm,
              paddingVertical: space.xs,
              borderRadius: radius.full,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: size.selectedEdge,
              borderColor: selected ? colors.brand : "transparent",
              backgroundColor: selected
                ? colors.brandSoft
                : pressed
                  ? colors.surfacePressed
                  : colors.surface,
            })}
          >
            <AppText variant="smallStrong" tone={selected ? "brandSoftInk" : "ink"} align="center">
              {item.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}
