// «Заявки» (D-105, D-122, D-124; этап 8 «Сейфа», макет ux2/smes/5-application):
// заявки покупателей с витрины, новые сверху. У каждой — кто (имя своего
// покупателя ведёт в его карточку, D-111), ответ «давать ли ещё товар» по истории
// в этом магазине и «в пределах подсказки или нет», что хочет купить (цена, взнос,
// срок), расчёт ядром по тарифу магазина («отдаёте в рассрочку», платежи) и
// «после покупки будет должен всего и в месяц» вместе с тем, что уже платит; при
// просрочке — «и сначала просрочка X». Действия: звонок, WhatsApp, «Оформить
// договор», следующий шаг статуса; «Оформили» — только с подтверждением. Отказ —
// лист с причиной по желанию. По умолчанию — новые; «Все» — все. Страницами по
// PRODUCT_REQUESTS.orgPageSize, дальше — «Показать ещё».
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
import type { BuyerView } from "@rasrochka/views";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useState } from "react";
import { useCan } from "@/access/can";
import {
  type ContractListItem,
  type OrgRequest,
  type RequestsFilter,
  requestsKey,
  requestsQueryOptions,
  setRequestStatus,
  type TariffDto,
  tariffsQueryOptions,
} from "@/api/adapter";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Check, Ellipsis, Inbox, Phone, TriangleAlert } from "@/components/ui/icons";
import { PillFilter } from "@/components/ui/pill-filter";
import { StatusPill } from "@/components/ui/status-pill";
import { Tag } from "@/components/ui/tag";
import { useBuyer } from "@/features/clients/use-buyer";
import { encodeItems } from "@/features/contracts/contract-form";
import { useLivePollMs } from "@/features/live/live-events";
import { cn } from "@/lib/utils";
import { requestQuote } from "./request-quote";

const R = t.requests.cabinet;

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
  const canTariffs = useCan("contracts.create");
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
  // Расчёт заявки — ядром по тарифам магазина (этап 8); нет доступа или ошибка —
  // карточки показывают только «цена − взнос».
  const tariffs = useQuery({ ...tariffsQueryOptions(), enabled: canTariffs });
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
          <ul className="flex flex-col gap-lg">
            {data.items.map((r) => (
              <li key={r.id}>
                <RequestCard r={r} tariffs={tariffs.data} />
              </li>
            ))}
          </ul>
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

