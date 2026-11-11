// Skeleton — заглушка загрузки (09 §1.4). Повторяет форму настоящей строки:
// фото 48 и две строки текста. Мягко «дышит» прозрачностью; при уменьшении
// движения стоит на месте. Для читалки список заглушек — одно «Загрузка».

import { t } from "@rasrochka/texts";
import { motion, radius, size, space } from "@rasrochka/tokens";
import { useEffect } from "react";
import { type DimensionValue, type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";

/** Нижняя точка «дыхания» заглушки. */
const PULSE_MIN = 0.55;

export interface SkeletonProps {
  width: DimensionValue;
  height: DimensionValue;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Skeleton({ width, height, rounded = radius.sm, style, testID }: SkeletonProps) {
  const { colors, reduceMotion } = useTheme();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(pulse);
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(PULSE_MIN, { duration: motion.count, easing: EASE }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [reduceMotion, pulse]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }), [pulse]);

  return (
    <Animated.View
      testID={testID}
      style={[
        { width, height, borderRadius: rounded, backgroundColor: colors.surface },
        animated,
        style,
      ]}
    />
  );
}

/** Строка-заглушка в форме ContractRow. */
export function SkeletonRow() {
  return (
    <View
      style={{
        minHeight: size.listRow,
        paddingVertical: space.md,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
      }}
    >
      <Skeleton width={size.photo} height={size.photo} rounded={radius.md} />
      <View style={{ flex: 1, gap: space.sm }}>
        <Skeleton width="70%" height={space.lg} />
        <Skeleton width="45%" height={space.md} />
      </View>
    </View>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <View accessible role="progressbar" aria-label={t.native.loading} aria-busy>
      <View aria-hidden>
        {Array.from({ length: rows }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: заглушки одинаковые и не переставляются
          <SkeletonRow key={i} />
        ))}
      </View>
    </View>
  );
}
