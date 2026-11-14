// Сетка витрины (итерация 2): плитки в две колонки (крупный шрифт — в одну),
// заглушка той же формы при загрузке и подвал ленты («Загружаем ещё» /
// «Не получилось» с повтором). Общая у «Товаров», витрины магазина и «Похожих».

import { clientHref, MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, space } from "@rasrochka/tokens";
import { AppText, Button, ProductCard, Skeleton, useLargeTextLayout } from "@rasrochka/ui-native";
import type { ImageSource } from "expo-image";
import { useRouter } from "expo-router";
import { View } from "react-native";
import type { CatalogItem } from "@/api/queries";
import { photoSource } from "@/photo";
import { useFavorites } from "./favorites";

const C = t.buyer.catalog;

/** Плитка товара по строке ленты. */
export function ItemCard({
  item,
  style,
  zeroDown = false,
}: {
  item: CatalogItem;
  style?: object;
  /** Лента под «Без взноса» — товар откроется с вариантами без взноса. */
  zeroDown?: boolean;
}) {
  const router = useRouter();
  const fav = useFavorites();
  const photos = item.photoUrls
    .slice(0, MARKETPLACE.cardPhotos)
    .map((url) => photoSource(url))
    .filter((s): s is ImageSource => s !== null);
  return (
    <ProductCard
      testID={`product-${item.id}`}
      style={style}
      title={item.title}
      priceKop={BigInt(item.priceKop)}
      monthly={
        item.installment
          ? { kop: BigInt(item.installment.monthlyKop), months: item.installment.termMonths }
          : null
      }
      cashOnly={!item.installmentsAllowed}
      onOrder={item.stockStatus === "on_order"}
      store={item.storeName}
      storeLogo={photoSource(item.storeLogoUrl)}
      photos={photos}
      favorite={{ on: fav.isOn(item.id), onToggle: () => fav.toggle(item.id) }}
      onPress={() =>
        router.push(
          clientHref("product", { id: item.id }, { zeroDown: zeroDown ? "1" : undefined }),
        )
      }
    />
  );
}

function useColumns() {
  // Две колонки; крупный шрифт — одна, чтобы цена и название не ломались.
  return useLargeTextLayout() ? 1 : 2;
}

export function ProductGrid({
  items,
  label,
  zeroDown = false,
}: {
  items: readonly CatalogItem[];
  label: string;
  zeroDown?: boolean;
}) {
  const columns = useColumns();
  const rows: CatalogItem[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View role="list" aria-label={label} style={{ gap: space.lg }}>
      {rows.map((row) => (
        <View key={row.map((i) => i.id).join()} style={{ flexDirection: "row", gap: space.sm }}>
          {row.map((item) => (
            <ItemCard key={item.id} item={item} style={{ flex: 1 }} zeroDown={zeroDown} />
          ))}
          {/* Последний ряд из одной карточки — та же ширина, что у остальных. */}
          {row.length < columns ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** Заглушка сетки: фото 3:4, цена, пилюля, две строки названия. */
export function GridSkeleton({ count = 4 }: { count?: number }) {
  const columns = useColumns();
  const tiles = Array.from({ length: count }, (_, i) => i);
  const rows: number[][] = [];
  for (let i = 0; i < tiles.length; i += columns) rows.push(tiles.slice(i, i + columns));
  return (
    <View style={{ gap: space.lg }} testID="grid-skeleton">
      {rows.map((row) => (
        <View key={row.join()} style={{ flexDirection: "row", gap: space.sm }}>
          {row.map((n) => (
            <View key={n} style={{ flex: 1, gap: space.xs }}>
              <View style={{ aspectRatio: 3 / 4 }}>
                <Skeleton width="100%" height="100%" rounded={radius.md} />
              </View>
              <Skeleton width="60%" height={space.lg} />
              <Skeleton width="80%" height={space.md} />
              <Skeleton width="90%" height={space.md} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function FeedFooter({
  loadingMore,
  moreFailed,
  onMore,
}: {
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
}) {
  if (loadingMore) {
    return (
      <AppText variant="small" tone="mute" align="center" role="status">
        {C.loadingMore}
      </AppText>
    );
  }
  if (moreFailed) {
    return (
      <View style={{ gap: space.xs, alignItems: "center" }}>
        <AppText variant="small" tone="mute" align="center">
          {C.loadMoreFailed}
        </AppText>
        <Button title={C.retry} variant="soft" onPress={onMore} />
      </View>
    );
  }
  return null;
}
