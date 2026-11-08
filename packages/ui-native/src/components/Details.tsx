// «Подробнее» (цикл 12): второстепенное под одной строкой-кнопкой. Стрелка
// поворачивается, содержимое проявляется за motion.chartFill (300 мс); при
// уменьшении движения — сразу. Закрытое содержимое не рисуется вовсе — ни
// фокуса, ни диктора. Тот же компонент на вебе — components/ui/details.tsx.
import { t } from "@rasrochka/texts";
import { motion, radius, size, space } from "@rasrochka/tokens";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, type StyleProp, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { ChevronDown } from "./icons";

export interface DetailsProps {
  summary?: string;
  /** Что внутри, тихо: «товары, документы». */
  hint?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Details({
  summary = t.common.details,
  hint,
  defaultOpen = false,
  children,
  style,
}: DetailsProps) {
  const { colors, reduceMotion } = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const turn = useSharedValue(defaultOpen ? 1 : 0);
  const shown = useSharedValue(defaultOpen ? 1 : 0);
  useEffect(() => {
    const to = open ? 1 : 0;
    const timing = { duration: reduceMotion ? 0 : motion.chartFill, easing: EASE };
    turn.value = withTiming(to, timing);
    shown.value = to === 1 ? 0 : 1;
    shown.value = withTiming(to, timing);
  }, [open, reduceMotion, turn, shown]);
  const arrow = useAnimatedStyle(
    () => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }),
    [turn],
  );
  const body = useAnimatedStyle(() => ({ opacity: shown.value }), [shown]);
  return (
    <View style={[{ borderRadius: radius.lg, backgroundColor: colors.surface }, style]}>
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={() => setOpen((v) => !v)}
        style={{
          minHeight: size.touch,
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
        }}
      >
        <AppText variant="bodyStrong">{summary}</AppText>
        <AppText variant="small" tone="mute" numberOfLines={1} style={{ flex: 1 }}>
          {hint ?? ""}
        </AppText>
        <Animated.View style={arrow}>
          <Icon icon={ChevronDown} tone="mute" size={size.iconMedium} />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View
          style={[{ gap: space.lg, paddingHorizontal: space.lg, paddingBottom: space.lg }, body]}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
