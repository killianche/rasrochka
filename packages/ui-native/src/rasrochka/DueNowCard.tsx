// DueNowCard — «К оплате сейчас» (цикл 12; редизайн 10.11.2026, макет
// buyer-home-390): при просрочке главный вопрос покупателя — сколько заплатить
// сейчас. Материальная карточка: подпись и чип «⚠ 40 дней» справа сверху,
// крупно сумма с малым ₽ и счётом, одна спокойная строка «🔒 Сумма не
// вырастет» (без угроз), в подвале — магазин и «Осталось всего», круглое
// «Позвонить». Нажатие на карточку — договор (оплат в приложении нет, D-097).

import { rubAccessibilityLabel } from "@rasrochka/core";
import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { Lock } from "../components/icons";
import { HeroLine } from "./HeroParts";
import { MoneyHero } from "./MoneyHero";

export interface DueNowCardProps {
  /** «К оплате сейчас». */
  label: string;
  amountKop: bigint;
  /** Чип справа сверху: HeroChip «⚠ 40 дней». */
  chip?: ReactNode;
  /** Подпись чипа для диктора: «Просрочка · 40 дней». */
  chipLabel?: string;
  /** «Сумма не вырастет» — с замком. */
  calm?: string;
  /** Подвал: магазин (или «В 2 магазинах») и «Осталось всего 50 414 ₽». */
  footer?: { label: string; value: string };
  /** Круглое действие в подвале: «Позвонить в магазин». */
  footerAction?: ReactNode;
  /** Нажатие на карточку и что оно делает — «Открыть договор» (подсказка диктору). */
  onPress?: () => void;
  pressHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function DueNowCard({
  label,
  amountKop,
  chip,
  chipLabel,
  calm,
  footer,
  footerAction,
  onPress,
  pressHint,
  style,
}: DueNowCardProps) {
  return (
    <MoneyHero
      label={label}
      kop={amountKop}
      chip={chip}
      sub={calm ? <HeroLine icon={Lock}>{calm}</HeroLine> : undefined}
      footer={
        footer ? (
          <View style={{ gap: space.xxs / 2 }}>
            <AppText variant="small" tone="onMaterialSecondary">
              {footer.label}
            </AppText>
            <AppText variant="bodyStrong" tone="onMaterial" numeric>
              {footer.value}
            </AppText>
          </View>
        ) : undefined
      }
      footerAction={footerAction}
      accessibilityLabel={[`${label}: ${rubAccessibilityLabel(amountKop)}`, chipLabel, calm]
        .filter(Boolean)
        .join(", ")}
      {...(onPress ? { onPress, accessibilityHint: pressHint } : {})}
      style={style}
    />
  );
}
