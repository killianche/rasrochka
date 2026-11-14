// «Уведомления» в «Ещё» (D-131, D-134): «Новые заявки» — push, когда покупатель
// оставил заявку; «Утренняя сводка» — сколько ждём и сколько просрочено.
// Выключено — сервер не шлёт (notification_prefs); переключатель меняется
// сразу, при ошибке — обратно и строка ошибки.
import { setNotificationPref, unwrap } from "@rasrochka/api-client";
import type { NOTIFICATION_PREFS_BY_APP } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, useTheme } from "@rasrochka/ui-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, View } from "react-native";
import { keys, notificationPrefsQuery } from "./queries";

const P = t.notifications.prefs;

type BusinessPref = (typeof NOTIFICATION_PREFS_BY_APP.business)[number];

/** Переключатели push сотрудника; codes — те, на которые у него есть право. */
export function NotificationPrefs({ codes }: { codes: readonly BusinessPref[] }) {
  const client = useQueryClient();
  const prefs = useQuery(notificationPrefsQuery());
  const save = useMutation({
    mutationFn: ({ code, on }: { code: BusinessPref; on: boolean }) =>
      unwrap(setNotificationPref({ path: { code }, body: { enabled: on }, throwOnError: false })),
    onSettled: () => void client.invalidateQueries({ queryKey: keys.notificationPrefs }),
  });
  if (codes.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" tone="mute" style={{ paddingHorizontal: space.xxs }}>
        {P.title}
      </AppText>
      {codes.map((code) => {
        const enabled = prefs.data?.items.find((p) => p.code === code)?.enabled ?? true;
        const pending = save.isPending && save.variables?.code === code;
        return (
          <PrefRow
            key={code}
            code={code}
            value={pending ? (save.variables?.on ?? enabled) : enabled}
            disabled={prefs.data === undefined}
            onChange={(on) => save.mutate({ code, on })}
          />
        );
      })}
      {save.isError ? (
        <AppText tone="dangerInk" role="alert">
          {P.saveError}
        </AppText>
      ) : null}
    </View>
  );
}

function PrefRow({
  code,
  value,
  disabled,
  onChange,
}: {
  code: BusinessPref;
  value: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{P[code]}</AppText>
        <AppText variant="small" tone="mute">
          {P[`${code}Hint`]}
        </AppText>
      </View>
      <Switch
        testID={`pref-${code.replace(".", "-")}`}
        accessibilityLabel={P[code]}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: colors.brand, false: colors.hairline }}
      />
    </View>
  );
}
