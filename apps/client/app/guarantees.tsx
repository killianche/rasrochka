// «Я поручитель» (E2.4, D-120; 08 §1.2): договоры, где человек поручитель, —
// магазин, за кого, статус. Только эти договоры: других рассрочек покупателя
// здесь нет. Вход — из «Профиля».

import { QueryView } from "@rasrochka/app-shell";
import { clientHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { size, space } from "@rasrochka/tokens";
import {
  Card,
  EmptyState,
  Icon,
  icons,
  ListRow,
  Screen,
  ScreenHeader,
  StatusPill,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { guaranteesQuery } from "@/api/queries";

const G = t.guarantees.buyer;

export default function GuaranteesScreen() {
  const router = useRouter();
  const query = useQuery(guaranteesQuery());
  return (
    <Screen testID="guarantees">
      <ScreenHeader
        variant="detail"
        title={G.listTitle}
        backLabel={t.buyer.profile.title}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ items }) =>
          items.length === 0 ? (
            <View style={{ marginTop: space.xl }}>
              <EmptyState icon={icons.Users} title={G.listEmpty} />
            </View>
          ) : (
            <Card variant="list" style={{ marginTop: space.sm }}>
              {items.map((g, i) => (
                <ListRow
                  key={g.contractId}
                  separator={i > 0}
                  title={g.buyer}
                  titleVariant="bodyStrong"
                  subtitle={
                    g.alert
                      ? G.alert(g.overdueDays)
                      : `${g.store} · ${G.contractStatus[g.contractStatus] ?? ""}`
                  }
                  trailing={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
                      <StatusPill kind="guarantor" status={g.status} />
                      <Icon icon={icons.ChevronRight} tone="mute" size={size.iconMedium} />
                    </View>
                  }
                  onPress={() => router.push(clientHref("guarantee", { id: g.contractId }))}
                />
              ))}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
