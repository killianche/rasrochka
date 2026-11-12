// PaidProgress — полоса оплаты с подписью (11.11.2026): заливается после
// появления карточки (ProgressLine), под ней слева «Оплачено 2 из 6 платежей»,
// справа — «осталось 35 368 ₽». Одна на карточку рассрочки и героя договора:
// подписи передаёт экран, полосу и раскладку — этот компонент.

import { space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { ProgressLine, type ProgressSegment } from "./ProgressLine";

export interface PaidProgressProps {
  /** Закрытая часть графика: оплачено и списано магазином (без взноса). */
  paidKop: bigint;
  /** Всё вместе со взносом. */
  totalKop: bigint;
  /** Принятый первый взнос — своей частью полосы (D-103). */
  downKop?: bigint;
  /** Слева под полосой: «Оплачено 2 из 6 платежей» или строки по сумме. */
  label: ReactNode;
  /** Справа под полосой: «осталось 35 368 ₽». */
  aside?: string;
  /** Полоса частями — по платежу на часть (герой договора, 12.11.2026). */
  segments?: readonly ProgressSegment[];
  /** `material` — на героях (материальная карточка). */
  tone?: "brand" | "material";
  /** Задержка заливки, мс: карточки ниже по экрану заливаются позже. */
  delay?: number;
  style?: StyleProp<ViewStyle>;
}

export function PaidProgress({
  paidKop,
  totalKop,
  downKop = 0n,
  label,
  aside,
  tone = "brand",
  delay = 0,
  segments,
  style,
}: PaidProgressProps) {
  const quiet = tone === "material" ? "onMaterialSecondary" : "mute";
  return (
    <View style={[{ gap: space.xs }, style]}>
      <ProgressLine
        paidKop={paidKop}
        totalKop={totalKop}
        downKop={downKop}
        tone={tone}
        delay={delay}
        {...(segments ? { segments } : {})}
      />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          columnGap: space.md,
          rowGap: space.xxs,
        }}
      >
        {typeof label === "string" ? (
          <AppText variant="small" tone={quiet} numeric style={{ flexShrink: 1 }}>
            {label}
          </AppText>
        ) : (
          label
        )}
        {aside ? (
          <AppText variant="small" tone={quiet} numeric>
            {aside}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
