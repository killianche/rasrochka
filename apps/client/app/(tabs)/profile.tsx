// «Профиль» (фаза 1 — минимум, план E1.6): номер, тема, поддержка, правила на
// сайте (1.21), выход, «Удалить аккаунт» (1.22, D-089) — тихой строкой внизу.
// Рейтинг, «Я поручитель», уведомления — следующие эпики (08 §1.2).

import { getMe, unwrap } from "@rasrochka/api-client";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ClientMark,
  icons,
  LinkButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  type ThemeMode,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { prefs } from "@/api/persist";
import { marksQuery } from "@/api/queries";
import { signOut, siteUrl } from "@/api/session";

const P = t.buyer.profile;
const MODES: readonly ThemeMode[] = ["system", "light", "dark"];

export default function ProfileScreen() {
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const site = siteUrl();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const me = useQuery({
    queryKey: ["me", "profile"],
    queryFn: ({ signal }) => unwrap(getMe({ signal, throwOnError: false })),
  });
  // Своя буква по магазинам — только подтверждённой сессии; нет — блока нет.
  const marks = useQuery({ ...marksQuery(), retry: false });
  const M = t.clientMark;
  return (
    <Screen testID="profile">
      <ScreenHeader title={P.title} />
      <View style={{ gap: space.xl, marginTop: space.lg }}>
        <Card>
          <AppText variant="small" tone="mute">
            {P.phone}
          </AppText>
          <AppText variant="bodyStrong" numeric>
            {me.data ? formatPhoneE164(me.data.user.phone) : "…"}
          </AppText>
        </Card>
        {marks.data && marks.data.items.length > 0 ? (
          <Card>
            <AppText variant="bodyStrong" role="heading">
              {M.buyer.title}
            </AppText>
            <AppText variant="small" tone="mute" style={{ marginTop: space.xs }}>
              {M.buyer.lead}
            </AppText>
            {marks.data.items.map((m) => (
              // Метка словами — под названием магазина: слева пилюля не помещается.
              <View key={m.orgId} style={{ gap: space.xs, marginTop: space.lg }}>
                <AppText variant="bodyStrong">{M.buyer.store(m.orgName)}</AppText>
                <ClientMark letter={m.letter} />
                {m.reasons.length > 0 ? (
                  <AppText variant="small" tone="mute">
                    {m.reasons.join(" · ")}
                  </AppText>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}
        <SegmentedControl
          label={P.theme}
          sizing="content"
          items={MODES.map((m) => ({ value: m, label: P.themes[m] }))}
          value={mode}
          onChange={(m) => {
            setMode(m);
            void prefs.set("theme", m);
          }}
        />
        <Card>
          <AppText variant="bodyStrong">{P.support}</AppText>
          <AppText tone="mute" style={{ marginTop: space.xs }}>
            {P.supportText}
          </AppText>
          {site ? (
            <>
              <LinkButton
                tone="brand"
                title={P.supportSite}
                onPress={() => void Linking.openURL(`${site}/support/`)}
              />
              <LinkButton
                tone="brand"
                title={P.rules}
                onPress={() => void Linking.openURL(`${site}/privacy/`)}
              />
            </>
          ) : null}
        </Card>
        <Button
          title={leaving ? P.loggingOut : P.logout}
          variant="outline"
          icon={icons.LogOut}
          loading={leaving}
          onPress={async () => {
            setLeaving(true);
            await signOut();
            queryClient.clear();
          }}
        />
        <LinkButton title={t.account.entry} onPress={() => router.push("/account/delete")} />
      </View>
    </Screen>
  );
}
