// SummaryCard — карточка-итог «Рассрочек» (09 §7.2, 08 §1.2): крупно сколько
// осталось, под ней ближайший платёж — нажатие ведёт к «Как оплатить»;
// строка «на проверке у магазина», если покупатель сообщил об оплате.
// Тексты приходят параметрами (каталог — у приложения), суммы — из API.
// При крупном шрифте сумма уменьшается под ширину, а не обрезается (fit).

import { rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { material, size, space } from "@rasrochka/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { Pressable, View } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { ChevronRight } from "../components/icons";
import { MaterialCard } from "../components/MaterialCard";
import { CountUpMoney } from "./CountUpMoney";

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
  return (
    <MaterialCard style={style}>
      <View accessible accessibilityLabel={`${label}: ${rubAccessibilityLabel(remainingKop)}`}>
        <AppText tone="onMaterialSecondary">{label}</AppText>
        <CountUpMoney kop={remainingKop} variant="display" tone="onMaterial" />
      </View>
      {next ? (
        <Pressable
          onPress={next.onPress}
          role="button"
          // Имя для диктора начинается с видимого текста (WCAG 2.5.3, разбор цикла 12, Б-3):
          // человек, который управляет голосом, говорит то, что видит.
          accessibilityLabel={`${next.label}: ${next.text}, ${next.store}${next.onPress ? `. ${t.buyer.home.openContract}` : ""}`}
          style={({ pressed }) => ({
            marginTop: space.lg,
            minHeight: size.touch,
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View style={{ flex: 1 }}>
            <AppText variant="small" tone="onMaterialSecondary">
              {next.label}
            </AppText>
            <AppText variant="bodyStrong" tone="onMaterial" numeric>
              {next.text}
            </AppText>
            <AppText variant="small" tone="onMaterialSecondary">
              {next.store}
            </AppText>
          </View>
          {next.onPress ? <Icon icon={ChevronRight} color={material.ink} /> : null}
        </Pressable>
      ) : note ? (
        <AppText tone="onMaterial" style={{ marginTop: space.md }}>
          {note}
        </AppText>
      ) : null}
      {pending ? (
        <AppText variant="small" tone="onMaterialSecondary" style={{ marginTop: space.sm }}>
          {pending}
        </AppText>
      ) : null}
    </MaterialCard>
  );
}
