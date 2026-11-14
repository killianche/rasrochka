// «Уведомления» в «Профиле» покупателя (E1.7, D-133, docs/06 §2, §4.7):
// «Напоминать заранее» (за N дней до платежа) и «Показывать суммы» (выкл —
// push и SMS без суммы: телефон видят родственники). В день платежа и о
// просрочке напоминаем всегда. Переключатель меняется сразу, при ошибке —
// обратно и строка ошибки.
import { setNotificationPref, unwrap } from "@rasrochka/api-client";
import { BUYER_REMINDERS, NOTIFICATION_PREFS_BY_APP } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, useTheme } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, View } from "react-native";
import { keys, notificationPrefsQuery } from "./api/queries";

const P = t.notifications.prefs;
type Code = (typeof NOTIFICATION_PREFS_BY_APP.client)[number];

const beforeDays = Math.abs(
  BUYER_REMINDERS.schedule.find((s) => s.code === "payment.reminder_before")?.offsetDays ?? 0,
);

const HINTS: Record<Code, string> = {
  "payment.reminder_before": P["payment.reminder_beforeHint"](beforeDays),
  "notifications.amounts": P["notifications.amountsHint"],
};

function PrefRow({ code, enabled, ready }: { code: Code; enabled: boolean; ready: boolean }) {
  const { colors } = useTheme();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (on: boolean) =>
      unwrap(setNotificationPref({ path: { code }, body: { enabled: on }, throwOnError: false })),
    onSettled: () => void client.invalidateQueries({ queryKey: keys.notificationPrefs }),
  });
  const value = save.isPending ? (save.variables ?? enabled) : enabled;
  return (
    <View style={{ gap: space.xxs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{P[code]}</AppText>
          <AppText variant="small" tone="mute">
            {HINTS[code]}
          </AppText>
        </View>
        <Switch
          testID={`pref-${code}`}
          accessibilityLabel={P[code]}
          value={value}
          disabled={!ready}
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

export function NotificationPrefs() {
  const prefs = useQuery(notificationPrefsQuery());
  return (
    <View style={{ gap: space.md }} testID="notification-prefs">
      <AppText variant="label" tone="mute" style={{ paddingHorizontal: space.xxs }}>
        {P.title}
      </AppText>
      {NOTIFICATION_PREFS_BY_APP.client.map((code) => (
        <PrefRow
          key={code}
          code={code}
          ready={prefs.data !== undefined}
          enabled={prefs.data?.items.find((p) => p.code === code)?.enabled ?? true}
        />
      ))}
    </View>
  );
}
