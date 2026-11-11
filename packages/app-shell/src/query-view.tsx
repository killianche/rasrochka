// Состояния экрана приложений (08 §5, цикл 13) — одно место для покупателя и
// магазина: загрузка — скелетон (дольше NETWORK.slowAfterMs — «Медленная
// связь»), ошибка без данных — карточка и «Повторить», данные есть, а сети или
// сервера нет — плашка сверху и данные. Что сказать — screenNetwork
// (@rasrochka/offline), как у кабинета. Сам повторяет: связь вернулась — сразу,
// сервер молчит — раз в минуту.
import { screenNetwork } from "@rasrochka/offline";
import { NETWORK } from "@rasrochka/rules";
import { formatTime, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, ErrorState, NetworkBanner, SkeletonList } from "@rasrochka/ui-native";
import { onlineManager, type UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";

const SERVER_RETRY_MS = 60_000;
const BACK_SHOWN_MS = 3_000;

/** Есть ли сеть — по onlineManager TanStack Query (веб — события окна). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );
}

const kindOf = (error: unknown): string | null =>
  error === null || error === undefined ? null : ((error as { kind?: string }).kind ?? "unknown");

/** Состояние связи одного запроса экрана и повторы сами по себе. */
export function useQueryNetwork<T>(query: UseQueryResult<T>) {
  const online = useOnline();
  const net = screenNetwork(online, [
    {
      dataUpdatedAt: query.data === undefined ? 0 : query.dataUpdatedAt,
      errorKind: query.isError ? kindOf(query.error) : null,
    },
  ]);
  const refetch = useRef(query.refetch);
  refetch.current = query.refetch;
  const wasOffline = useRef(!online);
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    void refetch.current();
    setBack(true);
    const timer = setTimeout(() => setBack(false), BACK_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [online]);
  const serverDown = query.isError && kindOf(query.error) === "unavailable";
  useEffect(() => {
    if (!serverDown) return;
    const timer = setInterval(() => void refetch.current(), SERVER_RETRY_MS);
    return () => clearInterval(timer);
  }, [serverDown]);
  return { net, back, online };
}

function useSlow(loading: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), NETWORK.slowAfterMs);
    return () => clearTimeout(timer);
  }, [loading]);
  return slow;
}

export function QueryView<T>({
  query,
  rows = 4,
  skeleton,
  children,
}: {
  query: UseQueryResult<T>;
  rows?: number;
  /** Заглушка в форме экрана (сетка витрины) вместо строк. */
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { net, back, online } = useQueryNetwork(query);
  const slow = useSlow(query.data === undefined && !query.isError);
  if (query.data === undefined) {
    if (query.isError || !online) {
      const offline = net.mode === "offline" || !online;
      const server = kindOf(query.error) === "unavailable";
      return (
        <ErrorState
          title={offline ? t.network.offline : t.native.loadError.title}
          message={
            offline
              ? t.network.noData
              : server
                ? t.network.serverDown
                : (query.error as Error).message
          }
          onRetry={() => void query.refetch()}
        />
      );
    }
    return (
      <View style={{ marginTop: space.lg, gap: space.md }} testID="screen-skeleton">
        {slow ? (
          <AppText variant="small" tone="mute" role="status">
            {t.network.slow}
          </AppText>
        ) : null}
        {skeleton ?? <SkeletonList rows={rows} />}
      </View>
    );
  }
  const time = net.updatedAt === null ? null : formatTime(new Date(net.updatedAt));
  return (
    <>
      {net.mode !== null ? (
        <NetworkBanner
          mode={net.mode}
          updatedAt={time}
          onRetry={() => void query.refetch()}
          style={{ marginBottom: space.lg }}
        />
      ) : back ? (
        <NetworkBanner mode="back" style={{ marginBottom: space.lg }} />
      ) : null}
      {children(query.data)}
    </>
  );
}
