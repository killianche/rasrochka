// «Заявки» (D-105, D-122, D-124): заявки покупателей с витрины, новые сверху. В
// строке — товар (или «С витрины магазина»), покупатель (имя — только своего
// клиента, D-111) и телефон, статус, удобный срок и взнос, комментарий, когда;
// справа — «Позвонить», WhatsApp, следующий шаг статуса кнопкой и меню «⋯»
// (остальные переходы REQUEST_STATUS_NEXT, «Оформить договор»). Отказ — лист с
// причиной по желанию (её видит только магазин). Отменённую покупателем —
// пометка, без звонка и статуса. По умолчанию — новые; «Все» — все, новые
// сверху. Страницами по PRODUCT_REQUESTS.orgPageSize, дальше — «Показать ещё».
import { formatRub } from "@rasrochka/core";
import {
  ACTION_ICON,
  PRODUCT_REQUESTS,
  REQUEST_STATUS_NEXT,
  type RequestStatus,
  webPath,
  whatsappUrl,
} from "@rasrochka/rules";
import { formatDateTime, formatPhoneE164, t } from "@rasrochka/texts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useCan } from "@/access/can";
import {
  type OrgRequest,
  type RequestsFilter,
  requestsKey,
  requestsQueryOptions,
  setRequestStatus,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Ellipsis, Inbox, Phone } from "@/components/ui/icons";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { PillFilter } from "@/components/ui/pill-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { encodeItems } from "@/features/contracts/contract-form";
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

/** Следующий шаг кнопкой: новая → «Связались», связались → «Оформили». */
const PRIMARY: Partial<Record<RequestStatus, RequestStatus>> = {
  new: "contacted",
  contacted: "converted",
};

/**
 * Мастер договора из заявки: товар — строкой, клиент — если покупатель уже
 * клиент магазина (D-111); иначе мастер начнёт с выбора клиента.
 */
function contractSearch(r: OrgRequest) {
  const items =
    r.productId !== null && r.title !== null && r.priceKop !== null
      ? encodeItems([
          {
            productId: r.productId,
            name: r.title,
            serial: null,
            qty: 1,
            unitPriceKop: r.priceKop,
          },
        ])
      : undefined;
  return {
    ...(r.clientPersonId ? { client: r.clientPersonId } : {}),
    ...(items ? { items } : {}),
    step: r.clientPersonId ? ("goods" as const) : ("client" as const),
  };
}

export function RequestsPage() {
  const [filter, setFilter] = useState<RequestsFilter>("new");
  const poll = useLivePollMs();
  const list = useInfiniteQuery({ ...requestsQueryOptions(filter), refetchInterval: poll });
  const first = list.data?.pages[0];
  // Пока листали, заявку могли перевести из «новых» — она придёт и на следующей
  // странице (ранг вырос); строка одна — по id.
  const data = first
    ? {
        unhandled: first.unhandled,
        items: [
          ...new Map(
            (list.data?.pages.flatMap((p) => p.items) ?? []).map((r) => [r.id, r] as const),
          ).values(),
        ],
      }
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
  const canContract = useCan("contracts.create");
  const queryClient = useQueryClient();
  const [declining, setDeclining] = useState(false);
  const change = useMutation({
    mutationFn: ({ status, reason }: { status: RequestStatus; reason: string | null }) =>
      setRequestStatus(r.id, status, reason),
    onSuccess: () => setDeclining(false),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: requestsKey }),
  });
  const title = r.title ?? R.storeLevel;
  const phone = r.phone ? formatPhoneE164(r.phone) : null;
  const who = r.buyerName ?? R.noName;
  const cancelled = r.cancelledAt !== null;
  const next: readonly RequestStatus[] = REQUEST_STATUS_NEXT[r.status];
  const primary = PRIMARY[r.status];
  const rest = next.filter((s) => s !== primary);
  const editable = canHandle && !cancelled;
  const pick = (status: RequestStatus) =>
    status === "declined" ? setDeclining(true) : change.mutate({ status, reason: null });
  return (
    <ListRow
      step={step}
      title={title}
      sub={
        <span className="text-small text-ink tabular">
          {phone ? `${who} · ${phone}` : `${who} · ${R.phoneErased}`}
        </span>
      }
      fact={
        <>
          {cancelled ? (
            <Fact tone="warning">{R.cancelled}</Fact>
          ) : (
            <StatusPill kind="request" status={r.status} />
          )}
          <Fact>{wishText(r)}</Fact>
          {r.comment ? <Fact>{`«${r.comment}»`}</Fact> : null}
          {r.declineReason && !cancelled ? <Fact>{R.reason(r.declineReason)}</Fact> : null}
          {change.isError ? <Fact tone="danger">{R.statusError}</Fact> : null}
          <Fact>{formatDateTime(r.createdAt)}</Fact>
          {declining ? (
            <DeclineSheet
              title={title}
              pending={change.isPending}
              failed={change.isError}
              onClose={() => setDeclining(false)}
              onConfirm={(reason) => change.mutate({ status: "declined", reason })}
            />
          ) : null}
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
          {editable && primary ? (
            <Button
              variant="soft"
              aria-label={R.toLabel(R.to[primary], title)}
              disabled={change.isPending}
              onClick={() => pick(primary)}
            >
              {R.to[primary]}
            </Button>
          ) : null}
          {(editable && rest.length > 0) || (canContract && !cancelled) ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton tone="raised" label={R.menu(title)} disabled={change.isPending}>
                  <Ellipsis aria-hidden="true" />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {editable
                  ? rest.map((s) => (
                      <DropdownMenuItem key={s} onSelect={() => pick(s)}>
                        {R.to[s]}
                      </DropdownMenuItem>
                    ))
                  : null}
                {canContract && !cancelled ? (
                  <DropdownMenuItem asChild>
                    <Link
                      to={webPath("contract-new")}
                      search={contractSearch(r)}
                      aria-label={R.contractLabel(title)}
                    >
                      {R.contract}
                    </Link>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </>
      }
    />
  );
}

/** Отказ: причина по желанию (видит только магазин), до declineReasonMax знаков. */
function DeclineSheet({
  title,
  pending,
  failed,
  onClose,
  onConfirm,
}: {
  title: string;
  pending: boolean;
  /** Отказ не сохранился — текст в листе, а не под ним в строке. */
  failed: boolean;
  onClose: () => void;
  onConfirm: (reason: string | null) => void;
}) {
  const [reason, setReason] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = reason.trim();
    onConfirm(text === "" ? null : text);
  };
  return (
    <BottomSheet title={R.declineTitle} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-lg">
        <p className="text-small text-mute">{title}</p>
        <Field label={R.declineReason} hint={R.declineReasonHint} optional>
          <Textarea
            name="reason"
            value={reason}
            maxLength={PRODUCT_REQUESTS.declineReasonMax}
            placeholder={R.declinePlaceholder}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        {failed ? (
          <p role="alert" className="text-small text-danger-ink">
            {R.statusError}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {R.declineConfirm}
        </Button>
      </form>
    </BottomSheet>
  );
}
