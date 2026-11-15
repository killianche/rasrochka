// MonthRibbon — лента месяцев на герое договора (12.11.2026, голос владельца:
// «лента месяцев… следующий, который нужно оплатить, как-то выделить»). По части
// на взнос и строку графика (части и их вид — `paymentRibbon` в @rasrochka/core):
// взнос — colors.materialDown, оплачено — colors.materialFill (частично — своей долей),
// просрочка — danger, следующий — рамкой colors.materialInk на светлее подложке и
// белой подписью. Под частью — месяц; при крупном шрифте подписей нет (не влезут),
// диктор читает одну фразу. Части заливаются по очереди одним движением, при
// уменьшении движения — сразу итог. Больше RIBBON_MAX частей — сплошная полоса.

import { RIBBON_MAX, type RibbonPart } from "@rasrochka/core";
import { fontFamily, motion, radius, size, space } from "@rasrochka/tokens";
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
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { Check, TriangleAlert } from "../components/icons";
import { EASE } from "../motion/easing";
import { useLargeTextLayout, useTheme } from "../theme/ThemeProvider";

export interface MonthRibbonProps {
  parts: readonly RibbonPart[];
  /** Для диктора: «Оплачено 32 199 ₽ из 132 949 ₽, следующий платёж 12 декабря». */
  accessibilityLabel: string;
  /** Задержка заливки, мс: обычно после счёта главной суммы. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
}

export function MonthRibbon({ parts, accessibilityLabel, delay = 0, style }: MonthRibbonProps) {
  const { colors, reduceMotion } = useTheme();
  const large = useLargeTextLayout();
  const fill = useSharedValue(reduceMotion ? 1 : 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: заливка один раз при первом показе
  useEffect(() => {
    if (reduceMotion) return;
    fill.value = withDelay(delay, withTiming(1, { duration: motion.ringDraw, easing: EASE }));
  }, []);

  useEffect(() => {
    if (!reduceMotion) return;
    cancelAnimation(fill);
    fill.value = 1;
  }, [reduceMotion, fill]);

  if (parts.length === 0) return null;
  const many = parts.length > RIBBON_MAX;
  const labels = !large && !many && parts.some((p) => p.label !== null);
  const color = (p: RibbonPart) =>
    p.kind === "down"
      ? colors.materialDown
      : p.kind === "overdue"
        ? colors.danger
        : colors.materialFill;

  return (
    <View
      accessible
      role="img"
      aria-label={accessibilityLabel}
      testID="month-ribbon"
      style={[{ flexDirection: "row", gap: space.xxs }, style]}
    >
      {many ? (
        <Cell
          part={{ kind: "partial", fraction: closedShare(parts), label: null, date: "" }}
          index={0}
          count={1}
          color={colors.materialFill}
          height={size.progressBar}
          label={false}
          fill={fill}
        />
      ) : (
        parts.map((p, i) => (
          <Cell
            // biome-ignore lint/suspicious/noArrayIndexKey: части — по порядку графика, не переставляются
            key={i}
            part={p}
            index={i}
            count={parts.length}
            color={color(p)}
            height={labels ? size.ribbon : size.progressBar}
            label={labels}
            fill={fill}
          />
        ))
      )}
    </View>
  );
}

/** Доля закрытых частей — для сплошной полосы, когда частей слишком много. */
function closedShare(parts: readonly RibbonPart[]): number {
  return parts.reduce((s, p) => s + p.fraction, 0) / parts.length;
}

/** Часть ленты: дорожка, заливка своей доли (по очереди за общей волной), подпись. */
function Cell({
  part,
  index,
  count,
  color,
  height,
  label,
  fill,
}: {
  part: RibbonPart;
  index: number;
  count: number;
  color: string;
  height: number;
  label: boolean;
  fill: SharedValue<number>;
}) {
  const { colors } = useTheme();
  const next = part.kind === "next";
  const overdue = part.kind === "overdue";
  const animated = useAnimatedStyle(
    () => ({ transform: [{ scaleX: Math.min(Math.max(fill.value * count - index, 0), 1) }] }),
    [fill, count, index],
  );
  // Просроченная — вся красная: доля внесённого не прячет, что срок прошёл.
  const fraction = overdue ? 1 : part.fraction;
  const mark = overdue
    ? TriangleAlert
    : part.kind === "down" || (part.kind === "paid" && part.fraction >= 1)
      ? Check
      : null;
  return (
    <View style={{ flex: 1, minWidth: 0, gap: space.xxs, alignItems: "center" }}>
      <View
        testID={next ? "ribbon-next" : "ribbon-part"}
        style={{
          alignSelf: "stretch",
          height,
          borderRadius: label ? radius.sm : radius.full,
          borderCurve: "continuous",
          backgroundColor: next ? colors.materialChip : colors.materialTrack,
          borderWidth: next ? size.selectedEdge : 0,
          borderColor: colors.materialInk,
          overflow: "hidden",
        }}
      >
        <Animated.View
          testID="ribbon-fill"
          style={[
            {
              width: `${fraction * 100}%`,
              // Малая доля платежа видна полоской, а не исчезает.
              minWidth: fraction > 0 ? size.progressBar : 0,
              height: "100%",
              backgroundColor: color,
              transformOrigin: "left",
            },
            animated,
          ]}
        />
        {label && mark ? (
          // Знак (голос владельца 15.11.2026): галочка — взнос и оплачено, треугольник —
          // просрочка; цвет подложки героя, как прорезь. Тот же знак — RibbonMark в вебе.
          <View
            style={{
              position: "absolute",
              inset: 0,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={mark} size={size.iconSmall} color={colors.materialTo} />
          </View>
        ) : null}
      </View>
      {label ? (
        <AppText
          variant="caption"
          tone={next ? "onMaterial" : "onMaterialSecondary"}
          numberOfLines={1}
          style={next ? { fontFamily: fontFamily["600"] } : undefined}
        >
          {part.label ?? " "}
        </AppText>
      ) : null}
    </View>
  );
}
