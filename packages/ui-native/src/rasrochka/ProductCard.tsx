// ProductCard — плитка товара витрины (фаза 3, docs/07; итерация 2 «как Ozon /
// Wildberries», 11.11.2026): фото 3:4 во всю ширину листаются вбок прямо в
// плитке (точки снизу), метка «Под заказ» на фото, цена крупно, «3 100 ₽ ×
// 12 мес» фирменной пилюлей (или «Только оплата сразу»), название в две
// строки и магазин с галочкой «проверен». Нет фото — объёмная картинка вида
// товара по названию. Две в ряд — ширину задаёт сетка экрана.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { goodsArt } from "@rasrochka/illustrations";
import { ILLUSTRATION_SOURCE } from "@rasrochka/illustrations/native";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { useState } from "react";
import { ScrollView, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Icon } from "../components/Icon";
import { BadgeCheck } from "../components/icons";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";

const C = t.buyer.catalog;
/** Картинка без фото — с полями, как предмет на полке (как ProductPhoto). */
const ART_SHARE = "64%";

export interface ProductCardProps {
  title: string;
  priceKop: bigint;
  /** Рассрочка: платёж в месяц и срок; нет — null. */
  monthly?: { kop: bigint; months: number } | null;
  /** Товар без рассрочки — «Только оплата сразу» (витрина магазина, D-055). */
  cashOnly?: boolean;
  /** Под заказ — метка на фото. */
  onOrder?: boolean;
  store: string;
  /** `{ uri }` малых фото по порядку; пусто — картинка вида товара. */
  photos?: readonly ImageSource[];
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Фото в плитке: 3:4, как на маркетплейсах — товар крупнее. */
const CARD_PHOTO_RATIO = 3 / 4;

/** Квадрат фото: снимок или объёмная картинка вида товара. */
export function ProductSquare({
  photo,
  title,
  corner = radius.md,
}: {
  photo?: ImageSource | null;
  title: string;
  corner?: number;
}) {
  const { colors } = useTheme();
  const art = goodsArt(title);
  return (
    <View
      aria-hidden
      style={{
        width: "100%",
        aspectRatio: 1,
        borderRadius: corner,
        borderCurve: "continuous",
        overflow: "hidden",
        backgroundColor: colors.thumb,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {photo ? (
        <Image
          source={photo}
          contentFit="cover"
          accessible={false}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <Image
          source={ILLUSTRATION_SOURCE[art]}
          contentFit="contain"
          accessible={false}
          testID={`art-${art}`}
          style={{ width: ART_SHARE, height: ART_SHARE }}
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

/** «от 7 100 ₽/мес» — пилюля на brand-soft. */
export function MonthlyPill({ monthlyKop }: { monthlyKop: bigint }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        paddingHorizontal: space.xs,
        paddingVertical: space.xxs / 2,
        borderRadius: radius.sm,
        borderCurve: "continuous",
        backgroundColor: colors.brandSoft,
      }}
    >
      <AppText variant="smallStrong" tone="brandSoftInk" numeric>
        {C.fromMonthly(formatRub(monthlyKop))}
      </AppText>
    </View>
  );
}

/** Метка поверх фото («Под заказ»): плашка на sheet, мелко. */
function PhotoBadge({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        position: "absolute",
        top: space.xs,
        left: space.xs,
        paddingHorizontal: space.xs,
        paddingVertical: space.xxs / 2,
        borderRadius: radius.sm,
        borderCurve: "continuous",
        backgroundColor: colors.sheet,
      }}
    >
      <AppText variant="caption" tone="ink">
        {label}
      </AppText>
    </View>
  );
}

/**
 * Фото плитки: одно — просто фото; несколько — листаются вбок, точки снизу
 * поверх фото. Нет фото — картинка вида товара.
 */
function CardPhotos({ photos, title }: { photos: readonly ImageSource[]; title: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const frame: ViewStyle = {
    width: "100%",
    aspectRatio: CARD_PHOTO_RATIO,
    borderRadius: radius.md,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: colors.thumb,
  };
  if (photos.length === 0) {
    const art = goodsArt(title);
    return (
      <View aria-hidden style={[frame, { alignItems: "center", justifyContent: "center" }]}>
        <Image
          source={ILLUSTRATION_SOURCE[art]}
          contentFit="contain"
          accessible={false}
          testID={`art-${art}`}
          style={{ width: ART_SHARE, height: ART_SHARE }}
        />
        <PhotoEdge />
      </View>
    );
  }
  return (
    <View aria-hidden style={frame} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {photos.length === 1 ? (
        <Image
          source={photos[0]}
          contentFit="cover"
          accessible={false}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <>
          <ScrollView
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              if (width > 0) setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
            }}
          >
            {photos.map((photo, i) => (
              <Image
                // biome-ignore lint/suspicious/noArrayIndexKey: фото без своего id, порядок постоянный
                key={i}
                source={photo}
                contentFit="cover"
                accessible={false}
                style={{ width: width || undefined, height: "100%", aspectRatio: CARD_PHOTO_RATIO }}
              />
            ))}
          </ScrollView>
          <View
            style={{
              position: "absolute",
              bottom: space.xs,
              left: 0,
              right: 0,
              flexDirection: "row",
              justifyContent: "center",
              gap: space.xxs,
              pointerEvents: "none",
            }}
          >
            {photos.map((_, i) => (
              <View
                // biome-ignore lint/suspicious/noArrayIndexKey: точка — место фото в списке
                key={i}
                style={{
                  width: size.dotIcon / 2,
                  height: size.dotIcon / 2,
                  borderRadius: radius.full,
                  backgroundColor: i === index ? colors.brand : colors.sheet,
                  opacity: i === index ? 1 : 0.85,
                }}
              />
            ))}
          </View>
        </>
      )}
      <PhotoEdge />
    </View>
  );
}

/** Тонкий край фото — фото не сливается с фоном в обеих темах. */
function PhotoEdge() {
  const { colors } = useTheme();
  return (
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
  );
}

/** «3 100 ₽ × 12 мес» — фирменная пилюля на brand-soft. */
export function PerMonthPill({ kop, months }: { kop: bigint; months: number }) {
  const { colors } = useTheme();
  return (
    <View
      aria-label={C.card.perMonthLabel(rubAccessibilityLabel(kop), months)}
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        paddingHorizontal: space.xs,
        paddingVertical: space.xxs / 2,
        borderRadius: radius.sm,
        borderCurve: "continuous",
        backgroundColor: colors.brandSoft,
      }}
    >
      <AppText variant="smallStrong" tone="brandSoftInk" numeric numberOfLines={1}>
        {C.card.perMonth(formatRub(kop), months)}
      </AppText>
    </View>
  );
}

