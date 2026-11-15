// PaidProgress — полоса оплаты с подписью (11.11.2026): заливается после
// появления карточки (ProgressLine), под ней слева «Оплачено 2 из 6 платежей»,
// справа — «осталось 35 368 ₽». Одна на карточку рассрочки и героя договора:
// подписи передаёт экран, полосу и раскладку — этот компонент.
// CHARTS.md «Платежи по договору» (с 14.11, остаётся в «Премиуме», D-143): с `segments` вместо сплошной полосы —
// лента, один отрезок = один платёж: внесён — заливка, взнос — своим цветом (D-103),
// просрочен — красный, ближайший — рамкой, впереди — дорожка.

import { RIBBON_MAX } from "@rasrochka/core";
import { radius, size, space } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { useTheme } from "../theme/ThemeProvider";
import { ProgressLine } from "./ProgressLine";

export interface PaymentSegmentsInfo {
  /** Платежей по графику (без взноса). */
  total: number;
  /** Внесено платежей. */
  paid: number;
  /** Ближайший платёж просрочен. */
  overdue?: boolean;
  /** Взнос принят — отдельный первый отрезок. */
  down?: boolean;
}

/** Лента платежей по числу: отрезок на платёж, без подписей (смысл — в строке под ней). */
function PaymentSegments({ total, paid, overdue = false, down = false }: PaymentSegmentsInfo) {
  const { colors } = useTheme();
  const parts = [
    ...(down ? (["down"] as const) : []),
    ...Array.from({ length: total }, (_, i) =>
      i < paid ? ("paid" as const) : i === paid ? ("next" as const) : ("ahead" as const),
    ),
  ];
  return (
    <View aria-hidden style={{ flexDirection: "row", gap: space.xxs }}>
      {parts.map((kind, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: отрезки ленты — по порядку, без своих ключей
          key={i}
          testID={`segment-${kind}`}
          style={{
            flex: 1,
            height: size.progress + size.selectedEdge,
            borderRadius: radius.full,
            backgroundColor:
              kind === "down"
                ? colors.down
                : kind === "paid"
                  ? colors.brand
                  : kind === "next"
                    ? overdue
                      ? colors.danger
                      : "transparent"
                    : colors.surface2,
            borderWidth: kind === "next" && !overdue ? size.hairline + size.hairline / 2 : 0,
            borderColor: colors.brand,
          }}
        />
      ))}
    </View>
  );
}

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
  /** `material` — на героях (материальная карточка). */
  tone?: "brand" | "material";
  /** Задержка заливки, мс: карточки ниже по экрану заливаются позже. */
  delay?: number;
  /** Лента по платежам вместо сплошной полосы (только `brand`, не больше RIBBON_MAX). */
  segments?: PaymentSegmentsInfo;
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
  const ribbon = segments && tone === "brand" && segments.total > 0 && segments.total <= RIBBON_MAX;
  return (
    <View style={[{ gap: space.xs }, style]}>
      {ribbon ? (
        <PaymentSegments {...segments} />
      ) : (
        <ProgressLine
          paidKop={paidKop}
          totalKop={totalKop}
          downKop={downKop}
          tone={tone}
          delay={delay}
        />
      )}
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
