// Уведомление в открытом кабинете о новой заявке (D-122, D-124; push — с
// E1.7): живой поток магазина (0048) и опрос перечитывают счётчик «Заявок»;
// когда он вырос — плашка «Новая заявка · Открыть» над экраном. На самих
// «Заявках» плашки нет — список и так обновился. Первый показ счётчика после
// входа — не новость: плашка только на рост во время работы.
import { webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { requestsSummaryQueryOptions } from "@/api/adapter";
import { buttonVariants } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Inbox, X } from "@/components/ui/icons";
import { useLivePollMs } from "@/features/live/live-events";

const R = t.requests.cabinet;

export function NewRequestNotice() {
  const canView = useCan("requests.view");
  return canView ? <Notice /> : null;
}

function Notice() {
  const poll = useLivePollMs();
  const { data } = useQuery({ ...requestsSummaryQueryOptions(), refetchInterval: poll });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onRequests = pathname.startsWith(webPath("requests"));
  const seen = useRef<number | null>(null);
  const [fresh, setFresh] = useState(0);
  const count = data?.unhandled;
  useEffect(() => {
    if (count === undefined) return;
    const before = seen.current;
    seen.current = count;
    if (before !== null && count > before) setFresh((n) => n + (count - before));
  }, [count]);
  useEffect(() => {
    if (onRequests) setFresh(0);
  }, [onRequests]);
  if (fresh === 0 || onRequests) return null;
  return (
    <div
      role="status"
      data-testid="new-request-notice"
      className="flex items-center gap-sm rounded-lg bg-brand-soft px-lg py-sm text-small text-brand-soft-ink"
    >
      <Inbox className="size-icon-sm shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-small-strong">{R.notice(fresh)}</span>
      <Link
        to={webPath("requests") as string}
        onClick={() => setFresh(0)}
        className={buttonVariants({ variant: "soft", size: "sm" })}
      >
        {R.noticeOpen}
      </Link>
      <IconButton label={R.noticeClose} onClick={() => setFresh(0)}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  );
}
