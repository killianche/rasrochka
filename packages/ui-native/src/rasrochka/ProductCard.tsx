// ProductCard — плитка товара витрины (фаза 3, docs/07; 11.11.2026, «как
// Wildberries»): квадратное фото во всю ширину (нет фото — объёмная картинка
// вида товара по названию), цена крупно, «от 7 100 ₽/мес» фирменной
// пилюлей, название в две строки и магазин тихо. Две в ряд — ширину задаёт
// сетка экрана. Нажатие — товар.

import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { goodsArt } from "@rasrochka/illustrations";
import { ILLUSTRATION_SOURCE } from "@rasrochka/illustrations/native";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { Image, type ImageSource } from "expo-image";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { AppText } from "../components/AppText";
import { Card } from "../components/Card";
import { PressableScale } from "../motion/PressableScale";
import { useTheme } from "../theme/ThemeProvider";
import { Money } from "./Money";

const C = t.buyer.catalog;
/** Картинка без фото — с полями, как предмет на полке (как ProductPhoto). */
const ART_SHARE = "64%";

export interface ProductCardProps {
  title: string;
  priceKop: bigint;
  /** «от X ₽/мес» — платёж в месяц; нет рассрочки — null. */
  monthlyKop?: bigint | null;
  store: string;
  /** `{ uri }` малого фото; нет — картинка вида товара. */
  photo?: ImageSource | null;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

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

export function ProductCard({
  title,
  priceKop,
  monthlyKop,
  store,
  photo,
  onPress,
  style,
  testID,
}: ProductCardProps) {
  const label = [
    title,
    rubAccessibilityLabel(priceKop),
    monthlyKop ? C.fromMonthlyLabel(rubAccessibilityLabel(monthlyKop)) : null,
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
      <Card style={{ padding: space.xs, paddingVertical: space.xs, gap: space.xs }}>
        <ProductSquare photo={photo ?? null} title={title} />
        <View style={{ paddingHorizontal: space.xxs, paddingBottom: space.xxs, gap: space.xxs }}>
          <Money kop={priceKop} variant="strong" />
          {monthlyKop ? <MonthlyPill monthlyKop={monthlyKop} /> : null}
          <AppText variant="small" numberOfLines={2}>
            {title}
          </AppText>
          <AppText variant="caption" tone="mute" numberOfLines={1}>
            {store}
          </AppText>
        </View>
      </Card>
    </PressableScale>
  );
}
