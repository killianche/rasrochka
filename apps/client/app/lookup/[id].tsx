// «Ваш паспорт» (E2.1, D-116, D-119; 08 §1.2): магазин ввёл паспорт человека —
// «Это вы дали?». «Да, я дал» — это и согласие на сводку (что увидит магазин —
// те же подписи, что в сводке, packages/views); «Нет, не давал» — отказ и
// проверка магазина админкой. Текст согласия (черновик, ждёт юриста) — в
// «Подробнее». Вход — плашка на «Главной».

import { QueryView } from "@rasrochka/app-shell";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  Details,
  EmptyState,
  icons,
  LinkButton,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { HISTORY_FACT_LABELS } from "@rasrochka/views";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { answerLookup, keys, lookupsQuery } from "@/api/queries";

const B = t.history.buyer;
const C = t.legal.historyConsent;

export default function LookupScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(lookupsQuery());
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: (allow: boolean) => answerLookup(id, allow),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.lookups });
      router.back();
    },
  });
  return (
    <Screen testID="lookup">
      <ScreenHeader
        variant="detail"
        title={B.title}
        backLabel={t.buyer.home.title}
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {({ pending }) => {
          const request = pending.find((p) => p.id === id);
          if (!request) {
            return (
              <View style={{ marginTop: space.xl }}>
                <EmptyState icon={icons.UserSearch} title={B.gone} />
              </View>
            );
          }
          return (
            <View style={{ gap: space.lg, marginTop: space.sm }}>
              <AppText variant="title">{B.lead(request.store)}</AppText>
              <Card style={{ gap: space.sm }}>
                <AppText variant="label" tone="mute">
                  {B.sees}
                </AppText>
                {HISTORY_FACT_LABELS.map((label) => (
                  <AppText key={label} variant="body">
                    {label}
                  </AppText>
                ))}
              </Card>
              <AppText variant="small" tone="mute">
                {B.notSees}
              </AppText>
              <AppText variant="small" tone="mute">
                {B.term}
              </AppText>
              <Details summary={B.consent}>
                <View style={{ gap: space.sm }}>
                  <AppText variant="bodyStrong">{C.title}</AppText>
                  <AppText variant="small">{C.lead}</AppText>
                  {C.sections.map((s) => (
                    <View key={s.heading} style={{ gap: space.xxs }}>
                      <AppText variant="small" tone="mute">
                        {s.heading}
                      </AppText>
                      {s.paragraphs.map((p) => (
                        <AppText key={p} variant="small">
                          {p}
                        </AppText>
                      ))}
                    </View>
                  ))}
                  <AppText variant="small" tone="mute">
                    {t.legal.versionLine(C.version, C.date, C.draft)}
                  </AppText>
                </View>
              </Details>
              {answer.isError ? (
                <AppText tone="dangerInk" role="alert">
                  {answer.error.message}
                </AppText>
              ) : null}
              <Button
                title={answer.isPending && answer.variables ? B.allowing : B.allow}
                loading={answer.isPending && answer.variables === true}
                disabled={answer.isPending}
                onPress={() => answer.mutate(true)}
              />
              <LinkButton
                title={B.deny}
                onPress={() => {
                  if (!answer.isPending) answer.mutate(false);
                }}
              />
              <AppText variant="small" tone="mute" style={{ textAlign: "center" }}>
                {B.denyHint}
              </AppText>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
