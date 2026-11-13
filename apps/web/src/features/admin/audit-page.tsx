// Админка → «Аудит» (12 §5 /admin/audit): журнал только для чтения, новые
// сверху, фильтр по магазину (из карточки магазина — ?orgId=…). Подряд
// одинаковые события одного человека — одной строкой «· 12 раз» с раскрытием
// (цикл 11, Б-4); коды — словами (t.domain.auditAction, тест API audit-words).
import { webPath } from "@rasrochka/rules";
import { formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { type AdminAuditPage as AuditPage, adminAuditOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { ScrollText, X } from "@/components/ui/icons";
import { actionLabel, groupAudit } from "./words";

const UUID = /^[0-9a-f-]{36}$/i;

export function AdminAuditPage() {
  const search = useSearch({ strict: false }) as { orgId?: string; action?: string };
  const orgId = search.orgId && UUID.test(search.orgId) ? search.orgId : null;
  // Вид действия (разбор цикла 8, П-6): начало кода — «admin.», «contract.»…
  const action = search.action && search.action in t.admin.audit.kinds ? search.action : null;
  const navigate = useNavigate();
  const audit = useInfiniteQuery(adminAuditOptions(orgId, action));
  const items = audit.data?.pages.flatMap((p) => p.items) ?? [];
  const orgName = orgId ? items.find((i) => i.org?.id === orgId)?.org?.name : undefined;

  return (
    <Page title={t.sections["admin-audit"].title}>
      <div className="flex flex-col gap-lg">
        <p className="text-small text-mute">{t.admin.audit.lead}</p>
        <ChoiceChips
          legend={t.admin.audit.kindLabel}
          value={action ?? "all"}
          onChange={(v) =>
            void navigate({
              to: webPath("admin-audit") as string,
              search: { ...(orgId ? { orgId } : {}), ...(v === "all" ? {} : { action: v }) },
            })
          }
          options={Object.entries(t.admin.audit.kinds).map(([value, label]) => ({ value, label }))}
        />
        {orgId ? (
          <div className="flex flex-wrap items-center gap-sm">
            <span className="rounded-full bg-brand-soft px-lg py-xs text-small-strong text-brand-soft-ink">
              {t.admin.audit.orgFilter(orgName)}
            </span>
            <Link
              to={webPath("admin-audit") as string}
              className="flex min-h-touch items-center gap-xs text-small text-mute hover:text-ink"
            >
              <X className="size-icon-sm" aria-hidden="true" />
              {t.admin.audit.allOrgs}
            </Link>
          </div>
        ) : null}
        {audit.data === undefined ? (
          audit.isError ? (
            <ErrorState
              error={audit.error}
              onRetry={() => void audit.refetch()}
              retrying={audit.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : items.length === 0 ? (
          <StateCard icon={ScrollText} title={t.admin.audit.emptyTitle}>
            <p>{t.admin.audit.emptyText}</p>
          </StateCard>
        ) : (
          <>
            <ol className="flex flex-col overflow-hidden card">
              {groupAudit(items).map((group) => (
                <AuditGroup key={group[0]?.id} group={group} showOrg={!orgId} />
              ))}
            </ol>
            {audit.hasNextPage ? (
              <Button
                variant="soft"
                className="self-start"
                disabled={audit.isFetchingNextPage}
                onClick={() => void audit.fetchNextPage()}
              >
                {audit.isFetchingNextPage ? <Spinner /> : null}
                {t.admin.audit.showMore}
              </Button>
            ) : null}
            {audit.isFetchNextPageError ? (
              <p className="text-small text-danger-ink">{t.common.notLoadedRetry}</p>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}

type AuditItem = AuditPage["items"][number];

function AuditRow({ item, showOrg, times }: { item: AuditItem; showOrg: boolean; times?: number }) {
  return (
    <>
      <span className="text-body">
        {actionLabel(item.action)}
        {times ? (
          <span className="text-mute tabular">{` · ${t.admin.audit.times(times)}`}</span>
        ) : null}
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
      <span className="text-small text-mute">
        {formatDateTime(item.at)}
        {item.actor.phone
          ? ` · ${item.actor.displayName ?? formatPhoneE164(item.actor.phone)}`
          : ""}
        {item.actor.platformRole ? t.admin.audit.platform : ""}
      </span>
      {typeof item.meta.reason === "string" ? (
        <span className="text-small">{t.common.reasonQuoted(item.meta.reason)}</span>
      ) : null}
    </>
  );
}

/** Одно событие — строка; несколько одинаковых подряд — строка «· N раз» и раскрытие. */
function AuditGroup({ group, showOrg }: { group: AuditItem[]; showOrg: boolean }) {
  const [open, setOpen] = useState(false);
  const head = group[0] as AuditItem;
  const row = "flex flex-col gap-xxs border-b border-hairline px-lg py-md last:border-b-0";
  if (group.length === 1) {
    return (
      <li className={row}>
        <AuditRow item={head} showOrg={showOrg} />
      </li>
    );
  }
  const first = group.at(-1) as AuditItem;
  return (
    <li className={row}>
      <AuditRow item={head} showOrg={showOrg} times={group.length} />
      <span className="text-small text-mute tabular">
        {t.admin.audit.span(formatDateTime(first.at), formatDateTime(head.at))}
      </span>
      <Button
        variant="link"
        className="min-h-touch self-start"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? t.common.collapse : t.admin.audit.expand(group.length)}
      </Button>
      {open ? (
        <ol className="flex flex-col border-t border-hairline">
          {group.map((item) => (
            <li key={item.id} className="flex flex-col gap-xxs py-xs">
              <span className="text-small text-mute">
                {formatDateTime(item.at)}
                {item.actor.phone
                  ? ` · ${item.actor.displayName ?? formatPhoneE164(item.actor.phone)}`
                  : ""}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </li>
  );
}
