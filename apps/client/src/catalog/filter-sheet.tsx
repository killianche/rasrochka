// Шторки витрины (итерация 2, макет cat-filters — D-114): «Фильтры» — цена
// столбиками и полями от/до, фильтры раздела (бренд — список с галочками,
// остальное — чипы с числами), магазины и города с числом товаров, «Без
// первого взноса», «Без поручителей» (D-125) и «В наличии» переключателями; внизу «Сбросить» и «Показать N
// товаров» (число — счётчики сервера по черновику, не на каждую букву).
// «Платёж в месяц» из макета не делаем — вариант «В» владелец не взял.
// «Сортировка» — выбор порядка ленты.
// Черновик живёт, пока шторка открыта: закрыл без «Показать» — ничего не
// поменялось.

import { parseRubInput, rubInputText } from "@rasrochka/core";
import { MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  CheckList,
  Chip,
  ChoiceList,
  Input,
  LinkButton,
  PriceBars,
  SearchField,
  Sheet,
  ToggleRow,
} from "@rasrochka/ui-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import {
  type CatalogAttrs,
  type CatalogFacets,
  type CatalogFilter,
  type CatalogSort,
  catalogFacetsQuery,
} from "@/api/queries";
import { rub } from "@/format";
import { useSettled } from "./settled";

const F = t.buyer.catalog.filters;
/** Магазинов видно сразу — дальше «Ещё». */
const STORES_SHOWN = 6;
/** Счётчик «Показать N» — когда человек перестал вводить цену. */
const COUNT_DELAY_MS = 400;

type Draft = Omit<CatalogFilter, "q" | "sort" | "cashToo">;
type Facet = CatalogFacets["filters"][number];

const same = (a: string, b: string) => a.toLocaleLowerCase("ru") === b.toLocaleLowerCase("ru");

/** Отметить или снять значение характеристики; пустые ключи убираем. */
export function toggleAttr(attrs: CatalogAttrs, name: string, value: string): CatalogAttrs {
  const now = attrs[name] ?? [];
  const next = now.some((v) => same(v, value))
    ? now.filter((v) => !same(v, value))
    : [...now, value];
  const { [name]: _, ...rest } = attrs;
  return next.length > 0 ? { ...rest, [name]: next } : rest;
}

/**
 * Номер столбика цены — как width_bucket базы (0060), целыми: отрезок i —
 * [min + i·w; min + (i+1)·w), w = (max + 1 − min) / n. В диапазоне — столбики
 * от столбика «от» до столбика «до» включительно.
 */
