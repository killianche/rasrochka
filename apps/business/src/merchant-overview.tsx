import { listContracts, listOrgProductRequests, unwrap } from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import type { DeviceToday } from "@rasrochka/offline";
import { space } from "@rasrochka/tokens";
import { AppText, Card, Icon, icons, ListRow, Money, useTheme } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { useCan, useMe } from "./gate";
import artwork from "./linear-services.json";
import { keys } from "./queries";

function Shortcut({
  title,
  icon,
  onPress,
  count,
}: {
  title: string;
  icon: keyof typeof artwork;
  onPress: () => void;

  count?: number;
}) {
  const { colors, mode } = useTheme();
  const asset = artwork[icon];
  const paint = asset[mode === "tetrad" ? "dark" : "light"];
  const detail = "detail" in paint ? paint.detail : paint.symbol;
  const drawing = asset.svg
    .replaceAll("currentColor", paint.symbol)
    .replaceAll("var(--detail)", detail);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityValue={count ? { text: String(count) } : {}}
      onPress={onPress}
      style={{ flex: 1, minWidth: 72, alignItems: "center", gap: 7 }}
    >
      <View
        style={{
          width: 56,
          height: 52,
          borderRadius: 15,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: paint.tile,
        }}
      >
        <SvgXml
          width={33}
          height={33}
          xml={`<svg viewBox="0 0 24 24" fill="none" stroke="none">${drawing}</svg>`}
        />
        {count ? (
          <View
            style={{
              position: "absolute",
              right: -3,
              top: -4,
              borderRadius: 12,
              paddingHorizontal: 5,
              backgroundColor: colors.brand,
            }}
          >
            <AppText variant="smallStrong" style={{ color: colors.onBrand }}>
              {count}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="smallStrong" style={{ textAlign: "center", fontSize: 13, lineHeight: 16 }}>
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
  const canQuote = useCan("tariffs.view");
  const canCreate = useCan("contracts.create");
  const canRequests = useCan("requests.view");
  const requests = useQuery({
    queryKey: ["business", me.org?.id, "requests", "count"],
    enabled: canRequests,
    queryFn: ({ signal }) =>
      unwrap(
        listOrgProductRequests({ query: { filter: "new", limit: 1 }, signal, throwOnError: false }),
      ),
    select: (r) => r.unhandled,
  });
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
  const percent =
    received + waiting > 0n
      ? Number((received * 100n + (received + waiting) / 2n) / (received + waiting))
      : 0;
  return (
    <View style={{ gap: space.md }}>
      {Boolean(signatures.data) && (
        <Card
          variant="list"
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.hairline,
            shadowOpacity: 0,
            paddingVertical: 0,
          }}
        >
          <ListRow
            title="Ждут подписи клиента"
            leading={
              <View style={{ backgroundColor: colors.warningSoft, padding: 6, borderRadius: 9 }}>
                <Icon icon={icons.FilePen} color={colors.warningInk} size={18} />
              </View>
            }
            leadingWidth={30}
            action={<Icon icon={icons.ChevronRight} color={colors.mute} size={16} />}
            trailing={String(signatures.data)}
            onPress={() =>
              router.navigate({
                pathname: "/find",
                params: { status: "awaiting_signature" },
              })
            }
          />
        </Card>
      )}
      <Card
        style={{
          gap: space.xs,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.hairline,
          shadowOpacity: 0,
          padding: space.md,
        }}
      >
        <AppText variant="smallStrong">Поступило сегодня</AppText>
        <Money
          kop={received}
          variant="strong"
          style={{ fontSize: 36, lineHeight: 44 }}
          adjustsFontSizeToFit
          numberOfLines={1}
        />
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {canQuote && (
          <Shortcut
            title="Калькулятор"
            icon="calculator"
            onPress={() => router.push("/calculator")}
          />
        )}
        {canQuote && canCreate && (
          <Shortcut
            title="Новая рассрочка"
            icon="create"
            onPress={() => router.push("/calculator?mode=new")}
          />
        )}
        {canRequests && (
          <Shortcut
            title="Заявки"
            icon="requests"
            count={requests.data ?? 0}
            onPress={() => router.push("/requests")}
          />
        )}
        {canCash && <Shortcut title="Касса" icon="cash" onPress={() => router.push("/cash-day")} />}
      </View>
    </View>
  );
}
