// ChoiceList — выбор одного варианта из 2–6 длинных подписей (09 §4): строки
// ≥ 44 pt столбиком, слева кружок, выбранная — кружок с точкой цвета brand и
// фон brand-soft. Для коротких подписей в одну строку — SegmentedControl.
// Читалка: группа radiogroup с подписью, строки — radio с «выбрано».
// Повторное нажатие на выбранную строку снимает выбор, если `allowNone`
// (необязательный вопрос: «Можно не отвечать»).

import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";

export interface ChoiceItem<T extends string> {
  value: T;
  label: string;
}

export interface ChoiceListProps<T extends string> {
  /** Подпись группы для читалки (и над списком, если `showLabel`). */
  label: string;
  showLabel?: boolean;
  items: readonly ChoiceItem<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  /** Можно снять выбор повторным нажатием. */
  allowNone?: boolean;
  style?: StyleProp<ViewStyle>;
}

const DOT = size.icon;

export function ChoiceList<T extends string>({
  label,
  showLabel = true,
  items,
  value,
  onChange,
  allowNone = false,
  style,
}: ChoiceListProps<T>) {
  const { colors } = useTheme();
  return (
    <View role="radiogroup" aria-label={label} style={[{ gap: space.sm }, style]}>
      {showLabel ? <AppText variant="bodyStrong">{label}</AppText> : null}
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <PressableScale
            key={item.value}
            role="radio"
            aria-label={item.label}
            aria-checked={selected}
            onPress={() => onChange(selected && allowNone ? null : item.value)}
            faceTestID={`choice-${item.value}`}
            faceStyle={(pressed) => ({
              minHeight: size.touch,
              paddingHorizontal: space.lg - (selected ? size.selectedEdge : size.hairline),
              paddingVertical: space.sm,
              borderRadius: radius.md,
              flexDirection: "row",
              alignItems: "center",
              gap: space.md,
              borderWidth: selected ? size.selectedEdge : size.hairline,
              borderColor: selected ? colors.brand : colors.outline,
              backgroundColor: selected
                ? colors.brandSoft
                : pressed
                  ? colors.surfacePressed
                  : colors.canvas,
            })}
          >
            <View
              style={{
                width: DOT,
                height: DOT,
                borderRadius: radius.full,
                borderWidth: size.selectedEdge,
                borderColor: selected ? colors.brand : colors.outline,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {selected ? (
                <View
                  style={{
                    width: DOT / 2,
                    height: DOT / 2,
                    borderRadius: radius.full,
                    backgroundColor: colors.brand,
                  }}
                />
              ) : null}
            </View>
            <AppText tone={selected ? "brandSoftInk" : "ink"} style={{ flex: 1 }}>
              {item.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}
