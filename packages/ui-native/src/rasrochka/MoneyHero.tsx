// MoneyHero — герой экрана на материальной карточке (редизайн 10.11.2026, §4):
// подпись → крупная сумма с малым ₽ и счётом (CountUpMoney) → голубая полоса →
// одна строка; справа сверху — один чип статуса («⚠ 40 дней»). Подвал через
// тонкий разделитель: второе число и круглое действие. Не больше одного героя
// на экран. Нажатие на героя (если есть) — переход к сути (договор).
// Тот же компонент на вебе — components/ui/money-hero.tsx.
// «Премиум» (D-143): справа от суммы может стоять рисунок товара (art, hero-ill студии)
// в цветах плашки; сумма ужимается в оставшуюся ширину.

import type { IllustrationName } from "@rasrochka/illustrations";
import { size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Illustration } from "../components/Illustration";
import { MaterialCard } from "../components/MaterialCard";
import { PressableScale } from "../motion/PressableScale";
import { CountUpMoney } from "./CountUpMoney";
import { HeroDivider } from "./HeroParts";
import { ProgressLine } from "./ProgressLine";

export interface MoneyHeroProps {
  label: string;
  kop: bigint;
  /** Один чип справа сверху: HeroChip «⚠ 40 дней». */
  chip?: ReactNode;
  /** Голубая полоса: какая часть уже пришла / оплачена. */
  /** Полоса; `downKop` — принятый взнос своей частью (D-103). */
  progress?: { paidKop: bigint; totalKop: bigint; downKop?: bigint };
  /** Одна строка под суммой (или под полосой). */
  sub?: ReactNode;
  /** Справа в строке `sub`: стеклянный чип «6 клиентов». */
  subEnd?: ReactNode;
  /** Подвал через разделитель: слева — второе число. */
  footer?: ReactNode;
  /** Справа в подвале — одно круглое действие (IconButton tone="glass"). */
  footerAction?: ReactNode;
  /** Задержка счёта, мс: после появления блока. */
  delay?: number;
  /** Рисунок товара справа от суммы (декоративный). */
  art?: IllustrationName;
  /** Вся карточка — кнопка (кроме действия в подвале). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function MoneyHero({
  label,
  kop,
  chip,
  progress,
  sub,
  subEnd,
  footer,
  footerAction,
  delay,
  art,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: MoneyHeroProps) {
  const head = (
    <View style={{ gap: space.sm }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        <AppText variant="label" tone="onMaterialSecondary" style={{ flexShrink: 1 }}>
          {label}
        </AppText>
        {chip}
      </View>
      {art ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CountUpMoney kop={kop} tone="onMaterial" unit="small" {...(delay ? { delay } : {})} />
          </View>
          <Illustration
            name={art}
            onMaterial
            float
            side={size.artMaterial}
            style={{ marginVertical: -space.md }}
          />
        </View>
      ) : (
        <CountUpMoney kop={kop} tone="onMaterial" unit="small" {...(delay ? { delay } : {})} />
      )}
      {progress ? (
        <ProgressLine
          tone="material"
          paidKop={progress.paidKop}
          totalKop={progress.totalKop}
          {...(progress.downKop ? { downKop: progress.downKop } : {})}
          delay={(delay ?? 0) + 300}
          style={{ marginTop: space.sm }}
        />
      ) : null}
      {sub || subEnd ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
            marginTop: space.xxs,
          }}
        >
          {typeof sub === "string" ? (
            <AppText variant="small" tone="onMaterialSecondary" numeric style={{ flexShrink: 1 }}>
              {sub}
            </AppText>
          ) : (
            sub
          )}
          {subEnd}
        </View>
      ) : null}
    </View>
  );
  const body = onPress ? (
    <PressableScale
      role="button"
      aria-label={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      faceStyle={() => null}
    >
      {head}
    </PressableScale>
  ) : (
    <View accessible={Boolean(accessibilityLabel)} aria-label={accessibilityLabel}>
      {head}
    </View>
  );
  return (
    <MaterialCard style={style} testID={testID}>
      {body}
      {footer || footerAction ? (
        <>
          <HeroDivider />
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ flex: 1, minWidth: 0 }}>{footer}</View>
            {footerAction}
          </View>
        </>
      ) : null}
    </MaterialCard>
  );
}
