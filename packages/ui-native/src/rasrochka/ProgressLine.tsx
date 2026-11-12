// ProgressLine — полоса оплаты (09 §7.2): 4 pt, доля оплаченного цветом brand
// на hairline. Ширина заливки задана сразу, анимируется только scaleX 0 → 1
// за 380 мс (после счёта суммы). При уменьшении движения — сразу итог.
// Первый взнос (D-103) — своя первая часть полосы цветом `down` (на герое —
// `material.down`), отделена от оплаты по графику щелью.
// Части (12.11.2026, голос владельца «полосу разбить на количество платежей»):
// с `segments` полоса — ряд равных частей, по платежу на часть; каждая
// заливается своей долей, части заливаются по очереди одним движением.
// Больше SEGMENTS_MAX частей не влезут в ширину — тогда сплошная полоса.

import { rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { material, motion, radius, size, space } from "@rasrochka/tokens";
import { useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  type SharedValue,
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
   * дорожка material.track, голубая заливка material.fill; заливается дольше
   * (motion.ringDraw), как кольца и полосы героя.
   */
  tone?: "brand" | "material";
  /** Платежи по одному на часть: взнос (`down`) и строки графика. */
  segments?: readonly ProgressSegment[];
  style?: StyleProp<ViewStyle>;
}

export interface ProgressSegment {
  /** Закрыто по платежу. */
  paidKop: bigint;
  /** Сумма платежа. */
  totalKop: bigint;
  /** Первый взнос — цветом взноса. */
  down?: boolean;
}

/** Сколько частей ещё читается в ширине телефона (24 мес. — две части на 1 см). */
const SEGMENTS_MAX = 24;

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
  segments,
  style,
}: ProgressLineProps) {
  const onMaterial = tone === "material";
  const { colors, reduceMotion } = useTheme();
  const down = downKop > 0n ? downKop : 0n;
  const fraction = paidFraction(paidKop + down, totalKop);
  // Доля взноса внутри залитой части — чтобы взнос и оплата заливались одним движением.
  const downShare = down > 0n ? paidFraction(down, paidKop + down) : 0;
  const split = downShare > 0 && downShare < 1;
  const paidColor = onMaterial ? material.fill : colors.brand;
  const downColor = onMaterial ? material.down : colors.down;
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
  const parts =
    segments && segments.length > 1 && segments.length <= SEGMENTS_MAX ? segments : null;
  const height = onMaterial ? size.progressBar : size.progress;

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
        parts
          ? { height, flexDirection: "row", gap: space.xxs }
          : {
              height,
              borderRadius: radius.full,
              backgroundColor: onMaterial ? material.track : colors.hairline,
              overflow: "hidden",
            },
        style,
      ]}
    >
      {parts ? (
        parts.map((p, i) => (
          <Segment
            // biome-ignore lint/suspicious/noArrayIndexKey: части — по порядку графика, не переставляются
            key={i}
            index={i}
            count={parts.length}
            fraction={paidFraction(p.paidKop, p.totalKop)}
            color={p.down ? downColor : paidColor}
            track={onMaterial ? material.track : colors.hairline}
            fill={fill}
          />
        ))
      ) : (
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
      )}
    </View>
  );
}

/** Часть полосы: дорожка и заливка своей доли; заливается, когда до неё дошла общая волна. */
function Segment({
  index,
  count,
  fraction,
  color,
  track,
  fill,
}: {
  index: number;
  count: number;
  fraction: number;
  color: string;
  track: string;
  fill: SharedValue<number>;
}) {
  const animated = useAnimatedStyle(
    () => ({ transform: [{ scaleX: Math.min(Math.max(fill.value * count - index, 0), 1) }] }),
    [fill, count, index],
  );
  return (
    <View
      style={{
        flex: 1,
        height: "100%",
        borderRadius: radius.full,
        backgroundColor: track,
        overflow: "hidden",
      }}
    >
      <Animated.View
        testID="progress-segment"
        style={[
          {
            width: `${fraction * 100}%`,
            // Малая доля платежа видна точкой, а не исчезает.
            minWidth: fraction > 0 ? size.progressBar : 0,
            height: "100%",
            borderRadius: radius.full,
            backgroundColor: color,
            transformOrigin: "left",
          },
          animated,
        ]}
      />
    </View>
  );
}
