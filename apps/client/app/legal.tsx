// «Правила и обработка данных» (цикл 9, Л-4): при первом входе и при новой
// версии текста — суть тремя строками, ссылки на полный текст на сайте и
// «Принимаю». Версии — t.legal (packages/texts), запись — функцией базы.

import { QueryView } from "@rasrochka/app-shell";
import { clientHref } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Card, LinkButton, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Linking, View } from "react-native";
import { acceptLegal, legalQuery } from "@/api/queries";
import { siteUrl } from "@/api/session";

const L = t.legal.accept;

export default function LegalScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useQuery(legalQuery());
  const site = siteUrl();
  const accept = useMutation({
    mutationFn: () => {
      const current = query.data?.current;
      if (!current) throw new Error(t.native.loadError.text);
      return acceptLegal(current);
    },
    onSuccess: (state) => {
      queryClient.setQueryData(legalQuery().queryKey, state);
      router.replace(clientHref("home"));
    },
  });
  return (
    <Screen testID="legal">
      <ScreenHeader title={L.title} />
      <QueryView query={query}>
        {(state) => (
          <View style={{ gap: space.lg, marginTop: space.lg }}>
            <AppText tone="mute">{L.lead}</AppText>
            <Card style={{ gap: space.sm }}>
              {L.points.map((p) => (
                <AppText key={p}>{`• ${p}`}</AppText>
              ))}
            </Card>
            {site ? (
              <View>
                <LinkButton
                  tone="brand"
                  title={L.terms}
                  onPress={() => void Linking.openURL(`${site}/terms/`)}
                />
                <LinkButton
                  tone="brand"
                  title={L.privacy}
                  onPress={() => void Linking.openURL(`${site}/privacy/`)}
                />
              </View>
            ) : null}
            <AppText variant="small" tone="mute">
              {t.legal.versionLine(
                state.current.terms,
                formatDate(t.legal.terms.date),
                t.legal.terms.draft,
              )}
            </AppText>
            {accept.isError ? (
              <AppText tone="dangerInk" role="alert">
                {accept.error.message}
              </AppText>
            ) : null}
            <Button
              title={accept.isPending ? L.saving : L.button}
              loading={accept.isPending}
              onPress={() => accept.mutate()}
            />
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
