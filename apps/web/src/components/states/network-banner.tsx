// Плашка связи кабинета (08 §2.1, цикл 13) — одна на все экраны, в рамке
// (app-layout, auth-layout). Что сказать — общая логика screenNetwork
// (@rasrochka/offline), та же у приложений; слова — t.network.
//   Нет сети:        «Нет сети — показываем сохранённое, обновлено в 14:05»
//   Сервер молчит:   «Сервер не отвечает. Повторим сами через минуту» + «Повторить»
//   Связь вернулась: экран обновляется сам, на 3 с — «Связь появилась — данные обновлены».
import { screenNetwork } from "@rasrochka/offline";
import { formatTime, t } from "@rasrochka/texts";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { RotateCw, ServerCrash, Wifi, WifiOff } from "@/components/ui/icons";
import { useOnline } from "@/lib/online";

const SERVER_RETRY_MS = 60_000;
const BACK_SHOWN_MS = 3_000;

/** Снимок запросов на экране: строка, чтобы useSyncExternalStore сравнивал по значению. */
function useScreenQueries(): string {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  return useSyncExternalStore(
    (listener) => cache.subscribe(listener),
    () =>
      JSON.stringify(
        cache
          .getAll()
          .filter((q) => q.getObserversCount() > 0)
          .map((q) => ({
            dataUpdatedAt: q.state.data === undefined ? 0 : q.state.dataUpdatedAt,
            errorKind: q.state.error instanceof ApiFailure ? q.state.error.kind : null,
            service: (q.queryKey[0] as { _id?: string } | undefined)?._id === "getMe",
          })),
      ),
    () => "[]",
  );
}

export function NetworkBanner() {
  const online = useOnline();
  const client = useQueryClient();
  const net = screenNetwork(online, JSON.parse(useScreenQueries()));
  const [back, setBack] = useState(false);
  const wasOffline = useRef(!online);

  // Связь вернулась — экран обновляется сам, без перезагрузки страницы.
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    void client.refetchQueries({ type: "active" });
    setBack(true);
    const timer = setTimeout(() => setBack(false), BACK_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [online, client]);

  // Сервер не отвечает — повторяем сами раз в минуту, пока экран открыт.
  useEffect(() => {
    if (net.mode !== "server") return;
    const timer = setInterval(
      () => void client.refetchQueries({ type: "active" }),
      SERVER_RETRY_MS,
    );
    return () => clearInterval(timer);
  }, [net.mode, client]);

  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    void client.refetchQueries({ type: "active" }).finally(() => setRetrying(false));
  };

  if (net.mode === null) {
    return back ? (
      <p
        role="status"
        className="flex min-h-touch items-center gap-sm rounded-full bg-brand-soft px-lg text-small-strong text-brand-soft-ink"
      >
        <Wifi className="size-icon-sm" aria-hidden="true" />
        {t.network.back}
      </p>
    ) : null;
  }
  const time = net.updatedAt === null ? null : formatTime(new Date(net.updatedAt));
  const text =
    net.mode === "server" ? t.network.serverDown : time ? t.network.saved(time) : t.network.noData;
  const Icon = net.mode === "server" ? ServerCrash : WifiOff;
  return (
    <div
      role="status"
      className="flex min-h-touch flex-wrap items-center gap-x-sm gap-y-xs rounded-lg bg-warning-soft px-lg py-xs text-small-strong text-warning-ink"
    >
      <Icon className="size-icon-sm shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{text}</span>
      {net.mode === "server" ? (
        <Button size="sm" variant="ghost" onClick={retry} disabled={retrying}>
          {retrying ? <Spinner /> : <RotateCw aria-hidden="true" />}
          {t.network.retry}
        </Button>
      ) : null}
    </div>
  );
}
