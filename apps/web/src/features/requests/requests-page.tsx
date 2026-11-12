// «Заявки» (D-105, D-107): заявки покупателей с витрины, новые сверху. В строке —
// товар, покупатель (имя — только своего клиента, D-111) и телефон, удобный
// срок и взнос, комментарий, когда; справа — «Позвонить», WhatsApp и
// «Обработана». Отметку видит только магазин — покупателю статусов не
// показываем. Отменённую покупателем (этап 3, D-109) — пометка, без отметки.
// По умолчанию — необработанные; «Все» — все. Страницами по
// PRODUCT_REQUESTS.orgPageSize, дальше — «Показать ещё».
import { formatRub } from "@rasrochka/core";
import { ACTION_ICON, whatsappUrl } from "@rasrochka/rules";
import { formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCan } from "@/access/can";
import {
  type OrgRequest,
  type RequestsFilter,
  requestsKey,
  requestsQueryOptions,
  setRequestHandled,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Check, Inbox, Phone } from "@/components/ui/icons";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { PillFilter } from "@/components/ui/pill-filter";
import { useLivePollMs } from "@/features/live/live-events";

const R = t.requests.cabinet;
const W = t.requests.wish;

/** «12 мес · без взноса», «6 мес · внесу 10 000 ₽». */
function wishText(r: OrgRequest): string {
  const term = r.termMonths === null ? W.noTerm : W.term(r.termMonths);
  const down =
    r.downKind === "none"
      ? W.none
      : r.downKop === null
        ? W.part
        : W.partAmount(formatRub(BigInt(r.downKop)));
  return W.join(term, down);
}

export function RequestsPage() {
  const [filter, setFilter] = useState<RequestsFilter>("new");
  const poll = useLivePollMs();
  const list = useInfiniteQuery({ ...requestsQueryOptions(filter), refetchInterval: poll });
  const first = list.data?.pages[0];
  const data = first
    ? { unhandled: first.unhandled, items: list.data?.pages.flatMap((p) => p.items) ?? [] }
    : undefined;
  return (
    <Page title={t.sections.requests.title}>
      <div className="flex flex-col gap-lg">
        <PillFilter
          legend={R.filterLabel}
          options={[
            { key: "new", label: R.filterNew, ...(data ? { count: data.unhandled } : {}) },
            { key: "all", label: R.filterAll },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {data === undefined ? (
          list.isError ? (
            <ErrorState
              error={list.error}
              onRetry={() => void list.refetch()}
              retrying={list.isFetching}
            />
          ) : (
            <PageSkeleton />
          )
        ) : data.items.length === 0 ? (
          <StateCard
            icon={Inbox}
            title={filter === "new" ? R.emptyNewTitle : t.sections.requests.empty.title}
          >
            <p>{filter === "new" ? R.emptyNewText : t.sections.requests.empty.text}</p>
          </StateCard>
        ) : (
          <List>
            {data.items.map((r, i) => (
              <RequestRow key={r.id} r={r} step={Math.min(i, 8)} />
            ))}
          </List>
        )}
        {data && list.isFetchNextPageError ? (
          <ErrorState
            error={list.error}
            onRetry={() => void list.fetchNextPage()}
            retrying={list.isFetchingNextPage}
          />
        ) : data && list.hasNextPage ? (
          <Button
            variant="soft"
            className="self-start"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetchingNextPage}
          >
            {list.isFetchingNextPage ? t.common.loading : R.more}
          </Button>
        ) : null}
      </div>
    </Page>
  );
}

function RequestRow({ r, step }: { r: OrgRequest; step: number }) {
  const canHandle = useCan("requests.handle");
  const queryClient = useQueryClient();
  const handle = useMutation({
    mutationFn: (handled: boolean) => setRequestHandled(r.id, handled),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: requestsKey }),
  });
  const phone = r.phone ? formatPhoneE164(r.phone) : null;
  const who = r.buyerName ?? R.noName;
  const handled = r.handledAt !== null;
  const cancelled = r.cancelledAt !== null;
  return (
    <ListRow
      step={step}
      title={r.title}
      sub={
        <span className="text-small text-ink tabular">
          {phone ? `${who} · ${phone}` : `${who} · ${R.phoneErased}`}
        </span>
      }
      fact={
        <>
          {cancelled ? <Fact tone="warning">{R.cancelled}</Fact> : null}
          {handled && !cancelled ? (
            <Fact tone="good" icon={Check}>
              {R.handled}
            </Fact>
          ) : null}
          <Fact>{wishText(r)}</Fact>
          {r.comment ? <Fact>{`«${r.comment}»`}</Fact> : null}
          {handle.isError ? <Fact tone="danger">{R.handleError}</Fact> : null}
          <Fact>{formatDateTime(r.createdAt)}</Fact>
        </>
      }
      action={
        <>
          {r.phone && !cancelled ? (
            <>
              <IconButton asChild label={R.call(phone ?? "")}>
                <a href={`tel:${r.phone}`}>
                  <Phone aria-hidden="true" />
                </a>
              </IconButton>
              <IconButton asChild tone="soft" label={R.whatsappLabel(phone ?? "")}>
                <a href={whatsappUrl(r.phone)} target="_blank" rel="noopener noreferrer">
                  <Icon name={ACTION_ICON.whatsapp} size="md" />
                </a>
              </IconButton>
            </>
          ) : null}
          {canHandle && !cancelled ? (
            <Button
              variant={handled ? "ghost" : "soft"}
              aria-label={handled ? R.unhandleLabel(r.title) : R.handleLabel(r.title)}
              disabled={handle.isPending}
              onClick={() => handle.mutate(!handled)}
            >
              {handled ? R.unhandle : R.handle}
            </Button>
          ) : null}
        </>
      }
    />
  );
}
