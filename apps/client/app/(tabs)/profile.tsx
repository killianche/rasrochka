// «Профиль» (фаза 1 — минимум, план E1.6): номер, тема, поддержка, выход.
// Рейтинг, «Я поручитель», уведомления — следующие эпики (08 §1.2).

import { getMe, unwrap } from "@rasrochka/api-client";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  icons,
  Screen,
  ScreenHeader,
  SegmentedControl,
  type ThemeMode,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { prefs } from "@/api/persist";
import { signOut } from "@/api/session";

const P = t.buyer.profile;
const MODES: readonly ThemeMode[] = ["system", "light", "dark"];

export default function ProfileScreen() {
  const { mode, setMode } = useTheme();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const me = useQuery({
    queryKey: ["me", "profile"],
    queryFn: ({ signal }) => unwrap(getMe({ signal, throwOnError: false })),
  });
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
      </View>
    </Screen>
  );
}
