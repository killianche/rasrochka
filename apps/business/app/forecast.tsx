import { getCollections, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  ListRow,
  Money,
  Screen,
  ScreenHeader,
  SegmentedControl,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";
import { useLivePollMs } from "@/live";

export default function Forecast() {
  return (
    <BusinessGate>
      <ForecastBody />
    </BusinessGate>
  );
}
function ForecastBody() {
  const me = useMe();
  const router = useRouter();
  const { colors } = useTheme();
  const allowed = useCan("today.forecast");
  const [mode, setMode] = useState<"weeks" | "months">("weeks");
  const query = useQuery({
    queryKey: ["business", me.org?.id, "forecast"],
    enabled: allowed,
    refetchInterval: useLivePollMs(),
    queryFn: ({ signal }) => unwrap(getCollections({ signal, throwOnError: true })),
  });
  if (!allowed) return <Redirect href="/" />;
  return (
    <Screen>
      <ScreenHeader
        title={t.screens.business.forecast}
        variant="detail"
        onBack={() => router.back()}
      />
      <View style={{ marginTop: space.md, gap: space.md }}>
        <SegmentedControl<"weeks" | "months">
          label="Период прогноза"
          value={mode}
          onChange={setMode}
          items={[
            { value: "weeks", label: "По неделям" },
            { value: "months", label: "По месяцам" },
          ]}
        />
        <QueryView query={query}>
          {(data) => {
            const rows = data[mode];
            const total = rows.reduce((sum, r) => sum + BigInt(r.amountKop), 0n);
            const peak = Math.max(1, ...rows.map((r) => r.amountKop));
            return (
              <View style={{ gap: space.md }}>
                <Card style={{ gap: space.sm }}>
                  <AppText variant="bodyStrong">Ожидаемые платежи</AppText>
                  <Money
                    kop={total}
                    variant="strong"
                    style={{ fontSize: 36, lineHeight: 44, letterSpacing: -1 }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  />
                  <AppText tone="mute" variant="small">
                    {total === 0n
                      ? "Нет платежей по графику"
                      : mode === "weeks"
                        ? "По графику на ближайшие недели"
                        : "По графику на ближайшие месяцы"}
                  </AppText>
                </Card>
                {rows.length > 0 && (
                  <Card style={{ gap: space.md }}>
                    <AppText variant="bodyStrong">Платежи по периодам, ₽</AppText>
                    <ScrollView key={mode} horizontal contentContainerStyle={{ flexGrow: 1 }}>
                      {rows.map((r) => {
                        const label = `${formatDayMonth(r.from)} – ${formatDayMonth(r.to)}`;
                        const amount = formatRub(BigInt(r.amountKop));
                        return (
                          <Pressable
                            key={r.from}
                            accessibilityRole="button"
                            accessibilityLabel={`${label}, ${amount}`}
                            onPress={() =>
                              router.push({
                                pathname: businessHref("forecast-period"),
                                params: { from: r.from, to: r.to },
                              })
                            }
                            style={({ pressed }) => ({
                              flex: 1,
                              minWidth: 50,
                              maxWidth: 76,
                              alignItems: "center",
                              justifyContent: "flex-end",
                              paddingHorizontal: 2,
                              opacity: pressed ? 0.6 : 1,
                              gap: 6,
                            })}
                          >
                            <AppText
                              variant="smallStrong"
                              style={{ textAlign: "center", fontSize: 12 }}
                            >
                              {r.amountKop
                                ? new Intl.NumberFormat("ru-RU", {
                                    notation: "compact",
                                    maximumFractionDigits: 1,
                                  }).format(r.amountKop / 100)
                                : "Нет"}
                            </AppText>
                            <View
                              style={{
                                height: r.amountKop ? Math.max(5, (78 * r.amountKop) / peak) : 2,
                                backgroundColor: r.amountKop ? colors.ink : colors.hairline,
                                width: "85%",
                                borderRadius: 7,
                              }}
                            />
                            <AppText variant="small" tone="mute" style={{ fontSize: 12 }}>
                              {new Intl.DateTimeFormat("ru-RU", {
                                timeZone: "UTC",
                                month: "short",
                                ...(mode === "weeks" ? { day: "numeric" } : {}),
                              }).format(new Date(r.from))}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </Card>
                )}
                <Card>
                  <AppText variant="bodyStrong">Просрочено по срокам</AppText>
                  <Money
                    kop={BigInt(data.overdueKop)}
                    variant="strong"
                    tone={data.overdueKop ? "dangerInk" : "ink"}
                  />
                  {data.aging
                    .filter((a) => a.contracts > 0)
                    .map((a) => (
                      <ListRow
                        key={a.fromDays}
                        separator
                        title={
                          a.toDays === null
                            ? `От ${a.fromDays} дн.`
                            : `${a.fromDays}–${a.toDays} дн.`
                        }
                        trailing={formatRub(BigInt(a.amountKop))}
                      />
                    ))}
                </Card>
              </View>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}
