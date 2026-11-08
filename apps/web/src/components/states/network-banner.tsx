// Нет сети — спокойная плашка (08 §2.1): «Нет связи — показаны данные на 14:32».
import { formatTime, t } from "@rasrochka/texts";
import { WifiOff } from "@/components/ui/icons";
import { useOnline } from "@/lib/online";

export function OfflineBanner({ dataUpdatedAt }: { dataUpdatedAt?: number }) {
  const online = useOnline();
  if (online) return null;
  const text =
    dataUpdatedAt !== undefined && dataUpdatedAt > 0
      ? t.states.offline.dataAt(formatTime(new Date(dataUpdatedAt)))
      : t.states.offline.noData;
  return (
    <div
      role="status"
      className="flex min-h-touch items-center gap-sm rounded-full bg-warning-soft px-lg text-small-strong text-warning-ink"
    >
      <WifiOff className="size-icon-sm" aria-hidden="true" />
      {text}
    </div>
  );
}
