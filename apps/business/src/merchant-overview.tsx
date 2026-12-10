import { listContracts, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import type { DeviceRow } from "@rasrochka/offline";
import { businessHref } from "@rasrochka/rules";
import { formatDayMonth } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  Icon,
  icons,
  ListRow,
  type LucideIcon,
  Money,
  Screen,
  ScreenHeader,
  SectionTitle,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useCan, useMe } from "./gate";
import { useLivePollMs } from "./live";
import { OutboxSummary } from "./outbox-summary";
import { loadSaved, todayQuery } from "./queries";
import { useSeedFromDevice } from "./saved";

function Shortcut({
  title,
  icon,
  onPress,
  color,
}: {
  title: string;
  icon: LucideIcon;
  onPress: () => void;
  color: "blue" | "mint" | "neutral";
}) {
  const { colors, mode } = useTheme();
  const dark = mode === "tetrad";
  const tile =
    color === "mint"
      ? dark
        ? "#1C3833"
        : "#CDEAE2"
      : color === "blue"
        ? colors.brandSoft
        : colors.surface2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={{ flex: 1, alignItems: "center", gap: space.xs }}
    >
      <View
        style={{
          width: 56,
          height: 52,
          borderRadius: 15,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: tile,
        }}
      >
        <Icon icon={icon} size={24} color={color === "blue" ? colors.brandSoftInk : colors.ink} />
      </View>
      <AppText variant="smallStrong" style={{ textAlign: "center" }}>
        {title}
      </AppText>
    </Pressable>
  );
}

function Queue({ title, rows, overdue }: { title: string; rows: DeviceRow[]; overdue?: boolean }) {
  const router = useRouter();
  return (
    <View style={{ gap: space.sm }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.xs,
        }}
      >
        <SectionTitle title={title} />
        <Money
          kop={rows.reduce(
            (total, row) => total + BigInt(overdue ? row.overdueKop : row.dueKop),
            0n,
          )}
          variant="smallStrong"
        />
      </View>
      <Card variant={rows.length ? "list" : "padded"}>
        {rows.length === 0 && (
          <AppText tone="mute">
            {overdue ? "Просроченных платежей нет" : "На сегодня платежей нет"}
          </AppText>
        )}
        {rows.map((row, index) => (
          <ListRow
            key={row.contractId}
            separator={index > 0}
            title={`${row.client.firstName} ${row.client.lastName}`}
            subtitle={overdue ? `Просрочка · ${row.overdueDays} дн.` : row.number}
            trailing={
              <Money kop={BigInt(overdue ? row.overdueKop : row.dueKop)} variant="strong" />
            }
            onPress={() => router.push(businessHref("contract", { id: row.contractId }))}
          />
        ))}
      </Card>
    </View>
  );
}

export function MerchantOverview() {
  const me = useMe();
  const router = useRouter();
  const canCash = useCan("cash.view");
  const canContracts = useCan("contracts.view");
  const canClients = useCan("clients.view");
  const { colors } = useTheme();
  const signatures = useQuery({
    queryKey: ["business", me.org?.id, "awaiting-signatures"],
    enabled: canContracts,
    queryFn: ({ signal }) =>
      unwrap(
        listContracts({ query: { status: "awaiting_signature" }, signal, throwOnError: false }),
      ),
    select: (page) => page.total,
  });
  const options = todayQuery(me);
  useSeedFromDevice(options.queryKey, () => loadSaved(me).then((cache) => cache.today));
  const query = useQuery({ ...options, refetchInterval: useLivePollMs() });
  return (
    <Screen testID="merchant-overview">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <ScreenHeader title="Обзор" />
        {query.data && (
          <AppText tone="mute" variant="small">
            {formatDayMonth(query.data.date)}
          </AppText>
        )}
      </View>
      <View style={{ gap: space.lg }}>
        <OutboxSummary />
        <QueryView query={query}>
          {(data) => {
            const waiting = data.dueToday.reduce((sum, row) => sum + BigInt(row.dueKop), 0n);
            const received = BigInt(data.total.amountKop);
            const percent =
              received + waiting > 0n ? Number((received * 100n) / (received + waiting)) : 0;
            return (
              <View style={{ gap: space.lg }}>
                {Boolean(signatures.data) && (
                  <Card variant="list">
                    <ListRow
                      title="Ждут подписи клиента"
                      leading={<Icon icon={icons.FilePen} />}
                      trailing={<AppText>{signatures.data}</AppText>}
                      onPress={() =>
                        router.navigate({
                          pathname: "/find",
                          params: { status: "awaiting_signature" },
                        })
                      }
                    />
                  </Card>
                )}
                <Card style={{ gap: space.xs }}>
                  <AppText variant="bodyStrong">Поступило сегодня</AppText>
                  <Money kop={BigInt(data.total.amountKop)} variant="display" unit="small" />
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.surface2 }}>
                    <View
                      style={{
                        width: `${percent}%`,
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: colors.brandSoftInk,
                      }}
                    />
                  </View>
                  <AppText variant="small" tone="mute">
                    Ещё по графику сегодня · {formatRub(waiting)}
                  </AppText>
                </Card>
                <View style={{ flexDirection: "row", gap: space.xs }}>
                  {canContracts && (
                    <Shortcut
                      title="Рассрочки"
                      icon={icons.FileText}
                      color="blue"
                      onPress={() => router.navigate(businessHref("find"))}
                    />
                  )}
                  {canClients && (
                    <Shortcut
                      title="Клиенты"
                      icon={icons.Users}
                      color="blue"
                      onPress={() => router.push(businessHref("clients"))}
                    />
                  )}
                  {canCash && (
                    <Shortcut
                      title="Касса"
                      icon={icons.Wallet}
                      color="mint"
                      onPress={() => router.push("/cash-day")}
                    />
                  )}
                  <Shortcut
                    title="Все сервисы"
                    icon={icons.LayoutGrid}
                    color="neutral"
                    onPress={() => router.navigate(businessHref("more"))}
                  />
                </View>
                <Queue title="Ждём сегодня" rows={data.dueToday} />
                <Queue title="Просроченные платежи" rows={data.overdue} overdue />
              </View>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}
