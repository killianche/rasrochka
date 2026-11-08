// Ошибка раздела (цикл 13, разбор «Нет сети»): кусок сборки не загрузился без
// сети или раздел упал — вместо английского «Something went wrong» роутера наша
// карточка с «Повторить»; связь вернулась — повторяет сама.
import { t } from "@rasrochka/texts";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { RotateCw, TriangleAlert, WifiOff } from "@/components/ui/icons";
import { useOnline } from "@/lib/online";
import { StateCard } from "./state-card";

export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  const online = useOnline();
  const retry = useRef(() => {
    reset();
    void router.invalidate();
  });
  const wasOffline = useRef(!online);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (wasOffline.current) {
      wasOffline.current = false;
      retry.current();
    }
  }, [online]);
  return (
    <StateCard
      icon={online ? TriangleAlert : WifiOff}
      title={online ? t.states.error.loadFailed : t.network.offline}
      action={
        <Button onClick={() => retry.current()}>
          <RotateCw aria-hidden="true" />
          {t.network.retry}
        </Button>
      }
    >
      <p>{online ? t.common.somethingWrongRetry : t.network.noData}</p>
    </StateCard>
  );
}