export function ProductCard({
  title,
  priceKop,
  monthly,
  cashOnly = false,
  onOrder = false,
  store,
  photos = [],
  onPress,
  style,
  testID,
}: ProductCardProps) {
  const label = [
    title,
    rubAccessibilityLabel(priceKop),
    monthly ? C.card.perMonthLabel(rubAccessibilityLabel(monthly.kop), monthly.months) : null,
    cashOnly ? C.card.cashOnly : null,
    onOrder ? C.card.onOrder : null,
    store,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <PressableScale
      role="button"
      aria-label={label}
      accessibilityHint={C.openHint}
      onPress={onPress}
      style={style}
      faceStyle={() => null}
      testID={testID}
    >
      <View style={{ gap: space.xs }}>
        <View>
          <CardPhotos photos={photos} title={title} />
          {onOrder ? <PhotoBadge label={C.card.onOrder} /> : null}
        </View>
        <View style={{ paddingHorizontal: space.xxs, gap: space.xxs }}>
          <AppText variant="heading" numeric numberOfLines={1}>
            {formatRub(priceKop)}
          </AppText>
          {monthly ? (
            <PerMonthPill kop={monthly.kop} months={monthly.months} />
          ) : cashOnly ? (
            <AppText variant="caption" tone="mute">
              {C.card.cashOnly}
            </AppText>
          ) : null}
          <AppText variant="small" numberOfLines={2}>
            {title}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
            <Icon icon={BadgeCheck} tone="brand" size={size.iconSmall} />
            <AppText variant="caption" tone="mute" numberOfLines={1} style={{ flexShrink: 1 }}>
              {store}
            </AppText>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}
