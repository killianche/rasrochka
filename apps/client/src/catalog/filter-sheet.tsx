// Шторки витрины (итерация 2): «Фильтры» — цена от/до с подсказкой, какие
// цены есть, магазины с числом товаров, «В наличии», «Без первого взноса»;
// внизу «Сбросить» и «Показать N товаров» (число — счётчики сервера по
// черновику, не на каждую букву). «Сортировка» — выбор порядка ленты.
// Черновик живёт, пока шторка открыта: закрыл без «Показать» — ничего не
// поменялось.

import { parseRubInput, rubInputText } from "@rasrochka/core";
import { MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Chip, ChoiceList, Input, LinkButton, Sheet } from "@rasrochka/ui-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { type CatalogFilter, type CatalogSort, catalogFacetsQuery } from "@/api/queries";
import { rub } from "@/format";
import { useSettled } from "./settled";

const F = t.buyer.catalog.filters;
/** Магазинов видно сразу — дальше «Ещё». */
const STORES_SHOWN = 6;
/** Счётчик «Показать N» — когда человек перестал вводить цену. */
const COUNT_DELAY_MS = 400;

type Draft = Omit<CatalogFilter, "q" | "sort" | "cashToo">;

export function FilterSheet({
  visible,
  onClose,
  base,
  value,
  fixedStore,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  /** Поиск и закреплённый магазин — не меняются здесь, но влияют на числа. */
  base: CatalogFilter;
  value: CatalogFilter;
  fixedStore: boolean;
  onApply: (next: CatalogFilter) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={F.title}>
      <FilterBody base={base} value={value} fixedStore={fixedStore} onApply={onApply} />
    </Sheet>
  );
}

const kopText = (kop: number | undefined) => (kop === undefined ? "" : rubInputText(BigInt(kop)));
const kopOf = (text: string): number | undefined => {
  const kop = parseRubInput(text);
  return kop === null ? undefined : Number(kop);
};

function FilterBody({
  base,
  value,
  fixedStore,
  onApply,
}: {
  base: CatalogFilter;
  value: CatalogFilter;
  fixedStore: boolean;
  onApply: (next: CatalogFilter) => void;
}) {
  const { height } = useWindowDimensions();
  const [from, setFrom] = useState(kopText(value.priceFrom));
  const [to, setTo] = useState(kopText(value.priceTo));
  const [store, setStore] = useState(fixedStore ? undefined : value.store);
  const [inStock, setInStock] = useState(value.inStock === true);
  const [zeroDown, setZeroDown] = useState(value.zeroDown === true);
  const [allStores, setAllStores] = useState(false);
  const priceFrom = kopOf(from);
  const priceTo = kopOf(to);
  // Что-то ввели, но это не сумма (буквы, больше 9 цифр) — не молча без фильтра.
  const badFrom = from.trim() !== "" && priceFrom === undefined;
  const badTo = to.trim() !== "" && priceTo === undefined;
  const badOrder =
    badFrom || badTo || (priceFrom !== undefined && priceTo !== undefined && priceFrom > priceTo);
  const draft: Draft = {
    ...(value.category !== undefined ? { category: value.category } : {}),
    ...(store ? { store } : {}),
    ...(priceFrom !== undefined ? { priceFrom } : {}),
    ...(priceTo !== undefined ? { priceTo } : {}),
    ...(inStock ? { inStock } : {}),
    ...(zeroDown ? { zeroDown } : {}),
  };
  const settled = useSettled(draft, COUNT_DELAY_MS);
  const facets = useQuery({
    ...catalogFacetsQuery({ ...settled, ...base }),
    placeholderData: keepPreviousData,
    enabled: !badOrder,
  });
  const stores = facets.data?.stores ?? [];
  const shownStores = allStores ? stores : stores.slice(0, STORES_SHOWN);
  const price = facets.data?.price ?? null;
  const counting = facets.isFetching || JSON.stringify(settled) !== JSON.stringify(draft);
  const total = facets.data?.total ?? null;
  return (
    <View style={{ gap: space.md, marginTop: space.md }}>
      <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={{ gap: space.xl }}>
        <View style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">{F.price}</AppText>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Input
              label={F.from}
              value={from}
              onChangeText={setFrom}
              numeric
              keyboardType="number-pad"
              placeholder={price ? rubInputText(BigInt(price.minKop)) : ""}
              style={{ flex: 1 }}
              {...(badFrom ? { error: F.priceInvalid } : {})}
            />
            <Input
              label={F.to}
              value={to}
              onChangeText={setTo}
              numeric
              keyboardType="number-pad"
              placeholder={price ? rubInputText(BigInt(price.maxKop)) : ""}
              style={{ flex: 1 }}
              {...(badTo ? { error: F.priceInvalid } : badOrder ? { error: F.priceOrder } : {})}
            />
          </View>
          {price ? (
            <AppText variant="caption" tone="mute">
              {F.priceRange(rub(price.minKop), rub(price.maxKop))}
            </AppText>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <Chip
            label={F.inStock}
            variant="outline"
            toggle
            selected={inStock}
            onPress={() => setInStock((v) => !v)}
          />
          <Chip
            label={F.zeroDownLong}
            variant="outline"
            toggle
            selected={zeroDown}
            accessibilityLabel={`${F.zeroDownLong}. ${F.zeroDownHint}`}
            onPress={() => setZeroDown((v) => !v)}
          />
        </View>

        {!fixedStore && stores.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <ChoiceList
              label={F.stores}
              allowNone
              items={shownStores.map((s) => ({
                value: s.id,
                label: `${s.name} · ${s.count}`,
              }))}
              value={store ?? null}
              onChange={(next) => setStore(next ?? undefined)}
            />
            {stores.length > STORES_SHOWN ? (
              <LinkButton
                title={allStores ? t.buyer.catalog.product.collapse : F.more}
                tone="brand"
                expanded={allStores}
                onPress={() => setAllStores((v) => !v)}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button
          title={F.reset}
          variant="soft"
          style={{ flex: 1 }}
          onPress={() => {
            setFrom("");
            setTo("");
            setStore(undefined);
            setInStock(false);
            setZeroDown(false);
          }}
        />
        <Button
          title={counting || total === null ? F.counting : F.show(total)}
          style={{ flex: 2 }}
          disabled={badOrder}
          onPress={() => onApply(draft)}
        />
      </View>
    </View>
  );
}

export function SortSheet({
  visible,
  onClose,
  value,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  value: CatalogSort;
  onChange: (sort: CatalogSort) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={F.sort}>
      <View style={{ marginTop: space.md }}>
        <ChoiceList
          label={F.sort}
          showLabel={false}
          items={MARKETPLACE.sorts.map((s) => ({ value: s, label: F.sorts[s] }))}
          value={value}
          onChange={(next) => {
            if (next) onChange(next);
          }}
        />
      </View>
    </Sheet>
  );
}
