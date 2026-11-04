// «Договоры» (03 п. 1.11, 08 §3, E1.5): поиск по номеру, ФИО и цифрам
// телефона; фильтры — статус, есть просрочка, кто оформил, период оформления.
// Всё — в адресе страницы (contract-filters.ts). 390 — фильтры за кнопкой
// «Фильтры», 1440 — в строку над списком. «Новый договор» — тем, кому можно.
import { formatRub } from "@rasrochka/core";
import { CONTRACT_STATUSES } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronRight, FileText, Plus, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ContractStatusFilter,
  contractsQueryOptions,
  orgMembersQueryOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Chips } from "@/features/calculator/fields";
import { fullName } from "@/features/clients/client-form";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { type ContractsSearch, filtersOf, hasFilters } from "./contract-filters";
import { StatusBadge } from "./parts";

const L = t.contracts.list;
/** В фильтре — статусы, которые бывают в фазе 1. */
const FILTERS = CONTRACT_STATUSES.filter((s) =>
  ["draft", "awaiting_signature", "active", "completed", "cancelled"].includes(s),
) as ContractStatusFilter[];

const selectClass =
  "h-input w-full rounded-md border border-field-edge bg-canvas px-lg text-body text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand";

export function ContractsPage() {
  const canCreate = useCan("contracts.create");
  const me = useMe();
  const search = useSearch({ strict: false }) as ContractsSearch;
  const navigate = useNavigate();
  const set = (patch: Partial<ContractsSearch>) =>
    void navigate({
      to: sectionById("contracts").path as string,
      search: ((prev: ContractsSearch) => {
        const next: Record<string, unknown> = { ...prev, ...patch };
        for (const k of Object.keys(next)) {
          if (next[k] === undefined || next[k] === "") delete next[k];
        }
        return next;
      }) as never,
      replace: true,
    });
  const [text, setText] = useState(search.q ?? "");
  const [open, setOpen] = useState(hasFilters(search));
  const panelId = useId();
  useEffect(() => {
    const id = setTimeout(() => {
      if ((search.q ?? "") !== text.trim()) set({ q: text.trim() || undefined });
    }, 300);
    return () => clearTimeout(id);
  });
  const members = useQuery(orgMembersQueryOptions());
  const contracts = useInfiniteQuery(contractsQueryOptions(filtersOf(search)));
  const items = contracts.data?.pages.flatMap((p) => p.items);
  const total = contracts.data?.pages[0]?.total ?? 0;
  const filtered = Boolean(search.q) || hasFilters(search);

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
          <Button
            variant="soft"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            <SlidersHorizontal className="size-icon-md" aria-hidden="true" />
            {L.filters}
          </Button>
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
        <div id={panelId} className={cn("flex-col gap-lg lg:flex", open ? "flex" : "hidden")}>
          <Chips
            legend={L.statusFilter}
            items={[
              { key: "all", label: L.allStatuses },
              ...FILTERS.map((s) => ({ key: s, label: t.contracts.status[s] })),
            ]}
            value={search.status ?? "all"}
            onChange={(key) =>
              set({ status: key === "all" ? undefined : (key as ContractStatusFilter) })
            }
          />
          <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <label className="flex min-h-touch cursor-pointer items-center gap-sm text-body">
              <input
                type="checkbox"
                checked={search.overdue === "1"}
                onChange={(e) => set({ overdue: e.target.checked ? "1" : undefined })}
                className="size-icon-md accent-brand"
              />
              {L.overdueOnly}
            </label>
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${panelId}-seller`}>{L.seller}</Label>
              <select
                id={`${panelId}-seller`}
                className={selectClass}
                value={search.seller ?? ""}
                onChange={(e) => set({ seller: e.target.value || undefined })}
              >
                <option value="">{L.allSellers}</option>
                <option value={me.userId}>{L.mine}</option>
                {(members.data?.items ?? [])
                  .filter((m) => m.userId !== me.userId)
                  .map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name ?? t.domain.role[m.role]}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${panelId}-from`}>{L.from}</Label>
              <Input
                id={`${panelId}-from`}
                type="date"
                value={search.from ?? ""}
                onChange={(e) => set({ from: e.target.value || undefined })}
              />
            </div>
            <div className="flex flex-col gap-xs">
              <Label htmlFor={`${panelId}-to`}>{L.to}</Label>
              <Input
                id={`${panelId}-to`}
                type="date"
                value={search.to ?? ""}
                onChange={(e) => set({ to: e.target.value || undefined })}
              />
            </div>
          </div>
          {hasFilters(search) ? (
            <Button
              variant="link"
              className="self-start"
              onClick={() =>
                set({
                  status: undefined,
                  overdue: undefined,
                  seller: undefined,
                  from: undefined,
                  to: undefined,
                })
              }
            >
              {L.reset}
            </Button>
          ) : null}
        </div>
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
                          c.status === "active"
                            ? L.left(formatRub(BigInt(c.remainingKop)))
                            : L.total_(formatRub(BigInt(c.totalKop))),
                          c.overdueKop > 0
                            ? L.overdueDays(
                                formatRub(BigInt(c.overdueKop)),
                                t.today.overdueDays(c.overdueDays),
                              )
                            : c.nextDueDate && c.status === "active"
                              ? L.nextDue(formatDate(c.nextDueDate))
                              : null,
                          c.sellerName,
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
