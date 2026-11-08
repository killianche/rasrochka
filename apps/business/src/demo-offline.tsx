// Только демо (цикл 13): «Представить, что нет сети» в «Ещё». В рабочей сборке
// этого модуля нет — metro.config.js подставляет пустой demo-offline.off.tsx,
// если EXPO_PUBLIC_DEMO не «1» (проверка scripts/check-prod-build.mjs).
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, useTheme } from "@rasrochka/ui-native";
import { useSyncExternalStore } from "react";
import { Switch, View } from "react-native";
import { demoOffline } from "./session";

const M = t.business.more;

export function DemoOfflineSwitch() {
  const { colors } = useTheme();
  const fake = useSyncExternalStore(demoOffline.subscribe, demoOffline.get, demoOffline.get);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{M.demoOffline}</AppText>
        <AppText variant="small" tone="mute">
          {M.demoOfflineHint}
        </AppText>
      </View>
      <Switch
        testID="demo-offline-switch"
        accessibilityLabel={M.demoOffline}
        value={fake}
        onValueChange={(v) => demoOffline.set(v)}
        trackColor={{ true: colors.brand, false: colors.hairline }}
      />
    </View>
  );
}
