// «Ещё» (E0.7): магазин и роль, сменить магазин, тема, выйти. Выйти и сменить
// магазин нельзя, пока на телефоне есть неотправленные платежи — иначе деньги
// потеряются (как у Square: выход стирает ждущие). Выход стирает кэш телефона.
// Демо: «Представить, что нет сети» — только в сборке демо (EXPO_PUBLIC_DEMO).
import { formatRub } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  LinkButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  type ThemeMode,
  useTheme,
} from "@rasrochka/ui-native";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DemoOfflineSwitch } from "@/demo-offline";
import { clearCache } from "@/device";
import { useMe } from "@/gate";
import { useOutbox } from "@/outbox";
import { app, prefs } from "@/session";

const M = t.business.more;

export default function MoreScreen() {
  const me = useMe();
  const router = useRouter();
  const client = useQueryClient();
  const { box, entries } = useOutbox();
  const { mode, setMode } = useTheme();
  const [leaving, setLeaving] = useState(false);
  const waiting = entries.filter((e) => e.status === "queued" || e.status === "sending");
  const store = me.orgs.find((o) => o.id === me.org?.id);
  const blocked = waiting.length > 0;
  const signOut = async () => {
    if (!box.canSignOut()) return;
    setLeaving(true);
    await box.clear();
    await clearCache();
    client.clear();
    await app.signOut();
    router.replace("/login");
  };
  return (
    <Screen testID="biz-more">
      <ScreenHeader title={t.business.tabs.more} />
      <View style={{ gap: space.xl }}>
        <Card>
          <AppText variant="small" tone="mute">
            {M.store}
          </AppText>
          <AppText variant="bodyStrong">{store?.name ?? ""}</AppText>
          <AppText variant="small" tone="mute">
            {me.org ? t.domain.role[me.org.role] : ""}
          </AppText>
          {me.orgs.length > 1 ? (
            <LinkButton
              title={M.switchStore}
              tone="brand"
              onPress={() => {
                if (!blocked) router.push("/store");
              }}
            />
          ) : null}
        </Card>
        {blocked ? (
          <AppText tone="dangerInk" role="alert">
            {`${M.pendingBlocks(waiting.length)} · ${formatRub(BigInt(waiting.reduce((s, e) => s + e.amountKop, 0)))}`}
          </AppText>
        ) : null}
        <SegmentedControl<ThemeMode>
          label={M.theme}
          items={[
            { value: "system", label: t.states.theme.system },
            { value: "light", label: t.states.theme.light },
            { value: "dark", label: t.states.theme.dark },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v);
            void prefs.set("theme", v);
          }}
        />
        {/* Только демо: в рабочей сборке модуль пустой (metro.config.js). */}
        <DemoOfflineSwitch />
        <LinkButton title={M.gallery} onPress={() => router.push("/dev/ui")} />
        <Button
          title={M.signOut}
          variant="soft"
          disabled={blocked}
          loading={leaving}
          onPress={() => void signOut()}
        />
      </View>
    </Screen>
  );
}
