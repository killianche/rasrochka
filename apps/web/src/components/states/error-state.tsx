// Ошибка загрузки: что случилось простыми словами и «Повторить». Сама
// повторяет (цикл 13): связь вернулась — сразу; сервер не отвечает — раз в
// минуту, пока экран открыт; 429 — через Retry-After.
import { t } from "@rasrochka/texts";
import { useEffect, useRef } from "react";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { RotateCw, ServerCrash, TriangleAlert, WifiOff } from "@/components/ui/icons";
import { useOnline } from "@/lib/online";
import { StateCard } from "./state-card";

const SERVER_RETRY_MS = 60_000;

export function ErrorState({
  error,
  onRetry,
  retrying = false,
}: {
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
}) {
  const failure = error instanceof ApiFailure ? error : null;
  const online = useOnline();
  const offline = failure?.kind === "offline" || !online;
  const kind = failure?.kind ?? null;
  const retryAfterSec = failure?.retryAfterSec ?? null;
  // Экраны передают новую стрелку на каждом рисовании — держим последнюю в ref,
  // чтобы повтор не запускался заново от каждого рисования.
  const retryRef = useRef(onRetry);
  retryRef.current = onRetry;
  useEffect(() => {
    if (kind === "offline" && online) retryRef.current();
  }, [kind, online]);
  useEffect(() => {
    if (kind !== "unavailable" && kind !== "rate_limited") return;
    const ms = kind === "rate_limited" && retryAfterSec ? retryAfterSec * 1000 : SERVER_RETRY_MS;
    const timer = setTimeout(() => retryRef.current(), ms);
    return () => clearTimeout(timer);
  }, [kind, retryAfterSec]);
  const icon = offline ? WifiOff : failure?.kind === "unavailable" ? ServerCrash : TriangleAlert;
  return (
    <StateCard
      icon={icon}
      art={offline ? "offline" : undefined}
      title={offline ? t.network.offline : t.states.error.loadFailed}
      action={
        <Button onClick={onRetry} disabled={retrying}>
          {retrying ? <Spinner /> : <RotateCw aria-hidden="true" />}
          {t.common.retry}
        </Button>
      }
    >
      <p>
        {offline
          ? t.network.noData
          : kind === "unavailable"
            ? t.network.serverDown
            : (failure?.message ?? t.common.somethingWrongRetry)}
      </p>
    </StateCard>
  );
}
