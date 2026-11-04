// «Договоры» (03 §1.6, 08 §3): поиск по номеру, ФИО и цифрам телефона,
// фильтр по статусу, строка — номер, клиент, итог, следующий платёж или
// просрочка. «Новый договор» — тем, кому матрица разрешает оформлять.
import { formatRub } from "@rasrochka/core";
import { CONTRACT_STATUSES } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, FileText, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useCan } from "@/access/can";
import { type ContractStatusFilter, contractsQueryOptions } from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Chips } from "@/features/calculator/fields";
import { fullName } from "@/features/clients/client-form";
import { StatusBadge } from "./parts";

const L = t.contracts.list;
/** В фильтре — статусы, которые бывают в фазе 1. */
const FILTERS = CONTRACT_STATUSES.filter((s) =>
  ["draft", "awaiting_signature", "active", "cancelled"].includes(s),
) as ContractStatusFilter[];

export function ContractsPage() {
  const canCreate = useCan("contracts.create");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ContractStatusFilter | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const contracts = useInfiniteQuery(contractsQueryOptions(q, status));
  const items = contracts.data?.pages.flatMap((p) => p.items);
  const total = contracts.data?.pages[0]?.total ?? 0;
  const filtered = q !== "" || status !== null;

  return (
    <Page title={t.sections.contracts.title}>
      <div className="flex flex-col gap-lg">
        <div className="flex flex-wrap items-center gap-md">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-lg size-icon-md -translate-y-1/2 text-mute"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label={L.searchLabel}
              placeholder={L.searchPlaceholder}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="pl-xxxl"
            />
          </div>
          {canCreate ? (
            <Link
              to="/contracts/new"
              search={{}}
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus className="size-icon-md" aria-hidden="true" />
              {t.contracts.newContract}
            </Link>
          ) : null}
        </div>
        <Chips
          legend={L.statusFilter}
          items={[
            { key: "all", label: L.allStatuses },
            ...FILTERS.map((s) => ({ key: s, label: t.contracts.status[s] })),
          ]}
          value={status ?? "all"}
          onChange={(key) => setStatus(key === "all" ? null : (key as ContractStatusFilter))}
        />
        {items === undefined ? (
          contracts.isError ? (
            <ErrorState
              error={contracts.error}
              onRetry={() => void contracts.refetch()}
              retrying={contracts.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : items.length === 0 ? (
          <StateCard icon={FileText} title={filtered ? L.notFoundTitle : L.emptyTitle}>
            <p>{filtered ? L.notFoundText : L.emptyText}</p>
          </StateCard>
        ) : (
          <>
            <p className="text-small text-mute" aria-live="polite">
              {L.total(total)}
            </p>
            <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
              {items.map((c) => (
                <li key={c.id} className="border-b border-hairline last:border-b-0">
                  <Link
                    to="/contracts/$contractId"
                    params={{ contractId: c.id }}
                    className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-xxs">
                      <span className="flex flex-wrap items-center gap-sm">
                        <span className="text-body-strong tabular">{c.number}</span>
                        <StatusBadge status={c.status} />
                      </span>
                      <span className="text-body">{fullName(c.client)}</span>
                      <span
                        className={
                          c.overdueKop > 0
                            ? "text-small text-danger-ink tabular"
                            : "text-small text-mute tabular"
                        }
                      >
                        {[
                          L.total_(formatRub(BigInt(c.totalKop))),
                          c.overdueKop > 0
                            ? L.overdue(formatRub(BigInt(c.overdueKop)))
                            : c.nextDueDate && c.status === "active"
                              ? L.nextDue(formatDate(c.nextDueDate))
                              : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            {contracts.hasNextPage ? (
              <Button
                variant="soft"
                onClick={() => void contracts.fetchNextPage()}
                disabled={contracts.isFetchingNextPage}
              >
                {contracts.isFetchingNextPage ? t.common.loading : L.more}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}
