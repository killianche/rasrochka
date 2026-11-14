// Лента витрины с фильтрами (итерация 2, «как Ozon / Wildberries»; витрина
// «итог», D-110): кнопка «Каталог» слева от поиска — разделы гармошкой
// (корень → «Все товары раздела» и листья, cat-x-open) вместо ленты; ряд
// управления — чип выбранного раздела, «Фильтры» с числом включённых,
// «Сортировка», быстрые «В наличии» и «Без взноса», чипы магазина и цены
// (нажал — убрал); «Найдено N товаров»; сетка с догрузкой. Общая у вкладки
// «Товары» и витрины магазина (store — магазин закреплён, фильтра магазина и
// каталога нет).

import { QueryView } from "@rasrochka/app-shell";
import { MARKETPLACE } from "@rasrochka/rules";
import { groupNumber, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  CatalogButton,
  CategoryAccordion,
  type CategoryNode,
  type CategoryRoot,
  Chip,
  EmptyState,
  icons,
  type LucideIcon,
  SearchField,
} from "@rasrochka/ui-native";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";
import {
  type CatalogCategory,
  type CatalogFacets,
  type CatalogFilter,
  type CatalogSort,
  catalogCategoriesQuery,
  catalogFacetsQuery,
  catalogQuery,
} from "@/api/queries";
import { rub } from "@/format";
import { FilterSheet, SortSheet } from "./filter-sheet";
import { FeedFooter, GridSkeleton, ProductGrid } from "./grid";
import { useSettled } from "./settled";

const C = t.buyer.catalog;
const F = C.filters;

/** Иконка раздела по имени из базы (categories.icon, Lucide); незнакомое — сетка. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "air-vent": icons.AirVent,
  archive: icons.Archive,
  armchair: icons.Armchair,
  "bed-double": icons.BedDouble,
  car: icons.Car,
  "chef-hat": icons.ChefHat,
  "cooking-pot": icons.CookingPot,
  "disc-3": icons.Disc3,
  fan: icons.Fan,
  "gamepad-2": icons.Gamepad2,
  headphones: icons.Headphones,
  heater: icons.Heater,
  laptop: icons.Laptop,
  "layout-grid": icons.LayoutGrid,
  microwave: icons.Microwave,
  monitor: icons.Monitor,
  "pc-case": icons.PcCase,
  refrigerator: icons.Refrigerator,
  smartphone: icons.Smartphone,
  sofa: icons.Sofa,
  speaker: icons.Speaker,
  tablet: icons.Tablet,
  tv: icons.Tv,
  "washing-machine": icons.WashingMachine,
  watch: icons.Watch,
};

export const categoryIcon = (name: string | null): LucideIcon =>
  (name ? CATEGORY_ICONS[name] : undefined) ?? icons.LayoutGrid;

/**
 * Корни с листьями для гармошки. Пока счётчиков нет — все разделы; потом —
 * только где есть товары (выбранный — всегда, иначе его не снять).
 */
export function categoryRoots(
  tree: readonly CatalogCategory[],
  facets: CatalogFacets | undefined,
  selected: number | undefined,
): CategoryRoot[] {
  const counts = new Map(facets?.categories.map((c) => [c.id, c.count]) ?? []);
  const shown = (c: CatalogCategory) =>
    facets === undefined || (counts.get(c.id) ?? 0) > 0 || c.id === selected;
  const node = (c: CatalogCategory): CategoryNode => {
    const n = counts.get(c.id);
    return {
      key: String(c.id),
      label: c.name,
      icon: categoryIcon(c.icon),
      count: n === undefined ? null : groupNumber(n),
      accessibilityLabel: C.tree.rowLabel(c.name, n ?? 0),
    };
  };
  return tree
    .filter((c) => c.parentId === null && shown(c))
    .map((root) => {
      const n = counts.get(root.id);
      return {
        ...node(root),
        leaves: tree.filter((c) => c.parentId === root.id && shown(c)).map(node),
        allLabel: C.tree.all(groupNumber(n ?? 0)),
      };
    });
}

