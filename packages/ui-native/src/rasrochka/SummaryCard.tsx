// SummaryCard — герой «Рассрочек» без просрочки (редизайн 10.11.2026): на
// материальной карточке крупно «Осталось» с малым ₽ и счётом; в подвале через
// разделитель — ближайший платёж (нажатие — договор) или «Все оплачены»;
// строка «на проверке у магазина», если есть. Тексты — параметрами, суммы — из
// API. При крупном шрифте сумма ужимается под ширину, а не обрезается (fit).

import { rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { Pressable, View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { ChevronRight } from "../components/icons";
import { MaterialCard } from "../components/MaterialCard";
import { useTheme } from "../theme/ThemeProvider";
import { CountUpMoney } from "./CountUpMoney";
import { HeroDivider } from "./HeroParts";

export interface SummaryCardProps {
  /** «Осталось». */
  label: string;
  remainingKop: bigint;
  /** Ближайший платёж: подпись, строка «5 декабря · 7 100 ₽», магазин. */
  next?: {
    label: string;
    text: string;
    store: string;
    onPress?: () => void;
  };
  /** «На проверке у магазина: 7 100 ₽». */
  pending?: string;
  /** Вместо ближайшего платежа, когда платить нечего: «Все рассрочки оплачены». */
  note?: string;
  style?: StyleProp<ViewStyle>;
}

export function SummaryCard({ label, remainingKop, next, pending, note, style }: SummaryCardProps) {
  const { colors } = useTheme();
  return (
    <MaterialCard style={style}>
      <View
        accessible
        accessibilityLabel={`${label}: ${rubAccessibilityLabel(remainingKop)}`}
        style={{ gap: space.sm }}
      >
        <AppText variant="label" tone="onMaterialSecondary">
          {label}
        </AppText>
        <CountUpMoney kop={remainingKop} variant="display" tone="onMaterial" unit="small" />
      </View>
      {next || note ? <HeroDivider /> : null}
      {next ? (
        <Pressable
          onPress={next.onPress}
          role="button"
          // Имя для диктора начинается с видимого текста (WCAG 2.5.3, разбор цикла 12, Б-3):
          // человек, который управляет голосом, говорит то, что видит.
          accessibilityLabel={`${next.label}: ${next.text}, ${next.store}${next.onPress ? `. ${t.buyer.home.openContract}` : ""}`}
          style={({ pressed }) => ({
            minHeight: size.touch,
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View style={{ flex: 1, gap: space.xxs / 2 }}>
            <AppText variant="small" tone="onMaterialSecondary">
              {`${next.label} · ${next.store}`}
            </AppText>
            <AppText variant="bodyStrong" tone="onMaterial" numeric>
              {next.text}
            </AppText>
          </View>
          {next.onPress ? <Icon icon={ChevronRight} color={colors.materialInk} /> : null}
        </Pressable>
      ) : note ? (
        <AppText tone="onMaterial">{note}</AppText>
      ) : null}
      {pending ? (
        <AppText variant="small" tone="onMaterialSecondary" style={{ marginTop: space.sm }}>
          {pending}
        </AppText>
      ) : null}
    </MaterialCard>
  );
}
