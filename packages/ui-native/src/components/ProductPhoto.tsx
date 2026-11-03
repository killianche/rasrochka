// ProductPhoto — фото товара (09 §5): плитка 48 в строках и 64 в шапке
// договора, радиус 12, cover. Фон thumb и внутренний край 1 px photo-edge,
// чтобы светлый фон снимка не сливался с карточкой. Нет фото — иконка
// `package`. Только товары: у людей — Initials (D-049).

import { radius, size } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Icon } from "./Icon";
import { Package } from "./icons";

export interface ProductPhotoProps {
  /** `require("…jpg")` или `{ uri }` превью 96/192 px с сервера. */
  source?: ImageSource | number | null;
  size?: "row" | "header";
  style?: StyleProp<ViewStyle>;
}

export function ProductPhoto({ source, size: kind = "row", style }: ProductPhotoProps) {
  const { colors } = useTheme();
  const side = kind === "header" ? size.photoLarge : size.photo;
  return (
    <View
      aria-hidden
      style={[
        {
          width: side,
          height: side,
          borderRadius: radius.md,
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
        <Icon icon={Package} tone="mute" />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            pointerEvents: "none",
            borderRadius: radius.md,
            borderCurve: "continuous",
            borderWidth: size.hairline,
            borderColor: colors.photoEdge,
          },
        ]}
      />
    </View>
  );
}
