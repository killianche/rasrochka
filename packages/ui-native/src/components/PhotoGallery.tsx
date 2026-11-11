// PhotoGallery — фото товара (фаза 3, товар витрины; итерация 2 «как Ozon /
// Wildberries»): квадрат во всю ширину, листается вбок, в углу счётчик
// «2 / 5», под фото — миниатюры: нажал — то фото. Одно фото — без счётчика и
// миниатюр; нет фото — объёмная картинка вида товара. Для диктора каждое
// фото — «Фото 2 из 5» (название товара написано заголовком рядом).

import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, View } from "react-native";
import { PressableScale } from "../motion/PressableScale";
import { ProductSquare } from "../rasrochka/ProductCard";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";

const P = t.buyer.catalog.product;

export interface PhotoGalleryProps {
  photos: readonly ImageSource[];
  /** Малые фото для миниатюр (по тому же порядку); нет — берутся photos. */
  thumbs?: readonly ImageSource[];
  /** Название товара: без фото по нему выбирается картинка. */
  title: string;
}

export function PhotoGallery({ photos, thumbs, title }: PhotoGalleryProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  if (photos.length <= 1) {
    return <ProductSquare photo={photos[0] ?? null} title={title} corner={radius.lg} />;
  }
  const show = (i: number) => {
    setIndex(i);
    scroller.current?.scrollTo({ x: i * width, animated: true });
  };
  return (
    <View style={{ gap: space.sm }} testID="photo-gallery">
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={scroller}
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
              aria-label={P.photoOf(i + 1, photos.length)}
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
        <View
          aria-hidden
          style={{
            position: "absolute",
            top: space.sm,
            right: space.sm,
            paddingHorizontal: space.xs,
            paddingVertical: space.xxs / 2,
            borderRadius: radius.full,
            backgroundColor: colors.sheet,
            pointerEvents: "none",
          }}
        >
          <AppText variant="caption" numeric>
            {P.photoCounter(index + 1, photos.length)}
          </AppText>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.xs }}
      >
        {(thumbs ?? photos).map((thumb, i) => (
          <PressableScale
            // biome-ignore lint/suspicious/noArrayIndexKey: миниатюра — место фото в списке
            key={i}
            role="button"
            aria-label={P.showPhoto(i + 1)}
            aria-selected={i === index}
            onPress={() => show(i)}
            faceStyle={() => ({
              width: size.photoLarge,
              height: size.photoLarge,
              borderRadius: radius.sm,
              borderCurve: "continuous",
              overflow: "hidden",
              borderWidth: size.selectedEdge,
              borderColor: i === index ? colors.brand : colors.thumb,
              backgroundColor: colors.thumb,
            })}
          >
            <Image
              source={thumb}
              contentFit="cover"
              accessible={false}
              style={{ width: "100%", height: "100%" }}
            />
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}
