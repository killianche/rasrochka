import { listContracts, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { radius, size, space } from "@rasrochka/tokens";
import { AppText, Button, Card, ListRow, Money, useTheme } from "@rasrochka/ui-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue } from "react";
import { Pressable, View } from "react-native";
import { useMe } from "./gate";
import { keys } from "./queries";

const filters = [
  { value: "all", label: "Все" },
  { value: "overdue", label: "Просрочены" },
  { value: "awaiting_signature", label: "Ждут подписи" },
  { value: "active", label: "Активные" },
] as const;
type Filter = (typeof filters)[number]["value"];

export function MerchantRegister({ text }: { text: string }) {
  const me = useMe();
  const { colors } = useTheme();
  const router = useRouter();

  const params = useLocalSearchParams<{ status?: string }>();
  const filter: Filter = filters.find((item) => item.value === params.status)?.value ?? "all";
  const setFilter = (value: Filter) => router.setParams({ status: value });
  const q = useDeferredValue(text.trim());
  const query = useInfiniteQuery({
    queryKey: [...keys.contracts(me.org?.id ?? "none"), "register", q, filter],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listContracts({
          query: {
            offset: pageParam,
            ...(q ? { q } : {}),
            ...(filter === "overdue" ? { overdue: "1" as const } : {}),
            ...(filter === "active" || filter === "awaiting_signature" ? { status: filter } : {}),
          },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (last, _pages, offset) => {
      const next = offset + last.items.length;
      return last.items.length && next < last.total ? next : undefined;
    },
  });
  return (
    <View style={{ gap: space.md }}>
      <View
        style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}
        accessibilityLabel="Фильтр рассрочек"
      >
        {filters
          .filter((item) => item.value !== "active" || filter === "active")
          .map(({ value, label }) => {
            const selected = filter === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(value)}
                style={({ pressed }) => ({
                  minHeight: size.touch,
                  justifyContent: "center",
                  paddingHorizontal: space.sm,
                  borderRadius: radius.full,
                  borderWidth: size.hairline,
                  borderColor: selected ? colors.brand : colors.hairline,
                  backgroundColor: selected
                    ? colors.brand
                    : pressed
                      ? colors.surfacePressed
                      : colors.surface,
                })}
              >
                <AppText
                  variant="smallStrong"
                  style={{ color: selected ? colors.onBrand : colors.ink }}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          })}
      </View>
      <QueryView query={query}>
        {(data) => {
          const items = data.pages.flatMap((page) => page.items);
          return items.length ? (
            <View style={{ gap: space.sm }}>
              <AppText variant="bodyStrong">Договоры · {data.pages[0]?.total}</AppText>
              <Card variant="list">
                {items.map((c, index) => (
                  <ListRow
                    key={c.id}
                    separator={index > 0}
                    title={`${c.client.lastName} ${c.client.firstName}`}
                    titleVariant="bodyStrong"
                    subtitle={c.goods?.name ? `${c.goods.name} · ${c.number}` : c.number}
                    trailingLabel={formatRub(BigInt(c.remainingKop))}
                    trailingSubLabel={
                      c.overdueKop > 0
                        ? t.today.overduePill(c.overdueDays)
                        : t.status.contract[c.status]
                    }
                    trailingSub={
                      <AppText variant="small" tone={c.overdueKop > 0 ? "dangerInk" : "mute"}>
                        {c.overdueKop > 0
                          ? t.today.overduePill(c.overdueDays)
                          : t.status.contract[c.status]}
                      </AppText>
                    }
                    trailing={<Money kop={BigInt(c.remainingKop)} variant="strong" />}
                    onPress={() => router.push(businessHref("contract", { id: c.id }))}
                  />
                ))}
              </Card>
            </View>
          ) : (
            <Card>
              <AppText>
                {q || filter !== "all" ? "По вашему запросу рассрочек нет" : "Рассрочек пока нет"}
              </AppText>
            </Card>
          );
        }}
      </QueryView>
      {query.hasNextPage && (
        <Button
          variant="soft"
          disabled={query.isFetchingNextPage}
          title={query.isFetchNextPageError ? "Повторить загрузку" : "Показать ещё"}
          onPress={() => void query.fetchNextPage()}
        />
      )}
    </View>
  );
}
