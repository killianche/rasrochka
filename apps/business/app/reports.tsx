import { getReports, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  Icon,
  IconTile,
  icons,
  ListRow,
  Money,
  Screen,
  ScreenHeader,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";
import { useLivePollMs } from "@/live";

export default function Reports() {
  return (
    <BusinessGate>
      <ReportBody />
    </BusinessGate>
  );
}
function ReportBody() {
  const me = useMe();
  const router = useRouter();
  const allowed = useCan("reports.view");
  const forecast = useCan("today.forecast");
  const cash = useCan("cash.view");
  const [month, setMonth] = useState<string>();
  const query = useQuery({
    queryKey: ["business", me.org?.id, "reports"],
    enabled: allowed,
    refetchInterval: useLivePollMs(),
    queryFn: ({ signal }) => unwrap(getReports({ signal, throwOnError: true })),
  });
  if (!allowed) return <Redirect href="/" />;
  return (
    <Screen>
      <ScreenHeader
        title={t.screens.business.reports}
        variant="detail"
        onBack={() => router.back()}
      />
      <QueryView query={query}>
        {(data) => {
          const rows = data.months;
          const current = data.date.slice(0, 7);
          const row =
            rows.find((r) => r.month === month) ??
            rows.find((r) => r.month === current) ??
            rows.at(-1);
          if (!row) return <AppText>Нет данных за период</AppText>;
          const pos = rows.indexOf(row);
          const now = row.month === current;
          const title = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" })
            .format(new Date(`${row.month}-01`))
            .replace(/^./, (c) => c.toUpperCase());
          return (
            <View style={{ gap: space.md, marginTop: space.md }}>
              <Card
                style={{
                  paddingHorizontal: 0,
                  paddingVertical: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                {([-1, 1] as const).map((offset) => {
                  const target = rows[pos + offset];
                  return (
                    <Fragment key={offset}>
                      {offset === 1 && (
                        <AppText variant="bodyStrong">
                          {title} {row.month.slice(0, 4)}
                        </AppText>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={offset === 1 ? "Следующий месяц" : "Предыдущий месяц"}
                        disabled={!target}
                        accessibilityState={{ disabled: !target }}
                        onPress={() => setMonth(target?.month)}
                        style={{
                          width: 48,
                          height: 48,
                          alignItems: "center",
                          justifyContent: "center",
                          opacity: target ? 1 : 0.35,
                        }}
                      >
                        <Icon
                          icon={offset === 1 ? icons.ChevronRight : icons.ChevronLeft}
                          size={19}
                        />
                      </Pressable>
                    </Fragment>
                  );
                })}
              </Card>
              <Card style={{ gap: space.sm }}>
                <AppText variant="bodyStrong">
                  {now ? `Поступило по ${formatDayMonth(data.date)}` : "Поступления за месяц"}
                </AppText>
                <Money
                  kop={BigInt(row.collectedKop)}
                  variant="strong"
                  style={{ fontSize: 36, lineHeight: 44, letterSpacing: -1 }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                />
                {now ? (
                  <>
                    <ListRow
                      title="Платежи"
                      separator
                      trailing={formatRub(BigInt(data.monthToDate.paymentsKop))}
                    />
                    <ListRow
                      title="Первые взносы"
                      separator
                      trailing={formatRub(BigInt(data.monthToDate.downPaymentsKop))}
                    />
                  </>
                ) : (
                  <>
                    <ListRow
                      title="По графику за месяц"
                      separator
                      trailing={formatRub(BigInt(row.scheduledKop))}
                    />
                    <ListRow
                      title="Новые рассрочки"
                      separator
                      trailing={String(row.newContracts)}
                    />
                  </>
                )}
              </Card>
              {(forecast || (cash && now)) && (
                <Card variant="list">
                  {forecast && (
                    <ListRow
                      title={t.screens.business.forecast}
                      leading={<IconTile icon={icons.ChartColumn} />}
                      action={<Icon icon={icons.ChevronRight} tone="mute" size={18} />}
                      onPress={() => router.push(businessHref("forecast"))}
                    />
                  )}
                  {cash && now && (
                    <ListRow
                      title="Касса за сегодня"
                      separator={forecast}
                      leading={<IconTile icon={icons.Wallet} />}
                      action={<Icon icon={icons.ChevronRight} tone="mute" size={18} />}
                      onPress={() => router.push("/cash-day")}
                    />
                  )}
                </Card>
              )}
              {now && (
                <Card style={{ gap: space.sm }}>
                  <AppText variant="bodyStrong">
                    Ждём до {formatDayMonth(data.restOfMonth.until)}
                  </AppText>
                  <Money kop={BigInt(data.restOfMonth.waitKop)} variant="strong" />
                  <AppText tone="mute" variant="small">
                    Неоплаченные платежи по графику до конца месяца
                  </AppText>
                </Card>
              )}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
