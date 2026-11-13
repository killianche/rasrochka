// «Кто смотрел мою историю» (E2.1, D-116, D-119; 05 §3, 08 §1.2): у кого есть
// доступ к сводке — с кнопкой «Закрыть доступ» (магазин сразу перестаёт видеть
// историю — поэтому сначала переспрашиваем); кому закрыли — «Открыть доступ
// снова» (только сам человек, правка D-119 13.11.2026); ниже —
// каждый просмотр и каждый ответ с названием магазина и временем, новые сверху.
// Вход — строка в «Профиле».

import { QueryView } from "@rasrochka/app-shell";
import { formatDate, formatDateTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  icons,
  LinkButton,
  ListRow,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { keys, lookupsQuery, type MyLookups, reopenLookup, revokeLookup } from "@/api/queries";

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
        {({ access, closed = [], log }) => (
          <View style={{ gap: space.lg, marginTop: space.sm }}>
            {access.length > 0 ? <Access access={access} /> : null}
            {closed.length > 0 ? <Closed closed={closed} /> : null}
            {log.length === 0 ? (
              <View style={{ marginTop: space.xl }}>
                <EmptyState icon={icons.UserSearch} title={B.logEmpty} />
              </View>
            ) : (
              <Card variant="list">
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
            )}
          </View>
        )}
      </QueryView>
    </Screen>
  );
}

/** Магазины с доступом: «Закрыть доступ» → переспросить → закрыть. */
function Access({ access }: { access: MyLookups["access"] }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<string | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => revokeLookup(id),
    onSuccess: async () => {
      setAsking(null);
      await queryClient.invalidateQueries({ queryKey: keys.lookups });
    },
  });
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" tone="mute">
        {B.access}
      </AppText>
      <Card variant="list">
        {access.map((a, i) => (
          <View key={a.id} testID={`access-${a.id}`}>
            <ListRow
              separator={i > 0}
              title={a.store}
              titleVariant="bodyStrong"
              subtitle={B.accessSince(formatDate(a.since))}
            />
            {asking === a.id ? (
              <View style={{ gap: space.sm, padding: space.md }}>
                <AppText variant="small">{B.revokeAsk(a.store)}</AppText>
                {revoke.isError ? (
                  <AppText tone="dangerInk" role="alert">
                    {revoke.error.message}
                  </AppText>
                ) : null}
                <Button
                  variant="alert"
                  title={revoke.isPending ? B.revoking : B.revokeYes}
                  loading={revoke.isPending}
                  disabled={revoke.isPending}
                  onPress={() => revoke.mutate(a.id)}
                />
                <LinkButton title={B.revokeNo} onPress={() => setAsking(null)} />
              </View>
            ) : (
              <View style={{ paddingHorizontal: space.md, paddingBottom: space.sm }}>
                <LinkButton
                  tone="brand"
                  title={B.revoke}
                  onPress={() => {
                    revoke.reset();
                    setAsking(a.id);
                  }}
                />
              </View>
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}

/** Закрытые самим человеком: «Открыть доступ снова» → переспросить → открыть. */
function Closed({ closed }: { closed: MyLookups["closed"] }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<string | null>(null);
  const reopen = useMutation({
    mutationFn: (id: string) => reopenLookup(id),
    onSuccess: async () => {
      setAsking(null);
      await queryClient.invalidateQueries({ queryKey: keys.lookups });
    },
  });
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" tone="mute">
        {B.closed}
      </AppText>
      <Card variant="list">
        {closed.map((c, i) => (
          <View key={c.id} testID={`closed-${c.id}`}>
            <ListRow
              separator={i > 0}
              title={c.store}
              titleVariant="bodyStrong"
              subtitle={B.closedSince(formatDate(c.closedAt))}
            />
            {asking === c.id ? (
              <View style={{ gap: space.sm, padding: space.md }}>
                <AppText variant="small">{B.reopenAsk(c.store)}</AppText>
                {reopen.isError ? (
                  <AppText tone="dangerInk" role="alert">
                    {reopen.error.message}
                  </AppText>
                ) : null}
                <Button
                  title={reopen.isPending ? B.reopening : B.reopenYes}
                  loading={reopen.isPending}
                  disabled={reopen.isPending}
                  onPress={() => reopen.mutate(c.id)}
                />
                <LinkButton title={B.revokeNo} onPress={() => setAsking(null)} />
              </View>
            ) : (
              <View style={{ paddingHorizontal: space.md, paddingBottom: space.sm }}>
                <LinkButton
                  tone="brand"
                  title={B.reopen}
                  onPress={() => {
                    reopen.reset();
                    setAsking(c.id);
                  }}
                />
              </View>
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}
