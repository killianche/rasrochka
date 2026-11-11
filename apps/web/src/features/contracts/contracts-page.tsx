import { businessToday, CONTRACT_STATUSES, LISTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ContractStatusFilter,
  contractsQueryOptions,
  orgMembersQueryOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DateInput, Field, SearchInput, Select } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { FileText, Plus, SlidersHorizontal } from "@/components/ui/icons";
import { List } from "@/components/ui/list-row";
import { Segmented } from "@/components/ui/segmented";
import { Chips } from "@/features/calculator/fields";
import { useInstallmentTabs } from "@/features/contracts/installment-tabs";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { type ContractsSearch, filtersOf, hasFilters } from "./contract-filters";
import { ContractRow } from "./contract-row";

const L = t.contracts.list;
/** В фильтре — статусы, которые бывают в фазе 1. */
// Все статусы: без «Товар возвращён» и «Прощён» такие договоры фильтром не найти,
// а сумма по статусам не сходилась со «Все» (проверка 09.11.2026).
const FILTERS = [...CONTRACT_STATUSES] as ContractStatusFilter[];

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
  // Сколько с просрочкой — для пилюли (та же выборка, первая страница).
  const overdueCount = useInfiniteQuery(
    contractsQueryOptions({ ...filtersOf(search), overdue: true }),
  ).data?.pages[0]?.total;
  const allCount = useInfiniteQuery(contractsQueryOptions({ ...filtersOf(search), overdue: false }))
    .data?.pages[0]?.total;
  const items = contracts.data?.pages.flatMap((p) => p.items);
  const total = contracts.data?.pages[0]?.total ?? 0;
  const filtered = Boolean(search.q) || hasFilters(search);
  const more = useShowMore(items ?? [], LISTS.contractsPreview);
  const listId = useId();
  const today = businessToday();

  const tabs = useInstallmentTabs();
  return (
    <Page
      title={t.sections.contracts.title}
      {...(tabs ? { tabs } : {})}
      action={
        canCreate ? (
          <Link
            to="/contracts/new"
            search={{}}
            aria-label={t.contracts.newContract}
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="size-icon-md" aria-hidden="true" />
            {L.newShort}
          </Link>
        ) : null
      }
    >
      <div className="flex flex-col gap-lg">
        <SearchInput
          className="min-w-0 rounded-full border-hairline pr-xs shadow-card"
          aria-label={L.searchLabel}
          placeholder={L.searchPlaceholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          suffix={
            <IconButton
              tone={open || hasFilters(search) ? "brand" : "soft"}
              label={L.filtersOpen}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((v) => !v)}
              className="size-touch"
            >
              <SlidersHorizontal aria-hidden="true" />
            </IconButton>
          }
        />
        {/* Сегмент — когда есть просрочка или фильтр уже включён (снять его — здесь же). */}
        {overdueCount !== undefined &&
        allCount !== undefined &&
        (overdueCount > 0 || search.overdue === "1") ? (
          <Segmented
            legend={L.quickLegend}
            options={[
              { key: "all", label: L.allSeg, count: allCount },
              { key: "overdue", label: L.overdueSeg, count: overdueCount, danger: true },
            ]}
            value={search.overdue === "1" ? "overdue" : "all"}
            onChange={(k) => set({ overdue: k === "overdue" ? "1" : undefined })}
          />
        ) : null}
        <div id={panelId} className={cn("card flex-col gap-lg p-lg", open ? "flex" : "hidden")}>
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
          <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
            <Field id={`${panelId}-seller`} label={L.seller}>
              <Select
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
              </Select>
            </Field>
            <Field id={`${panelId}-from`} label={L.from}>
              <DateInput
                value={search.from ?? ""}
                onValueChange={(v) => set({ from: v || undefined })}
              />
            </Field>
            <Field id={`${panelId}-to`} label={L.to}>
              <DateInput
                value={search.to ?? ""}
                onValueChange={(v) => set({ to: v || undefined })}
              />
            </Field>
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
          <StateCard
            icon={FileText}
            art="contract"
            {...(filtered ? {} : { art: "box" as const })}
            title={filtered ? L.notFoundTitle : L.emptyTitle}
          >
            <p>{filtered ? L.notFoundText : L.emptyText}</p>
          </StateCard>
        ) : (
          <div className="flex flex-col gap-sm">
            <p
              className="flex justify-between gap-md px-lg text-small text-mute"
              aria-live="polite"
            >
              <span>{L.total(total)}</span>
              <span aria-hidden="true">{L.remainingColumn}</span>
            </p>
            <List id={listId} inset="ring">
              {more.visible.map((c, i) => (
                <ContractRow key={c.id} c={c} today={today} step={Math.min(i, 8)} />
              ))}
            </List>
            {total > LISTS.contractsPreview ? (
              <ShowMoreButton
                open={more.open}
                total={total}
                controls={listId}
                onToggle={more.toggle}
              />
            ) : null}
            {/* Раскрыто — следующие страницы сервера по кнопке, как у «Клиентов». */}
            {more.open && contracts.isFetchNextPageError ? (
              <ErrorState
                error={contracts.error}
                onRetry={() => void contracts.fetchNextPage()}
                retrying={contracts.isFetchingNextPage}
              />
            ) : more.open && contracts.hasNextPage ? (
              <Button
                variant="soft"
                className="self-start"
                onClick={() => void contracts.fetchNextPage()}
                disabled={contracts.isFetchingNextPage}
              >
                {contracts.isFetchingNextPage ? t.common.loading : L.more}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </Page>
  );
}
