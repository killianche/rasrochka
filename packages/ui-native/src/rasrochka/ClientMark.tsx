// ClientMark — «Метка клиента» в приложениях (цикл 10, D-090): буква в кружке
// цветом тона (А, Б, В, Н) и ■ «Не оформлять» — тот же вид, что в кабинете
// (apps/web/src/components/client-mark.tsx). Не только цвет: сама буква и
// квадрат; диктор слышит «Б — бывают задержки». Покупателю ■ не приходит никогда
// (его нет в ответах API); здесь — для бизнес-приложения.

import { LETTER_TONE } from "@rasrochka/core";
import type { ClientLetter } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, toneColors } from "@rasrochka/tokens";
import { View } from "react-native";
import { AppText } from "../components/AppText";
import { useTheme } from "../theme/ThemeProvider";

const M = t.clientMark;

export interface ClientMarkProps {
  letter: ClientLetter;
  /** Отметка магазина «Не оформлять» (только кабинет и бизнес-приложение). */
  stop?: boolean;
  size?: "sm" | "md";
}

export function ClientMark({ letter, stop = false, size: s = "md" }: ClientMarkProps) {
  const { colors } = useTheme();
  const tone = toneColors[LETTER_TONE[letter]];
  const d = s === "sm" ? size.markSmall : size.mark;
  const label = [M.spoken(M.letter[letter], M.name[letter]), stop ? M.stop.spoken : null]
    .filter(Boolean)
    .join(". ");
  return (
    <View
      role="img"
      aria-label={label}
      style={{ flexDirection: "row", alignItems: "center", gap: size.hairline * 4 }}
    >
      <View
        aria-hidden
        style={{
          // min — при крупном шрифте кружок растёт вместе с буквой, а не режет её.
          minWidth: d,
          minHeight: d,
          paddingHorizontal: size.hairline * 4,
          borderRadius: radius.full,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors[tone.soft],
          borderWidth: size.hairline,
          borderColor: colors[tone.mark],
        }}
      >
        <AppText
          variant={s === "sm" ? "caption" : "smallStrong"}
          style={{ color: colors[tone.ink] }}
        >
          {M.letter[letter]}
        </AppText>
      </View>
      {stop ? (
        <View
          aria-hidden
          style={{
            width: s === "sm" ? size.markStopSmall : size.markStop,
            height: s === "sm" ? size.markStopSmall : size.markStop,
            // Квадрат, а не кружок: ■ отличается от буквы формой (WCAG 1.4.1).
            borderRadius: size.hairline,
            backgroundColor: colors[toneColors.stop.mark],
          }}
        />
      ) : null}
    </View>
  );
}
