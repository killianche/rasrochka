// Initials — инициалы в круге 56 на surface (09 §5). Фото людей в системе нет
// (D-049). Декоративны: имя написано рядом.

import { radius, size } from "@rasrochka/tokens";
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
  style?: StyleProp<ViewStyle>;
}

export function Initials({ name, style }: InitialsProps) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      style={[
        {
          width: size.initials,
          height: size.initials,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {/* Круг фиксированный: буквы не растут с Dynamic Type, иначе вылезут за край. */}
      <AppText variant="heading" allowFontScaling={false} style={textStyle("heading")}>
        {initialsOf(name)}
      </AppText>
    </View>
  );
}
