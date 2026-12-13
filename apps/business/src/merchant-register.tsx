import { listContracts, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { businessHref } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Button, Card, ListRow, Money, SegmentedControl } from "@rasrochka/ui-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue } from "react";
import { View } from "react-native";
import { useMe } from "./gate";
import { keys } from "./queries";

const filters = [
  { value: "all", label: "Все" },
  { value: "awaiting_signature", label: "Подпись" },
  { value: "active", label: "Активные" },
  { value: "overdue", label: "Просрочка" },
] as const;
type Filter = (typeof filters)[number]["value"];

export function MerchantRegister({ text }: { text: string }) {
  const me = useMe();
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
      <SegmentedControl<Filter>
        label="Фильтр рассрочек"
        items={filters}
        value={filter}
        onChange={setFilter}
      />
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
                    subtitle={`${c.goods?.name ?? c.number} · ${c.overdueKop ? "Просрочка" : (t.status.contract[c.status as keyof typeof t.status.contract] ?? c.status)}`}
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
