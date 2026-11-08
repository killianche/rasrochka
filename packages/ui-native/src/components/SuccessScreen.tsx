// Экран успеха (цикл 12): объёмная картинка, одна фраза, одна кнопка «Готово»
// и тихая ссылка на следующий шаг. Картинка проявляется с лёгким увеличением
// за motion.chartFill (300 мс), при уменьшении движения — сразу. Диктор слышит
// фразу сразу. Тот же экран на вебе — components/ui/success-screen.tsx.
import type { IllustrationName } from "@rasrochka/illustrations";
import { t } from "@rasrochka/texts";
import { motion, space } from "@rasrochka/tokens";
import { useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Illustration } from "./Illustration";
import { LinkButton } from "./LinkButton";

export interface SuccessScreenProps {
  art?: IllustrationName;
  title: string;
  message?: string;
  onDone: () => void;
  doneTitle?: string;
  /** Тихий следующий шаг: «Распечатать договор». */
  next?: { title: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

export function SuccessScreen({
  art = "check",
  title,
  message,
  onDone,
  doneTitle = t.common.done,
  next,
  style,
}: SuccessScreenProps) {
  const { reduceMotion } = useTheme();
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: проявление один раз при показе
  useEffect(() => {
    if (reduceMotion) return;
    shown.value = withTiming(1, { duration: motion.chartFill, easing: EASE });
  }, []);
  const artStyle = useAnimatedStyle(
    () => ({ opacity: shown.value, transform: [{ scale: 0.8 + 0.2 * shown.value }] }),
    [shown],
  );
  return (
    <View
      aria-live="polite"
      style={[{ alignItems: "center", gap: space.xl, paddingVertical: space.xxl }, style]}
    >
      <Animated.View testID="success-art" style={artStyle}>
        <Illustration name={art} large />
      </Animated.View>
      <View style={{ gap: space.xs, alignItems: "center" }}>
        <AppText variant="title" align="center" role="heading">
          {title}
        </AppText>
        {message ? (
          <AppText tone="mute" align="center">
            {message}
          </AppText>
        ) : null}
      </View>
      <Button title={doneTitle} onPress={onDone} style={{ alignSelf: "stretch" }} />
      {next ? <LinkButton title={next.title} onPress={next.onPress} /> : null}
    </View>
  );
}
