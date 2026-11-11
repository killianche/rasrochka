// «Товары» — витрина площадки (фаза 3, docs/07; 11.11.2026, владелец: «как
// Wildberries»): товары всех работающих магазинов. Поиск, разделы чипами,
// сетка в две колонки (крупный шрифт — в одну): фото, цена, «от X ₽/мес»,
// название и магазин. Лента догружается сама при прокрутке (курсор сервера).
// Заявок, переписки и избранного пока нет — и кнопок для них тоже.

import { QueryView } from "@rasrochka/app-shell";
import { MARKETPLACE, MARKETPLACE_SECTIONS, type MarketplaceSection } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Chip,
  EmptyState,
  icons,
  ProductCard,
  Screen,
  ScreenHeader,
  SearchField,
  useLargeTextLayout,
} from "@rasrochka/ui-native";
import { type InfiniteData, keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import {
  type CatalogFilter,
  type CatalogItem,
  type CatalogPage,
  catalogQuery,
} from "@/api/queries";
import { photoSource } from "@/photo";

const C = t.buyer.catalog;

/** Значение, которое перестало меняться на delay мс: поиск — не на каждую букву. */
function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export default function CatalogScreen() {
  const [text, setText] = useState("");
  const [section, setSection] = useState<MarketplaceSection | null>(null);
  const q = useSettled(text.trim(), MARKETPLACE.searchDelayMs);
  const filter: CatalogFilter = { ...(q ? { q } : {}), ...(section ? { section } : {}) };
  // Пока ищем новое — прежняя лента на месте, а не скелетон на каждую букву.
  const query = useInfiniteQuery({ ...catalogQuery(filter), placeholderData: keepPreviousData });
  const more = () => {
    if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) {
      void query.fetchNextPage();
    }
  };
  const reset = () => {
    setText("");
    setSection(null);
  };
  return (
    <Screen testID="catalog" onEndReached={more}>
      <ScreenHeader title={C.title} />
      <View style={{ gap: space.md, marginTop: space.xs, marginBottom: space.lg }}>
        <SearchField value={text} onChangeText={setText} placeholder={C.search} />
        <Sections value={section} onChange={setSection} />
      </View>
      <QueryView query={query} rows={4}>
        {(data) => (
          <Feed
            data={data}
            filtered={Boolean(q) || section !== null}
            onReset={reset}
            loadingMore={query.isFetchingNextPage}
            moreFailed={query.isFetchNextPageError}
            onMore={() => void query.fetchNextPage()}
          />
        )}
      </QueryView>
    </Screen>
  );
}

/** Разделы чипами в ряд с прокруткой вбок; «Все» — без раздела. */
function Sections({
  value,
  onChange,
}: {
  value: MarketplaceSection | null;
  onChange: (next: MarketplaceSection | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: space.xs }}
    >
      <Chip label={C.all} selected={value === null} onPress={() => onChange(null)} />
      {MARKETPLACE_SECTIONS.map((key) => (
        <Chip
          key={key}
          label={C.sections[key]}
          selected={value === key}
          onPress={() => onChange(value === key ? null : key)}
        />
      ))}
    </ScrollView>
  );
}

function Feed({
  data,
  filtered,
  onReset,
  loadingMore,
  moreFailed,
  onMore,
}: {
  data: InfiniteData<CatalogPage>;
  filtered: boolean;
  onReset: () => void;
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
}) {
  const router = useRouter();
  const large = useLargeTextLayout();
  const items = data.pages.flatMap((p) => p.items);
  if (items.length === 0) {
    return filtered ? (
      <EmptyState
        icon={icons.Search}
        art="inbox"
        title={C.notFoundTitle}
        message={C.notFoundText}
        action={{ title: C.showAll, onPress: onReset }}
      />
    ) : (
      <EmptyState icon={icons.Store} art="bags" title={C.emptyTitle} message={C.emptyText} />
    );
  }
  // Две колонки; крупный шрифт — одна, чтобы цена и название не ломались.
  const columns = large ? 1 : 2;
  const rows: CatalogItem[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={{ gap: space.sm }}>
      <View role="list" aria-label={C.title} style={{ gap: space.sm }}>
        {rows.map((row) => (
          <View key={row.map((i) => i.id).join()} style={{ flexDirection: "row", gap: space.sm }}>
            {row.map((item) => (
              <ProductCard
                key={item.id}
                testID={`product-${item.id}`}
                style={{ flex: 1 }}
                title={item.title}
                priceKop={BigInt(item.priceKop)}
                monthlyKop={item.installment ? BigInt(item.installment.monthlyKop) : null}
                store={item.storeName}
                photo={photoSource(item.photoUrl)}
                onPress={() => router.push(`/product/${item.id}`)}
              />
            ))}
            {/* Последний ряд из одной карточки — та же ширина, что у остальных. */}
            {row.length < columns ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
      {loadingMore ? (
        <AppText variant="small" tone="mute" align="center" role="status">
          {C.loadingMore}
        </AppText>
      ) : moreFailed ? (
        <View style={{ gap: space.xs, alignItems: "center" }}>
          <AppText variant="small" tone="mute" align="center">
            {C.loadMoreFailed}
          </AppText>
          <Button title={C.retry} variant="soft" onPress={onMore} />
        </View>
      ) : null}
    </View>
  );
}
