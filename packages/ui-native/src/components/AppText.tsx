// AppText — весь текст UI-кита: варианты 09 §3, Inter по весу, цвет из токенов.
//
// Вес задаётся семейством (`Inter_600SemiBold`), а не `fontWeight`: шрифт
// статический, и iOS иначе подставит системный или нарисует жирность сам.
// Dynamic Type не ограничивается — растёт всё, кроме главной суммы: строка
// `display` при ×2 не влезает в ширину телефона, поэтому её множитель — не
// больше 1,5 (как у крупных заголовков iOS).

import { fontFamily, type TypeToken, typography } from "@rasrochka/tokens";
import { Text, type TextProps, type TextStyle } from "react-native";
import { type Theme, useTheme } from "../theme/ThemeProvider";

/** Предел роста шрифта для вариантов, которым перенос ломает смысл. */
const SCALE_CAP: Partial<Record<TypeToken, number>> = { display: 1.5 };

export type TextTone = keyof Theme["colors"] | "onMaterial" | "onMaterialSecondary";

const TABULAR: TextStyle = { fontVariant: ["tabular-nums"] };

/** Итоговый множитель для варианта: dev-множитель темы с учётом предела. */
export function variantScale(variant: TypeToken, textScale: number): number {
  const cap = SCALE_CAP[variant];
  return cap === undefined ? textScale : Math.min(textScale, cap);
}

/** Стиль варианта при множителе шрифта и ужатии под строку (без цвета). */
export function textStyle(variant: TypeToken, textScale = 1, fit = 1): TextStyle {
  const type = typography[variant];
  const scale = variantScale(variant, textScale) * fit;
  return {
    fontFamily: fontFamily[type.fontWeight],
    fontSize: type.fontSize * scale,
    lineHeight: type.lineHeight * scale,
    letterSpacing: type.letterSpacing * scale,
    // Подпись капителью («Строгий»): только у стиля с textTransform в токенах.
    ...(type.textTransform ? { textTransform: type.textTransform } : null),
  };
}

export function toneColor(tone: TextTone, colors: Theme["colors"]): string {
  if (tone === "onMaterial") return colors.materialInk;
  if (tone === "onMaterialSecondary") return colors.materialInkSecondary;
  return colors[tone];
}

export interface AppTextProps extends TextProps {
  variant?: TypeToken;
  tone?: TextTone;
  /** Табличные цифры: суммы, даты, телефоны. */
  numeric?: boolean;
  /** Выравнивание без отдельного стиля. */
  align?: TextStyle["textAlign"];
  /** Ужатие под ширину строки (однострочные суммы), 0–1. */
  fitScale?: number;
}

export function AppText({
  variant = "body",
  tone = "ink",
  numeric = false,
  align,
  fitScale = 1,
  style,
  ...props
}: AppTextProps) {
  const { colors, textScale } = useTheme();
  const cap = SCALE_CAP[variant];
  const applied = variantScale(variant, textScale);
  return (
    <Text
      // Системный Dynamic Type поверх dev-множителя: общий рост не выше предела.
      maxFontSizeMultiplier={cap === undefined ? undefined : cap / applied}
      {...props}
      style={[
        textStyle(variant, textScale, fitScale),
        { color: toneColor(tone, colors) },
        numeric ? TABULAR : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
