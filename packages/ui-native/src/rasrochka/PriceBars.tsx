// PriceBars — столбики цен над полями «от / до» в фильтрах витрины (D-114,
// макет cat-filters): сколько товаров в каждом равном отрезке цены. Столбики
// в выбранном диапазоне — brand, остальные — fieldEdge (контраст ≥ 3:1). Высота — доля от
// самого высокого столбика; пустой отрезок — тонкая черта, чтобы ряд не
// рвался. Картинка целиком — одна подпись для читалки.

import { radius, size, space } from "@rasrochka/tokens";
import { View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

export interface PriceBarsProps {
  /** Число товаров в отрезке, слева направо — от дешёвых к дорогим. */
  bins: readonly number[];
  /** Отрезок в выбранном диапазоне цены (по индексу). */
  inRange: (index: number) => boolean;
  accessibilityLabel: string;
}

const HEIGHT = size.touch + space.md;

export function PriceBars({ bins, inRange, accessibilityLabel }: PriceBarsProps) {
  const { colors } = useTheme();
  const top = Math.max(1, ...bins);
  return (
    <View
      role="img"
      aria-label={accessibilityLabel}
      style={{
        height: HEIGHT,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: size.hairline * 2,
      }}
    >
      {bins.map((n, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: отрезки цены не переставляются
          key={i}
          testID={inRange(i) ? "price-bar-in" : "price-bar"}
          style={{
            flex: 1,
            height: n === 0 ? size.hairline * 2 : Math.max(space.xs, (HEIGHT * n) / top),
            borderTopLeftRadius: radius.sm / 2,
            borderTopRightRadius: radius.sm / 2,
            backgroundColor: inRange(i) ? colors.brand : colors.fieldEdge,
          }}
        />
      ))}
    </View>
  );
}
