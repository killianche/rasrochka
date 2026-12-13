// Живое «Сегодня» в приложении магазина (D-100): пока приложение на экране,
// держим поток событий своего магазина — тот же GET /v1/org/events и тот же
// разбор, что у кабинета (@rasrochka/api-client). Сигнал «в магазине
// изменилось» — «Сегодня» и касса перечитываются сами, договоры для поиска
// помечаются устаревшими; сигналы за LIVE.debounceMs склеиваются. Приложение
// ушло в фон — поток закрываем, вернулось — подключаемся и перечитываем
// (сигналы могли пропасть).
// Без потока экраны опрашивают сервер раз в LIVE.appFallbackPollMs. На экране
// ничего не добавляется.
import { type LiveSignal, startLiveStream } from "@rasrochka/api-client";
import { apiBaseUrl } from "@rasrochka/app-shell";
import { LIVE } from "@rasrochka/rules";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { liveFetch } from "./live-fetch";
import { keys } from "./queries";
import { app, demoOffline } from "./session";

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
  return () => {
    watchers.delete(notify);
  };
}

/** Шаг опроса экранов с живыми данными: редкий при потоке, обычный без него. */
export function useLivePollMs(): number {
  const live = useSyncExternalStore(
    subscribe,
    () => connected,
    () => connected,
  );
  return live ? LIVE.livePollMs : LIVE.appFallbackPollMs;
}

// ------------------------------------------------------------- обновление

/** «Сегодня», касса и открытая карточка договора — заново, договоры для поиска — устаревшими. */
export function invalidateLive(client: QueryClient, orgId: string): void {
  void client.invalidateQueries({ queryKey: keys.today(orgId) });
  void client.invalidateQueries({ queryKey: keys.cash(orgId) });
  void client.invalidateQueries({ queryKey: ["business", orgId, "reports"] });
  void client.invalidateQueries({ queryKey: ["business", orgId, "forecast"] });
  void client.invalidateQueries({ queryKey: ["business", orgId, "contract"] });
  // Договоры для поиска — все страницы магазина, а вкладка «Найти» остаётся
  // смонтированной: не грузим их на каждый платёж, перечитаются при следующем
  // запросе экрана.
  void client.invalidateQueries({ queryKey: keys.contracts(orgId), refetchType: "none" });
}

// --------------------------------------------------------------- компонент

/** Поток магазина `orgId`; ставится внутри входа, когда магазин выбран. */
export function LiveEvents({ orgId }: { orgId: string }) {
  const client = useQueryClient();

  useEffect(() => {
    let stop: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let wasPaused = false;
    const refresh = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      invalidateLive(client, orgId);
    };
    const onSignal = (_signal: LiveSignal) => {
      // Склеиваем: десять платежей подряд — одно обновление экрана.
      if (timer !== null) return;
      timer = setTimeout(refresh, LIVE.debounceMs);
    };
    const start = () => {
      if (stop !== null) return;
      // Вернулись из фона: пока потока не было, сигналы терялись.
      if (wasPaused) refresh();
      stop = startLiveStream({
        url: `${apiBaseUrl()}/v1/org/events`,
        token: app.session.accessTokenForRequest,
        refresh: app.session.refreshAccess,
        onSignal,
        onLive: setConnected,
        retryMs: LIVE.retryMs,
        heartbeatSec: LIVE.heartbeatSec,
        fetch: liveFetch,
      });
    };
    const pause = () => {
      if (stop === null) return;
      stop();
      stop = null;
      wasPaused = true;
      // Обновление и так будет при возврате — в фоне не перечитываем.
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    // В фоне поток не держим (батарея, а iOS всё равно усыпит соединение);
    // в демо «Представить, что нет сети» — тоже. «inactive» на iOS (шторка,
    // звонок, переключатель приложений) — не фон: поток не рвём.
    const sync = () =>
      AppState.currentState !== "background" && !demoOffline.get() ? start() : pause();
    sync();
    const appState = AppState.addEventListener("change", sync);
    const offDemo = demoOffline.subscribe(sync);
    return () => {
      appState.remove();
      offDemo();
      if (timer !== null) clearTimeout(timer);
      stop?.();
      stop = null;
    };
    // Другой магазин — другой поток (токен уже с новым магазином).
  }, [client, orgId]);

  return null;
}
