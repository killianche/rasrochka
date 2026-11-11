// PaymentRing — кольцо оплаты вокруг аватара (редизайн 10.11.2026, §2.5):
// 58 pt, линия 3, дорожка hairline; зелёное — по плану, красное — просрочка,
// полное — погашена. Кольцо рисуется от 0 до доли за motion.ringDraw (1 с):
// время ведёт Reanimated, а длина дуги меняется на JS-потоке шагами по 1 %
// (как счёт суммы) — так одинаково и в приложении, и в веб-версии демо. При
// уменьшении движения — сразу итог. Декоративно: доля — в подписи строки.

import { motion, size, type Tone, toneColors } from "@rasrochka/tokens";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import {
  cancelAnimation,
  useAnimatedReaction,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";

export interface PaymentRingProps {
  /** Доля 0–1. */
  fraction: number;
  tone: Tone;
  delay?: number;
}

const STEPS = 100;

export function PaymentRing({ fraction, tone, delay = motion.step * 5 }: PaymentRingProps) {
  const { colors, reduceMotion } = useTheme();
  const target = Math.max(0, Math.min(1, fraction));
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const [shown, setShown] = useState(reduceMotion ? STEPS : 0);

  useAnimatedReaction(
    () => Math.round(progress.value * STEPS),
    (step, previous) => {
      if (step !== previous) scheduleOnRN(setShown, step);
    },
    [progress],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: рисуется один раз при первом показе
  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(delay, withTiming(1, { duration: motion.ringDraw, easing: EASE }));
  }, []);

  useEffect(() => {
    if (!reduceMotion) return;
    cancelAnimation(progress);
    progress.value = 1;
    setShown(STEPS);
  }, [reduceMotion, progress]);

  const side = size.avatarRing;
  const stroke = size.avatarRingStroke;
  const r = (side - stroke) / 2;
  const length = 2 * Math.PI * r;
  const drawn = target * (shown / STEPS);
  return (
    <Svg
      aria-hidden
      testID="payment-ring"
      width={side}
      height={side}
      style={[StyleSheet.absoluteFill, { transform: [{ rotate: "-90deg" }] }]}
    >
      <Circle
        cx={side / 2}
        cy={side / 2}
        r={r}
        stroke={colors.hairline}
        strokeWidth={stroke}
        fill="transparent"
      />
      {drawn > 0 ? (
        <Circle
          testID="payment-ring-fill"
          cx={side / 2}
          cy={side / 2}
          r={r}
          stroke={colors[toneColors[tone].mark]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={length * (1 - drawn)}
          fill="transparent"
        />
      ) : null}
    </Svg>
  );
}
