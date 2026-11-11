// ProductPhoto — фото товара (09 §5): плитка 48 в строках и 64 в шапке
// договора, радиус 12, cover. Фон thumb и внутренний край 1 px photo-edge,
// чтобы светлый фон снимка не сливался с карточкой. Нет фото — объёмная
// картинка вида товара по названию (цикл 14, goodsArt; не узнали — коробка).
// Только товары: у людей — Initials (D-049).

import { goodsArt, ILLUSTRATION_SOURCE } from "@rasrochka/illustrations/native";
import { radius, size } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

/** Картинка без фото — с отступом внутри плитки, как предмет на полке. */
const ART_SHARE = 0.8;

export interface ProductPhotoProps {
  /** `require("…jpg")` или `{ uri }` превью 96/192 px с сервера. */
  source?: ImageSource | number | null;
  /** Название товара: без фото по нему выбирается объёмная картинка. */
  title?: string | null;
  /** row 48, header 64, hero 88 — как картинка вида товара в шапке договора. */
  size?: "row" | "header" | "hero";
  style?: StyleProp<ViewStyle>;
}

export function ProductPhoto({ source, title, size: kind = "row", style }: ProductPhotoProps) {
  const { colors } = useTheme();
  const side = kind === "hero" ? size.productArt : kind === "header" ? size.photoLarge : size.photo;
  const corner = kind === "hero" ? radius.xl : radius.md;
  return (
    <View
      aria-hidden
      style={[
        {
          width: side,
          height: side,
          borderRadius: corner,
          borderCurve: "continuous",
          overflow: "hidden",
          backgroundColor: colors.thumb,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {source ? (
        <Image
          source={source}
          contentFit="cover"
          accessible={false}
          style={{ width: side, height: side }}
        />
      ) : (
        <Image
          source={ILLUSTRATION_SOURCE[goodsArt(title)]}
          contentFit="contain"
          accessible={false}
          testID={`art-${goodsArt(title)}`}
          style={{ width: side * ART_SHARE, height: side * ART_SHARE }}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            pointerEvents: "none",
            borderRadius: corner,
            borderCurve: "continuous",
            borderWidth: size.hairline,
            borderColor: colors.photoEdge,
          },
        ]}
      />
    </View>
  );
}
