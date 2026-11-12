// Товар витрины (фаза 3, docs/07; итерация 2 «как Ozon / Wildberries»,
// 11.11.2026): фото листаются, счётчик и миниатюры; название, магазин
// ссылкой, наличие, цена; калькулятор рассрочки по срокам (считает сервер
// ядром по условиям магазина); характеристики; описание с «Читать полностью»;
// магазин — проверен, адрес с картой, часы, «Все товары магазина»; «Похожие»
// лентой вбок. Снизу закреплены цена и «Позвонить» / WhatsApp. Рассрочку на
// золото и т. п. не предлагаем (docs/07 §3). Заявки, переписки и избранного
// пока нет — и кнопок для них тоже.

import { QueryView } from "@rasrochka/app-shell";
import { MARKETPLACE, mapUrl, whatsappUrl } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import {
  AppText,
  AttributeList,
  Button,
  Card,
  Icon,
  IconButton,
  IconTile,
  InstallmentCalculator,
  icons,
  LinkButton,
  ListRow,
  PerMonthPill,
  PhotoGallery,
  Screen,
  ScreenHeader,
  SectionTitle,
  useTheme,
} from "@rasrochka/ui-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { ImageSource } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type CatalogProduct, catalogProductQuery, catalogQuery } from "@/api/queries";
import { ItemCard } from "@/catalog/grid";
import { rub, rubSpoken } from "@/format";
import { photoSource } from "@/photo";

const C = t.buyer.catalog;
const P = C.product;
/** Высота закреплённой панели снизу — столько же отступа у содержимого. */
const BAR = size.button + space.lg * 2;
/** Описание длиннее — точно больше пяти строк на телефоне: сворачиваем. */
const DESCRIPTION_CHARS = 280;
/** Ширина плитки в «Похожих». */
const SIMILAR_WIDTH = size.phoneColumn / 3.4;

export default function ProductScreen() {
  const { id, zeroDown } = useLocalSearchParams<{ id: string; zeroDown?: string }>();
  const router = useRouter();
  const query = useQuery(catalogProductQuery(id));
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Screen testID="product" contentStyle={{ paddingBottom: insets.bottom + BAR + space.xl }}>
        <ScreenHeader variant="detail" backLabel={P.back} onBack={() => router.back()} />
        <QueryView query={query}>{(p) => <Product p={p} zeroDown={zeroDown === "1"} />}</QueryView>
      </Screen>
      {query.data ? <BottomBar p={query.data} /> : null}
    </View>
  );
}

function Product({ p, zeroDown }: { p: CatalogProduct; zeroDown: boolean }) {
  const router = useRouter();
  const photos = p.photos
    .map((f) => photoSource(f.url))
    .filter((s): s is ImageSource => s !== null);
  const thumbs = p.photos
    .map((f) => photoSource(f.thumbUrl))
    .filter((s): s is ImageSource => s !== null);
  const openStore = () => router.push(`/store/${p.store.id}`);
  const toPlan = (x: CatalogProduct["plans"][number]) => ({
    termMonths: x.termMonths,
    monthlyKop: BigInt(x.monthlyKop),
    lastKop: BigInt(x.lastKop),
    downKop: BigInt(x.downKop),
    totalKop: BigInt(x.totalKop),
  });
  const plans = p.plans.map(toPlan);
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      <PhotoGallery photos={photos} thumbs={thumbs} title={p.title} />

      <View style={{ gap: space.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
          <StockTag onOrder={p.stockStatus === "on_order"} />
        </View>
        <AppText variant="heading" role="heading">
          {p.title}
        </AppText>
        <Pressable
          role="link"
          aria-label={`${p.store.name}. ${P.verified}`}
          onPress={openStore}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.xxs,
            alignSelf: "flex-start",
          }}
        >
          <Icon icon={icons.BadgeCheck} tone="brand" size={size.iconSmall} />
          <AppText variant="small" tone="brandSoftInk">
            {p.store.name}
          </AppText>
          <Icon icon={icons.ChevronRight} tone="mute" size={size.iconSmall} />
        </Pressable>
        <View style={{ gap: space.xs, marginTop: space.xs }}>
          <AppText variant="stat" numeric aria-label={rubSpoken(p.priceKop)}>
            {rub(p.priceKop)}
          </AppText>
          {p.installment ? (
            <PerMonthPill
              kop={BigInt(p.installment.monthlyKop)}
              months={p.installment.termMonths}
            />
          ) : null}
        </View>
      </View>

      <View style={{ gap: space.md }}>
        <SectionTitle title={P.calculator} />
        {plans.length > 0 ? (
          <InstallmentCalculator
            plans={plans}
            zeroDownPlans={p.zeroDownPlans.map(toPlan)}
            initialZeroDown={zeroDown}
            initialTerm={p.installment?.termMonths}
          />
        ) : (
          <Card>
            <AppText variant="small" tone="mute">
              {p.installmentsAllowed ? P.askStore : P.noInstallment}
            </AppText>
          </Card>
        )}
      </View>

      {p.attributes.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={P.specs} />
          <AttributeList attributes={p.attributes} preview={MARKETPLACE.attributesPreview} />
        </View>
      ) : null}

      {p.description ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={P.about} />
          <Description text={p.description} />
        </View>
      ) : null}

      <View style={{ gap: space.md }}>
        <SectionTitle title={P.store} />
        <Card variant="list">
          <ListRow
            title={p.store.name}
            titleVariant="bodyStrong"
            subtitle={P.verified}
            leading={<IconTile icon={icons.Store} />}
            leadingWidth={size.avatar}
            trailing={<Icon icon={icons.BadgeCheck} tone="brand" />}
            onPress={openStore}
          />
          {p.store.address ? (
            <ListRow
              title={p.store.address}
              subtitle={P.openMap}
              accessibilityLabel={P.openMapLabel(p.store.address)}
              leading={<IconTile icon={icons.MapPin} />}
              leadingWidth={size.avatar}
              onPress={() => void Linking.openURL(mapUrl(p.store.address ?? ""))}
              separator
            />
          ) : null}
          {p.store.hours ? (
            <ListRow
              title={P.hours}
              subtitle={p.store.hours}
              leading={<IconTile icon={icons.Clock} />}
              leadingWidth={size.avatar}
              separator
            />
          ) : null}
          <ListRow
            title={P.allGoods}
            accessibilityLabel={`${P.allGoods}, ${C.goods(p.store.productsCount)}`}
            leading={<IconTile icon={icons.ShoppingBag} />}
            leadingWidth={size.avatar}
            trailing={
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
                <AppText variant="small" tone="mute" numeric>
                  {String(p.store.productsCount)}
                </AppText>
                <Icon icon={icons.ChevronRight} tone="mute" />
              </View>
            }
            onPress={openStore}
            separator
          />
        </Card>
      </View>

      {p.category ? <Similar p={p} /> : null}
    </View>
  );
}

