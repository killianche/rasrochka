// Товар витрины (фаза 3, docs/07; 11.11.2026): фото листаются вбок, название и
// цена, «от X ₽/мес» с честным сроком и взносом (считает сервер ядром по
// условиям магазина), наличие, описание, магазин — адрес, часы и
// «Позвонить». Рассрочку на золото и т. п. не предлагаем (docs/07 §3).
// Заявки, переписки и избранного пока нет — и кнопок для них тоже.

import { QueryView } from "@rasrochka/app-shell";
import { whatsappUrl } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  IconTile,
  icons,
  ListRow,
  PhotoGallery,
  Screen,
  ScreenHeader,
  SectionTitle,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import type { ImageSource } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { type CatalogProduct, catalogProductQuery } from "@/api/queries";
import { rub, rubSpoken } from "@/format";
import { photoSource } from "@/photo";

const C = t.buyer.catalog;
const P = C.product;

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogProductQuery(id));
  return (
    <Screen testID="product">
      <ScreenHeader variant="detail" backLabel={P.back} onBack={() => router.back()} />
      <QueryView query={query}>{(p) => <Product p={p} />}</QueryView>
    </Screen>
  );
}

function Product({ p }: { p: CatalogProduct }) {
  const photos = p.photos
    .map((f) => photoSource(f.url))
    .filter((s): s is ImageSource => s !== null);
  const call = p.store.phone ? () => void Linking.openURL(`tel:${p.store.phone}`) : null;
  const whatsapp = p.store.whatsapp;
  return (
    <View style={{ gap: space.lg, marginTop: space.sm }}>
      <PhotoGallery photos={photos} title={p.title} />

      <View style={{ gap: space.xs }}>
        <AppText variant="heading" role="heading">
          {p.title}
        </AppText>
        <AppText variant="title" numeric aria-label={rubSpoken(p.priceKop)}>
          {rub(p.priceKop)}
        </AppText>
        <AppText variant="small" tone="mute">
          {p.stockStatus === "in_stock" ? P.inStock : P.onOrder}
        </AppText>
      </View>

      <Card style={{ gap: space.xxs }}>
        {p.installment ? (
          <>
            <AppText
              variant="heading"
              tone="brandSoftInk"
              numeric
              aria-label={C.fromMonthlyLabel(rubSpoken(p.installment.monthlyKop))}
            >
              {C.fromMonthly(rub(p.installment.monthlyKop))}
            </AppText>
            <AppText variant="small" tone="mute">
              {P.terms(t.buyer.contract.term(p.installment.termMonths), rub(p.installment.downKop))}
            </AppText>
          </>
        ) : (
          <AppText variant="small" tone="mute">
            {p.installmentsAllowed ? P.askStore : P.noInstallment}
          </AppText>
        )}
      </Card>

      {p.description ? (
        <View style={{ gap: space.md }}>
          <SectionTitle title={P.about} />
          <Card>
            <AppText>{p.description}</AppText>
          </Card>
        </View>
      ) : null}

      <View style={{ gap: space.md }}>
        <SectionTitle title={P.store} />
        <Card variant="list">
          <ListRow
            title={p.store.name}
            titleVariant="bodyStrong"
            {...(p.store.address ? { subtitle: p.store.address } : {})}
            leading={<IconTile icon={icons.Store} />}
            leadingWidth={size.avatar}
          />
          {p.store.hours ? (
            <ListRow
              title={P.hours}
              subtitle={p.store.hours}
              leading={<IconTile icon={icons.Clock} />}
              leadingWidth={size.avatar}
              separator
            />
          ) : null}
        </Card>
        {call ? (
          <Button
            title={P.call}
            icon={icons.Phone}
            accessibilityHint={P.callLabel(p.store.name)}
            onPress={call}
          />
        ) : null}
        {whatsapp ? (
          <Button
            title={P.whatsapp}
            variant="soft"
            icon={icons.MessageCircle}
            accessibilityHint={P.whatsappLabel(p.store.name)}
            onPress={() => void Linking.openURL(whatsappUrl(whatsapp))}
          />
        ) : null}
      </View>
    </View>
  );
}
