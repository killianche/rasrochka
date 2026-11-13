// Архив заявок покупателя (D-108, D-109; макет cat-x-archive): убранные в
// архив сами, старше autoArchiveDays и отменённые. Здесь — «Вернуть» и
// «Удалить» (только из архива; у магазина заявка остаётся). Живые заявки —
// во вкладке «Рассрочки», переключатель «Заявки».

import { QueryView } from "@rasrochka/app-shell";
import { PRODUCT_REQUESTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, EmptyState, icons, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { myRequestsQuery } from "@/api/queries";
import { RequestCard, useRequestActions } from "@/installments/requests";

const L = t.requests.list;

export default function RequestsArchiveScreen() {
  const router = useRouter();
  const query = useQuery(myRequestsQuery());
  const actions = useRequestActions();
  return (
    <Screen testID="requests-archive">
      <ScreenHeader
        variant="detail"
        title={L.archiveTitle}
        backLabel={L.archiveBack}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ items }) => {
          const archived = items.filter((r) => r.archived);
          return (
            <View style={{ gap: space.sm, marginTop: space.sm }}>
              {actions.element}
              {archived.length === 0 ? (
                <View style={{ marginTop: space.xl }}>
                  <EmptyState icon={icons.Archive} title={L.archiveEmpty} />
                </View>
              ) : (
                archived.map((r) => (
                  <RequestCard
                    key={r.id}
                    r={r}
                    onMore={() => actions.open(r)}
                    swipe={actions.swipe(r)}
                  />
                ))
              )}
              <AppText variant="small" tone="mute">
                {L.archiveNote(PRODUCT_REQUESTS.autoArchiveDays)}
              </AppText>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
