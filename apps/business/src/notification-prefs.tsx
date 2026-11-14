// «Уведомления» в «Ещё» (D-131): «Новые заявки» — push, когда покупатель
// оставил заявку. Выключено — сервер не шлёт (notification_prefs); переключатель
// меняется сразу, при ошибке — обратно и строка ошибки.
import { setNotificationPref, unwrap } from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, useTheme } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, View } from "react-native";
import { keys, notificationPrefsQuery } from "./queries";

const P = t.notifications.prefs;

export function NotificationPrefs() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const prefs = useQuery(notificationPrefsQuery());
  const enabled = prefs.data?.items.find((p) => p.code === "application.new")?.enabled ?? true;
  const save = useMutation({
    mutationFn: (on: boolean) =>
      unwrap(
        setNotificationPref({
          path: { code: "application.new" },
          body: { enabled: on },
          throwOnError: false,
        }),
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: keys.notificationPrefs }),
  });
  const value = save.isPending ? (save.variables ?? enabled) : enabled;
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" tone="mute" style={{ paddingHorizontal: space.xxs }}>
        {P.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{P["application.new"]}</AppText>
          <AppText variant="small" tone="mute">
            {P["application.newHint"]}
          </AppText>
        </View>
        <Switch
          testID="pref-application-new"
          accessibilityLabel={P["application.new"]}
          value={value}
          disabled={prefs.data === undefined}
          onValueChange={(on) => save.mutate(on)}
          trackColor={{ true: colors.brand, false: colors.hairline }}
        />
      </View>
      {save.isError ? (
        <AppText tone="dangerInk" role="alert">
          {P.saveError}
        </AppText>
      ) : null}
    </View>
  );
}
