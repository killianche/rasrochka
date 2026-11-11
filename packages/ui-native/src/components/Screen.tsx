// Screen — экран с прокруткой на canvas. Отступ от чёлки и полосы «домой»
// держит сам (контракт xtrud: ни один экран не рисует под часами), от краёв —
// 16 pt (09 §4). `onEndReached` — бесконечная лента (витрина): позвать, когда
// до конца прокрутки осталось меньше экрана, и когда содержимое короче двух
// экранов (короткая первая страница сама просит ещё).

import { size, space } from "@rasrochka/tokens";
import { type ReactNode, useRef } from "react";
import { type NativeScrollEvent, ScrollView, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";

export interface ScreenProps {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** Конец ленты близко — догрузить следующую страницу. */
  onEndReached?: () => void;
}

/** До конца содержимого — меньше высоты окна прокрутки. */
const nearEnd = (e: NativeScrollEvent) =>
  e.contentSize.height - (e.contentOffset.y + e.layoutMeasurement.height) <
  e.layoutMeasurement.height;

export function Screen({ children, contentStyle, testID, onEndReached }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const viewport = useRef(0);
  return (
    <ScrollView
      testID={testID}
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[
        {
          width: "100%",
          maxWidth: size.phoneColumn,
          alignSelf: "center",
          paddingTop: insets.top + space.sm,
          paddingBottom: insets.bottom + space.xxl,
          paddingLeft: insets.left + space.lg,
          paddingRight: insets.right + space.lg,
        },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      {...(onEndReached
        ? {
            scrollEventThrottle: 100,
            onScroll: (e: { nativeEvent: NativeScrollEvent }) => {
              if (nearEnd(e.nativeEvent)) onEndReached();
            },
            onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
              viewport.current = e.nativeEvent.layout.height;
            },
            onContentSizeChange: (_width: number, height: number) => {
              if (viewport.current > 0 && height < viewport.current * 2) onEndReached();
            },
          }
        : {})}
    >
      {children}
    </ScrollView>
  );
}
