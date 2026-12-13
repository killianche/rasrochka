import { getForecastRows, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref, COLLECTIONS, daysBetween } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Card, ListRow, Money, Screen, ScreenHeader } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";
import { useLivePollMs } from "@/live";

export default function Period() {
  return (
    <BusinessGate>
      <PeriodBody />
    </BusinessGate>
  );
}
function isDate(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
function PeriodBody() {
  const me = useMe();
  const router = useRouter();
  const { from, to } = useLocalSearchParams<{ from: string; to: string }>();
  const allowed = useCan("today.forecast");
  const canOpen = useCan("contracts.view");
  const valid =
    isDate(from) &&
    isDate(to) &&
    from <= to &&
    daysBetween(from, to) <= COLLECTIONS.forecastRowsMaxDays;
  const query = useQuery({
    queryKey: ["business", me.org?.id, "forecast", from, to],
    enabled: allowed && valid,
    refetchInterval: useLivePollMs(),
    queryFn: ({ signal }) =>
      unwrap(getForecastRows({ query: { from, to }, signal, throwOnError: true })),
  });
  if (!allowed) return <Redirect href="/" />;
  if (!valid) return <Redirect href="/forecast" />;
  return (
    <Screen>
      <ScreenHeader backLabel="К прогнозу" variant="detail" onBack={() => router.back()} />
      <AppText role="heading" variant="title">
        {t.screens.business.period}
      </AppText>
      <QueryView query={query}>
        {(data) => (
          <View style={{ gap: space.md, marginTop: space.md }}>
            <Card style={{ gap: space.sm }}>
              <AppText variant="bodyStrong">
                {formatDayMonth(data.from)} – {formatDayMonth(data.to)}
              </AppText>
              <Money
                kop={BigInt(data.totalKop)}
                variant="strong"
                style={{ fontSize: 36, lineHeight: 44, letterSpacing: -1 }}
                numberOfLines={1}
                adjustsFontSizeToFit
              />
              <AppText tone="mute" variant="small">
                {data.items.length
                  ? `Платежей по графику · ${data.items.length}`
                  : "Нет платежей по графику"}
              </AppText>
            </Card>
            {data.items.length > 0 && (
              <Card variant="list">
                {data.items.map((r, i) => (
                  <ListRow
                    key={`${r.contractId}:${r.dueDate}:${i}`}
                    separator={i > 0}
                    title={`${r.client.firstName} ${r.client.lastName.slice(0, 1)}.`}
                    subtitle={`${formatDayMonth(r.dueDate)} · ${r.number}`}
                    trailing={formatRub(BigInt(r.amountKop))}
                    {...(canOpen
                      ? {
                          onPress: () =>
                            router.push(businessHref("contract", { id: r.contractId })),
                        }
                      : {})}
                  />
                ))}
              </Card>
            )}
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
