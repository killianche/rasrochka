// ProgressLine — полоса оплаты (09 §7.2): 4 pt, доля оплаченного цветом brand
// на hairline. Ширина заливки задана сразу, анимируется только scaleX 0 → 1
// за 380 мс (после счёта суммы). При уменьшении движения — сразу итог.

import { rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { material, motion, radius, size } from "@rasrochka/tokens";
import { useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";

export interface ProgressLineProps {
  paidKop: bigint;
  totalKop: bigint;
  /** Задержка заливки, мс: обычно после счёта главной суммы. */
  delay?: number;
  /**
   * `material` — на материальной карточке (редизайн 10.11.2026): толще (8 pt),
   * дорожка material.track, голубая заливка material.fill; заливается дольше
   * (motion.ringDraw), как кольца и полосы героя.
   */
  tone?: "brand" | "material";
  style?: StyleProp<ViewStyle>;
}

/** Доля оплаченного 0–1 без float в деньгах: отношение считается в bigint. */
export function paidFraction(paidKop: bigint, totalKop: bigint): number {
  if (totalKop <= 0n || paidKop <= 0n) return 0;
  if (paidKop >= totalKop) return 1;
  return Number((paidKop * 10_000n) / totalKop) / 10_000;
}

export function ProgressLine({
  paidKop,
  totalKop,
  delay = 0,
  tone = "brand",
  style,
}: ProgressLineProps) {
  const onMaterial = tone === "material";
  const { colors, reduceMotion } = useTheme();
  const fraction = paidFraction(paidKop, totalKop);
  const fill = useSharedValue(reduceMotion ? 1 : 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: заливка один раз при первом показе
  useEffect(() => {
    if (reduceMotion) return;
    fill.value = withDelay(
      delay,
      withTiming(1, { duration: onMaterial ? motion.ringDraw : motion.fill, easing: EASE }),
    );
  }, []);

  useEffect(() => {
    if (!reduceMotion) return;
    cancelAnimation(fill);
    fill.value = 1;
  }, [reduceMotion, fill]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }), [fill]);

  return (
    <View
      // Без accessible на iOS View с ролью не становится элементом доступности.
      accessible
      role="progressbar"
      aria-label={t.native.schedule.paidOf(
        rubAccessibilityLabel(paidKop),
        rubAccessibilityLabel(totalKop),
      )}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fraction * 100)}
      style={[
        {
          height: onMaterial ? size.progressBar : size.progress,
          borderRadius: radius.full,
          backgroundColor: onMaterial ? material.track : colors.hairline,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        testID="progress-fill"
        style={[
          {
            width: `${fraction * 100}%`,
            height: "100%",
            borderRadius: radius.full,
            // Доля меньше толщины полосы видна точкой, а не исчезает.
            minWidth: fraction > 0 && onMaterial ? size.progressBar * 2 : 0,
            backgroundColor: onMaterial ? material.fill : colors.brand,
            transformOrigin: "left",
          },
          animated,
        ]}
      />
    </View>
  );
}
