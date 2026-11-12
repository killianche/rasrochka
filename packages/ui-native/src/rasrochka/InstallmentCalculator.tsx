// InstallmentCalculator — калькулятор рассрочки в товаре витрины (итерация 2,
// «как Ozon / Wildberries»): сроки чипами, под ними крупно платёж в месяц,
// первый взнос и сколько всего за товар. Числа считает сервер ядром по
// условиям магазина (plans); здесь — только показ. Человек видит цену товара
// и итог — без запрещённых слов (CLAUDE.md).

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { Chip } from "../components/Chip";
import { DownMark } from "../components/DownMark";
import { useTheme } from "../theme/ThemeProvider";

const P = t.buyer.catalog.product;

export interface CalculatorPlan {
  termMonths: number;
  monthlyKop: bigint;
  lastKop: bigint;
  downKop: bigint;
  totalKop: bigint;
}

export interface InstallmentCalculatorProps {
  /** Сроки по возрастанию; пусто — калькулятор не рисуется. */
  plans: readonly CalculatorPlan[];
  /**
   * Варианты без первого взноса (условия магазина это разрешают); есть —
   * переключатель «Без первого взноса» над сроками.
   */
  zeroDownPlans?: readonly CalculatorPlan[];
  /** Сначала — без взноса (человек пришёл из ленты с этим фильтром). */
  initialZeroDown?: boolean;
  /** Срок, выбранный сначала (у «от X ₽/мес»); нет в списке — первый. */
  initialTerm?: number;
}

function Row({
  label,
  value,
  spoken,
  down = false,
}: {
  label: string;
  value: string;
  spoken?: string;
  /** Строка первого взноса — своим видом (D-103). */
  down?: boolean;
}) {
  return (
    <View
      style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}
      accessible
      aria-label={`${label}: ${spoken ?? value}`}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs, flexShrink: 1 }}>
        {down ? <DownMark /> : null}
        <AppText variant="small" tone={down ? "downInk" : "mute"} style={{ flexShrink: 1 }}>
          {label}
        </AppText>
      </View>
      <AppText variant="smallStrong" numeric>
        {value}
      </AppText>
    </View>
  );
}

export function InstallmentCalculator({
  plans: all,
  zeroDownPlans = [],
  initialZeroDown = false,
  initialTerm,
}: InstallmentCalculatorProps) {
  const { colors } = useTheme();
  const [zero, setZero] = useState(initialZeroDown && zeroDownPlans.length > 0);
  const plans = zero ? zeroDownPlans : all;
  const [term, setTerm] = useState(initialTerm ?? 0);
  const plan =
    plans.find((p) => p.termMonths === term) ??
    plans.find((p) => p.termMonths === initialTerm) ??
    plans[0];
  if (!plan) return null;
  return (
    <Card style={{ gap: space.md }} testID="installment-calculator">
      {zeroDownPlans.length > 0 ? (
        <Chip
          label={P.zeroDown}
          variant="outline"
          toggle
          selected={zero}
          style={{ alignSelf: "flex-start" }}
          onPress={() => setZero((v) => !v)}
        />
      ) : null}
      {plans.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.xs }}
        >
          {plans.map((p) => (
            <Chip
              key={p.termMonths}
              label={P.termChip(p.termMonths)}
              variant="outline"
              accessibilityLabel={P.termChipLabel(p.termMonths)}
              selected={p.termMonths === plan.termMonths}
              onPress={() => setTerm(p.termMonths)}
            />
          ))}
        </ScrollView>
      ) : null}
      <View
        style={{ flexDirection: "row", alignItems: "baseline", gap: space.xs, flexWrap: "wrap" }}
        accessible
        aria-label={`${rubAccessibilityLabel(plan.monthlyKop)} ${P.perMonth}, ${P.termChipLabel(plan.termMonths)}`}
        aria-live="polite"
      >
        <AppText variant="title" numeric style={{ color: colors.brandSoftInk }}>
          {formatRub(plan.monthlyKop)}
        </AppText>
        <AppText variant="body" tone="mute">
          {P.perMonth}
        </AppText>
      </View>
      <View style={{ gap: space.xs }}>
        <Row
          label={P.down}
          value={plan.downKop === 0n ? P.noDown : formatRub(plan.downKop)}
          spoken={plan.downKop === 0n ? P.noDown : rubAccessibilityLabel(plan.downKop)}
          down
        />
        <Row
          label={P.total}
          value={formatRub(plan.totalKop)}
          spoken={rubAccessibilityLabel(plan.totalKop)}
        />
        {plan.lastKop !== plan.monthlyKop ? (
          <AppText variant="caption" tone="mute">
            {P.last(formatRub(plan.lastKop))}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" tone="mute">
        {P.calcNote}
      </AppText>
    </Card>
  );
}
