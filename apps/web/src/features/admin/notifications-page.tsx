// Админка → «Журнал уведомлений» (06 §5 «наблюдаемость», E1.7, D-134). Две
// вкладки: «Отправки» — push и SMS только метаданными (код, канал, итог,
// магазин, время; ни текста, ни номера, ни получателя), фильтры канала, итога
// и магазина (?orgId= из карточки магазина); «SMS по магазинам» — сколько ушло
// за месяц.
import { businessToday, webPath } from "@rasrochka/rules";
import { formatDateTime, formatMonth, t } from "@rasrochka/texts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import {
  type AdminNotificationsFilter,
  type AdminNotificationsList,
  adminNotificationsOptions,
  adminSmsUsageOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { ScrollText, X } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";

const N = t.admin.notifications;
const UUID = /^[0-9a-f-]{36}$/i;

type Tab = keyof typeof N.tabs;

export function AdminNotificationsPage() {
  const [tab, setTab] = useState<Tab>("journal");
  return (
    <Page title={t.sections["admin-notifications"].title}>
      <div className="flex flex-col gap-lg">
        <p className="text-small text-mute">{N.lead}</p>
        <Segmented
          legend={t.sections["admin-notifications"].title}
          options={(Object.keys(N.tabs) as Tab[]).map((key) => ({ key, label: N.tabs[key] }))}
          value={tab}
          onChange={setTab}
          className="self-start"
        />
        {tab === "journal" ? <Journal /> : <SmsUsage />}
      </div>
    </Page>
  );
}

/** «2026-11», «2026-10», … — n месяцев от дня назад. */
function lastMonths(day: string, n: number): string[] {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

const label = (map: Record<string, string>, key: string | null) =>
  key === null ? "" : (map[key] ?? key);

function Journal() {
  const search = useSearch({ strict: false }) as { orgId?: string };
  const orgId = search.orgId && UUID.test(search.orgId) ? search.orgId : null;
  const [channel, setChannel] = useState("all");
  const [status, setStatus] = useState("all");
  const filter = {
    ...(channel === "all" ? {} : { channel }),
    ...(status === "all" ? {} : { status }),
    ...(orgId ? { orgId } : {}),
  } as Omit<AdminNotificationsFilter, "before">;
  const journal = useInfiniteQuery(adminNotificationsOptions(filter));
  const items = journal.data?.pages.flatMap((p) => p.items) ?? [];
  const orgName = orgId ? items.find((i) => i.org?.id === orgId)?.org?.name : undefined;
  return (
    <>
      <ChoiceChips
        legend={N.channelLabel}
        value={channel}
        onChange={setChannel}
        options={Object.entries(N.channels).map(([value, l]) => ({ value, label: l }))}
      />
      <ChoiceChips
        legend={N.statusLabel}
        value={status}
        onChange={setStatus}
        options={Object.entries(N.statuses).map(([value, l]) => ({ value, label: l }))}
      />
      {orgId ? (
        <div className="flex flex-wrap items-center gap-sm">
          <span className="rounded-full bg-brand-soft px-lg py-xs text-small-strong text-brand-soft-ink">
            {N.orgFilter(orgName)}
          </span>
          <Link
            to={webPath("admin-notifications") as string}
            className="flex min-h-touch items-center gap-xs text-small text-mute hover:text-ink"
          >
            <X className="size-icon-sm" aria-hidden="true" />
            {N.allOrgs}
          </Link>
        </div>
      ) : null}
      {journal.data === undefined ? (
        journal.isError ? (
          <ErrorState
            error={journal.error}
            onRetry={() => void journal.refetch()}
            retrying={journal.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : items.length === 0 ? (
        <StateCard icon={ScrollText} title={N.emptyTitle}>
          <p>{N.emptyText}</p>
        </StateCard>
      ) : (
        <>
          <ol className="flex flex-col overflow-hidden card">
            {items.map((item) => (
              <JournalRow key={item.id} item={item} showOrg={!orgId} />
            ))}
          </ol>
          {journal.hasNextPage ? (
            <Button
              variant="soft"
              className="self-start"
              disabled={journal.isFetchingNextPage}
              onClick={() => void journal.fetchNextPage()}
            >
              {journal.isFetchingNextPage ? <Spinner /> : null}
              {N.showMore}
            </Button>
          ) : null}
          {journal.isFetchNextPageError ? (
            <p className="text-small text-danger-ink">{t.common.notLoadedRetry}</p>
          ) : null}
        </>
      )}
    </>
  );
}

type Item = AdminNotificationsList["items"][number];

function JournalRow({ item, showOrg }: { item: Item; showOrg: boolean }) {
  const failed = item.status === "failed";
  return (
    <li className="flex flex-col gap-xxs border-b border-hairline px-lg py-md last:border-b-0">
      <span className="text-body">
        {N.codes[item.code] ?? (item.code.startsWith("contract.") ? N.codeContract : item.code)}
        <span className="text-mute">{` · ${label(N.channels, item.channel)}`}</span>
        {item.org && showOrg ? (
          <>
            {" · "}
            <Link
              to={webPath("admin-org")}
              params={{ orgId: item.org.id }}
              className="text-brand underline-offset-4 hover:underline"
            >
              {item.org.name}
            </Link>
          </>
        ) : null}
      </span>
      <span className={failed ? "text-small text-danger-ink" : "text-small text-mute"}>
        {label(N.statuses, item.status)}
        {item.error ? ` — ${label(N.errors, item.error)}` : ""}
        {` · ${formatDateTime(item.sentAt ?? item.scheduledFor)}`}
        {item.attempts > 1 ? ` · ${N.attempts(item.attempts)}` : ""}
      </span>
    </li>
  );
}

function SmsUsage() {
  // Этот месяц и два прошлых: счёт за SMS — помесячно (06 §6).
  const months = lastMonths(businessToday(), 3);
  const [month, setMonth] = useState(months[0] as string);
  const usage = useQuery(adminSmsUsageOptions(month));
  const year = Number(months[0]?.slice(0, 4));
  return (
    <>
      <ChoiceChips
        legend={N.smsMonth}
        value={month}
        onChange={setMonth}
        options={months.map((m) => ({ value: m, label: formatMonth(m, year) }))}
      />
      {usage.data === undefined ? (
        usage.isError ? (
          <ErrorState
            error={usage.error}
            onRetry={() => void usage.refetch()}
            retrying={usage.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : usage.data.items.length === 0 ? (
        <StateCard icon={ScrollText} title={N.smsEmpty}>
          <p>{N.smsEmptyText}</p>
        </StateCard>
      ) : (
        <>
          <p className="text-body-strong tabular">{N.smsTotal(usage.data.total)}</p>
          <ol className="flex flex-col overflow-hidden card">
            {usage.data.items.map((row) => (
              <li
                key={row.org.id}
                className="flex items-center justify-between gap-md border-b border-hairline px-lg py-md last:border-b-0"
              >
                <Link
                  to={webPath("admin-org")}
                  params={{ orgId: row.org.id }}
                  className="text-body text-brand underline-offset-4 hover:underline"
                >
                  {row.org.name}
                </Link>
                <span className="text-small tabular">
                  {N.smsSent(row.sent)}
                  {row.failed > 0 ? (
                    <span className="text-danger-ink">{` · ${N.smsFailed(row.failed)}`}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
