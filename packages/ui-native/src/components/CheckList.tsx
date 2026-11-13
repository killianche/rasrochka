// CheckList — выбор нескольких вариантов (фильтры витрины, D-114): строки
// ≥ 44 pt, слева квадрат с галочкой цвета brand, справа приглушённое число.
// Читалка: группа с подписью, строки — checkbox с «отмечено».

import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { Check } from "./icons";

export interface CheckItem {
  value: string;
  label: string;
  /** Справа, приглушённо: «64». */
  note?: string;
  /** Для читалки, если подписи с числом мало: «LG, 64 товара». */
  accessibilityLabel?: string;
}

export interface CheckListProps {
  /** Подпись группы для читалки. */
  label: string;
  items: readonly CheckItem[];
  value: readonly string[];
  onToggle: (value: string) => void;
  style?: StyleProp<ViewStyle>;
}

const BOX = size.icon;

export function CheckList({ label, items, value, onToggle, style }: CheckListProps) {
  const { colors } = useTheme();
  return (
    <View role="group" aria-label={label} style={style}>
      {items.map((item) => {
        const checked = value.includes(item.value);
        return (
          <PressableScale
            key={item.value}
            role="checkbox"
            aria-label={item.accessibilityLabel ?? item.label}
            aria-checked={checked}
            onPress={() => onToggle(item.value)}
            faceTestID={`check-${item.value}`}
            faceStyle={(pressed) => ({
              minHeight: size.touch,
              paddingVertical: space.xs,
              flexDirection: "row",
              alignItems: "center",
              gap: space.md,
              borderRadius: radius.sm,
              backgroundColor: pressed ? colors.surfacePressed : "transparent",
            })}
          >
            <View
              style={{
                width: BOX,
                height: BOX,
                borderRadius: radius.sm / 2,
                borderWidth: checked ? 0 : size.selectedEdge,
                borderColor: colors.outline,
                backgroundColor: checked ? colors.brand : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {checked ? <Icon icon={Check} color={colors.onBrand} size={size.iconSmall} /> : null}
            </View>
            <AppText style={{ flex: 1 }}>{item.label}</AppText>
            {item.note ? (
              <AppText variant="small" tone="mute">
                {item.note}
              </AppText>
            ) : null}
          </PressableScale>
        );
      })}
    </View>
  );
}
