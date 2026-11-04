// «Сегодня» (03 п. 1.10, 08 §3, D-076) — главная кабинета: сверху вниз по
// срочности «Сообщили об оплате» → «Просрочка» → «Ждём сегодня» и «Итог дня».
// Из строки — «Принять» (2 нажатия до «Принято», 08 §4.2) и «Позвонить» (tel:).
// 1440 — две колонки: слева сообщения и просрочка, справа ждём и итог дня.
import { formatRub } from "@rasrochka/core";
import { formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, ImageIcon, Phone } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  claimEvidenceUrl,
  decideClaim,
  type Today,
  type TodayClaim,
  type TodayRow,
  todayQueryOptions,
} from "@/api/adapter";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { OfflineBanner } from "@/components/states/offline-banner";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormAlert } from "@/features/auth/form-alert";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { invalidateMoney } from "@/features/payments/invalidate";
import { moneyErrorText, retryLabel } from "@/features/payments/money-error";
import { useMe } from "@/features/shell/me-context";
import { FirstSteps, firstStepsFor } from "./first-steps";

// Окна — отдельными кусками: «Сегодня» — первый экран, он грузится сразу.
const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");
const RejectClaimDialog = lazyPart(
  () => import("@/features/payments/reverse-dialog"),
  "RejectClaimDialog",
);

