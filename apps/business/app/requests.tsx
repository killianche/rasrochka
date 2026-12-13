import { listOrgProductRequests, unwrap } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { space } from "@rasrochka/tokens";
import {
  AppText,
  Button,
  Card,
  ListRow,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatusPill,
} from "@rasrochka/ui-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { BusinessGate, useCan, useMe } from "@/gate";

export default function Requests() {
  return (
    <BusinessGate>
      <Queue />
    </BusinessGate>
  );
}
function Queue() {
  const me = useMe();
  const router = useRouter();
  const allowed = useCan("requests.view");
  const [filter, setFilter] = useState<"new" | "all">("new");
  const query = useInfiniteQuery({
    queryKey: ["business", me.org?.id, "requests", "list", filter],
    enabled: allowed,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        listOrgProductRequests({
          query: { filter, ...(pageParam ? { cursor: pageParam } : {}) },
          signal,
          throwOnError: false,
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
  if (!allowed) return <Redirect href="/" />;
  return (
    <Screen testID="merchant-requests">
      <ScreenHeader variant="detail" title="Заявки" onBack={() => router.back()} />
      <View style={{ gap: space.md }}>
        <SegmentedControl<"new" | "all">
          label="Статус заявки"
          items={[
            { value: "new", label: "Новые" },
            { value: "all", label: "Все" },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <QueryView query={query}>
          {(data) => {
            const rows = data.pages.flatMap((p) => p.items);
            return rows.length ? (
              <Card variant="list">
                {rows.map((r, i) => (
                  <ListRow
                    key={r.id}
                    separator={i > 0}
                    title={r.buyerName || r.phone || "Покупатель"}
                    subtitle={[
                      r.title,
                      r.priceKop != null
                        ? `Цена в объявлении · ${formatRub(BigInt(r.priceKop))}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trailing={<StatusPill kind="request" status={r.status} />}
                    trailingLabel={
                      {
                        new: "Новая",
                        contacted: "Связались",
                        converted: "Оформлена",
                        declined: "Отклонена",
                      }[r.status]
                    }
                    onPress={() => router.push(businessHref("request", { id: r.id }))}
                  />
                ))}
              </Card>
            ) : (
              <AppText tone="mute">
                {filter === "new" ? "Новых заявок нет" : "Заявок пока нет"}
              </AppText>
            );
          }}
        </QueryView>
        {query.hasNextPage ? (
          <Button
            variant="soft"
            disabled={query.isFetchingNextPage}
            title={query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
            onPress={() => void query.fetchNextPage()}
          />
        ) : null}
      </View>
    </Screen>
  );
}
