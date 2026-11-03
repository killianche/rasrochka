// Ошибка загрузки: что случилось простыми словами и «Повторить».
import { RotateCw, ServerCrash, TriangleAlert, WifiOff } from "lucide-react";
import { ApiFailure } from "@/api/errors";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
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
      title={offline ? "Нет связи" : "Не удалось загрузить"}
      action={
        <Button onClick={onRetry} disabled={retrying}>
          {retrying ? <Spinner /> : <RotateCw aria-hidden="true" />}
          Повторить
        </Button>
      }
    >
      <p>{failure?.message ?? "Что-то пошло не так. Повторите"}</p>
    </StateCard>
  );
}
