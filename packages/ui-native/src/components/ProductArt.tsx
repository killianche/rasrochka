// ProductArt — рисунок вида товара на плитке surface2 (редизайн
// 10.11.2026, §2.5): 48 в строке, 64 в карточке «Ждёт подтверждения», 88 в шапке
// договора (парит). Вид выбирает goodsArt по названию (@rasrochka/illustrations).
// Декоративна: название написано рядом.

import { goodsArt } from "@rasrochka/illustrations";
import { radius, size, space } from "@rasrochka/tokens";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Illustration } from "./Illustration";

const SIDE = { row: size.photo, card: size.photoLarge, header: size.productArt } as const;
const PAD = { row: space.xxs, card: space.xs, header: space.md } as const;
const CORNER = { row: radius.md, card: radius.lg, header: radius.xl } as const;

export interface ProductArtProps {
  /** Название товара или договора: по нему — вид картинки. */
  title: string | null;
  size?: keyof typeof SIDE;
  float?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ProductArt({ title, size: kind = "row", float = false, style }: ProductArtProps) {
  const { colors } = useTheme();
  const name = goodsArt(title);
  const side = SIDE[kind];
  const image = <Illustration name={name} side={side - PAD[kind] * 2} float={float} />;
  return (
    <View
      aria-hidden
      style={[
        {
          width: side,
          height: side,
          borderRadius: CORNER[kind],
          borderCurve: "continuous",
          backgroundColor: colors.surface2,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        },
        style,
      ]}
    >
      {image}
    </View>
  );
}
