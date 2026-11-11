// Лента витрины с фильтрами (итерация 2, «как Ozon / Wildberries»): поиск,
// разделы круглыми плитками, ряд управления — «Фильтры» с числом включённых,
// «Сортировка», быстрые «В наличии» и «Без взноса», чипы выбранных магазина и
// цены (нажал — убрал); «Найдено N товаров»; сетка с догрузкой. Общая у вкладки
// «Товары» и витрины магазина (store — магазин закреплён, фильтра магазина нет).

import { QueryView } from "@rasrochka/app-shell";
import { MARKETPLACE, type MarketplaceSection } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Chip,
  EmptyState,
  icons,
  SearchField,
  type SectionTile,
  SectionTiles,
} from "@rasrochka/ui-native";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";
import {
  type CatalogFilter,
  type CatalogSort,
  catalogFacetsQuery,
  catalogQuery,
} from "@/api/queries";
import { rub } from "@/format";
import { FilterSheet, SortSheet } from "./filter-sheet";
import { FeedFooter, GridSkeleton, ProductGrid } from "./grid";
import { useSettled } from "./settled";

const C = t.buyer.catalog;
const F = C.filters;

const SECTION_ICONS: Record<MarketplaceSection, SectionTile<string>["icon"]> = {
  furniture: icons.Sofa,
  phones: icons.Smartphone,
  electronics: icons.Tv,
  appliances: icons.Refrigerator,
};

const ALL = "all";
const TILES: SectionTile<MarketplaceSection | typeof ALL>[] = [
  { key: ALL, label: C.all, icon: icons.LayoutGrid },
  ...MARKETPLACE.sections.map((s) => ({
    key: s.key,
    label: C.sections[s.key],
    icon: SECTION_ICONS[s.key],
  })),
];

/** Сколько фильтров включено в шторке (поиск и раздел — на виду, не считаем). */
export function activeFilters(f: CatalogFilter, fixedStore: boolean): number {
  return [
    !fixedStore && f.store !== undefined,
    f.priceFrom !== undefined || f.priceTo !== undefined,
    f.inStock === true,
    f.zeroDown === true,
  ].filter(Boolean).length;
}

