// PaymentRibbon — лента платежей точками в приложениях (цикл 10): тот же вид и
// та же логика, что в кабинете (apps/web/src/components/charts/payment-ribbon.tsx):
// оплачен ✓, с опозданием ✓ жёлтым, частично, просрочен !, сейчас (контур),
// впереди (серый контур), прощён, отменён; перенесён — пунктир. Точки и подпись
// для диктора — packages/core (paymentDots, dotsSummary), цвета — тона токенов.
// Появление — мягко, по очереди; при уменьшении движения — сразу.

import { dotsSummary, type PaymentDot } from "@rasrochka/core";
import { radius, size, space, toneColors } from "@rasrochka/tokens";
import { View } from "react-native";
import { Icon } from "../components/Icon";
import { Check, CircleAlert, Minus, X } from "../components/icons";
import { Appear } from "../motion/Appear";
import { useTheme } from "../theme/ThemeProvider";

export interface PaymentRibbonProps {
  dots: readonly PaymentDot[];
}

export function PaymentRibbon({ dots }: PaymentRibbonProps) {
  const { colors } = useTheme();
  return (
    <View
      role="img"
      aria-label={dotsSummary(dots)}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}
    >
      {dots.map((d, i) => {
        const tone = toneColors[d.tone];
        const filled = d.kind === "paid" || d.kind === "paidLate" || d.kind === "overdue";
        const glyph =
          d.kind === "paid" || d.kind === "paidLate"
            ? Check
            : d.kind === "overdue"
              ? CircleAlert
              : d.kind === "partial" || d.kind === "forgiven"
                ? Minus
                : d.kind === "cancelled"
                  ? X
                  : null;
        return (
          <Appear key={d.seq} index={Math.min(i, 8) / 3}>
            <View
              aria-hidden
              style={{
                width: size.dot,
                height: size.dot,
                borderRadius: radius.full,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: filled ? colors[tone.mark] : colors[tone.soft],
                borderWidth: filled ? 0 : d.kind === "upcoming" ? size.hairline : size.selectedEdge,
                borderColor: colors[tone.mark],
                ...(d.moved
                  ? { borderStyle: "dashed" as const, borderWidth: size.selectedEdge }
                  : {}),
              }}
            >
              {glyph ? (
                <Icon
                  icon={glyph}
                  size={size.dotIcon}
                  color={filled ? colors.canvas : colors[tone.ink]}
                />
              ) : null}
            </View>
          </Appear>
        );
      })}
    </View>
  );
}
