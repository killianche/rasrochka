// Заявка в магазин с витрины (D-124): без товара — магазин подберёт товар и
// условия и свяжется сам. Срока нет («обсудим»), взнос — пожелание,
// комментарий «Что ищете». Форма и «Заявка отправлена» — src/apply-form.tsx.

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { size } from "@rasrochka/tokens";
import { Card, IconTile, icons, ListRow, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { catalogStoreQuery, type MyRequest } from "@/api/queries";
import { ApplyForm, Sent } from "@/apply-form";

const A = t.requests.apply;

export default function ApplyStoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useQuery(catalogStoreQuery(id));
  const [sent, setSent] = useState<MyRequest | null>(null);
  if (sent) return <Sent request={sent} />;
  return (
    <Screen testID="apply-store">
      <ScreenHeader
        variant="detail"
        title={A.storeTitle}
        backLabel={A.back}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {(store) => (
          <ApplyForm
            target={{ storeId: store.id }}
            terms={[]}
            defaultTerm={null}
            priceKop={null}
            commentLabel={A.storeComment}
            commentPlaceholder={A.storeCommentPlaceholder}
            onSent={setSent}
            head={
              <Card variant="list">
                <ListRow
                  title={store.name}
                  titleVariant="bodyStrong"
                  subtitle={A.storeLead}
                  leading={<IconTile icon={icons.Store} />}
                  leadingWidth={size.avatar}
                />
              </Card>
            }
          />
        )}
      </QueryView>
    </Screen>
  );
}
