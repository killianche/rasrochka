// Товар витрины (витрина «итог», макет cat-x-product; D-105): фото листаются,
// сверху крупно «от X ₽/мес», цена и «можно без взноса», название; сроки
// магазина чипами и «Точный платёж магазин назовёт…» — конкретного срока и
// «Оформить» нет; магазин одной строкой; характеристики, описание, «Похожие».
// Нижнего меню нет: внизу WhatsApp, «Позвонить» и «Подать заявку» (экран
// /apply/[id]). Рассрочку на золото и т. п. не предлагаем (docs/07 §3) — там
// только звонок и WhatsApp.

import { QueryView } from "@rasrochka/app-shell";
import { clientHref, MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, space, toneColors } from "@rasrochka/tokens";
import {
  AppText,
  AttributeList,
  Button,
  Card,
  Chip,
  ContactButtons,
  FavoriteButton,
  Icon,
  icons,
  LinkButton,
  ListRow,
  PhotoGallery,
  Screen,
  ScreenHeader,
  SectionTitle,
  StoreLogo,
  useTheme,
} from "@rasrochka/ui-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { ImageSource } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type CatalogProduct, catalogProductQuery, catalogQuery } from "@/api/queries";
import { useFavorites } from "@/catalog/favorites";
import { ItemCard } from "@/catalog/grid";
import { ShareButton } from "@/catalog/share-button";
import { rub, rubSpoken } from "@/format";
import { photoSource } from "@/photo";
import { storeTerms, zeroDownAllowed } from "@/requests";

const C = t.buyer.catalog;
const P = C.product;
const Q = t.requests.product;
/** Высота закреплённой панели снизу — столько же отступа у содержимого. */
const BAR = size.button + space.lg * 2;
/** Описание длиннее — точно больше пяти строк на телефоне: сворачиваем. */
const DESCRIPTION_CHARS = 280;
/** Ширина плитки в «Похожих». */
const SIMILAR_WIDTH = size.phoneColumn / 3.4;

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogProductQuery(id));
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Screen testID="product" contentStyle={{ paddingBottom: insets.bottom + BAR + space.xl }}>
        <ScreenHeader variant="detail" backLabel={P.back} onBack={() => router.back()} />
        <QueryView query={query}>{(p) => <Product p={p} />}</QueryView>
      </Screen>
      {query.data ? <BottomBar p={query.data} /> : null}
    </View>
  );
}

function Product({ p }: { p: CatalogProduct }) {
  const router = useRouter();
  const fav = useFavorites();
  const photos = p.photos
    .map((f) => photoSource(f.url))
    .filter((s): s is ImageSource => s !== null);
  const thumbs = p.photos
    .map((f) => photoSource(f.thumbUrl))
    .filter((s): s is ImageSource => s !== null);
  const terms = storeTerms(p);
  return (
    <View style={{ gap: space.xl, marginTop: space.sm }}>
      <View>
        <PhotoGallery photos={photos} thumbs={thumbs} title={p.title} />
        <FavoriteButton
          on={fav.isOn(p.id)}
          onToggle={() => fav.toggle(p.id)}
          title={p.title}
          style={{ position: "absolute", top: space.sm, right: space.sm }}
        />
      </View>

      <View style={{ gap: space.xs }}>
        {p.installment ? (
          <AppText
            variant="stat"
            numeric
            aria-label={`${Q.from} ${rubSpoken(p.installment.monthlyKop)}${Q.perMonth}`}
          >
            <AppText variant="body" tone="mute">{`${Q.from} `}</AppText>
            {rub(p.installment.monthlyKop)}
            <AppText variant="body" tone="mute">
              {Q.perMonth}
            </AppText>
          </AppText>
        ) : null}
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space.xs, flexWrap: "wrap" }}
        >
          <AppText
            variant={p.installment ? "body" : "stat"}
            tone={p.installment ? "mute" : "ink"}
            numeric
            aria-label={rubSpoken(p.priceKop)}
          >
            {rub(p.priceKop)}
          </AppText>
          {p.installmentsAllowed && zeroDownAllowed(p) ? <SoftTag text={Q.zeroDown} /> : null}
          {p.stockStatus === "on_order" ? <SoftTag text={P.onOrder} warn /> : null}
        </View>
        <AppText variant="heading" role="heading">
          {p.title}
        </AppText>
      </View>

      <Card style={{ gap: space.sm }}>
        {p.installmentsAllowed && terms.length > 0 ? (
          <>
            <AppText variant="label" tone="mute">
              {Q.terms}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {terms.map((m) => (
                <Chip key={m} label={P.termChip(m)} accessibilityLabel={P.termChipLabel(m)} />
              ))}
            </View>
            <AppText variant="small" tone="mute">
              {Q.exactLater}
            </AppText>
          </>
        ) : (
          <AppText variant="small" tone="mute">
            {p.installmentsAllowed ? P.askStore : P.noInstallment}
          </AppText>
        )}
      </Card>

      <Card variant="list">
        <ListRow
          title={p.store.name}
          titleVariant="bodyStrong"
          subtitle={p.store.address ?? P.verified}
          leading={<StoreLogo name={p.store.name} source={photoSource(p.store.logoUrl)} />}
          leadingWidth={size.avatar}
          trailing={<Icon icon={icons.ChevronRight} tone="mute" />}
          accessibilityLabel={`${p.store.name}, ${P.allGoods}`}
          onPress={() => router.push(clientHref("store", { id: p.store.id }))}
        />
      </Card>

      {p.shareUrl ? (
        <ShareButton
          url={p.shareUrl}
          message={t.buyer.share.productMessage(p.title, p.shareUrl)}
          name={p.title}
        />
      ) : null}

      {p.attributes.length > 0 ? (
        <AttributeList attributes={p.attributes} preview={MARKETPLACE.attributesPreview} />
      ) : null}

      {p.description ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={P.about} />
          <Description text={p.description} />
        </View>
      ) : null}

      {p.category ? <Similar p={p} /> : null}
    </View>
  );
}

/** Тихая метка рядом с ценой: «можно без взноса», «Под заказ». */
function SoftTag({ text, warn = false }: { text: string; warn?: boolean }) {
  const { colors } = useTheme();
  const tone = toneColors[warn ? "warning" : "good"];
  return (
    <View
      style={{
        paddingHorizontal: space.xs,
        paddingVertical: space.xxs / 2,
        borderRadius: radius.sm,
        backgroundColor: colors[tone.soft],
      }}
    >
      <AppText variant="caption" style={{ color: colors[tone.ink] }}>
        {text}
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

/**
 * Закреплено снизу (нижнего меню нет): WhatsApp и «Позвонить» кругами,
 * «Подать заявку» — главная кнопка. Без рассрочки — только связь с магазином.
 */
function BottomBar({ p }: { p: CatalogProduct }) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const phone = p.store.phone;
  const whatsapp = p.store.whatsapp;
  const apply = p.installmentsAllowed;
  if (!phone && !whatsapp && !apply) return null;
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
        <ContactButtons
          order="whatsapp-first"
          phone={apply ? phone : null}
          whatsapp={whatsapp}
          callLabel={P.callLabel(p.store.name)}
          whatsappLabel={P.whatsappLabel(p.store.name)}
        />
        {apply ? (
          <Button
            title={Q.apply}
            style={{ flex: 1 }}
            onPress={() => router.push(clientHref("apply", { id: p.id }))}
          />
        ) : phone ? (
          <Button
            title={P.call}
            icon={icons.Phone}
            style={{ flex: 1 }}
            accessibilityHint={P.callLabel(p.store.name)}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        ) : null}
      </View>
    </View>
  );
}
