// «Сегодня» (03 п. 1.10, 08 §3, D-076) — главная кабинета: сверху вниз по
// срочности «Сообщили об оплате» → «С кого начинать» → «Ждём сегодня» и «Итог дня».
// Из строки — «Принять» (2 нажатия до «Принято», 08 §4.2), «Позвонить» (tel:)
// и «Отсрочка» (E1.9). Очередь — порядок API по правилу COLLECTIONS.priority,
// первые COLLECTIONS.queueSize строк; остальное — «Все просрочки» в «Договорах».
// Справа у кого есть «today.forecast» — «Придёт по графику» и «Возраст долга» (E1.9б).
// 1440 — две колонки: слева сообщения и очередь, справа ждём, итог дня и прогноз.
import { formatRub } from "@rasrochka/core";
import { COLLECTIONS } from "@rasrochka/rules";
import { formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, CalendarClock, ImageIcon, Phone } from "lucide-react";
import { useRef, useState } from "react";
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
import { DayRing } from "@/components/charts/day-ring";
import { Sparkline } from "@/components/charts/sparkline";
import { ClientMark } from "@/components/client-mark";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { Spinner } from "@/components/spinner";
import { ErrorState } from "@/components/states/error-state";
import { OfflineBanner } from "@/components/states/offline-banner";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { FormAlert } from "@/features/auth/form-alert";
import { RemindButton } from "@/features/contracts/remind";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { invalidateMoney } from "@/features/payments/invalidate";
import { moneyErrorText, retryLabel } from "@/features/payments/money-error";
import { useMe } from "@/features/shell/me-context";
import { Block } from "./block";
import { MoneyAhead } from "./collections";
import { FirstSteps, firstStepsFor } from "./first-steps";
import { HardshipBlock } from "./hardship";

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
  const canRestructure = useCan("contracts.restructure");
  const canForecast = useCan("today.forecast");
  const canHardship = useCan("hardship.decide");
  const canRemind = useCan("contracts.remind");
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
          {!firstSteps && hasGlance(data) ? <TodayGlance data={data} /> : null}
          {!firstSteps &&
          !hasGlance(data) &&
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
              {canHardship ? <HardshipBlock canRestructure={canRestructure} /> : null}
              {data.claims.length > 0 ? (
                <Block title={T.claims} count={data.claims.length}>
                  {data.claims.map((c) => (
                    <ClaimRow key={c.paymentId} claim={c} canDecide={canClaims} />
                  ))}
                </Block>
              ) : null}
              {data.overdue.length > 0 ? (
                <Block
                  title={T.queue.title}
                  count={data.overdue.length}
                  hint={T.queue.why[COLLECTIONS.priority]}
                  footer={
                    data.overdue.length > COLLECTIONS.queueSize ? (
                      <Link
                        to={sectionById("contracts").path as string}
                        search={{ overdue: "1" }}
                        className="self-start text-body text-brand underline-offset-4 hover:underline"
                      >
                        {T.queue.all(data.overdue.length)}
                      </Link>
                    ) : null
                  }
                >
                  {data.overdue.slice(0, COLLECTIONS.queueSize).map((r) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue
                      canRestructure={canRestructure}
                      canRemind={canRemind}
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
                {data.total.reversedCount === 0 ? (
                  <p className="text-body tabular">
                    {T.dayTotalText(formatRub(BigInt(data.total.acceptedKop)), data.total.count)}
                  </p>
                ) : (
                  // Было сторно (цикл 9, ревью): итог = принято − сторно, как в «Кассе».
                  <>
                    <p className="text-body-strong tabular">
                      {formatRub(BigInt(data.total.amountKop))}
                    </p>
                    <p className="text-small text-mute tabular">
                      {[
                        t.cash.accepted(
                          t.cash.payments(data.total.count),
                          formatRub(BigInt(data.total.acceptedKop)),
                        ),
                        t.cash.reversed(
                          data.total.reversedCount,
                          formatRub(BigInt(data.total.reversedKop)),
                        ),
                      ].join(" · ")}
                    </p>
                  </>
                )}
                {data.total.byStaff.length > 0 ? (
                  <dl aria-label={T.byStaff} className="flex flex-col">
                    {data.total.byStaff.map((s, i) => (
                      <div
                        // Имя может повториться или отсутствовать — ключ по месту в списке.
                        key={`${i}-${s.name}`}
                        className="flex items-baseline justify-between gap-md py-xxs"
                      >
                        <dt className="min-w-0 text-small text-mute">{s.name ?? T.staffNoName}</dt>
                        <dd className="shrink-0 text-right text-small tabular">
                          {`${formatRub(BigInt(s.amountKop))} · ${t.cash.payments(s.count)}`}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <Link
                  to={sectionById("cash").path as string}
                  className="self-start text-body text-brand underline-offset-4 hover:underline"
                >
                  {T.toCash}
                </Link>
              </section>
              {canForecast ? <MoneyAhead /> : null}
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

function DueRow({
  row,
  overdue,
  today,
  canRestructure = false,
  canRemind = false,
  onAccept,
}: {
  row: TodayRow;
  overdue: boolean;
  /** «Отсрочка» (E1.9) прямо из очереди — тем, кому можно переносить платежи. */
  canRestructure?: boolean;
  /** «Напомнить со своего телефона» (E1.11) — в очереди, тем, у кого contracts.remind. */
  canRemind?: boolean;
  /** Бизнес-день «Сегодня»: дата раньше него — «срок был …» (льготные дни, К-1). */
  today?: string;
  onAccept: (() => void) | null;
}) {
  const late = !overdue && today !== undefined && row.dueDate !== null && row.dueDate < today;
  const who = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  return (
    <li
      className={
        // В очереди три действия: в половине экрана 1440 они сжали бы имя и сумму —
        // кнопки строкой под текстом; в «Ждём сегодня» одно действие — справа.
        overdue
          ? "flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0"
          : "flex flex-col gap-md border-b border-hairline px-lg py-md last:border-b-0 sm:flex-row sm:items-center"
      }
    >
      <Link
        to="/contracts/$contractId"
        params={{ contractId: row.contractId }}
        className="flex min-w-0 flex-1 flex-col gap-xxs"
      >
        <span className="flex flex-wrap items-center gap-sm">
          <span className="text-body-strong">{who}</span>
          <ClientMark mark={row.client.mark} size="sm" interactive={false} />
          {row.hardshipOpen ? <Tag>{t.hardship.org.queueLabel}</Tag> : null}
        </span>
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
      <div className={overdue ? "flex flex-wrap gap-sm" : "flex flex-wrap gap-sm sm:justify-end"}>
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
        {overdue && canRemind && row.client.phone ? (
          <RemindButton contractId={row.contractId} name={who} />
        ) : null}
        {overdue && canRestructure ? (
          <Link
            to="/contracts/$contractId/change/$screen"
            params={{ contractId: row.contractId, screen: "restructure" }}
            aria-label={T.queue.restructureLabel(who)}
            className={buttonVariants({ variant: "ghost" })}
          >
            <CalendarClock className="size-icon-md" aria-hidden="true" />
            {t.operations.menu.restructure}
          </Link>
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
          <span className="flex items-center gap-sm">
            <span className="text-body-strong">{C.reported(who, amount)}</span>
            <ClientMark mark={claim.client.mark} size="sm" interactive={false} />
          </span>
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

type TodayData = Today;

/** Есть что показать картинкой: деньги сегодня, ожидание, просрочка или платежи за 14 дней. */
function hasGlance(d: TodayData): boolean {
  return (
    d.total.acceptedKop > 0 ||
    d.dueToday.length > 0 ||
    d.overdue.length > 0 ||
    d.days.some((x) => x.amountKop > 0)
  );
}

/**
 * «Сегодня» с первого взгляда (цикл 10, угол Б): кольцо «пришло / ждём ещё»,
 * просрочка крупной цифрой, мини-график «Пришло за 14 дней». Пустой день — текст.
 */
function TodayGlance({ data }: { data: TodayData }) {
  const V = t.visual.today;
  const waiting = data.dueToday.reduce((s, r) => s + r.dueKop, 0);
  const overdue = data.overdue.reduce((s, r) => s + r.overdueKop, 0);
  return (
    <section aria-label={V.title} className="rise grid gap-md sm:grid-cols-3">
      <div className="flex flex-col gap-sm rounded-lg bg-surface p-lg">
        <h2 className="text-small-strong text-mute">{V.title}</h2>
        <DayRing receivedKop={data.total.acceptedKop} waitingKop={waiting} />
      </div>
      <div className="flex flex-col gap-sm rounded-lg bg-surface p-lg">
        <h2 className="text-small-strong text-mute">{V.overdueTitle}</h2>
        {overdue > 0 ? (
          <>
            <p className="text-title text-tone-danger-ink tabular">{formatRub(BigInt(overdue))}</p>
            <p className="text-small text-mute">{V.overdueCount(data.overdue.length)}</p>
          </>
        ) : (
          <p className="text-body-strong text-tone-good-ink">{V.overdueNone}</p>
        )}
      </div>
      <div className="flex flex-col gap-sm rounded-lg bg-surface p-lg">
        <Sparkline values={data.days.map((x) => x.amountKop)} days={data.days.length} />
      </div>
    </section>
  );
}
