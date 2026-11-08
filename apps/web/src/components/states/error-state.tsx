// Ошибка загрузки: что случилось простыми словами и «Повторить».
import { t } from "@rasrochka/texts";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { RotateCw, ServerCrash, TriangleAlert, WifiOff } from "@/components/ui/icons";
import { StateCard } from "./state-card";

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
  const offline = failure?.kind === "offline";
  const icon = offline ? WifiOff : failure?.kind === "unavailable" ? ServerCrash : TriangleAlert;
  return (
    <StateCard
      icon={icon}
      title={offline ? t.states.error.offline : t.states.error.loadFailed}
      action={
        <Button onClick={onRetry} disabled={retrying}>
          {retrying ? <Spinner /> : <RotateCw aria-hidden="true" />}
          {t.common.retry}
        </Button>
      }
    >
      <p>{failure?.message ?? t.common.somethingWrongRetry}</p>
    </StateCard>
  );
}