export function binInRange(
  i: number,
  n: number,
  price: { minKop: number; maxKop: number },
  from: number | undefined,
  to: number | undefined,
): boolean {
  const span = price.maxKop + 1 - price.minKop;
  const idx = (kop: number) =>
    Math.min(n - 1, Math.max(0, Math.floor(((kop - price.minKop) * n) / span)));
  if (to !== undefined && to < price.minKop) return false;
  if (from !== undefined && from > price.maxKop) return false;
  return (from === undefined || i >= idx(from)) && (to === undefined || i <= idx(to));
}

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
  const [noGuarantor, setNoGuarantor] = useState(value.noGuarantor === true);
  const [city, setCity] = useState(value.city);
  const [allStores, setAllStores] = useState(false);
  const [attrs, setAttrs] = useState<CatalogAttrs>(value.attrs ?? {});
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
    ...(noGuarantor ? { noGuarantor } : {}),
    ...(city !== undefined ? { city } : {}),
    ...(Object.keys(attrs).length > 0 ? { attrs } : {}),
  };
  const settled = useSettled(draft, COUNT_DELAY_MS);
  const facets = useQuery({
    ...catalogFacetsQuery({ ...settled, ...base }),
    placeholderData: keepPreviousData,
    enabled: !badOrder,
  });
  const stores = facets.data?.stores ?? [];
  const cities = facets.data?.cities ?? [];
  const shownStores = allStores ? stores : stores.slice(0, STORES_SHOWN);
  const price = facets.data?.price ?? null;
  const counting = facets.isFetching || JSON.stringify(settled) !== JSON.stringify(draft);
  const total = facets.data?.total ?? null;
  const bins = facets.data?.priceBins ?? [];
  return (
    <View style={{ gap: space.md, marginTop: space.md }}>
      <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={{ gap: space.xl }}>
        <View style={{ gap: space.sm }}>
          <AppText variant="bodyStrong">{F.price}</AppText>
          {price && bins.length > 0 ? (
            <PriceBars
              bins={bins}
              inRange={(i) => binInRange(i, bins.length, price, priceFrom, priceTo)}
              accessibilityLabel={F.priceBarsLabel(rub(price.minKop), rub(price.maxKop))}
            />
          ) : null}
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
        </View>

        {(facets.data?.filters ?? []).map((f) => (
          <AttrFilter
            key={f.name}
            facet={f}
            picked={attrs[f.name] ?? []}
            onToggle={(v) => setAttrs((a) => toggleAttr(a, f.name, v))}
          />
        ))}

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

        {cities.length > 0 ? (
          <ChoiceList
            label={F.city}
            allowNone
            items={cities.map((c) => ({ value: String(c.id), label: `${c.name} · ${c.count}` }))}
            value={city === undefined ? null : String(city)}
            onChange={(next) => setCity(next ? Number(next) : undefined)}
          />
        ) : null}

        <View>
          <ToggleRow
            label={F.zeroDownLong}
            value={zeroDown}
            accessibilityLabel={`${F.zeroDownLong}. ${F.zeroDownHint}`}
            onChange={setZeroDown}
          />
          <ToggleRow
            label={F.noGuarantor}
            value={noGuarantor}
            accessibilityLabel={`${F.noGuarantor}. ${F.noGuarantorHint}`}
            onChange={setNoGuarantor}
          />
          <ToggleRow label={F.inStock} value={inStock} onChange={setInStock} />
        </View>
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
            setNoGuarantor(false);
            setCity(undefined);
            setAttrs({});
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

/**
 * Фильтр раздела: список с галочками (бренд — первые MARKETPLACE.filterListShown,
 * «Все N», поиск от filterSearchFrom значений) или чипы «No Frost · 140».
 * Выбранные видны всегда, даже свёрнутые и с нулём.
 */
function AttrFilter({
  facet,
  picked,
  onToggle,
}: {
  facet: Facet;
  picked: readonly string[];
  onToggle: (value: string) => void;
}) {
  const [all, setAll] = useState(false);
  const [find, setFind] = useState("");
  const isPicked = (v: string) => picked.some((p) => same(p, v));
  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <AppText variant="bodyStrong" style={{ flex: 1 }}>
        {facet.name}
      </AppText>
      {facet.kind === "list" && facet.values.length > MARKETPLACE.filterListShown ? (
        <LinkButton
          title={all ? F.collapse : F.allValues(facet.values.length)}
          tone="brand"
          expanded={all}
          onPress={() => setAll((v) => !v)}
        />
      ) : null}
    </View>
  );
  if (facet.kind === "chips") {
    return (
      <View style={{ gap: space.sm }}>
        {header}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          {facet.values.map((v) => (
            <Chip
              key={v.value}
              label={F.valueChip(v.value, v.count)}
              accessibilityLabel={F.valueLabel(v.value, v.count)}
              variant="outline"
              toggle
              selected={isPicked(v.value)}
              onPress={() => onToggle(v.value)}
            />
          ))}
        </View>
      </View>
    );
  }
  const needle = find.trim().toLocaleLowerCase("ru");
  const found = needle
    ? facet.values.filter((v) => v.value.toLocaleLowerCase("ru").includes(needle))
    : facet.values;
  const shown =
    all || needle
      ? found
      : facet.values.filter((v, i) => i < MARKETPLACE.filterListShown || isPicked(v.value));
  return (
    <View style={{ gap: space.sm }}>
      {header}
      {facet.values.length >= MARKETPLACE.filterSearchFrom ? (
        <SearchField value={find} onChangeText={setFind} placeholder={F.findValue(facet.name)} />
      ) : null}
      {shown.length > 0 ? (
        <CheckList
          label={facet.name}
          items={shown.map((v) => ({
            value: v.value,
            label: v.value,
            note: String(v.count),
            accessibilityLabel: F.valueLabel(v.value, v.count),
          }))}
          value={facet.values.filter((v) => isPicked(v.value)).map((v) => v.value)}
          onToggle={onToggle}
        />
      ) : (
        <AppText tone="mute">{F.noValues}</AppText>
      )}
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
