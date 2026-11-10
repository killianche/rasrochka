// «Сегодня» (03 п. 1.10, 08 §3, D-076) — главная кабинета. Сверху за один экран —
// ответ «что у меня сегодня»: кольцо «пришло / ждём», просрочка крупно,
// мини-график с прошлыми двумя неделями. Ниже по срочности: «Проверьте»,
// «Клиент не подтвердил» → «С кого начинать» → «Ждём сегодня», «Итог дня» и
// прогноз. «Сообщили об оплате» и «Просят отсрочку» убраны (D-097).
// В строке очереди одно главное действие (позвонить, а без телефона — принять),
// остальные — в меню «Ещё» строки (цикл 11, угол А, как Stripe). Длинные очереди —
// первые строки и «Показать все · N» на месте, в том же порядке (Block, limit).
// Справа у кого есть «today.forecast» — столбики «Придёт по графику» и полоса
// «Возраст долга» (E1.9б, цикл 11) со ссылкой «Подробнее» на экран прогноза.
// 1440 — две колонки: слева проверки и очередь, справа ждём, итог дня и прогноз.
import { formatRub } from "@rasrochka/core";
import { COLLECTIONS, LISTS } from "@rasrochka/rules";
import { formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import {
  collectionsQueryOptions,
  type Today,
  type TodayRow,
  todayQueryOptions,
} from "@/api/adapter";
import { DayRing } from "@/components/charts/day-ring";
import { Sparkline } from "@/components/charts/sparkline";
import { StaffBars } from "@/components/charts/staff-bars";
import { ClientMark } from "@/components/client-mark";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { type RowAction, RowMenu } from "@/components/row-menu";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { CalendarCheck, ChevronRight, MessageCircle, Phone, Wallet } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/status-pill";
import { Tag } from "@/components/ui/tag";
import { useReminder } from "@/features/contracts/remind";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { useMe } from "@/features/shell/me-context";
import { Block } from "./block";
import { ChecksBlock } from "./checks";
import { MoneyAhead } from "./collections";
import { FirstSteps, firstStepsFor } from "./first-steps";

// Окна — отдельными кусками: «Сегодня» — первый экран, он грузится сразу.
const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");

const T = t.today;
const shortName = (c: { lastName: string; firstName: string }) =>
  `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export function TodayPage() {
  const today = useQuery({ ...todayQueryOptions(), refetchInterval: 60_000 });
  const canAccept = useCan("payments.accept");
  const canForecast = useCan("today.forecast");
  const canRemind = useCan("contracts.remind");
  // Н-6 (цикл 12): прогноз запрашивается сразу, вместе с «Сегодня», а не после
  // его ответа — блок ниже берёт готовое из общего кэша (тот же ключ). Было по
  // очереди: картинки появлялись на ≈ 0,9 с позже заголовка на слабом телефоне.
  useQuery({ ...collectionsQueryOptions(), enabled: canForecast, refetchInterval: 60_000 });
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
          {firstSteps ? <FirstSteps setup={data.setup} /> : null}
          {!firstSteps && hasGlance(data) ? <TodayGlance data={data} /> : null}
          {!firstSteps &&
          !hasGlance(data) &&
          data.overdue.length + data.dueToday.length + data.disputes.length + data.checks.length ===
            0 ? (
            <StateCard
              icon={CalendarCheck}
              art="calendar"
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
          <div className="grid grid-cols-1 gap-xl lg:grid-cols-2 lg:items-start">
            <div className="flex flex-col gap-xl">
              {/* Деньги могли прийти дважды (D-092) — выше всего остального. */}
              <ChecksBlock checks={data.checks} />
              {data.disputes.length > 0 ? (
                <Block title={T.disputes} count={data.disputes.length} limit={LISTS.previewRows}>
                  {data.disputes.map((d) => (
                    <DisputeRow key={d.contractId} dispute={d} />
                  ))}
                </Block>
              ) : null}
              {data.overdue.length > 0 ? (
                <Block
                  title={T.queue.title}
                  count={data.overdue.length}
                  hint={T.queue.why[COLLECTIONS.priority]}
                  limit={COLLECTIONS.queueSize}
                >
                  {data.overdue.map((r) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue
                      canRemind={canRemind}
                      onAccept={canAccept ? () => setAccepting(targetOf(r)) : null}
                    />
                  ))}
                </Block>
              ) : null}
            </div>
            <div className="flex flex-col gap-xl">
              {data.dueToday.length > 0 ? (
                <Block title={T.dueToday} count={data.dueToday.length} limit={LISTS.previewRows}>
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
              <DayTotal total={data.total} />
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
    <li className="flex items-center gap-md border-b border-hairline px-lg py-md last:border-b-0">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: dispute.contractId }}
        className="flex min-w-0 flex-1 flex-col gap-xxs"
      >
        <span className="text-body-strong">{who}</span>
        {/* Причина — красной меткой, номер договора — тихо рядом (цикл 15). */}
        <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs">
          <Tag tone="danger">{T.disputeReason(reason)}</Tag>
          <span className="text-small text-mute tabular">{dispute.number}</span>
        </span>
        {dispute.comment ? <span className="text-small text-mute">«{dispute.comment}»</span> : null}
      </Link>
      {dispute.client.phone ? (
        // Как в очереди: на телефоне — только значок, имя и номер — в aria-label.
        <a
          href={`tel:${dispute.client.phone}`}
          aria-label={T.callLabel(`${who} ${formatPhoneE164(dispute.client.phone)}`)}
          className={buttonVariants({ variant: "soft", size: "sm", className: "shrink-0" })}
        >
          <Phone className="size-icon-md" aria-hidden="true" />
          <span className="max-sm:sr-only">{T.call}</span>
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
  canRemind = false,
  onAccept,
}: {
  row: TodayRow;
  overdue: boolean;
  /** «Напомнить со своего телефона» (E1.11) — в очереди, тем, у кого contracts.remind. */
  canRemind?: boolean;
  /** Бизнес-день «Сегодня»: дата раньше него — «срок был …» (льготные дни, К-1). */
  today?: string;
  onAccept: (() => void) | null;
}) {
  const late = !overdue && today !== undefined && row.dueDate !== null && row.dueDate < today;
  const who = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  const phone = row.client.phone;
  const remind = useReminder(row.contractId);
  // Главное действие строки: в очереди просрочки — позвонить; без телефона и в
  // «Ждём сегодня» — принять. Остальное — меню «Ещё» (цикл 11, угол А).
  const callFirst = overdue && phone !== null;
  const menu: RowAction[] = [];
  if (callFirst && onAccept) {
    menu.push({
      key: "accept",
      label: t.payments.accept.open,
      icon: Wallet,
      ariaLabel: T.acceptLabel(who, amount),
      onSelect: onAccept,
    });
  }
  if (overdue && canRemind && phone) {
    menu.push({
      key: "remind",
      label: t.reminders.button,
      icon: MessageCircle,
      ariaLabel: t.reminders.buttonLabel(who),
      disabled: remind.pending,
      onSelect: remind.start,
    });
  }
  return (
    <li className="flex items-center gap-md border-b border-hairline px-lg py-md last:border-b-0">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: row.contractId }}
        className="flex min-w-0 flex-1 flex-col gap-xxs"
      >
        <span className="flex flex-wrap items-center gap-sm">
          <span className="text-body-strong">{who}</span>
          <ClientMark mark={row.client.mark} size="sm" interactive={false} />
          {/* Уже напоминали сегодня — второй раз звонить не надо (E1.11). */}
          {row.remindedToday > 0 ? <Tag tone="mute">{t.reminders.remindedToday}</Tag> : null}
        </span>
        {/* Просрочка — пилюлей, как везде (цикл 12): цвет + знак + слово. */}
        <span className="flex flex-wrap items-center gap-x-sm gap-y-xxs text-small text-mute tabular">
          <span className={overdue ? "text-small-strong text-ink" : undefined}>{amount}</span>
          {overdue ? (
            <StatusPill
              kind="installment"
              status="overdue"
              label={T.overduePill(row.overdueDays)}
            />
          ) : null}
          <span>
            {[late && row.dueDate ? T.dueWas(formatDayMonth(row.dueDate)) : null, row.number]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </Link>
      <div className="flex shrink-0 items-center gap-xs">
        {callFirst ? (
          <a
            href={`tel:${phone}`}
            aria-label={T.callLabel(`${who} ${formatPhoneE164(phone)}`)}
            className={buttonVariants({ variant: "soft", size: "sm" })}
          >
            <Phone className="size-icon-md" aria-hidden="true" />
            <span className="max-sm:sr-only">{T.call}</span>
          </a>
        ) : onAccept ? (
          // В строке очереди — тихая кнопка: залитых на экране «Сегодня» нет, строк много (цикл 13).
          <Button
            size="sm"
            variant="soft"
            onClick={onAccept}
            aria-label={T.acceptLabel(who, amount)}
          >
            <Wallet className="size-icon-md" aria-hidden="true" />
            {/* На телефоне — только значок (как «Позвонить»), полное — в aria-label. */}
            <span className="max-sm:sr-only">{t.payments.accept.open}</span>
          </Button>
        ) : null}
        <RowMenu who={who} actions={menu} />
      </div>
      {remind.dialog}
    </li>
  );
}

/**
 * «Итог дня» (цикл 11): сумма — уже в кольце сверху, здесь не повторяется;
 * кто сколько принял — полосками; было сторно — строкой «принято · сторно»;
 * «Касса за день ›» — подробности.
 */
function DayTotal({ total }: { total: Today["total"] }) {
  return (
    <section aria-label={T.dayTotal} className="flex flex-col gap-md rounded-lg bg-surface p-lg">
      <div className="flex items-start justify-between gap-md">
        <div className="flex min-w-0 flex-col gap-xxs">
          <h2 className="text-heading">{T.dayTotal}</h2>
          <p className="text-small text-mute tabular">
            {total.reversedCount === 0
              ? t.cash.payments(total.count)
              : // Было сторно (цикл 9, ревью): итог = принято − сторно, как в «Кассе».
                [
                  t.cash.accepted(
                    t.cash.payments(total.count),
                    formatRub(BigInt(total.acceptedKop)),
                  ),
                  t.cash.reversed(total.reversedCount, formatRub(BigInt(total.reversedKop))),
                ].join(" · ")}
          </p>
        </div>
        <Link
          to={sectionById("cash").path as string}
          className={buttonVariants({ variant: "link", className: "min-h-touch shrink-0" })}
        >
          {T.toCash}
          <ChevronRight className="size-icon-md" aria-hidden="true" />
        </Link>
      </div>
      {/* Было сторно — итог дня отличается от «пришло» в кольце: показываем его. */}
      {total.reversedCount > 0 ? (
        <p className="text-title tabular">{formatRub(BigInt(total.amountKop))}</p>
      ) : null}
      {total.byStaff.length > 0 ? <StaffBars rows={total.byStaff} /> : null}
    </section>
  );
}

type TodayData = Today;

/** Есть что показать картинкой: деньги сегодня, ожидание, просрочка или платежи за 14 дней. */
function hasGlance(d: TodayData): boolean {
  return (
    d.total.acceptedKop > 0 ||
    d.dueToday.length > 0 ||
    d.overdue.length > 0 ||
    d.days.some((x) => x.amountKop > 0) ||
    d.previousDays.some((x) => x.amountKop > 0)
  );
}

/**
 * «Сегодня» с первого взгляда (цикл 10, угол Б; цикл 11 — короче): одна карточка
 * — кольцо «пришло / ждём ещё» и просрочка крупно в две колонки; вторая —
 * мини-график «Пришло за 14 дней» с прошлыми двумя неделями пунктиром.
 */
function TodayGlance({ data }: { data: TodayData }) {
  const V = t.visual.today;
  const waiting = data.dueToday.reduce((s, r) => s + r.dueKop, 0);
  const overdue = data.overdue.reduce((s, r) => s + r.overdueKop, 0);
  return (
    <section aria-label={V.title} className="rise grid gap-md lg:grid-cols-[3fr_2fr]">
      <div className="grid grid-cols-1 gap-lg rounded-lg bg-surface p-lg sm:grid-cols-2">
        <div className="flex flex-col gap-sm">
          <h2 className="text-small-strong text-mute">{V.title}</h2>
          {/* «Пришло» — как итог дня и «Касса»: принято − сторно (не ниже нуля). */}
          <DayRing receivedKop={Math.max(0, data.total.amountKop)} waitingKop={waiting} />
        </div>
        <div className="flex flex-col gap-sm">
          <h2 className="text-small-strong text-mute">{V.overdueTitle}</h2>
          {overdue > 0 ? (
            <>
              <p className="text-title text-tone-danger-ink tabular">
                {formatRub(BigInt(overdue))}
              </p>
              <p className="text-small text-mute">{V.overdueCount(data.overdue.length)}</p>
            </>
          ) : (
            <p className="text-body-strong text-tone-good-ink">{V.overdueNone}</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-sm rounded-lg bg-surface p-lg">
        <Sparkline
          values={data.days.map((x) => x.amountKop)}
          previous={data.previousDays.map((x) => x.amountKop)}
          days={data.days.length}
        />
      </div>
    </section>
  );
}
