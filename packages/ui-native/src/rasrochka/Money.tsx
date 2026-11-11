// Money — сумма из копеек (09 §7.2): `52 468 ₽`, табличные цифры, разряды и
// рубль через неразрывный пробел (строка не рвётся внутри суммы). Читалка
// слышит «52468 рублей», а не «52 468 знак рубля».

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { fontFamily, heroUnit, type TypeToken, typography } from "@rasrochka/tokens";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { AppText, type AppTextProps, variantScale } from "../components/AppText";
import { useTheme } from "../theme/ThemeProvider";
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
  /**
   * Знак ₽ у главной суммы (редизайн 10.11.2026, §2.2): `small` — 0,58 кегля,
   * вес 500, прозрачность 78 % (heroUnit): число читается первым.
   */
  unit?: "inline" | "small";
}

/**
 * Текст суммы с малым знаком ₽: число — как есть, «␣₽» — вложенным текстом
 * меньше. Текст целиком тот же, что formatRub (неразрывный пробел остаётся).
 */
export function HeroUnitText({
  text,
  variant,
  fit = 1,
}: {
  text: string;
  variant: TypeToken;
  fit?: number;
}): ReactNode {
  const { textScale } = useTheme();
  const at = text.lastIndexOf("\u00A0");
  if (at < 0) return text;
  const base = typography[variant].fontSize * variantScale(variant, textScale) * fit;
  return (
    <>
      {text.slice(0, at)}
      <Text
        style={{
          fontSize: base * heroUnit.scale,
          fontFamily: fontFamily["500"],
          letterSpacing: 0,
          opacity: heroUnit.opacity,
        }}
      >
        {text.slice(at)}
      </Text>
    </>
  );
}

export function Money({ kop, variant = "body", unit = "inline", ...props }: MoneyProps) {
  if (variant === "display") return <DisplayMoney kop={kop} unit={unit} {...props} />;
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
function DisplayMoney({ kop, unit, ...props }: Omit<MoneyProps, "variant">) {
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
        {unit === "small" ? <HeroUnitText text={text} variant="display" fit={fit.scale} /> : text}
      </AppText>
      <Measure onLayout={fit.onNaturalLayout}>
        <AppText aria-hidden variant="display" numeric>
          {unit === "small" ? <HeroUnitText text={text} variant="display" /> : text}
        </AppText>
      </Measure>
    </View>
  );
}
