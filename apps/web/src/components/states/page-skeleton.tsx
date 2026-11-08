// Загрузка: скелетон в форме будущего экрана — заголовок и строки таблицы 52 px.
// Дольше NETWORK.slowAfterMs — строка «Медленная связь — ещё загружаем» (цикл 13).
import { NETWORK } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), NETWORK.slowAfterMs);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      aria-label={slow ? t.network.slow : t.states.loading}
      aria-busy="true"
      className="flex flex-col gap-xxl"
    >
      {slow ? <p className="text-small text-mute">{t.network.slow}</p> : null}
      <Skeleton className="h-(--line-height-title) w-56 rounded-md" />
      <div className="flex flex-col">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex h-row items-center gap-md border-b border-hairline">
            <Skeleton className="size-icon-md rounded-full" />
            <Skeleton className="h-xl w-56" />
            <Skeleton className="ml-auto h-xl w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
