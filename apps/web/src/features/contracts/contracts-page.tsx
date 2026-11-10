// «Договоры» (03 п. 1.11, 08 §3, E1.5): поиск по номеру, ФИО и цифрам
// телефона; фильтры — статус, есть просрочка, кто оформил, период оформления.
// Всё — в адресе страницы (contract-filters.ts). 390 — фильтры за кнопкой
// «Фильтры», 1440 — в строку над списком. «Новый договор» — тем, кому можно.
// Цикл 13 (как «Клиенты»): над списком — пилюли «Все · N» / «Просрочка · N»;
// первые LISTS.contractsPreview строк и «Показать все»; кто оформил — в фильтре.
// 10.11.2026 (просьба владельца): раздел — «Рассрочки»; в строке — клиент и как
// он платит словами, остаток крупно справа, полоса «сколько оплачено» (красная
// при просрочке, заполняется при открытии) и под ней — просрочка или платёж.
import { formatRub } from "@rasrochka/core";
import { businessToday, CONTRACT_STATUSES, LISTS } from "@rasrochka/rules";
import { formatDateNear, t } from "@rasrochka/texts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  type ContractListItem,
  type ContractStatusFilter,
  contractsQueryOptions,
  orgMembersQueryOptions,
} from "@/api/adapter";
import { ClientMark } from "@/components/client-mark";
import { Page } from "@/components/page";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DateInput, Field, SearchInput, Select } from "@/components/ui/field";
import { ChevronRight, FileText, Plus, SlidersHorizontal } from "@/components/ui/icons";
import { PillFilter } from "@/components/ui/pill-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { Chips } from "@/features/calculator/fields";
import { fullName } from "@/features/clients/client-form";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { type ContractsSearch, filtersOf, hasFilters } from "./contract-filters";
import { StatusBadge } from "./parts";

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
  const year = businessToday().slice(0, 4);

  return (
    <Page title={t.sections.contracts.title}>
      <div className="flex flex-col gap-lg">
        <div className="flex flex-wrap items-center gap-md">
          <SearchInput
            className="min-w-0 basis-full sm:basis-0 sm:flex-1"
            aria-label={L.searchLabel}
            placeholder={L.searchPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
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
        {/* Пилюли — когда есть просрочка или фильтр уже включён (снять его — здесь же). */}
        {overdueCount !== undefined &&
        allCount !== undefined &&
        (overdueCount > 0 || search.overdue === "1") ? (
          <PillFilter
            legend={L.quickLegend}
            options={[
              { key: "all", label: L.allChip(allCount) },
              { key: "overdue", label: L.overdueChip(overdueCount) },
            ]}
            value={search.overdue === "1" ? "overdue" : "all"}
            onChange={(k) => set({ overdue: k === "overdue" ? "1" : undefined })}
          />
        ) : null}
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
          <>
            <p className="text-small text-mute" aria-live="polite">
              {L.total(total)}
            </p>
            <ul id={listId} className="flex flex-col overflow-hidden rounded-lg bg-surface">
              {more.visible.map((c, i) => (
                <li key={c.id} className="border-b border-hairline last:border-b-0">
                  <ContractRow c={c} year={year} step={Math.min(i, 8)} />
                </li>
              ))}
            </ul>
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
          </>
        )}
      </div>
    </Page>
  );
}

/** Строка рассрочки: кто и как платит, остаток, полоса оплаты, просрочка или платёж. */
function ContractRow({ c, year, step }: { c: ContractListItem; year: string; step: number }) {
  const total = BigInt(c.totalKop);
  const active = c.status === "active";
  const overdue = c.overdueKop > 0;
  // Как полоса в карточке договора (paymentProgress): доля графика без первого
  // взноса и без списанного магазином — иначе в списке «Оплачено 9 %», а в
  // карточке «0 ₽ из 13 094 ₽», и прощённый долг выглядит оплаченным.
  const plan = total - BigInt(c.downKop) - BigInt(c.waivedKop);
  const paid = plan - BigInt(c.remainingKop);
  // Доля — только для рисунка и подписи; деньги — копейками, без float.
  const pct = plan > 0n ? Number((paid * 100n) / plan) : 100;
  return (
    <Link
      to="/contracts/$contractId"
      params={{ contractId: c.id }}
      className="flex min-h-row items-center gap-md px-lg py-md hover:bg-surface-pressed"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-sm">
        <span className="flex items-start justify-between gap-md">
          <span className="flex min-w-0 flex-col gap-xxs">
            <span className="text-body-strong">{fullName(c.client)}</span>
            <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
              <ClientMark mark={c.client.mark} size="sm" interactive={false} />
              <span className="text-caption text-mute tabular">{c.number}</span>
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-xxs">
            <span className="text-body-strong tabular">
              {formatRub(active ? BigInt(c.remainingKop) : total)}
            </span>
            <span className="text-caption text-mute">{active ? L.leftLabel : L.totalLabel}</span>
          </span>
        </span>
        {active ? (
          <span
            role="progressbar"
            aria-label={L.paidSpoken(pct, formatRub(paid), formatRub(plan))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="block h-progress-bar overflow-hidden rounded-full bg-hairline"
          >
            <span
              className={cn(
                "fill-grow block h-full origin-left rounded-full",
                overdue ? "bg-tone-danger" : "bg-tone-good",
              )}
              style={{
                transform: `scaleX(${pct / 100})`,
                animationDelay: `calc(var(--duration-step) * ${step})`,
              }}
            />
          </span>
        ) : null}
        <span className="flex flex-wrap items-center justify-between gap-x-md gap-y-xxs text-small tabular">
          {overdue ? (
            // Просрочка — общей пилюлей статуса, как в «Клиентах» (цикл 15): тон из STATUS_LOOK.
            <StatusPill
              kind="installment"
              status="overdue"
              label={L.overdueLine(c.overdueDays, formatRub(BigInt(c.overdueKop)))}
            />
          ) : active ? (
            // Для диктора доля уже в подписи полосы — здесь не повторяем.
            <span className="text-mute" aria-hidden="true">
              {L.paidShare(pct)}
            </span>
          ) : (
            <StatusBadge status={c.status} />
          )}
          {/* При просрочке «Оплачено» не пишем: хватает полосы, строка не растёт. */}
          {active && !overdue && c.nextDueDate ? (
            <span className="text-mute">{L.nextDue(formatDateNear(c.nextDueDate, year))}</span>
          ) : null}
        </span>
      </span>
      <ChevronRight className="size-icon-md shrink-0 text-mute" aria-hidden="true" />
    </Link>
  );
}
