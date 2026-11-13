// «Кто смотрел мою историю» (E2.1, D-116; 05 §3, 08 §1.2): каждый просмотр
// сводки и каждый ответ на запрос — с названием магазина и временем, новые
// сверху. Вход — строка в «Профиле».

import { QueryView } from "@rasrochka/app-shell";
import { formatDateTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { Card, EmptyState, icons, ListRow, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { lookupsQuery } from "@/api/queries";

const B = t.history.buyer;

export default function HistoryLogScreen() {
  const router = useRouter();
  const query = useQuery(lookupsQuery());
  return (
    <Screen testID="history-log">
      <ScreenHeader
        variant="detail"
        title={B.log}
        backLabel={t.buyer.profile.title}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ log }) =>
          log.length === 0 ? (
            <View style={{ marginTop: space.xl }}>
              <EmptyState icon={icons.UserSearch} title={B.logEmpty} />
            </View>
          ) : (
            <Card variant="list" style={{ marginTop: space.sm }}>
              {log.map((e, i) => (
                <ListRow
                  key={`${e.kind}-${e.at}-${i}`}
                  separator={i > 0}
                  title={e.store}
                  titleVariant="bodyStrong"
                  subtitle={`${B.event[e.kind]} · ${formatDateTime(e.at)}`}
                />
              ))}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
