import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref, businessToday } from "@rasrochka/rules";
import { formatTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Card,
  DateField,
  EmptyState,
  icons,
  Screen,
  ScreenHeader,
  useTheme,
} from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCan, useMe } from "@/gate";
import { useLivePollMs } from "@/live";
import { OutboxSummary } from "@/outbox-summary";
import { cashQuery } from "@/queries";

const K = t.cash;
export default function CashScreen() {
  return <Redirect href="/cash-day" />;
}

export function CashContent({ onBack }: { onBack?: () => void }) {
  const me = useMe();
  const [date, setDate] = useState<string>();
  const query = useQuery({ ...cashQuery(me, date), refetchInterval: useLivePollMs() });
  const today = businessToday();
  return (
    <Screen testID="biz-cash">
      <ScreenHeader
        title={me.orgs.find((o) => o.id === me.org?.id)?.name ?? "Магазин"}
        {...(onBack ? ({ variant: "detail", onBack } as const) : {})}
      />
      <View style={{ gap: space.md }}>
        <AppText variant="title" role="heading">
          Касса за день
        </AppText>
        <DateField
          label="Дата"
          value={date ?? query.data?.date ?? today}
          max={today}
          onChange={(v) => setDate(v === today ? undefined : v)}
        />
        <OutboxSummary />
        <QueryView query={query}>
          {(data) => (
            <>
              {data.onlyOwn ? (
                <AppText variant="small" tone="mute">
                  {K.onlyOwn}
                </AppText>
              ) : null}
              {data.count === 0 && data.reversedCount === 0 ? (
                <EmptyState
                  icon={icons.Wallet}
                  art="calendar"
                  title={K.emptyTitle}
                  message={K.emptyText}
                />
              ) : (
                <>
                  <Card style={{ gap: space.xs }}>
                    <AppText variant="bodyStrong">
                      {data.reversedCount ? "Итого за день" : "Поступило за день"}
                    </AppText>
                    <AppText variant="title">{formatRub(BigInt(data.netKop))}</AppText>
                    <AppText tone="mute" variant="small">
                      {K.accepted(K.payments(data.count), formatRub(BigInt(data.totalKop)))}
                    </AppText>
                    {data.reversedCount ? (
                      <AppText tone="danger" variant="small">
                        {K.reversed(data.reversedCount, formatRub(BigInt(data.reversedKop)))}
                      </AppText>
                    ) : null}
                  </Card>
                  {data.receipts ? <Journal data={data} /> : null}
                </>
              )}
            </>
          )}
        </QueryView>
      </View>
    </Screen>
  );
}

type Day = import("@/queries").CashDay;
function Journal({ data }: { data: Day }) {
  const { colors } = useTheme();
  const canOpen = useCan("contracts.view");
  const router = useRouter();
  const cancelled = new Set(data.reversals.map((r) => r.paymentId));
  const entries = [
    ...(data.receipts ?? []).map((r) => ({
      ...r,
      amount: BigInt(r.amountKop),
      title: r.goods || r.number,
      detail:
        r.kind === "down_payment"
          ? "Первый взнос"
          : (t.payments.method[r.method as keyof typeof t.payments.method] ?? r.method),
      cancelled: cancelled.has(r.paymentId),
    })),
    ...data.reversals.map((r) => ({
      ...r,
      amount: -BigInt(r.amountKop),
      title: "Отмена платежа",
      detail: r.reason,
      cancelled: false,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (
    entries.reduce((sum, e) => sum + e.amount, 0n) !== BigInt(data.netKop) ||
    data.receipts?.length !== data.count
  )
    return <AppText tone="danger">Лента неполная. Обновите данные кассы.</AppText>;
  const groups = new Map<string, typeof entries>();
  for (const entry of entries) {
    const h = Number(formatTime(entry.at).slice(0, 2));
    const label = h < 6 ? "Ночь" : h < 12 ? "Утро" : h < 18 ? "День" : "Вечер";
    const items = groups.get(label) ?? [];
    items.push(entry);
    groups.set(label, items);
  }
  return (
    <>
      <AppText role="heading" variant="bodyStrong">
        Лента платежей
      </AppText>
      {Array.from(groups, ([label, items]) => (
        <Card variant="list" key={label}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
              backgroundColor: colors.surface2,
              flexWrap: "wrap",
            }}
          >
            <AppText variant="bodyStrong">{label}</AppText>
            <AppText variant="bodyStrong">
              {formatRub(items.reduce((sum, e) => sum + e.amount, 0n))}
            </AppText>
          </View>
          {items.map((e) => (
            <Pressable
              key={String(e.amount < 0n) + e.paymentId}
              disabled={!canOpen}
              accessibilityRole={canOpen ? "button" : "text"}
              onPress={() => router.push(businessHref("contract", { id: e.contractId }))}
              style={({ pressed }) => ({
                opacity: pressed ? 0.65 : 1,
                flexDirection: "row",
                alignItems: "flex-start",
                gap: space.xs,
                paddingHorizontal: space.sm,
                paddingVertical: space.md,
                borderTopWidth: 1,
                borderTopColor: colors.hairline,
                flexWrap: "wrap",
              })}
            >
              <AppText variant="small" tone="mute">
                {formatTime(e.at)}
              </AppText>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  marginTop: 6,
                  borderWidth: 1,
                  borderColor: e.amount < 0n ? colors.danger : colors.mute,
                  backgroundColor: e.amount < 0n ? colors.danger : colors.surface,
                }}
              />
              <View style={{ flex: 1, minWidth: 98, gap: space.xxs }}>
                <AppText variant="bodyStrong" tone={e.amount < 0n ? "danger" : "ink"}>
                  {e.title}
                </AppText>
                <AppText variant="small" tone="mute">
                  {[e.title === e.number ? null : e.number, e.detail].filter(Boolean).join(" · ")}
                </AppText>
              </View>
              <View style={{ alignItems: "flex-end", maxWidth: "100%" }}>
                <AppText
                  variant="bodyStrong"
                  tone={e.amount < 0n ? "danger" : "ink"}
                  style={{ textDecorationLine: e.cancelled ? "line-through" : "none" }}
                >
                  {formatRub(e.amount)}
                </AppText>
                {e.cancelled ? (
                  <AppText variant="small" tone="danger">
                    Отменён
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          ))}
        </Card>
      ))}
    </>
  );
}
