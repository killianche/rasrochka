// DueNowCard — «К оплате сейчас» (цикл 12, разбор А-1): при просрочке главный
// вопрос покупателя — сколько заплатить сейчас. Крупно — сумма к оплате
// (MoneyHero, счёт CountUpMoney), рядом пилюля «Просрочка · 40 дней», одной
// строкой — «Сумма долга не изменится…» (без угроз), одна главная кнопка «Как
// оплатить», тихая ссылка «Мне сейчас трудно платить»; «Осталось всего» —
// тихой строкой. Заменяет плашку просрочки там, где покупатель может платить.

import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { MoneyHero } from "./MoneyHero";

export interface DueNowCardProps {
  /** «К оплате сейчас». */
  label: string;
  amountKop: bigint;
  /** Пилюля «Просрочка · 40 дней». */
  pill?: ReactNode;
  /** «Сумма долга не изменится. Оплатите, как сможете…». */
  calm?: string;
  /** «Осталось всего 50 414 ₽ · Электроника Назрань». */
  sub?: string;
  /** Одна главная кнопка. */
  action?: { title: string; onPress: () => void };
  /** Тихое: ссылка «Мне сейчас трудно платить» или строка «заявление у магазина». */
  quiet?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function DueNowCard({
  label,
  amountKop,
  pill,
  calm,
  sub,
  action,
  quiet,
  style,
}: DueNowCardProps) {
  return (
    <Card style={style}>
      <MoneyHero label={label} kop={amountKop} pill={pill} {...(sub ? { sub } : {})} />
      {calm ? (
        <AppText variant="small" tone="mute" style={{ marginTop: space.md }}>
          {calm}
        </AppText>
      ) : null}
      {action || quiet ? (
        <View style={{ marginTop: space.lg, gap: space.sm, alignItems: "stretch" }}>
          {action ? <Button title={action.title} onPress={action.onPress} /> : null}
          {quiet}
        </View>
      ) : null}
    </Card>
  );
}