/** «В наличии» / «Под заказ» — тихая плашка над названием. */
function StockTag({ onOrder }: { onOrder: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.xxs,
        paddingHorizontal: space.xs,
        paddingVertical: space.xxs / 2,
        borderRadius: radius.sm,
        backgroundColor: onOrder ? colors.warningSoft : colors.brandSoft,
      }}
    >
      <Icon
        icon={onOrder ? icons.Clock : icons.Check}
        tone={onOrder ? "warningInk" : "brandSoftInk"}
        size={size.iconSmall}
      />
      <AppText variant="caption" tone={onOrder ? "warningInk" : "brandSoftInk"}>
        {onOrder ? P.onOrder : P.inStock}
      </AppText>
    </View>
  );
}

/**
 * Описание: свёрнуто до MARKETPLACE.descriptionLines строк — «Читать
 * полностью». Длинное — по числу строк в тексте и длине (на вебе нет
 * onTextLayout), на телефоне — ещё и по раскладке.
 */
function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const long =
    laidOut ||
    text.length > DESCRIPTION_CHARS ||
    text.split("\n").length > MARKETPLACE.descriptionLines;
  return (
    <Card style={{ gap: space.sm }}>
      <AppText
        {...(open || !long ? {} : { numberOfLines: MARKETPLACE.descriptionLines })}
        onTextLayout={(e) => {
          if (!open && e.nativeEvent.lines.length > MARKETPLACE.descriptionLines) setLaidOut(true);
        }}
      >
        {text}
      </AppText>
      {long ? (
        <LinkButton
          title={open ? P.collapse : P.readMore}
          tone="brand"
          expanded={open}
          onPress={() => setOpen((v) => !v)}
        />
      ) : null}
    </Card>
  );
}

/** «Похожие» — тот же раздел, лентой вбок; сам товар не показываем. */
function Similar({ p }: { p: CatalogProduct }) {
  const query = useInfiniteQuery(
    catalogQuery(p.category ? { category: p.category.id } : {}, MARKETPLACE.similarCount + 1),
  );
  const items = (query.data?.pages[0]?.items ?? [])
    .filter((i) => i.id !== p.id)
    .slice(0, MARKETPLACE.similarCount);
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space.md }} testID="similar">
      <SectionTitle title={P.similar} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm }}
      >
        {items.map((item) => (
          <ItemCard key={item.id} item={item} style={{ width: SIMILAR_WIDTH }} />
        ))}
      </ScrollView>
    </View>
  );
}

/** Закреплено снизу: цена и «от X ₽/мес» слева, «Позвонить» и WhatsApp справа. */
function BottomBar({ p }: { p: CatalogProduct }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const phone = p.store.phone;
  const whatsapp = p.store.whatsapp;
  if (!phone && !whatsapp) return null;
  return (
    <View
      testID="product-bar"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingTop: space.md,
        paddingBottom: insets.bottom + space.md,
        paddingHorizontal: space.lg,
        backgroundColor: colors.sheet,
        borderTopWidth: size.hairline,
        borderTopColor: colors.hairline,
      }}
    >
      <View
        style={{
          width: "100%",
          maxWidth: size.phoneColumn - space.lg * 2,
          alignSelf: "center",
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" numeric numberOfLines={1}>
            {rub(p.priceKop)}
          </AppText>
          {p.installment ? (
            <AppText variant="caption" tone="brandSoftInk" numeric numberOfLines={1}>
              {C.fromMonthly(rub(p.installment.monthlyKop))}
            </AppText>
          ) : null}
        </View>
        {whatsapp ? (
          <IconButton
            icon={icons.MessageCircle}
            label={P.whatsappLabel(p.store.name)}
            tone="brand"
            onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
          />
        ) : null}
        {phone ? (
          <Button
            title={P.call}
            icon={icons.Phone}
            accessibilityHint={P.callLabel(p.store.name)}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        ) : null}
      </View>
    </View>
  );
}
