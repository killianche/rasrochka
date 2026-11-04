// Загрузка: скелетон в форме будущего экрана — заголовок и строки таблицы 52 px.
import { t } from "@rasrochka/texts";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div
      role="status"
      aria-label={t.states.loading}
      aria-busy="true"
      className="flex flex-col gap-xxl"
    >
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
