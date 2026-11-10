// ClientMark — «Метка клиента» в приложениях (цикл 10, D-090, D-091): с
// 10.11.2026 — не буква в кружке, а слово в пилюле цветом тона («Платит
// вовремя», «Бывают задержки»…) и пилюля «■ Не оформлять» рядом — тот же вид,
// что в кабинете (apps/web/src/components/client-mark.tsx). Не только цвет:
// слово и квадрат (WCAG 1.4.1). Покупателю ■ не приходит никогда (его нет в
// ответах API); здесь — для бизнес-приложения.

import { LETTER_TONE } from "@rasrochka/core";
import type { ClientLetter } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, space, toneColors } from "@rasrochka/tokens";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { useTheme } from "../theme/ThemeProvider";

const M = t.clientMark;

export interface ClientMarkProps {
  letter: ClientLetter;
  /** Отметка магазина «Не оформлять» (только кабинет и бизнес-приложение). */
  stop?: boolean;
  size?: "sm" | "md";
  /** Тихий вид для строк списка: точка и слово цветом тона, без пилюли. */
  plain?: boolean;
  /** Тихий вид: не больше строк (многоточие), когда рядом соседи; без — переносится. */
  numberOfLines?: number;
}

export function ClientMark({
  letter,
  stop = false,
  size: s = "md",
  plain = false,
  numberOfLines,
}: ClientMarkProps) {
  const { colors } = useTheme();
  const tone = toneColors[LETTER_TONE[letter]];
  const stopTone = toneColors.danger;
  const label = [M.short[letter], stop ? M.stop.spoken : null].filter(Boolean).join(". ");
  // min — при крупном шрифте пилюля растёт вместе со словом, а не режет его.
  const pill = {
    minHeight: s === "sm" ? size.markSmall : size.mark,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    // Крупный шрифт на узком экране: слово переносится внутри пилюли, а не вылезает.
    flexShrink: 1,
    maxWidth: "100%",
  } as const;
  const variant = s === "sm" ? "caption" : "smallStrong";
  if (plain) {
    return (
      <View
        role="img"
        aria-label={label}
        style={{
          flexDirection: "row",
          flexWrap: numberOfLines ? "nowrap" : "wrap",
          alignItems: "center",
          columnGap: space.sm,
          ...(numberOfLines ? { flexShrink: 1, minWidth: 0 } : {}),
        }}
      >
        <View
          aria-hidden
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.xs,
            ...(numberOfLines ? { flexShrink: 1, minWidth: 0 } : {}),
          }}
        >
          <View
            style={{
              width: size.dotLegend,
              height: size.dotLegend,
              borderRadius: radius.full,
              backgroundColor: colors[tone.mark],
            }}
          />
          <AppText
            variant="small"
            numberOfLines={numberOfLines}
            style={{ color: colors[tone.ink], flexShrink: 1 }}
          >
            {M.short[letter]}
          </AppText>
        </View>
        {stop ? (
          <View aria-hidden style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
            <View
              style={{
                width: size.markStopSmall,
                height: size.markStopSmall,
                borderRadius: size.hairline,
                backgroundColor: colors[toneColors.stop.mark],
              }}
            />
            <AppText variant="smallStrong">{M.stop.mark}</AppText>
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View
      role="img"
      aria-label={label}
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xxs }}
    >
      <View
        aria-hidden
        style={{
          ...pill,
          backgroundColor: colors[tone.soft],
          // Нейтральная заливка почти как фон строки — контур, чтобы пилюля читалась.
          ...(LETTER_TONE[letter] === "neutral"
            ? { borderWidth: size.hairline, borderColor: colors.hairline }
            : {}),
        }}
      >
        <View
          style={{
            width: size.dotLegend,
            height: size.dotLegend,
            borderRadius: radius.full,
            backgroundColor: colors[tone.mark],
          }}
        />
        <AppText variant={variant} style={{ color: colors[tone.ink], flexShrink: 1 }}>
          {M.short[letter]}
        </AppText>
      </View>
      {stop ? (
        <View aria-hidden style={{ ...pill, backgroundColor: colors[stopTone.soft] }}>
          <View
            style={{
              width: size.markStopSmall,
              height: size.markStopSmall,
              // Квадрат, а не кружок: ■ отличается от точки формой (WCAG 1.4.1).
              borderRadius: size.hairline,
              backgroundColor: colors[toneColors.stop.mark],
            }}
          />
          <AppText variant={variant} style={{ color: colors[stopTone.ink], flexShrink: 1 }}>
            {M.stop.mark}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
