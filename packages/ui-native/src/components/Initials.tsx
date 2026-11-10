// Initials — инициалы в круге 56 на surface (09 §5). Фото людей в системе нет
// (D-049). Декоративны: имя написано рядом. В строке списка — круг 48 в тоне
// метки клиента (`tone`): строка читается с первого взгляда, а смысл всё равно
// несёт слово метки рядом.

import { radius, size, type Tone, toneColors } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText, textStyle } from "./AppText";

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
  /** Круг в строке списка (48) вместо крупного (56). */
  small?: boolean;
  /** Тон подложки и букв; без него — surface и обычный текст. */
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
}

export function Initials({ name, small = false, tone, style }: InitialsProps) {
  const { colors } = useTheme();
  const look = tone ? toneColors[tone] : null;
  const box = small ? size.initialsRow : size.initials;
  const variant = small ? "bodyStrong" : "heading";
  // Нейтральная подложка — surface, а строки часто стоят на карточке surface:
  // там круг пропал бы, поэтому — canvas.
  const background = !look
    ? colors.surface
    : tone === "neutral"
      ? colors.canvas
      : colors[look.soft];
  return (
    <View
      aria-hidden
      style={[
        {
          width: box,
          height: box,
          borderRadius: radius.full,
          backgroundColor: background,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {/* Круг фиксированный: буквы не растут с Dynamic Type, иначе вылезут за край. */}
      <AppText
        variant={variant}
        allowFontScaling={false}
        style={[textStyle(variant), look ? { color: colors[look.ink] } : null]}
      >
        {initialsOf(name)}
      </AppText>
    </View>
  );
}
