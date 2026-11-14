// Заявка в магазин с карточки товара (макет cat-x-apply; D-105, D-111):
// товар строкой сверху, удобный срок — из сроков магазина. Форма и «Заявка
// отправлена» — общие с витриной магазина (src/apply-form.tsx). Нижнего меню нет.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { size } from "@rasrochka/tokens";
import { Card, ListRow, ProductPhoto, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { type CatalogProduct, catalogProductQuery, type MyRequest } from "@/api/queries";
import { ApplyForm, Sent } from "@/apply-form";
import { rub } from "@/format";
import { photoSource } from "@/photo";
import { storeTerms } from "@/requests";

const A = t.requests.apply;

export default function ApplyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogProductQuery(id));
  const [sent, setSent] = useState<MyRequest | null>(null);
  if (sent) return <Sent request={sent} />;
  return (
    <Screen testID="apply">
      <ScreenHeader
        variant="detail"
        title={A.title}
        backLabel={A.back}
        onBack={() => router.back()}
      />
      <QueryView query={query}>{(p) => <ProductApply p={p} onSent={setSent} />}</QueryView>
    </Screen>
  );
}

function ProductApply({ p, onSent }: { p: CatalogProduct; onSent: (r: MyRequest) => void }) {
  const terms = storeTerms(p);
  return (
    <ApplyForm
      target={{ productId: p.id }}
      terms={terms}
      // По умолчанию — самый долгий срок: платёж в месяц меньше (как «от X» в карточке).
      defaultTerm={p.installment?.termMonths ?? terms[terms.length - 1] ?? null}
      priceKop={p.priceKop}
      onSent={onSent}
      head={
        <Card variant="list">
          <ListRow
            title={p.title}
            titleVariant="bodyStrong"
            subtitle={`${rub(p.priceKop)} · ${p.store.name}`}
            leading={<ProductPhoto source={photoSource(p.photos[0]?.thumbUrl)} title={p.title} />}
            leadingWidth={size.photo}
          />
        </Card>
      }
    />
  );
}
