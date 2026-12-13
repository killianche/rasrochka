import { listContracts, unwrap } from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import type { DeviceToday } from "@rasrochka/offline";
import { businessHref } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  Icon,
  icons,
  ListRow,
  type LucideIcon,
  Money,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useCan, useMe } from "./gate";
import { keys } from "./queries";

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
  const { colors } = useTheme();
  const tile =
    color === "mint" ? colors.goodSoft : color === "blue" ? colors.brandSoft : colors.surface2;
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

export function MerchantOverview({ data }: { data: DeviceToday }) {
  const me = useMe();
  const router = useRouter();
  const canCash = useCan("cash.view");
  const canContracts = useCan("contracts.view");
  const canClients = useCan("clients.view");
  const { colors } = useTheme();
  const signatures = useQuery({
    queryKey: [...keys.contracts(me.org?.id ?? "none"), "awaiting-signatures"],
    enabled: canContracts,
    queryFn: ({ signal }) =>
      unwrap(
        listContracts({ query: { status: "awaiting_signature" }, signal, throwOnError: false }),
      ),
    select: (page) => page.total,
  });
  const waiting = data.dueToday.reduce((sum, row) => sum + BigInt(row.dueKop), 0n);
  const received = BigInt(data.total.amountKop);
  const percent = received + waiting > 0n ? Number((received * 100n) / (received + waiting)) : 0;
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
              backgroundColor: colors.good,
            }}
          />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap" }}>
          <AppText variant="small" tone="mute">
            План на день · {formatRub(received + waiting)}
          </AppText>
          <AppText variant="smallStrong">{percent}%</AppText>
        </View>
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
    </View>
  );
}
