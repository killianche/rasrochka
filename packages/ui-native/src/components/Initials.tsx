// Initials — аватар человека (редизайн 10.11.2026, §2.5): инициалы в круге тона
// буквы клиента, справа внизу — буква-знак (А/Б/В/Н) в маленьком круге, у
// «Не оформлять» — чёрный квадрат. Буква заменяет пилюли «Платит вовремя /
// Бывают задержки…» в списках: полное слово — в подписи строки для диктора и в
// карточке клиента. Вариант с полосой оплаты под аватаром («Строгий»; было кольцо PaymentRing).
// Фото людей в системе нет (D-049). Круг фиксированный: буквы не растут с
// Dynamic Type, иначе вылезут за край (с крупным шрифтом аватар не больше 56).

import { LETTER_TONE } from "@rasrochka/core";
import type { ClientLetter } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { fontFamily, radius, size, space, type Tone, toneColors } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText, textStyle } from "./AppText";
import { StopSign } from "./StopSign";

/** «Мурад Албаков» → «МА»; одно слово — одна буква. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toLocaleUpperCase("ru") ?? "")
    .join("");
}

export interface InitialsProps {
  name: string;
  /** Круг в строке списка (44) вместо крупного (56, шапка). */
  small?: boolean;
  /** Тон подложки и букв; без него — тон буквы `letter` или нейтральный. */
  tone?: Tone;
  /** Буква клиента — знаком в углу; тон круга берётся от неё. */
  letter?: ClientLetter;
  /** «Не оформлять» — квадрат вместо буквы. */
  stop?: boolean;
  /** Кольцо оплаты вокруг аватара: доля 0–1 и тон (зелёный, красный). */
  ring?: { fraction: number; tone: Tone };
  style?: StyleProp<ViewStyle>;
}

export function Initials({ name, small = false, tone, letter, stop, ring, style }: InitialsProps) {
  const { colors } = useTheme();
  const resolved: Tone | undefined = tone ?? (letter ? LETTER_TONE[letter] : undefined);
  const look = resolved ? toneColors[resolved] : null;
  const box = small ? size.avatar : size.initials;
  const variant = small ? "smallStrong" : "heading";
  const background = look ? colors[look.soft] : colors.surface2;
  const circle = (
    <View
      aria-hidden
      style={[
        {
          width: box,
          height: box,
          // «Строгий»: скруглённый квадрат.
          borderRadius: radius.avatar,
          backgroundColor: background,
          alignItems: "center",
          justifyContent: "center",
        },
        ring ? null : style,
      ]}
    >
      <AppText
        variant={variant}
        allowFontScaling={false}
        style={[
          textStyle(variant),
          { fontFamily: fontFamily["700"] },
          { color: look ? colors[look.ink] : colors.mute },
        ]}
      >
        {initialsOf(name)}
      </AppText>
      {letter || stop ? <LetterBadge letter={letter} stop={stop} /> : null}
    </View>
  );
  if (!ring) return circle;
  // «Строгий» (CHARTS.md: доля — полосой, не кольцом): под аватаром полоса оплаты.
  const share = Math.max(0, Math.min(1, ring.fraction));
  return (
    <View aria-hidden style={[{ alignItems: "center", gap: space.xxs, width: box }, style]}>
      {circle}
      <View
        testID="initials-bar"
        style={{
          alignSelf: "stretch",
          height: size.progress,
          borderRadius: radius.full,
          backgroundColor: colors.surface2,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${share * 100}%`,
            height: "100%",
            borderRadius: radius.full,
            backgroundColor: colors[toneColors[ring.tone].mark],
          }}
        />
      </View>
    </View>
  );
}

/** Буква-знак в углу аватара: круг surface, край цветом тона, буква тоном. */
function LetterBadge({ letter, stop }: { letter: ClientLetter | undefined; stop?: boolean }) {
  const { colors } = useTheme();
  const tone = toneColors[stop ? "stop" : letter ? LETTER_TONE[letter] : "neutral"];
  return (
    <View
      testID="letter-badge"
      style={{
        position: "absolute",
        // Как в макете: знак выступает за круг (−6/−5 pt плюс кольцо 2 pt).
        right: -space.sm,
        bottom: -space.xs,
        padding: size.selectedEdge,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
      }}
    >
      <View
        style={{
          minWidth: size.avatarBadge,
          height: size.avatarBadge,
          paddingHorizontal: size.selectedEdge,
          borderRadius: radius.full,
          borderWidth: size.hairline + size.hairline / 2,
          borderColor: colors[tone.mark],
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.surface,
        }}
      >
        {stop ? (
          <StopSign size={size.markStop} />
        ) : letter ? (
          <AppText
            variant="caption"
            allowFontScaling={false}
            style={[
              textStyle("caption"),
              {
                fontFamily: fontFamily["700"],
                color: colors[tone.ink],
                lineHeight: size.iconSmall,
              },
            ]}
          >
            {t.clientMark.letter[letter]}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