function RequestCard({ r, tariffs }: { r: OrgRequest; tariffs: TariffDto[] | undefined }) {
  const canHandle = useCan("requests.handle");
  const canContract = useCan("contracts.create");
  const canClients = useCan("clients.view");
  const queryClient = useQueryClient();
  const [declining, setDeclining] = useState(false);
  const [converting, setConverting] = useState(false);
  const change = useMutation({
    mutationFn: ({ status, reason }: { status: RequestStatus; reason: string | null }) =>
      setRequestStatus(r.id, status, reason),
    onSuccess: () => {
      setDeclining(false);
      setConverting(false);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: requestsKey }),
  });
  // История — только своего покупателя (D-111) и тем, кто видит покупателей.
  const buyer = useBuyer(canClients && r.clientPersonId ? r.clientPersonId : null);
  const priced = requestQuote(tariffs, r);
  const quote = priced?.quote ?? null;
  const title = r.title ?? R.storeLevel;
  const phone = r.phone ? formatPhoneE164(r.phone) : null;
  const who = r.buyerName ?? phone ?? R.noName;
  const cancelled = r.cancelledAt !== null;
  const next: readonly RequestStatus[] = REQUEST_STATUS_NEXT[r.status];
  const primary = PRIMARY[r.status];
  const rest = next.filter((s) => s !== primary);
  const editable = canHandle && !cancelled;
  const pick = (status: RequestStatus) =>
    status === "declined"
      ? setDeclining(true)
      : status === "converted"
        ? setConverting(true)
        : change.mutate({ status, reason: null });
  const view = buyer.view;
  const nowOwes = view ? openRemaining(buyer) : 0;
  const nowMonthly = view?.tiles.monthlyKop ?? 0;
  const lateKop = view?.now.overdueKop ?? 0;
  return (
    <article
      aria-labelledby={`request-${r.id}`}
      className={cn("card flex flex-col gap-md p-lg", cancelled && "opacity-80")}
    >
      <header className="flex items-center gap-md">
        {r.buyerName ? <Avatar name={r.buyerName} /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-xxs">
          <h2
            id={`request-${r.id}`}
            className={cn(
              "text-heading text-ink",
              r.buyerName ? "wrap-break-word" : "whitespace-nowrap",
            )}
          >
            {r.clientPersonId && canClients ? (
              <Link
                to={webPath("client")}
                params={{ personId: r.clientPersonId }}
                aria-label={R.toBuyer(who)}
                className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
              >
                {who}
              </Link>
            ) : (
              who
            )}
          </h2>
          <span className="text-small text-mute">
            {[r.buyerName && phone ? phone : null, R.from(formatDateTime(r.createdAt))]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {cancelled ? (
          <Tag tone="warning">{R.cancelled}</Tag>
        ) : (
          <StatusPill kind="request" status={r.status} />
        )}
      </header>

      {/* Давать ли ещё товар — по истории в этом магазине. */}
      {r.clientPersonId && canClients ? (
        view ? (
          <div data-tone={view.verdict.tone} className="tone-panel flex flex-col gap-xs p-md">
            <p className="text-body-strong text-ink">{view.verdict.title}</p>
            {view.verdict.reason ? (
              <p className="text-small text-ink">{view.verdict.reason}</p>
            ) : null}
            {r.priceKop !== null ? <FitLine view={view} r={r} /> : null}
          </div>
        ) : buyer.isError ? null : (
          <Spinner />
        )
      ) : (
        <div data-tone="neutral" className="tone-panel flex flex-col gap-xs p-md">
          <p className="text-body-strong text-ink">{R.fresh}</p>
          <p className="text-small text-mute">{R.freshText}</p>
        </div>
      )}

      {/* Хочет купить: цена, взнос, срок; расчёт — ядром по тарифу. */}
      <section aria-label={R.wants} className="flex flex-col gap-sm">
        <span className="text-small text-mute">{R.wants}</span>
        <p className="-mt-xs text-body-strong text-ink wrap-break-word">{title}</p>
        <dl className="grid grid-cols-3 gap-sm">
          <Cell label={R.price}>{r.priceKop !== null ? rub(r.priceKop) : "—"}</Cell>
          <Cell label={R.down}>
            {r.downKind === "none" ? R.downNone : r.downKop !== null ? rub(r.downKop) : R.downAny}
          </Cell>
          <Cell label={R.term}>
            {r.termMonths !== null ? R.termValue(r.termMonths) : R.termAny}
          </Cell>
        </dl>
        {quote ? (
          <p
            data-money
            className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xxs border-t border-hairline pt-sm text-small"
          >
            <span className="text-mute">{R.financed}</span>
            <span className="text-body-strong text-ink tabular">
              {formatRub(quote.financed)}
              <span className="text-small text-mute">
                {" · "}
                {R.payments(
                  quote.last === quote.regular ? quote.termMonths : quote.termMonths - 1,
                  formatRub(quote.regular),
                )}
                {quote.last !== quote.regular ? ` + ${R.paymentsLast(formatRub(quote.last))}` : ""}
              </span>
            </span>
          </p>
        ) : (
          <p className="border-t border-hairline pt-sm text-small text-mute">
            {r.termMonths === null ? R.noQuote : R.noTariff}
          </p>
        )}
        {priced && (priced.downRaised || (r.downKind !== "none" && r.downKop === null)) ? (
          <p className="flex items-start gap-xs text-small text-warning-ink">
            <TriangleAlert className="mt-xxs size-icon-sm shrink-0" aria-hidden="true" />
            {priced.downRaised
              ? R.downRaised(formatRub(priced.quote.down))
              : R.downLeast(formatRub(priced.quote.down))}
          </p>
        ) : null}
      </section>

      {/* После покупки: всего должен и в месяц — с тем, что уже платит. */}
      {quote && (view || !r.clientPersonId || !canClients) ? (
        <section aria-label={R.after} className="flex flex-col gap-sm">
          <span className="text-small-strong text-warning-ink">{R.after}</span>
          <dl className="grid grid-cols-2 gap-md">
            <div data-money className="flex flex-col gap-xxs">
              <dt className="text-caption text-mute">{R.afterOwes}</dt>
              <dd className="text-title text-ink tabular">
                {formatRub(BigInt(nowOwes) + quote.remaining)}
              </dd>
            </div>
            <div data-money className="flex flex-col gap-xxs">
              <dt className="text-caption text-mute">{R.afterMonthly}</dt>
              <dd className="text-title text-ink tabular">
                {formatRub(BigInt(nowMonthly) + quote.regular)}
              </dd>
            </div>
          </dl>
          {lateKop > 0 ? (
            <p className="text-small-strong text-danger-ink">{R.afterLate(rub(lateKop))}</p>
          ) : null}
        </section>
      ) : null}

      {r.comment ? <p className="text-small text-ink">{`«${r.comment}»`}</p> : null}
      {r.declineReason && !cancelled ? (
        <p className="text-small text-mute">{R.reason(r.declineReason)}</p>
      ) : null}
      {change.isError ? (
        <p role="alert" className="text-small text-danger-ink">
          {R.statusError}
        </p>
      ) : null}

      {converting ? (
        <div className="tone-panel flex flex-col gap-sm p-md" data-tone="warn">
          <p className="text-body-strong text-ink">{R.convertAsk}</p>
          <p className="text-small text-mute">{R.convertNote}</p>
          <div className="grid grid-cols-2 gap-sm">
            <Button variant="soft" onClick={() => setConverting(false)}>
              {R.back}
            </Button>
            <Button
              disabled={change.isPending}
              onClick={() => change.mutate({ status: "converted", reason: null })}
            >
              <Check className="size-icon-md" aria-hidden="true" />
              {R.convertYes}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-sm">
          {/* Решение — двумя широкими кнопками; связь и остальное — строкой ниже. */}
          {(canContract && !cancelled && r.status !== "converted" && r.status !== "declined") ||
          (editable && primary) ? (
            <div className="grid grid-cols-2 gap-sm">
              {canContract && !cancelled && r.status !== "converted" && r.status !== "declined" ? (
                <Link
                  to={webPath("contract-new")}
                  search={contractSearch(r)}
                  aria-label={R.contractLabel(title)}
                  className={buttonVariants({ variant: "soft" })}
                >
                  {R.contractShort}
                </Link>
              ) : null}
              {editable && primary ? (
                <Button
                  variant={primary === "converted" ? "primary" : "soft"}
                  aria-label={R.toLabel(R.to[primary], title)}
                  disabled={change.isPending}
                  onClick={() => pick(primary)}
                >
                  {R.to[primary]}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="flex items-center gap-sm">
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
            <span className="flex-1" />
            {editable && rest.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <IconButton tone="raised" label={R.menu(title)} disabled={change.isPending}>
                    <Ellipsis aria-hidden="true" />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {rest.map((s) => (
                    <DropdownMenuItem key={s} onSelect={() => pick(s)}>
                      {R.to[s]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      )}
      {declining ? (
        <DeclineSheet
          title={title}
          pending={change.isPending}
          failed={change.isError}
          onClose={() => setDeclining(false)}
          onConfirm={(reason) => change.mutate({ status: "declined", reason })}
        />
      ) : null}
    </article>
  );
}

const rub = (kop: number) => formatRub(BigInt(kop));

/** Сколько покупатель должен сейчас: Σ «осталось заплатить» по открытым договорам. */
function openRemaining(buyer: { contracts: readonly ContractListItem[] | undefined }): number {
  return (buyer.contracts ?? [])
    .filter((k) => k.status === "active")
    .reduce((sum, k) => sum + k.remainingKop, 0);
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-money className="flex min-w-0 flex-col gap-xxs">
      <dt className="text-caption text-mute">{label}</dt>
      <dd className="text-body-strong text-ink tabular wrap-break-word">{children}</dd>
    </div>
  );
}

/** Покупка в пределах подсказки «сколько можно дать» или больше (этап 8). */
function FitLine({ view, r }: { view: BuyerView; r: OrgRequest }) {
  const limit = view.limit;
  if (limit.kind !== "hint" || r.priceKop === null) return null;
  const withDown = r.downKind !== "none";
  const cap = withDown ? limit.withDown : limit.without;
  if (cap === null) return null;
  const price = rub(r.priceKop);
  const fits = r.priceKop <= cap.kop;
  return (
    <p
      className={cn(
        "flex items-center gap-xs text-small-strong",
        fits ? "text-good-ink" : "text-warning-ink",
      )}
    >
      {fits ? (
        <Check className="size-icon-sm shrink-0" aria-hidden="true" />
      ) : (
        <TriangleAlert className="size-icon-sm shrink-0" aria-hidden="true" />
      )}
      {fits ? (withDown ? R.fitsWith(price) : R.fitsWithout(price)) : R.over(price, rub(cap.kop))}
    </p>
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
