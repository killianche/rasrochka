import { listContracts, listOrgProductRequests, unwrap } from "@rasrochka/api-client";
import { formatRub } from "@rasrochka/core";
import type { DeviceToday } from "@rasrochka/offline";
import { businessHref } from "@rasrochka/rules";
import { AppText, Icon, icons, Money, useTheme } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { useCan, useMe } from "./gate";
import artwork from "./linear-services.json";
import { keys } from "./queries";

export function useOverviewPalette() {
  const { colors, mode } = useTheme();
  return {
    ...colors,
    ...(mode === "tetrad"
      ? {
          canvas: "#100f19",
          surface: "#1c1b28",
          ink: "#f4f6fa",
          mute: "#aeb7c6",
          action: "#c1b7ff",
          hairline: "#2c323e",
          dangerInk: "#ff929d",
        }
      : {
          canvas: "#f5f4fb",
          surface: "#ffffff",
          ink: "#141c29",
          mute: "#5d687a",
          action: "#5039b7",
          hairline: "#e2e6ed",
          dangerInk: "#bf1832",
        }),
  };
}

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
      style={{
        flex: 1,
        minWidth: 82,
        alignItems: "center",
        gap: 4,
        backgroundColor: colors.surface,
        borderRadius: 16,
        paddingVertical: 10,
        minHeight: 78,
      }}
    >
      <View
        style={{
          width: 39,
          height: 36,
          borderRadius: 11,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: paint.tile,
        }}
      >
        <SvgXml
          width={25}
          height={25}
          xml={`<svg viewBox="0 0 24 24" fill="none" stroke="none">${drawing}</svg>`}
        />
        {count ? (
          <View
            style={{
              position: "absolute",
              right: -4,
              top: -4,
              borderRadius: 12,
              paddingHorizontal: 5,
              backgroundColor: colors.ink,
              borderWidth: 2,
              borderColor: colors.surface,
            }}
          >
            <AppText
              variant="smallStrong"
              style={{ color: colors.surface, fontSize: 12, lineHeight: 18 }}
            >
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
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: "center", paddingTop: 6, gap: 4, paddingBottom: 8 }}>
        <AppText variant="small" tone="mute">
          Поступило сегодня
        </AppText>
        <Money
          kop={received}
          variant="strong"
          style={{ fontSize: 42, lineHeight: 51, letterSpacing: -1.4, maxWidth: "100%" }}
          adjustsFontSizeToFit
          numberOfLines={1}
        />
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Выполнение плана"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={{
            alignSelf: "stretch",
            flexDirection: "row",
            gap: 3,
            marginTop: 11,
            marginBottom: 5,
            overflow: "hidden",
            borderRadius: 4,
          }}
        >
          {Array.from({ length: 20 }, (_, i) => i * 5).map((start) => (
            <View key={start} style={{ flex: 1, height: 10, backgroundColor: colors.hairline }}>
              <View
                style={{
                  height: 10,
                  backgroundColor: colors.action,
                  width: `${Math.max(0, Math.min(100, (percent - start) * 20))}%`,
                }}
              />
            </View>
          ))}
        </View>
        <View
          style={{
            alignSelf: "stretch",
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            columnGap: 6,
          }}
        >
          <AppText variant="small" tone="mute">
            План · {formatRub(received + waiting)}
          </AppText>
          <AppText variant="smallStrong" tone="action">
            Выполнено {percent}%
          </AppText>
        </View>
      </View>
      {canQuote && canCreate && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Новая рассрочка"
          onPress={() => router.push("/calculator?mode=new")}
          style={({ pressed }) => ({
            backgroundColor: pressed ? "#4431a9" : "#5742c9",
            borderRadius: 17,
            minHeight: 61,
            paddingHorizontal: 20,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
          })}
        >
          <SvgXml
            width={26}
            height={26}
            xml={`<svg viewBox="0 0 24 24" fill="none">${artwork.create.svg}</svg>`}
          />
          <AppText variant="bodyStrong" style={{ color: "#fff", flex: 1, fontSize: 17 }}>
            Новая рассрочка
          </AppText>
          <SvgXml
            width={20}
            height={20}
            xml='<svg viewBox="0 0 20 20"><path d="M3 10h14m-6-6 6 6-6 6" fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
          />
        </Pressable>
      )}
      {(canQuote || canRequests || canCash) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {canQuote && (
            <Shortcut
              title="Калькулятор"
              icon="calculator"
              onPress={() => router.push("/calculator")}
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
          {canCash && (
            <Shortcut title="Касса" icon="cash" onPress={() => router.push("/cash-day")} />
          )}
        </View>
      )}
      {canContracts && Boolean(signatures.data) && (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.navigate({ pathname: "/find", params: { status: "awaiting_signature" } })
          }
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            minHeight: 56,
            paddingVertical: 10,
            paddingHorizontal: 14,
            backgroundColor: pressed ? colors.surfacePressed : colors.surface,
            borderRadius: 16,
          })}
        >
          <View style={{ backgroundColor: colors.warningSoft, padding: 8, borderRadius: 10 }}>
            <Icon icon={icons.FilePen} color={colors.warningInk} size={18} />
          </View>
          <AppText variant="smallStrong" style={{ flex: 1, fontSize: 14 }}>
            На подписи у клиента
          </AppText>
          <AppText variant="smallStrong">{signatures.data}</AppText>
          <Icon icon={icons.ChevronRight} color={colors.mute} size={16} />
        </Pressable>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <AppText role="heading" variant="bodyStrong" style={{ fontSize: 20, lineHeight: 26 }}>
          Платежи
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate(businessHref("more"))}
          style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 2 }}
        >
          <AppText variant="smallStrong" tone="action">
            Все сервисы
          </AppText>
          <Icon icon={icons.ChevronRight} size={14} color={colors.action} />
        </Pressable>
      </View>
    </View>
  );
}