const T = t.today;
const shortName = (c: { lastName: string; firstName: string }) =>
  `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export function TodayPage() {
  const today = useQuery({ ...todayQueryOptions(), refetchInterval: 60_000 });
  const canAccept = useCan("payments.accept");
  const canClaims = useCan("payments.confirmClaim");
  const [accepting, setAccepting] = useState<AcceptTarget | null>(null);
  const data = today.data;
  // «Первые шаги» — тем, кто может их сделать; кассиру нового магазина — обычное пустое состояние.
  const me = useMe();
  const firstSteps = data !== undefined && firstStepsFor(me, data.setup).length > 0;

  return (
    <Page title={data ? T.heading(formatDayMonth(data.date)) : T.title}>
      {data === undefined ? (
        today.isError ? (
          <ErrorState
            error={today.error}
            onRetry={() => void today.refetch()}
            retrying={today.isFetching}
          />
        ) : (
          <PageSkeleton />
        )
      ) : (
        // data-wide — на компьютере шире обычной колонки: две колонки блоков (как мастер договора).
        <div data-wide className="flex flex-col gap-xl">
          {today.isError ? <OfflineBanner dataUpdatedAt={today.dataUpdatedAt} /> : null}
          {firstSteps ? <FirstSteps setup={data.setup} /> : null}
          {!firstSteps &&
          data.claims.length + data.overdue.length + data.dueToday.length + data.disputes.length ===
            0 ? (
            <StateCard
              icon={CalendarCheck}
              title={T.emptyTitle}
              action={
                <Link
                  to={sectionById("contracts").path as string}
                  className={buttonVariants({ variant: "soft" })}
                >
                  {T.toContracts}
                </Link>
              }
            >
              <p>{T.emptyText}</p>
            </StateCard>
          ) : null}
          <div className="grid gap-xl lg:grid-cols-2 lg:items-start">
            <div className="flex flex-col gap-xl">
              {data.disputes.length > 0 ? (
                <Block title={T.disputes} count={data.disputes.length}>
                  {data.disputes.map((d) => (
                    <DisputeRow key={d.contractId} dispute={d} />
                  ))}
                </Block>
              ) : null}
              {data.claims.length > 0 ? (
                <Block title={T.claims} count={data.claims.length}>
                  {data.claims.map((c) => (
                    <ClaimRow key={c.paymentId} claim={c} canDecide={canClaims} />
                  ))}
                </Block>
              ) : null}
              {data.overdue.length > 0 ? (
                <Block title={T.overdue} count={data.overdue.length}>
                  {data.overdue.map((r) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue
                      onAccept={canAccept ? () => setAccepting(targetOf(r)) : null}
                    />
                  ))}
                </Block>
              ) : null}
            </div>
            <div className="flex flex-col gap-xl">
              {data.dueToday.length > 0 ? (
                <Block title={T.dueToday} count={data.dueToday.length}>
                  {data.dueToday.map((r) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue={false}
                      today={data.date}
                      onAccept={canAccept ? () => setAccepting(targetOf(r)) : null}
                    />
                  ))}
                </Block>
              ) : null}
              <section className="flex flex-col gap-xs rounded-lg bg-surface p-xl">
                <h2 className="text-heading">{T.dayTotal}</h2>
                <p className="text-body tabular">
                  {T.dayTotalText(formatRub(BigInt(data.total.amountKop)), data.total.count)}
                </p>
                <Link
                  to={sectionById("cash").path as string}
                  className="self-start text-body text-brand underline-offset-4 hover:underline"
                >
                  {T.toCash}
                </Link>
              </section>
            </div>
          </div>
        </div>
      )}
      {accepting ? <AcceptDialog target={accepting} onClose={() => setAccepting(null)} /> : null}
    </Page>
  );
}

/** «Клиент не подтвердил» (D-081): кто, почему, договор; позвонить — первым делом. */
function DisputeRow({ dispute }: { dispute: Today["disputes"][number] }) {
  const who = shortName(dispute.client);
  const reason =
    t.contracts.disputeReason[dispute.reason as keyof typeof t.contracts.disputeReason] ??
    dispute.reason;
  return (
    <li className="flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-center">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: dispute.contractId }}
        className="flex min-w-0 flex-1 flex-col gap-xxs"
      >
        <span className="text-body-strong">{who}</span>
        <span className="text-small text-danger-ink">
          {[T.disputeReason(reason), dispute.number].join(" · ")}
        </span>
        {dispute.comment ? <span className="text-small text-mute">«{dispute.comment}»</span> : null}
      </Link>
      {dispute.client.phone ? (
        <a
          href={`tel:${dispute.client.phone}`}
          aria-label={T.callLabel(`${who} ${formatPhoneE164(dispute.client.phone)}`)}
          className={buttonVariants({ variant: "soft" })}
        >
          <Phone className="size-icon-md" aria-hidden="true" />
          {T.call}
        </a>
      ) : null}
    </li>
  );
}

function targetOf(r: TodayRow): AcceptTarget {
  return {
    contractId: r.contractId,
    number: r.number,
    clientName: `${r.client.lastName} ${r.client.firstName}`,
    dueKop: r.dueKop,
    remainingKop: r.remainingKop,
  };
}

function Block({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md">
      <h2 id={id} className="text-heading">
        {title} <span className="text-mute tabular">· {count}</span>
      </h2>
      <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">{children}</ul>
    </section>
  );
}

function DueRow({
  row,
  overdue,
  today,
  onAccept,
}: {
  row: TodayRow;
  overdue: boolean;
  /** Бизнес-день «Сегодня»: дата раньше него — «срок был …» (льготные дни, К-1). */
  today?: string;
  onAccept: (() => void) | null;
}) {
  const late = !overdue && today !== undefined && row.dueDate !== null && row.dueDate < today;
  const who = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  return (
    <li className="flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-center">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: row.contractId }}
        className="flex min-w-0 flex-1 flex-col gap-xxs"
      >
        <span className="text-body-strong">{who}</span>
        <span
          className={
            overdue ? "text-small text-danger-ink tabular" : "text-small text-mute tabular"
          }
        >
          {[
            amount,
            overdue ? T.overdueDays(row.overdueDays) : null,
            late && row.dueDate ? T.dueWas(formatDayMonth(row.dueDate)) : null,
            row.number,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </Link>
      <div className="flex flex-wrap gap-sm sm:justify-end">
        {overdue && row.client.phone ? (
          <a
            href={`tel:${row.client.phone}`}
            aria-label={T.callLabel(`${who} ${formatPhoneE164(row.client.phone)}`)}
            className={buttonVariants({ variant: "soft" })}
          >
            <Phone className="size-icon-md" aria-hidden="true" />
            {T.call}
          </a>
        ) : null}
        {onAccept ? (
          <Button onClick={onAccept} aria-label={T.acceptLabel(who, amount)}>
            {t.payments.accept.open}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function ClaimRow({ claim, canDecide }: { claim: TodayClaim; canDecide: boolean }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const C = t.payments.claim;
  const who = shortName(claim.client);
  const amount = formatRub(BigInt(claim.amountKop));
  const confirm = useMutation({
    mutationFn: () => decideClaim(claim.paymentId, "confirm", null),
    onSuccess: () => invalidateMoney(queryClient, claim.contractId),
  });
  // Второе нажатие до перерисовки (кнопка ещё не disabled) — без второго запроса (М-8).
  const busy = useRef(false);
  const confirmOnce = () => {
    if (busy.current) return;
    busy.current = true;
    confirm.mutate(undefined, {
      onSettled: () => {
        busy.current = false;
      },
    });
  };
  const evidence = useMutation({
    mutationFn: () => claimEvidenceUrl(claim.paymentId),
    onSuccess: (url) => window.open(url, "_blank", "noopener"),
  });
  return (
    <li className="flex flex-col gap-sm border-b border-hairline px-lg py-md last:border-b-0">
      <div className="flex flex-wrap items-center gap-md">
        <Link
          to="/contracts/$contractId"
          params={{ contractId: claim.contractId }}
          className="flex min-w-0 flex-1 flex-col gap-xxs"
        >
          <span className="text-body-strong">{C.reported(who, amount)}</span>
          <span className="text-small text-mute tabular">
            {[
              t.payments.method[claim.method as keyof typeof t.payments.method] ?? claim.method,
              formatDayMonth(claim.paidOn),
              claim.number,
            ].join(" · ")}
          </span>
        </Link>
        <div className="flex flex-wrap gap-sm">
          {claim.hasEvidence ? (
            <Button variant="soft" onClick={() => evidence.mutate()} disabled={evidence.isPending}>
              {evidence.isPending ? (
                <Spinner />
              ) : (
                <ImageIcon className="size-icon-md" aria-hidden="true" />
              )}
              {C.screenshot}
            </Button>
          ) : null}
          {canDecide ? (
            <>
              <Button
                onClick={confirmOnce}
                disabled={confirm.isPending}
                className="h-auto min-h-touch max-w-full shrink whitespace-normal"
              >
                {confirm.isPending ? <Spinner /> : null}
                {retryLabel(confirm.error, C.confirmFull(amount))}
              </Button>
              <Button variant="ghost" onClick={() => setRejecting(true)}>
                {C.reject}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {claim.comment ? <p className="text-small text-mute">{claim.comment}</p> : null}
      {confirm.error || evidence.error ? (
        <FormAlert>{moneyErrorText(confirm.error ?? evidence.error)}</FormAlert>
      ) : null}
      {rejecting ? (
        <RejectClaimDialog
          paymentId={claim.paymentId}
          contractId={claim.contractId}
          onClose={() => setRejecting(false)}
        />
      ) : null}
    </li>
  );
}
