// PhotoGallery — фото товара листаются вбок по одному (фаза 3, товар витрины):
// квадрат во всю ширину, радиус lg, под ним точки «где я». Одно фото — без
// точек; нет фото — объёмная картинка вида товара. Для диктора каждое фото —
// «Фото 2 из 5» (название товара написано заголовком рядом).

import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ProductSquare } from "../rasrochka/ProductCard";
import { useTheme } from "../theme/ThemeProvider";

export interface PhotoGalleryProps {
  photos: readonly ImageSource[];
  /** Название товара: без фото по нему выбирается картинка. */
  title: string;
}

export function PhotoGallery({ photos, title }: PhotoGalleryProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  if (photos.length <= 1) {
    return <ProductSquare photo={photos[0] ?? null} title={title} corner={radius.lg} />;
  }
  return (
    <View
      style={{ gap: space.sm }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      testID="photo-gallery"
    >
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          if (width > 0) setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
        }}
        style={{ borderRadius: radius.lg, borderCurve: "continuous", overflow: "hidden" }}
      >
        {photos.map((photo, i) => (
          <View
            // Порядок фото задаёт магазин; ключ — место в списке.
            // biome-ignore lint/suspicious/noArrayIndexKey: фото без своего id, порядок постоянный
            key={i}
            role="img"
            aria-label={t.buyer.catalog.product.photoOf(i + 1, photos.length)}
            style={{
              width: width || undefined,
              aspectRatio: 1,
              backgroundColor: colors.thumb,
            }}
          >
            <Image
              source={photo}
              contentFit="cover"
              accessible={false}
              style={{ width: "100%", height: "100%" }}
            />
          </View>
        ))}
      </ScrollView>
      <View aria-hidden style={{ flexDirection: "row", justifyContent: "center", gap: space.xs }}>
        {photos.map((_, i) => (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: точка — место фото в списке
            key={i}
            style={{
              width: size.dotLegend,
              height: size.dotLegend,
              borderRadius: radius.full,
              backgroundColor: i === index ? colors.brand : colors.outline,
            }}
          />
        ))}
      </View>
    </View>
  );
}