export function useCatalogBrowser({
  store,
  storeName,
  header,
  withSearch = true,
}: {
  /** Витрина магазина: только его товары, и без рассрочки тоже (D-055). */
  store?: string;
  storeName?: string;
  /** Над поиском: заголовок экрана или шапка магазина. */
  header?: ReactNode;
  withSearch?: boolean;
}) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>({});
  const [sheet, setSheet] = useState<"filters" | "sort" | null>(null);
  const q = useSettled(text.trim(), MARKETPLACE.searchDelayMs);
  const fixed: CatalogFilter = store ? { store, cashToo: true } : {};
  const full: CatalogFilter = { ...filter, ...(q ? { q } : {}), ...fixed };
  // Пока ищем новое — прежняя лента на месте, а не заглушка на каждую букву.
  const feed = useInfiniteQuery({ ...catalogQuery(full), placeholderData: keepPreviousData });
  const facets = useQuery({ ...catalogFacetsQuery(full), placeholderData: keepPreviousData });
  const set = (patch: Partial<CatalogFilter>) => {
    const next = { ...filter, ...patch };
    for (const key of Object.keys(next) as (keyof CatalogFilter)[]) {
      if (next[key] === undefined || next[key] === false) delete next[key];
    }
    setFilter(next);
  };
  const reset = () => {
    setText("");
    setFilter({});
  };
  const more = () => {
    if (feed.hasNextPage && !feed.isFetching && !feed.isFetchNextPageError) {
      void feed.fetchNextPage();
    }
  };
  const count = activeFilters(filter, Boolean(store));
  const storeChip =
    !store && filter.store
      ? (facets.data?.stores.find((s) => s.id === filter.store)?.name ?? null)
      : null;
  const priceSet = filter.priceFrom !== undefined || filter.priceTo !== undefined;
  const priceLabel = priceSet
    ? F.priceChip(
        filter.priceFrom === undefined ? null : rub(filter.priceFrom),
        filter.priceTo === undefined ? null : rub(filter.priceTo),
      )
    : null;
  const filtered = Boolean(q) || count > 0 || filter.section !== undefined;
  return {
    more,
    view: (
      <>
        {header}
        <View style={{ gap: space.md, marginTop: space.xs, marginBottom: space.md }}>
          {withSearch ? (
            <SearchField value={text} onChangeText={setText} placeholder={C.search} />
          ) : null}
          <SectionTiles
            tiles={TILES.filter(
              (tile) =>
                tile.key === ALL ||
                tile.key === filter.section ||
                // Пока счётчиков нет — все разделы; потом — только где есть товары.
                !facets.data ||
                facets.data.sections.some((x) => x.section === tile.key && x.count > 0),
            )}
            value={filter.section ?? ALL}
            onChange={(key) =>
              set({ section: key === ALL || key === filter.section ? undefined : key })
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.xs }}
          >
            <Chip
              label={count > 0 ? `${F.title} · ${count}` : F.title}
              accessibilityLabel={F.openLabel(count)}
              icon={icons.SlidersHorizontal}
              selected={count > 0}
              onPress={() => setSheet("filters")}
            />
            <Chip
              label={F.sorts[filter.sort ?? "new"]}
              accessibilityLabel={`${F.sort}: ${F.sorts[filter.sort ?? "new"]}`}
              icon={icons.ArrowDownUp}
              onPress={() => setSheet("sort")}
            />
            <Chip
              label={F.inStock}
              toggle
              selected={filter.inStock === true}
              onPress={() => set({ inStock: !filter.inStock })}
            />
            <Chip
              label={F.zeroDown}
              toggle
              selected={filter.zeroDown === true}
              onPress={() => set({ zeroDown: !filter.zeroDown })}
            />
            {storeChip ? (
              <Chip
                label={F.storeChip(storeChip)}
                accessibilityLabel={F.clearChip(storeChip)}
                icon={icons.X}
                selected
                onPress={() => set({ store: undefined })}
              />
            ) : null}
            {priceLabel ? (
              <Chip
                label={priceLabel}
                accessibilityLabel={F.clearChip(priceLabel)}
                icon={icons.X}
                selected
                onPress={() => set({ priceFrom: undefined, priceTo: undefined })}
              />
            ) : null}
          </ScrollView>
          {facets.data ? (
            <AppText variant="small" tone="mute" role="status" testID="catalog-found">
              {C.found(facets.data.total)}
            </AppText>
          ) : null}
        </View>
        <QueryView query={feed} skeleton={<GridSkeleton />}>
          {(data) => {
            const items = data.pages.flatMap((p) => p.items);
            if (items.length === 0) {
              return count > 0 ? (
                <EmptyState
                  icon={icons.SlidersHorizontal}
                  art="inbox"
                  title={F.notFoundTitle}
                  message={F.notFoundText}
                  action={{ title: F.resetAll, onPress: reset }}
                />
              ) : filtered ? (
                <EmptyState
                  icon={icons.Search}
                  art="inbox"
                  title={C.notFoundTitle}
                  message={C.notFoundText}
                  action={{ title: C.showAll, onPress: reset }}
                />
              ) : (
                <EmptyState
                  icon={icons.Store}
                  art="bags"
                  title={C.emptyTitle}
                  message={C.emptyText}
                />
              );
            }
            return (
              <View style={{ gap: space.lg }}>
                <ProductGrid
                  items={items}
                  label={storeName ?? C.title}
                  zeroDown={filter.zeroDown === true}
                />
                <FeedFooter
                  loadingMore={feed.isFetchingNextPage}
                  moreFailed={feed.isFetchNextPageError}
                  onMore={() => void feed.fetchNextPage()}
                />
              </View>
            );
          }}
        </QueryView>
        <FilterSheet
          visible={sheet === "filters"}
          onClose={() => setSheet(null)}
          base={{ ...(q ? { q } : {}), ...fixed }}
          value={filter}
          fixedStore={Boolean(store)}
          onApply={(next) => {
            setFilter({ ...next, ...(filter.sort ? { sort: filter.sort } : {}) });
            setSheet(null);
          }}
        />
        <SortSheet
          visible={sheet === "sort"}
          onClose={() => setSheet(null)}
          value={filter.sort ?? "new"}
          onChange={(sort: CatalogSort) => {
            set({ sort: sort === "new" ? undefined : sort });
            setSheet(null);
          }}
        />
      </>
    ),
  };
}
