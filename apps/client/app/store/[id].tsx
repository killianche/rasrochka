// Витрина магазина (итерация 2, docs/07 §2): шапка — имя, «Проверен
// площадкой», с какого года на площадке, описание, адрес с картой, часы,
// «Позвонить» и WhatsApp, «Подать заявку» без товара (D-124); ниже — все его товары с теми же разделами,
// фильтрами и сортировкой, и товары без рассрочки — с пометкой «Только оплата
// сразу» (D-055).

import { QueryView } from "@rasrochka/app-shell";
import { clientHref, mapUrl, whatsappUrl } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Icon,
  IconTile,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  SectionTitle,
  StoreLogo,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { type CatalogStore, catalogStoreQuery } from "@/api/queries";
import { useCatalogBrowser } from "@/catalog/browser";
import { ShareButton } from "@/catalog/share-button";
import { photoSource } from "@/photo";

const C = t.buyer.catalog;
const S = C.store;
const P = C.product;

export default function StoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogStoreQuery(id));
  const browser = useCatalogBrowser({
    store: id,
    storeName: query.data?.name ?? S.goods,
    withSearch: true,
    header: (
      <>
        <ScreenHeader variant="detail" backLabel={S.back} onBack={() => router.back()} />
        <QueryView query={query} rows={2}>
          {(store) => <StoreHead store={store} />}
        </QueryView>
        <View style={{ marginTop: space.xl }}>
          <SectionTitle title={S.goods} />
        </View>
      </>
    ),
  });
  return (
    <Screen testID="store" onEndReached={browser.more}>
      {browser.view}
    </Screen>
  );
}

function StoreHead({ store }: { store: CatalogStore }) {
  const router = useRouter();
  return (
    <View style={{ gap: space.md, marginTop: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <StoreLogo name={store.name} source={photoSource(store.logoUrl)} kind="header" />
        <View style={{ flex: 1, gap: space.xxs }}>
          <AppText variant="title" role="heading">
            {store.name}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xxs }}>
            <Icon icon={icons.BadgeCheck} tone="brand" size={size.iconSmall} />
            <AppText variant="small" tone="mute">
              {`${S.verified} · ${S.since(store.since.slice(0, 4))}`}
            </AppText>
          </View>
        </View>
      </View>
      {store.description ? <AppText tone="mute">{store.description}</AppText> : null}
      {store.address || store.hours ? (
        <Card variant="list">
          {store.address ? (
            <ListRow
              title={store.address}
              subtitle={P.openMap}
              accessibilityLabel={P.openMapLabel(store.address)}
              leading={<IconTile icon={icons.MapPin} />}
              leadingWidth={size.avatar}
              onPress={() => void Linking.openURL(mapUrl(store.address ?? ""))}
            />
          ) : null}
          {store.hours ? (
            <ListRow
              title={P.hours}
              subtitle={store.hours}
              leading={<IconTile icon={icons.Clock} />}
              leadingWidth={size.avatar}
              separator={Boolean(store.address)}
            />
          ) : null}
        </Card>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.sm }}>
        {store.phone ? (
          <Button
            title={P.call}
            icon={icons.Phone}
            style={{ flex: 1 }}
            accessibilityHint={P.callLabel(store.name)}
            onPress={() => void Linking.openURL(`tel:${store.phone}`)}
          />
        ) : null}
        {store.whatsapp ? (
          <Button
            title={P.whatsapp}
            variant="soft"
            icon={icons.MessageCircle}
            style={{ flex: 1 }}
            accessibilityHint={P.whatsappLabel(store.name)}
            onPress={() => void Linking.openURL(whatsappUrl(store.whatsapp ?? ""))}
          />
        ) : null}
      </View>
      <Button
        title={t.requests.product.apply}
        variant="outline"
        icon={icons.Send}
        accessibilityHint={t.requests.apply.storeLead}
        onPress={() => router.push(clientHref("apply-store", { id: store.id }))}
      />
      {store.shareUrl ? (
        <ShareButton
          url={store.shareUrl}
          message={t.buyer.share.storeMessage(store.name, store.shareUrl)}
          name={store.name}
        />
      ) : null}
    </View>
  );
}
