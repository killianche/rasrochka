// NextDueCard — герой «Рассрочек» без просрочки (11.11.2026): главное —
// сколько и когда платить в ближайший раз. Крупно сумма ближайшего платежа со
// счётом, чип срока справа сверху («Через 5 дней», «Сегодня»), строка «📅
// 5 декабря · Электроника Назрань»; в подвале — остаток по всем рассрочкам.
// Нажатие — договор этого платежа. Пара к DueNowCard (просрочка).

import { rubAccessibilityLabel } from "@rasrochka/core";
import type { IllustrationName } from "@rasrochka/illustrations";
import type { DueState } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { CalendarDays, Clock } from "../components/icons";
import { CountUpMoney } from "./CountUpMoney";
import { dueStatus } from "./Due";
import { HeroChip, HeroLine } from "./HeroParts";
import { MoneyHero } from "./MoneyHero";

export interface NextDueCardProps {
  /** «Ближайший платёж». */
  label: string;
  amountKop: bigint;
  due: DueState;
  /** «5 декабря · Электроника Назрань». */
  when: string;
  /** Подвал: «Осталось по всем рассрочкам», сумма и «2 рассрочки». */
  footer: { label: string; remainingKop: bigint; note?: string };
  /** Рисунок товара этого платежа справа от суммы (D-143). */
  art?: IllustrationName;
  onPress?: () => void;
  pressHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function NextDueCard({
  label,
  amountKop,
  due,
  when,
  footer,
  art,
  onPress,
  pressHint,
  style,
}: NextDueCardProps) {
  const dueLabel = dueStatus(due).label;
  return (
    <MoneyHero
      label={label}
      kop={amountKop}
      chip={<HeroChip icon={Clock} label={dueLabel} />}
      {...(art ? { art } : {})}
      sub={<HeroLine icon={CalendarDays}>{when}</HeroLine>}
      footer={
        <View
          accessible
          aria-label={[footer.label, rubAccessibilityLabel(footer.remainingKop), footer.note]
            .filter(Boolean)
            .join(", ")}
          style={{ gap: space.xxs / 2 }}
        >
          <AppText variant="small" tone="onMaterialSecondary">
            {footer.label}
          </AppText>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "baseline",
              columnGap: space.sm,
            }}
          >
            <CountUpMoney
              kop={footer.remainingKop}
              variant="strong"
              tone="onMaterial"
              delay={200}
            />
            {footer.note ? (
              <AppText variant="small" tone="onMaterialSecondary">
                {footer.note}
              </AppText>
            ) : null}
          </View>
        </View>
      }
      accessibilityLabel={`${label}: ${when}, ${rubAccessibilityLabel(amountKop)}, ${dueLabel}`}
      {...(onPress ? { onPress, accessibilityHint: pressHint } : {})}
      style={style}
    />
  );
}
