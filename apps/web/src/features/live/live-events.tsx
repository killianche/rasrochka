// Живое «Сегодня» в кабинете (спринт 1.2): пока вкладка видна, держим поток
// событий своего магазина; сигнал «в магазине изменилось» — открытые экраны
// («Сегодня», касса, списки, карточки) перечитываются сами. Сигналы за
// LIVE.debounceMs склеиваются в одно обновление. Поток не подключён — экраны
// опрашивают сервер чаще (useLivePollMs). На экране ничего не добавляется.
import { type LiveSignal, startLiveStream } from "@rasrochka/api-client";
import { LIVE } from "@rasrochka/rules";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { accessTokenForRequest, apiUrl, refreshAccess } from "@/api/adapter";

// ------------------------------------------------------- подключён ли поток

let connected = false;
const watchers = new Set<() => void>();

function setConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  for (const notify of watchers) notify();
}

function subscribe(notify: () => void) {
  watchers.add(notify);
  return () => watchers.delete(notify);
}

/** Шаг опроса экранов с живыми данными: редкий при потоке, частый без него. */
export function useLivePollMs(): number {
  const live = useSyncExternalStore(subscribe, () => connected);
  return live ? LIVE.livePollMs : LIVE.fallbackPollMs;
}

// ------------------------------------------------------------- обновление

/** Ключи клиента API (Hey API) с объектом { _id } первым элементом. */
const GENERATED = new Set(["getContract", "getClient", "listContractPayments"]);

/** Деньги, договоры и заявки магазина — заново; перечитываются только открытые экраны. */
export function invalidateLive(queryClient: QueryClient): void {
  for (const key of [["today"], ["cash"], ["contracts"], ["clients"], ["payments"], ["requests"]]) {
    void queryClient.invalidateQueries({ queryKey: key });
  }
  void queryClient.invalidateQueries({
    predicate: (query) => {
      const head = query.queryKey[0] as { _id?: unknown } | undefined;
      return typeof head?._id === "string" && GENERATED.has(head._id);
    },
  });
}

// --------------------------------------------------------------- компонент

/** Поток магазина `orgId`; без магазина не ставится. */
export function LiveEvents({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    let stop: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSignal = (_signal: LiveSignal) => {
      // Склеиваем: десять платежей подряд — одно обновление экрана.
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        invalidateLive(queryClient);
      }, LIVE.debounceMs);
    };
    const start = () => {
      if (stop !== null) return;
      stop = startLiveStream({
        url: apiUrl("/v1/org/events"),
        token: accessTokenForRequest,
        refresh: refreshAccess,
        onSignal,
        onLive: setConnected,
        retryMs: LIVE.retryMs,
        heartbeatSec: LIVE.heartbeatSec,
      });
    };
    const pause = () => {
      stop?.();
      stop = null;
    };
    // Скрытая вкладка потока не держит: вернулись — подключаемся, а экран
    // перечитает себя сам (react-query обновляет при возврате на вкладку).
    const onVisibility = () => (document.hidden ? pause() : start());
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer !== null) clearTimeout(timer);
      pause();
    };
    // Другой магазин — другой поток (токен уже с новым магазином).
  }, [queryClient, orgId]);

  return null;
}