/** Сколько фильтров включено в шторке (поиск и раздел — на виду, не считаем). */
export function activeFilters(f: CatalogFilter, fixedStore: boolean): number {
  return (
    [
      !fixedStore && f.store !== undefined,
      f.priceFrom !== undefined || f.priceTo !== undefined,
      f.inStock === true,
      f.zeroDown === true,
      f.noGuarantor === true,
      f.city !== undefined,
    ].filter(Boolean).length + Object.keys(f.attrs ?? {}).length
  );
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
  /** Каталог открыт вместо ленты; раскрытый корень гармошки. */
  const [tree, setTree] = useState(false);
  const [root, setRoot] = useState<string | null>(null);
  const q = useSettled(text.trim(), MARKETPLACE.searchDelayMs);
  const fixed: CatalogFilter = store ? { store, cashToo: true } : {};
  const full: CatalogFilter = { ...filter, ...(q ? { q } : {}), ...fixed };
  // Пока ищем новое — прежняя лента на месте, а не заглушка на каждую букву.
  const feed = useInfiniteQuery({ ...catalogQuery(full), placeholderData: keepPreviousData });
  const facets = useQuery({ ...catalogFacetsQuery(full), placeholderData: keepPreviousData });
  // Дерево — только в общей ленте: у витрины магазина каталога нет.
  const categories = useQuery({ ...catalogCategoriesQuery(), enabled: !store });
  const set = (patch: Partial<CatalogFilter>) => {
    const next = { ...filter, ...patch };
    // Характеристики — фильтры раздела (D-114): другой раздел — свои фильтры.
    if ("category" in patch && patch.category !== filter.category) delete next.attrs;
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
  const categoryChip =
    filter.category === undefined
      ? null
      : (categories.data?.find((c) => c.id === filter.category)?.name ?? C.tree.open);
  const pick = (key: string) => {
    set({ category: Number(key) });
    setTree(false);
    setRoot(null);
  };
  const filtered = Boolean(q) || count > 0 || filter.category !== undefined;
  // Лента и её ряд управления — когда каталог закрыт.
  const feedView = (
    <>
      <View style={{ gap: space.md, marginBottom: space.md }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.xs }}
        >
          {categoryChip ? (
            <Chip
              label={categoryChip}
              accessibilityLabel={F.clearChip(categoryChip)}
              icon={icons.X}
              selected
              onPress={() => set({ category: undefined })}
            />
          ) : null}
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
          <Chip
            label={F.noGuarantor}
            toggle
            selected={filter.noGuarantor === true}
            onPress={() => set({ noGuarantor: !filter.noGuarantor })}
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
                art="search"
                title={F.notFoundTitle}
                message={F.notFoundText}
                action={{ title: F.resetAll, onPress: reset }}
              />
            ) : filtered ? (
              <EmptyState
                icon={icons.Search}
                art="search"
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
  );
  return {
    more,
    view: (
      <>
        {header}
        <View style={{ gap: space.md, marginTop: space.xs, marginBottom: space.md }}>
          {store ? (
            withSearch ? (
              <SearchField value={text} onChangeText={setText} placeholder={C.search} />
            ) : null
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <CatalogButton
                label={C.tree.open}
                closeLabel={C.tree.close}
                open={tree}
                onPress={() => {
                  // Открываем там, где выбран раздел: его корень уже раскрыт.
                  const on = categories.data?.find((c) => c.id === filter.category);
                  setRoot(on ? String(on.parentId ?? on.id) : null);
                  setTree((v) => !v);
                }}
              />
              {withSearch ? (
                <SearchField
                  value={text}
                  onChangeText={(next) => {
                    setText(next);
                    setTree(false);
                  }}
                  placeholder={C.search}
                  style={{ flex: 1, minWidth: 0 }}
                />
              ) : null}
            </View>
          )}
        </View>
        {tree ? (
          <QueryView query={categories}>
            {(data) => {
              const roots = categoryRoots(data, facets.data, filter.category);
              if (roots.length === 0) {
                // Под поиск и фильтры товаров нет ни в одном разделе.
                return filtered ? (
                  <EmptyState
                    icon={icons.LayoutGrid}
                    art="search"
                    title={C.tree.emptyTitle}
                    message={C.tree.emptyText}
                    action={{ title: C.tree.resetSearch, onPress: reset }}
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
                <CategoryAccordion
                  testID="catalog-tree"
                  roots={roots}
                  open={root}
                  selected={filter.category === undefined ? null : String(filter.category)}
                  onToggle={(key) => setRoot((open) => (open === key ? null : key))}
                  onPick={pick}
                />
              );
            }}
          </QueryView>
        ) : (
          feedView
        )}
      </>
    ),
  };
}
