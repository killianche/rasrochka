// Money — сумма из копеек (09 §7.2): `52 468 ₽`, табличные цифры, разряды и
// рубль через неразрывный пробел (строка не рвётся внутри суммы). Читалка
// слышит «52468 рублей», а не «52 468 знак рубля».

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import type { TypeToken } from "@rasrochka/tokens";
import { View } from "react-native";
import { AppText, type AppTextProps } from "../components/AppText";
import { FIT_TEXT_PROPS, Measure, useFit } from "./fit";

export { fitScale, MIN_FIT_SCALE } from "./fit";

export type MoneyVariant = "display" | "strong" | "body" | "small" | "smallStrong";

export const MONEY_VARIANT: Record<MoneyVariant, TypeToken> = {
  display: "display",
  strong: "bodyStrong",
  body: "body",
  small: "small",
  smallStrong: "smallStrong",
};

export interface MoneyProps extends Omit<AppTextProps, "variant" | "numeric" | "children"> {
  /** Сумма в копейках. */
  kop: bigint;
  variant?: MoneyVariant;
}

export function Money({ kop, variant = "body", ...props }: MoneyProps) {
  if (variant === "display") return <DisplayMoney kop={kop} {...props} />;
  return (
    <AppText
      aria-label={rubAccessibilityLabel(kop)}
      {...props}
      variant={MONEY_VARIANT[variant]}
      numeric
    >
      {formatRub(kop)}
    </AppText>
  );
}

/** Главная сумма: одна строка, при нехватке ширины — ужатие (см. fit.tsx). */
function DisplayMoney({ kop, ...props }: Omit<MoneyProps, "variant">) {
  const fit = useFit();
  const text = formatRub(kop);
  return (
    <View onLayout={fit.onBoxLayout} style={{ flexShrink: 1, maxWidth: "100%" }}>
      <AppText
        aria-label={rubAccessibilityLabel(kop)}
        {...props}
        {...FIT_TEXT_PROPS}
        fitScale={fit.scale}
        variant="display"
        numeric
      >
        {text}
      </AppText>
      <Measure onLayout={fit.onNaturalLayout}>
        <AppText aria-hidden variant="display" numeric>
          {text}
        </AppText>
      </Measure>
    </View>
  );
}
