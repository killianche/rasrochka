// Счётчик у пункта меню «Заявки» (D-107): сколько заявок покупателей ещё не
// обработано. Ноль — счётчика нет. Перечитывается живым потоком магазина и
// опросом (useLivePollMs); для диктора — словами («3 новые заявки»).
import { t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import type { SectionId } from "@/access/sections";
import { requestsSummaryQueryOptions } from "@/api/adapter";
import { useLivePollMs } from "@/features/live/live-events";
import { cn } from "@/lib/utils";

/** Счётчик раздела; у разделов без счётчика — ничего. */
export function SectionBadge({ id, className }: { id: SectionId; className?: string }) {
  return id === "requests" ? <RequestsBadge {...(className ? { className } : {})} /> : null;
}

function RequestsBadge({ className }: { className?: string }) {
  const poll = useLivePollMs();
  const { data } = useQuery({ ...requestsSummaryQueryOptions(), refetchInterval: poll });
  const n = data?.unhandled ?? 0;
  if (n === 0) return null;
  return (
    <>
      <span className="sr-only">{`, ${t.requests.cabinet.badge(n)}`}</span>
      <span
        aria-hidden="true"
        data-testid="requests-badge"
        className={cn(
          "inline-grid min-w-icon-md place-items-center rounded-full bg-brand px-xxs text-caption text-on-brand tabular",
          className,
        )}
      >
        {n}
      </span>
    </>
  );
}
