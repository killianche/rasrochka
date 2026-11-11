// CountUpMoney — главная сумма со счётом от 0 при первом показе (09 §6):
// 800 мс по кривой ease-out. Итог стоит в разметке с первого кадра (прозрачный)
// и задаёт ширину строки — живые цифры поверх него, поэтому ничего не прыгает.
// Читалка сразу слышит итог, живые цифры от неё скрыты. При уменьшении
// движения, после счёта и при обновлении суммы — обычный Money.
//
// Время ведёт Reanimated (UI-поток); текст меняется на JS-потоке только когда
// меняется целое число рублей — за 800 мс это несколько десятков перерисовок
// одной строки.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { motion } from "@rasrochka/tokens";
import { useEffect, useRef, useState } from "react";
import { type StyleProp, StyleSheet, type TextStyle, View } from "react-native";
import {
  useAnimatedReaction,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { AppText, type TextTone } from "../components/AppText";
import { EASE } from "../motion/easing";
import { useTheme } from "../theme/ThemeProvider";
import { FIT_TEXT_PROPS, Measure, useFit } from "./fit";
import { HeroUnitText, MONEY_VARIANT, Money, type MoneyVariant } from "./Money";

export interface CountUpMoneyProps {
  kop: bigint;
  variant?: MoneyVariant;
  tone?: TextTone;
  /** Задержка перед счётом, мс: после появления блока. */
  delay?: number;
  /** Счёт закончился (или его не было): например, запустить полосу оплаты. */
  onDone?: () => void;
  /** Малый знак ₽ у главной суммы (Money.unit). */
  unit?: "inline" | "small";
  style?: StyleProp<TextStyle>;
}

export function CountUpMoney({
  kop,
  variant = "display",
  tone = "ink",
  delay = motion.step,
  onDone,
  unit = "inline",
  style,
}: CountUpMoneyProps) {
  const { reduceMotion } = useTheme();
  const [counting, setCounting] = useState(!reduceMotion);
  const firstKop = useRef(kop);

  // Сумма обновилась во время счёта — показываем новую сразу, без повтора.
  useEffect(() => {
    if (kop !== firstKop.current) setCounting(false);
  }, [kop]);

  // onDone — один раз за жизнь компонента: родитель может перерисовываться и
  // передавать новую функцию, это не новый конец счёта.
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });
  const doneCalled = useRef(false);
  useEffect(() => {
    if ((reduceMotion || !counting) && !doneCalled.current) {
      doneCalled.current = true;
      onDoneRef.current?.();
    }
  }, [reduceMotion, counting]);

  if (reduceMotion || !counting) {
    return <Money kop={kop} variant={variant} tone={tone} unit={unit} style={style} />;
  }

  return (
    <Counter
      kop={kop}
      variant={variant}
      tone={tone}
      delay={delay}
      unit={unit}
      style={style}
      onFinish={() => setCounting(false)}
    />
  );
}

function Counter({
  kop,
  variant,
  tone,
  delay,
  unit,
  style,
  onFinish,
}: Required<Pick<CountUpMoneyProps, "kop" | "variant" | "tone" | "delay" | "unit">> & {
  style?: StyleProp<TextStyle>;
  onFinish: () => void;
}) {
  const { reduceMotion } = useTheme();
  const targetRub = Number(kop / 100n);
  const progress = useSharedValue(0);
  const [shownRub, setShownRub] = useState(0);

  useAnimatedReaction(
    () => Math.round(progress.value * targetRub),
    (rub, previous) => {
      if (rub !== previous) scheduleOnRN(setShownRub, rub);
    },
    [progress, targetRub],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: счёт один раз при первом показе
  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: motion.count, easing: EASE }, (finished) => {
        if (finished) scheduleOnRN(onFinish);
      }),
    );
  }, []);

  const type = MONEY_VARIANT[variant];
  // Главная сумма — в одну строку с ужатием; масштаб общий для обоих слоёв.
  const fit = useFit();
  const oneLine = variant === "display" ? { ...FIT_TEXT_PROPS, fitScale: fit.scale } : null;
  const final = formatRub(kop);
  const live = formatRub(BigInt(shownRub) * 100n);
  const small = unit === "small";
  const show = (text: string, fitScale = 1) =>
    small ? <HeroUnitText text={text} variant={type} fit={fitScale} /> : text;
  return (
    <View
      accessible
      aria-label={rubAccessibilityLabel(kop)}
      onLayout={oneLine ? fit.onBoxLayout : undefined}
    >
      <AppText
        testID="count-final"
        aria-hidden
        variant={type}
        tone={tone}
        numeric
        {...oneLine}
        style={[style, styles.hidden]}
      >
        {show(final, oneLine ? fit.scale : 1)}
      </AppText>
      <View aria-hidden style={styles.overlay}>
        <AppText testID="count-live" variant={type} tone={tone} numeric {...oneLine} style={style}>
          {show(live, oneLine ? fit.scale : 1)}
        </AppText>
      </View>
      {oneLine ? (
        <Measure onLayout={fit.onNaturalLayout}>
          <AppText aria-hidden variant={type} numeric>
            {show(final)}
          </AppText>
        </Measure>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  overlay: { position: "absolute", top: 0, left: 0, right: 0 },
});
