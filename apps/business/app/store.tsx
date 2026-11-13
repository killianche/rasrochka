// «Выберите магазин» (E0.7): сотрудник нескольких магазинов выбирает, где он
// сейчас. Смена магазина стирает кэш телефона — данные одного магазина не
// видны в другом (ключи кэша и очереди тоже свои у каждого магазина).

import { QueryView } from "@rasrochka/app-shell";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, EmptyState, icons, ListRow, Screen } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { View } from "react-native";
import { clearCache } from "@/device";
import { chooseStore, meQuery } from "@/queries";
import { useSignedIn } from "@/session";

const S = t.business.store;

export default function StorePicker() {
  const signedIn = useSignedIn();
  const client = useQueryClient();
  const router = useRouter();
  const me = useQuery({ ...meQuery(), enabled: signedIn });
  const pick = useMutation({
    mutationFn: async (orgId: string) => {
      await clearCache();
      await chooseStore(client, orgId);
    },
    onSuccess: () => {
      client.removeQueries({
        predicate: (q) => q.queryKey[0] === "business" && q.queryKey[1] !== "me",
      });
      router.replace(businessHref("today"));
    },
  });
  if (!signedIn) return <Redirect href={businessHref("login")} />;
  return (
    <Screen testID="store-picker">
      <View style={{ gap: space.lg, marginTop: space.xxl }}>
        <AppText variant="title" role="heading">
          {S.title}
        </AppText>
        <QueryView query={me}>
          {(data) =>
            data.orgs.length === 0 ? (
              <EmptyState icon={icons.Store} art="box" title={S.none} message={S.noneText} />
            ) : (
              <View style={{ gap: space.md }}>
                <AppText tone="mute">{S.lead}</AppText>
                {data.orgs.map((o) => (
                  <ListRow
                    key={o.id}
                    title={o.name}
                    subtitle={o.status === "blocked" ? S.blocked : t.domain.role[o.role]}
                    onPress={() => {
                      if (o.status !== "blocked" && !pick.isPending) pick.mutate(o.id);
                    }}
                  />
                ))}
                {pick.error ? (
                  <AppText tone="dangerInk" role="alert">
                    {pick.error.message}
                  </AppText>
                ) : null}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}
