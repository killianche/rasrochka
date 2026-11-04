// Админка → «Обзор» (08 §3): простые числа — сколько заявок ждёт проверки и
// сколько магазинов работает. Подробности — в «Магазинах».
import { formatDateTime, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { adminOverviewOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { ORGS_PATH } from "./words";

export function AdminOverviewPage() {
  const overview = useQuery(adminOverviewOptions());
  const data = overview.data;
  return (
    <Page title={t.sections["admin-overview"].title}>
      {data === undefined ? (
        overview.isError ? (
          <ErrorState
            error={overview.error}
            onRetry={() => void overview.refetch()}
            retrying={overview.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        <div className="flex flex-col gap-lg">
          <Link
            to={ORGS_PATH}
            search={{ filter: "pending" }}
            className="flex flex-col gap-xxs rounded-lg bg-surface p-xl hover:bg-surface-pressed"
          >
            <span className="text-body text-mute">{t.admin.overview.pending}</span>
            <span className="text-display tabular">{data.orgs.pending}</span>
            <span className="text-small text-mute">
              {data.oldestPendingAt
                ? t.admin.overview.oldestSince(formatDateTime(data.oldestPendingAt))
                : t.admin.overview.noPending}
            </span>
          </Link>
          <dl className="grid gap-md sm:grid-cols-3">
            <Tile label={t.admin.overview.active} value={data.orgs.active} />
            <Tile label={t.admin.overview.blocked} value={data.orgs.blocked} />
            <Tile label={t.admin.overview.rejected} value={data.orgs.rejected} />
          </dl>
        </div>
      )}
    </Page>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-xxs rounded-lg bg-surface p-lg">
      <dt className="text-small text-mute">{label}</dt>
      <dd className="text-title tabular">{value}</dd>
    </div>
  );
}
