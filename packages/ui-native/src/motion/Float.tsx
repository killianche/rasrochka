// «Парение» объёмной картинки (цикл 14, D-096): мягко вверх-вниз на
// floatOffset за период float, бесконечно. При уменьшении движения — стоит.

import { motion } from "@rasrochka/tokens";
import { type ReactNode, useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";

export interface FloatProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Float({ children, style }: FloatProps) {
  const { reduceMotion } = useTheme();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(1, { duration: motion.float / 2, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(phase);
  }, [reduceMotion, phase]);

  const animated = useAnimatedStyle(
    () => ({ transform: [{ translateY: -phase.value * motion.floatOffset }] }),
    [phase],
  );

  return (
    <Animated.View testID="float" style={[style, animated]}>
      {children}
    </Animated.View>
  );
}
