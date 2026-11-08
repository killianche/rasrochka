// Главная сумма (цикл 12): подпись, крупная сумма со счётом (готовый
// CountUpMoney — второго счётчика нет), пилюля рядом и тихая строка под ней.
// Ответ на вопрос экрана: при просрочке — «К оплате сейчас», иначе «Осталось».
// Тот же компонент на вебе — components/ui/money-hero.tsx.
import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText, type TextTone } from "../components/AppText";
import { CountUpMoney } from "./CountUpMoney";

export interface MoneyHeroProps {
  label: string;
  kop: bigint;
  tone?: TextTone;
  /** Пилюля рядом с суммой: «Просрочка · 40 дней». */
  pill?: ReactNode;
  /** Тихая строка под суммой. */
  sub?: string;
  style?: StyleProp<ViewStyle>;
}

export function MoneyHero({ label, kop, tone = "ink", pill, sub, style }: MoneyHeroProps) {
  return (
    <View style={[{ gap: space.xxs }, style]}>
      <AppText variant="small" tone="mute">
        {label}
      </AppText>
      <CountUpMoney kop={kop} tone={tone} />
      {pill ? <View style={{ marginTop: space.xxs }}>{pill}</View> : null}
      {sub ? (
        <AppText variant="small" tone="mute" numeric>
          {sub}
        </AppText>
      ) : null}
    </View>
  );
}
