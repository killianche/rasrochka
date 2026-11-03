// Появление блока экрана (09 §6): прозрачность 0 → 1 и сдвиг 12 → 0 pt за
// 420 мс, ступенька 60 мс между блоками. Один раз при монтировании: смена темы
// и обновление данных его не повторяют. При уменьшении движения блок сразу в
// конечном виде. Элемент всегда один и тот же Animated.View — переключение
// «Уменьшить движение» не пересоздаёт детей.

import { motion } from "@rasrochka/tokens";
import { type ReactNode, useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";
import { EASE } from "./easing";

export interface AppearProps {
  /** Порядковый номер блока на экране: задержка = index × 60 мс. */
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Appear({ index = 0, children, style }: AppearProps) {
  const { reduceMotion } = useTheme();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: только при монтировании — появление не повторяется
  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(
      index * motion.step,
      withTiming(1, { duration: motion.rise, easing: EASE }),
    );
  }, []);

  useEffect(() => {
    if (!reduceMotion) return;
    cancelAnimation(progress);
    progress.value = 1;
  }, [reduceMotion, progress]);

  const animated = useAnimatedStyle(
    () => ({
      opacity: progress.value,
      transform: [{ translateY: (1 - progress.value) * motion.riseOffset }],
    }),
    [progress],
  );

  return (
    <Animated.View testID="appear" style={[style, animated]}>
      {children}
    </Animated.View>
  );
}
