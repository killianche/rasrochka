// ProgressLine — полоса оплаты (09 §7.2): 4 pt, доля оплаченного цветом brand
// на hairline. Ширина заливки задана сразу, анимируется только scaleX 0 → 1
// за 380 мс (после счёта суммы). При уменьшении движения — сразу итог.
// Первый взнос (D-103) — своя первая часть полосы цветом `down` (на герое —
// `colors.materialDown`), отделена от оплаты по графику щелью.

import { rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { motion, radius, size } from "@rasrochka/tokens";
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
  /** Закрыто по графику (без взноса). */
  paidKop: bigint;
  /** Всё вместе со взносом. */
  totalKop: bigint;
  /** Принятый первый взнос — первой частью полосы своим цветом. */
  downKop?: bigint;
  /** Задержка заливки, мс: обычно после счёта главной суммы. */
  delay?: number;
  /**
   * `material` — на материальной карточке (редизайн 10.11.2026): толще (8 pt),
   * дорожка colors.materialTrack, голубая заливка colors.materialFill; заливается дольше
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
  downKop = 0n,
  delay = 0,
  tone = "brand",
  style,
}: ProgressLineProps) {
  const onMaterial = tone === "material";
  const { colors, reduceMotion } = useTheme();
  const down = downKop > 0n ? downKop : 0n;
  const fraction = paidFraction(paidKop + down, totalKop);
  // Доля взноса внутри залитой части — чтобы взнос и оплата заливались одним движением.
  const downShare = down > 0n ? paidFraction(down, paidKop + down) : 0;
  const split = downShare > 0 && downShare < 1;
  const paidColor = onMaterial ? colors.materialFill : colors.brand;
  const downColor = onMaterial ? colors.materialDown : colors.down;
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
      aria-label={[
        t.native.schedule.paidOf(
          rubAccessibilityLabel(paidKop + down),
          rubAccessibilityLabel(totalKop),
        ),
        down > 0n ? t.native.schedule.downIncluded(rubAccessibilityLabel(down)) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fraction * 100)}
      style={[
        {
          height: onMaterial ? size.progressBar : size.progress,
          borderRadius: radius.full,
          backgroundColor: onMaterial ? colors.materialTrack : colors.hairline,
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
            // Взнос и оплата — две части; между ними щель, в которую видна дорожка.
            backgroundColor: split ? "transparent" : downShare >= 1 ? downColor : paidColor,
            transformOrigin: "left",
            flexDirection: "row",
            gap: split ? size.hairline * 2 : 0,
            overflow: "hidden",
          },
          animated,
        ]}
      >
        {split ? (
          <>
            <View
              testID="progress-down"
              style={{
                width: `${downShare * 100}%`,
                // Маленький взнос всё равно виден штрихом.
                minWidth: size.hairline * 2,
                height: "100%",
                backgroundColor: downColor,
              }}
            />
            <View style={{ flex: 1, height: "100%", backgroundColor: paidColor }} />
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}
