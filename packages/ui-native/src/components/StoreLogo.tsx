// StoreLogo — логотип магазина (E3.1, D-128): квадрат со скруглением, как
// аватар; нет логотипа — инициалы названия (как было). Только магазины: у
// людей фото нет (D-049). Размеры — те же, что у Initials: строка 44, шапка 56;
// mark — значок 16 у имени магазина в плитке ленты.

import { radius, size } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Initials } from "./Initials";

export interface StoreLogoProps {
  name: string;
  /** `{ uri }` логотипа (подписанная ссылка); нет — инициалы. */
  source?: ImageSource | null;
  /** row 44 (строка), header 56 (шапка витрины), mark 16 (у имени в плитке). */
  kind?: "row" | "header" | "mark";
  style?: StyleProp<ViewStyle>;
}

const SIDE = { row: size.avatar, header: size.initials, mark: size.iconSmall } as const;

export function StoreLogo({ name, source, kind = "row", style }: StoreLogoProps) {
  const { colors } = useTheme();
  if (!source) {
    // Значку у имени инициалы не нужны — его заменяет галочка «проверен».
    return kind === "mark" ? null : <Initials name={name} small={kind === "row"} style={style} />;
  }
  const side = SIDE[kind];
  return (
    <View
      aria-hidden
      testID="store-logo"
      style={[
        {
          width: side,
          height: side,
          borderRadius: kind === "mark" ? radius.chip : radius.avatar,
          borderCurve: "continuous",
          overflow: "hidden",
          backgroundColor: colors.thumb,
        },
        style,
      ]}
    >
      <Image source={source} contentFit="cover" style={{ width: "100%", height: "100%" }} />
    </View>
  );
}
