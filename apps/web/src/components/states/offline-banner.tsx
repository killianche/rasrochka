// Нет сети — спокойная плашка (08 §2.1): «Нет связи — показаны данные на 14:32».
import { WifiOff } from "lucide-react";
import { useOnline } from "@/lib/online";

const timeFormat = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });

export function OfflineBanner({ dataUpdatedAt }: { dataUpdatedAt?: number }) {
  const online = useOnline();
  if (online) return null;
  const text =
    dataUpdatedAt !== undefined && dataUpdatedAt > 0
      ? `Нет связи — показаны данные на ${timeFormat.format(dataUpdatedAt)}`
      : "Нет связи. Проверьте интернет";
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
