// Точка «живого» раздела (редизайн 10.11.2026, §2.7): у «Ждём сегодня» — точка
// brand и мягкая волна от неё (масштаб 1 → 2,8, прозрачность 0,6 → 0) за
// motion.pulse, бесконечно. При уменьшении движения — только точка, без волны.

import { motion, radius, size } from "@rasrochka/tokens";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";
import { EASE } from "./easing";

/** Волна заканчивается раньше периода: 80 % — дальше пауза до следующей. */
const WAVE_END = 0.8;
const WAVE_SCALE = 2.8;
const WAVE_OPACITY = 0.6;

export function PulseDot() {
  const { colors, reduceMotion } = useTheme();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(withTiming(1, { duration: motion.pulse, easing: EASE }), -1, false);
    return () => cancelAnimation(phase);
  }, [reduceMotion, phase]);

  const wave = useAnimatedStyle(() => {
    const p = Math.min(1, phase.value / WAVE_END);
    return {
      opacity: phase.value === 0 ? 0 : WAVE_OPACITY * (1 - p),
      transform: [{ scale: 1 + (WAVE_SCALE - 1) * p }],
    };
  }, [phase]);

  const dot = size.dotLegend - size.selectedEdge;
  const circle = {
    width: dot,
    height: dot,
    borderRadius: radius.full,
    backgroundColor: colors.brand,
  };
  return (
    <View aria-hidden testID="pulse-dot" style={circle}>
      {reduceMotion ? null : (
        <Animated.View
          testID="pulse-wave"
          style={[circle, { position: "absolute", top: 0, left: 0 }, wave]}
        />
      )}
    </View>
  );
}
