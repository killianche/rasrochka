// Нажатие (09 §6): сжатие до 0,97 за 120 мс и цвет нажатия. При уменьшении
// движения остаётся только смена цвета. Внешний Pressable держит область
// нажатия и раскладку, внутренний Animated.View — вид («лицо») и сжатие.

import { motion } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";
import { EASE } from "./easing";

export interface PressableScaleProps extends Omit<PressableProps, "style" | "children"> {
  /** Раскладка снаружи: отступы, flex, выравнивание. */
  style?: StyleProp<ViewStyle>;
  /** Вид кнопки в зависимости от нажатия: фон, край, отступы. */
  faceStyle: (pressed: boolean) => StyleProp<ViewStyle>;
  faceTestID?: string;
  children: ReactNode | ((pressed: boolean) => ReactNode);
}

export function PressableScale({
  style,
  faceStyle,
  faceTestID,
  children,
  onPressIn,
  onPressOut,
  ...props
}: PressableScaleProps) {
  const { reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  // Общие значения перечислены явно: в Vitest нет Babel-плагина worklets, и без
  // списка Reanimated на вебе не знает, за чем следить. В Metro плагин есть,
  // и список просто совпадает с тем, что он находит сам.
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }), [scale]);

  const press = (to: number) => {
    if (reduceMotion) return;
    scale.value = withTiming(to, { duration: motion.press, easing: EASE });
  };

  return (
    <Pressable
      {...props}
      style={style}
      onPressIn={(event: GestureResponderEvent) => {
        press(motion.pressScale);
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        press(1);
        onPressOut?.(event);
      }}
    >
      {({ pressed }) => (
        <Animated.View testID={faceTestID} style={[faceStyle(pressed), animated]}>
          {typeof children === "function" ? children(pressed) : children}
        </Animated.View>
      )}
    </Pressable>
  );
}
