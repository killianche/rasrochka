// Плитки рядом (цикл 13): по две в ряд, на крупном шрифте — по одной во всю
// ширину, чтобы число не ужималось до многоточия («112 00…»). Одна раскладка
// для галереи и экранов приложений.
import { space } from "@rasrochka/tokens";
import { Children, type ReactNode } from "react";
import { View } from "react-native";
import { useLargeTextLayout } from "../theme/ThemeProvider";

export function TileGrid({ children }: { children: ReactNode }) {
  const large = useLargeTextLayout();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
      {Children.toArray(children).map((child, i) => (
        // Порядок плиток не меняется — ключ по месту.
        // biome-ignore lint/suspicious/noArrayIndexKey: плитки статичны
        <View key={i} style={{ flexGrow: 1, flexBasis: large ? "100%" : "45%", minWidth: 0 }}>
          {child}
        </View>
      ))}
    </View>
  );
}
