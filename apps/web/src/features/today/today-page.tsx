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
// Редизайн 10.11.2026 (docs/reviews/2026-11-10-redesign.md §5.1, макет
// /tmp/redesign/web-today-*): герой «Пришло сегодня» на материальной карточке
// с полосой к плану и мини-графиком 14 дней, плитка «Просрочено» с полосой
// возраста долга; в строках — аватар с буквой, «⚠ 40 дней», сумма и круглый
// звонок; номер договора и пилюли рейтинга из строк ушли (номер — в договоре,
// буква — на аватаре, полное слово — подсказкой). ПК: герой 7 / плитка 5,
// список 7 / правая колонка 5.
import { type AgingBucket, formatRub } from "@rasrochka/core";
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
import { AgingBar } from "@/components/charts/aging-bar";
import { HeroSpark } from "@/components/charts/sparkline";
import { StaffBars } from "@/components/charts/staff-bars";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { type RowAction, RowMenu } from "@/components/row-menu";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { GoodsLine } from "@/components/ui/contract-brief";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowDownWideNarrow,
  Bell,
  CalendarCheck,
  ChartColumn,
  ChevronRight,
  CircleCheck,
  MessageCircle,
  Phone,
  TriangleAlert,
  Wallet,
} from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { MaterialCard } from "@/components/ui/material-card";
import { HeroAmount, HeroBar } from "@/components/ui/money-hero";
import { Tag } from "@/components/ui/tag";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { useReminder } from "@/features/contracts/remind";
import { useLivePollMs } from "@/features/live/live-events";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { useWideScreen } from "@/lib/wide-screen";
import { Block } from "./block";
import { ChecksBlock } from "./checks";
import { MoneyAhead } from "./collections";
import { dayMoney } from "./day-money";
import { FirstSteps, firstStepsFor } from "./first-steps";

// Окна — отдельными кусками: «Сегодня» — первый экран, он грузится сразу.
const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");

const T = t.today;
const shortName = (c: { lastName: string; firstName: string }) =>
  `${c.firstName} ${c.lastName.slice(0, 1)}.`;

export function TodayPage() {
  // Поток событий подключён — опрос редкий; нет — каждые 20 с (useLivePollMs).
  const pollMs = useLivePollMs();
  const today = useQuery({ ...todayQueryOptions(), refetchInterval: pollMs });
  const canAccept = useCan("payments.accept");
  const canForecast = useCan("today.forecast");
  const canReports = useCan("reports.view");
  const canRemind = useCan("contracts.remind");
  // Н-6 (цикл 12): прогноз запрашивается сразу, вместе с «Сегодня», а не после
  // его ответа — блок ниже берёт готовое из общего кэша (тот же ключ). Было по
  // очереди: картинки появлялись на ≈ 0,9 с позже заголовка на слабом телефоне.
  const collections = useQuery({
    ...collectionsQueryOptions(),
    enabled: canForecast,
    refetchInterval: pollMs,
  });
  const [accepting, setAccepting] = useState<AcceptTarget | null>(null);
  const data = today.data;
  // «Первые шаги» — тем, кто может их сделать; кассиру нового магазина — обычное пустое состояние.
  const me = useMe();
  const firstSteps = data !== undefined && firstStepsFor(me, data.setup).length > 0;

  return (
    <Page
      title={T.title}
      {...(data ? { titleMute: formatDayMonth(data.date) } : {})}
      // Аналитика (11.11.2026) — одной кнопкой в шапке «Сегодня».
      action={
        canReports ? (
          <Link
            to={sectionById("reports").path as string}
            className={buttonVariants({ variant: "soft", size: "sm" })}
          >
            <ChartColumn className="size-icon-md" aria-hidden="true" />
            {t.reports.open}
          </Link>
        ) : null
      }
    >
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
          {!firstSteps && hasGlance(data) ? (
            <TodayGlance data={data} aging={collections.data?.aging} />
          ) : null}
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
          <div className="grid grid-cols-1 gap-xl lg:grid-cols-12 lg:items-start">
            <div className="flex min-w-0 flex-col gap-xl lg:col-span-7">
              {/* Деньги могли прийти дважды (D-092) — выше всего остального. */}
              <ChecksBlock checks={data.checks} />
              {data.disputes.length > 0 ? (
                <Block title={T.disputes} count={data.disputes.length} limit={LISTS.previewRows}>
                  {data.disputes.map((d, i) => (
                    <DisputeRow key={d.contractId} dispute={d} step={i} />
                  ))}
                </Block>
              ) : null}
              {data.overdue.length > 0 ? (
                <Block
                  title={T.queue.title}
                  count={data.overdue.length}
                  after={<QueueOrder />}
                  limit={COLLECTIONS.queueSize}
                >
                  {data.overdue.map((r, i) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue
                      step={i}
                      canRemind={canRemind}
                      onAccept={canAccept ? () => setAccepting(targetOf(r)) : null}
                    />
                  ))}
                </Block>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-xl lg:col-span-5">
              {data.dueToday.length > 0 ? (
                <Block
                  title={T.dueToday}
                  count={data.dueToday.length}
                  live
                  limit={LISTS.previewRows}
                >
                  {data.dueToday.map((r, i) => (
                    <DueRow
                      key={r.contractId}
                      row={r}
                      overdue={false}
                      step={i}
                      // Одна залитая кнопка на экран (§7): у первой строки, у остальных — тихая.
                      primary={i === 0}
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

/** Порядок очереди: на телефоне — значок с подсказкой, на ПК — и короткая подпись. */
function QueueOrder() {
  const why = T.queue.why[COLLECTIONS.priority];
  return (
    <span className="flex items-center gap-xs text-small text-mute" title={why}>
      <ArrowDownWideNarrow className="size-icon-md shrink-0" aria-hidden="true" />
      <span className="sr-only">{why}</span>
      <span aria-hidden="true" className="max-lg:hidden">
        {T.web.sortShort}
      </span>
    </span>
  );
}

/** «Клиент не подтвердил» (D-081): кто, почему, договор; позвонить — первым делом. */
function DisputeRow({ dispute, step }: { dispute: Today["disputes"][number]; step: number }) {
  const who = shortName(dispute.client);
  const reason =
    t.contracts.disputeReason[dispute.reason as keyof typeof t.contracts.disputeReason] ??
    dispute.reason;
  return (
    <ListRow
      step={step}
      link={{ to: "/contracts/$contractId", params: { contractId: dispute.contractId } }}
      leading={<Avatar name={who} />}
      title={who}
      fact={
        <>
          {/* Причина — мягкой красной меткой (статус — подложкой soft-тона). */}
          <Tag tone="danger">{T.disputeReason(reason)}</Tag>
          {/* Номер договора тут нужен: «Это не я» — разбирают по договору. */}
          <Fact>{dispute.number}</Fact>
          {dispute.comment ? <Fact>«{dispute.comment}»</Fact> : null}
        </>
      }
      action={
        dispute.client.phone ? (
          <>
            <IconButton
              asChild
              label={T.callLabel(`${who} ${formatPhoneE164(dispute.client.phone)}`)}
            >
              <a href={`tel:${dispute.client.phone}`}>
                <Phone aria-hidden="true" />
              </a>
            </IconButton>
            <WhatsAppButton phone={dispute.client.whatsapp} label={T.whatsappLabel(who)} />
          </>
        ) : null
      }
    />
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
  step,
  primary = false,
  canRemind = false,
  onAccept,
}: {
  row: TodayRow;
  overdue: boolean;
  step: number;
  /** Залитая «Принять» — у первой строки «Ждём сегодня». */
  primary?: boolean;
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
  // Главное действие строки: в очереди просрочки — позвонить (круглая кнопка);
  // без телефона и в «Ждём сегодня» — принять. Остальное — «⋯» строки.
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
    <ListRow
      step={step}
      link={{ to: "/contracts/$contractId", params: { contractId: row.contractId } }}
      leading={<Avatar name={who} mark={row.client.mark} />}
      title={who}
      sub={<GoodsLine goods={row.goods} />}
      // Просрочка — днями со знаком (цвет + знак + слово для диктора), когда платил и весь
      // долг; справа — сколько именно просрочено, с подписью. В «Ждём сегодня» — сумма.
      fact={
        overdue ? (
          <>
            <Fact tone="danger">
              <span className="sr-only">{t.status.schedule.overdue} · </span>
              {T.overdueDays(row.overdueDays)}
            </Fact>
            <Fact>
              {row.lastPaidOn ? T.paidSince(formatDayMonth(row.lastPaidOn)) : T.neverPaid}
            </Fact>
            {/* Весь долг — если он больше просроченного, иначе повтор суммы справа. */}
            {row.remainingKop > row.overdueKop ? (
              <Fact>{T.debtTotal(formatRub(BigInt(row.remainingKop)))}</Fact>
            ) : null}
            {/* Уже напоминали сегодня — второй раз звонить не надо (E1.11). */}
            {row.remindedToday > 0 ? (
              <Fact icon={Bell}>
                <span className="sr-only">{t.reminders.remindedToday}</span>
                <span aria-hidden="true">{t.reminders.remindedShort}</span>
              </Fact>
            ) : null}
          </>
        ) : (
          <>
            <Fact>{amount}</Fact>
            {late && row.dueDate ? <Fact>{T.dueWas(formatDayMonth(row.dueDate))}</Fact> : null}
          </>
        )
      }
      {...(overdue
        ? {
            amount: (
              <span className="flex flex-col items-end">
                <span className="sr-only">
                  {T.overdueSpoken(amount, formatRub(BigInt(row.remainingKop)))}
                </span>
                <span aria-hidden="true" className="text-tone-danger-ink">
                  {amount}
                </span>
                <span aria-hidden="true" className="text-caption text-mute">
                  {T.overdueAmount}
                </span>
              </span>
            ),
          }
        : {})}
      action={
        <>
          {callFirst ? (
            <>
              <IconButton asChild label={T.callLabel(`${who} ${formatPhoneE164(phone)}`)}>
                <a href={`tel:${phone}`}>
                  <Phone aria-hidden="true" />
                </a>
              </IconButton>
              <WhatsAppButton phone={row.client.whatsapp} label={T.whatsappLabel(who)} />
            </>
          ) : onAccept ? (
            <Button
              size="sm"
              variant={primary ? "primary" : "soft"}
              onClick={onAccept}
              aria-label={T.acceptLabel(who, amount)}
            >
              <Wallet className="size-icon-md" aria-hidden="true" />
              {t.payments.accept.open}
            </Button>
          ) : null}
          {/* «⋯» (принять, напомнить) — на ПК; на телефоне те же действия — в карточке договора (макет 390). */}
          {menu.length > 0 ? (
            <span className="max-sm:hidden">
              <RowMenu who={who} actions={menu} />
            </span>
          ) : null}
          {remind.dialog}
        </>
      }
    />
  );
}

/**
 * «Касса за день» (цикл 11; редизайн 10.11.2026): сумма — уже в герое, здесь не
 * повторяется; одна строка «24 платежа, 1 сторно» (полное «принято … · сторно …»
 * — подсказкой и для диктора; суммы — в «Кассе»), кто сколько принял — полосками.
 * Было сторно — итог дня отличается от «пришло» в герое: показываем его.
 */
function DayTotal({ total }: { total: Today["total"] }) {
  const full =
    total.reversedCount === 0
      ? t.cash.payments(total.count)
      : [
          t.cash.accepted(t.cash.payments(total.count), formatRub(BigInt(total.acceptedKop))),
          t.cash.reversed(total.reversedCount, formatRub(BigInt(total.reversedKop))),
        ].join(" · ");
  return (
    <Card aria-label={T.dayTotal} className="flex flex-col gap-md">
      <CardHead
        icon={Wallet}
        title={T.toCash}
        to={sectionById("cash").path as string}
        sub={
          <span title={full}>
            <span aria-hidden="true">{T.web.cashSub(total.count, total.reversedCount)}</span>
            <span className="sr-only">{full}</span>
          </span>
        }
      />
      {/* Сторно вчерашнего увело итог ниже нуля — в герое «Пришло» 0, итог виден здесь. */}
      {total.amountKop < 0 ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-md text-small text-mute">
          {T.dayTotal}
          <span className="text-body-strong text-ink tabular">
            {formatRub(BigInt(total.amountKop))}
          </span>
        </p>
      ) : null}
      {total.byStaff.length > 0 ? <StaffBars rows={total.byStaff} /> : null}
    </Card>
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
 * «Сегодня» с первого взгляда (редизайн 10.11.2026): герой «Пришло сегодня» —
 * сумма с полосой к плану дня и «Ждём ещё», в подвале (на ПК — справа) «За 14
 * дней» с мини-графиком; рядом плитка «Просрочено» с полосой возраста долга.
 */
function TodayGlance({
  data,
  aging,
}: {
  data: TodayData;
  aging?: readonly AgingBucket[] | undefined;
}) {
  const V = t.visual.today;
  const W = T.web;
  const { waitingKop: waiting, receivedKop: received, planKop: plan, pct } = dayMoney(data);
  const overdue = data.overdue.reduce((s, r) => s + r.overdueKop, 0);
  // Людей, а не договоров: у одного клиента бывает два договора на сегодня.
  const clients = new Set(data.dueToday.map((r) => r.client.personId)).size;
  const wide = useWideScreen();
  const spark = (
    <HeroSpark
      values={data.days.map((x) => x.amountKop)}
      previous={data.previousDays.map((x) => x.amountKop)}
      days={data.days.length}
      wide={wide}
    />
  );
  return (
    <section aria-label={V.title} className="grid grid-cols-1 gap-lg lg:grid-cols-12">
      <MaterialCard
        aria-label={V.ring(formatRub(BigInt(received)), formatRub(BigInt(waiting)))}
        className="rise lg:col-span-7"
      >
        <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="flex min-w-0 flex-col gap-md">
            <p className="text-label text-material-ink-2">{W.received}</p>
            <HeroAmount kop={BigInt(received)} />
            {plan > 0 ? <HeroBar pct={pct} /> : null}
            <p className="text-body text-material-ink-2 tabular">
              {waiting > 0 ? (
                <>
                  {W.waiting}{" "}
                  <span className="text-body-strong text-material-ink">
                    {formatRub(BigInt(waiting))}
                  </span>{" "}
                  <span className="whitespace-nowrap">{W.waitingFrom(clients)}</span>
                </>
              ) : data.total.count > 0 ? (
                V.allIn
              ) : (
                V.nothingDue
              )}
            </p>
          </div>
          <div className="min-w-0 border-t border-material-track pt-md lg:border-t-0 lg:border-l lg:pt-0 lg:pl-xl">
            {spark}
          </div>
        </div>
      </MaterialCard>
      <OverdueTile
        overdueKop={overdue}
        contracts={data.overdue.length}
        aging={aging}
        className="rise [--rise-step:1] lg:col-span-5"
      />
    </section>
  );
}

/** Плитка «Просрочено»: знак, чип «5 договоров ›», число stat, полоса возраста и легенда. */
function OverdueTile({
  overdueKop,
  contracts,
  aging,
  className,
}: {
  overdueKop: number;
  contracts: number;
  aging?: readonly AgingBucket[] | undefined;
  className?: string;
}) {
  const V = t.visual.today;
  const count = V.overdueCount(contracts);
  return (
    <Card aria-label={V.overdueTitle} className={cn("flex flex-col gap-md", className)}>
      <div className="flex flex-wrap items-center gap-sm">
        <span className="grid size-icon-button max-w-avatar-cap max-h-avatar-cap shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
          <TriangleAlert className="size-icon-md" aria-hidden="true" />
        </span>
        <h2 className="min-w-0 flex-1 text-label text-mute">{T.web.overdue}</h2>
        {contracts > 0 ? (
          <Link
            to={sectionById("contracts").path as string}
            search={{ overdue: "1" } as never}
            aria-label={T.web.overdueLink(count)}
            className="flex min-h-touch items-center gap-xs rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="rounded-full bg-danger-soft px-md py-xxs text-small-strong text-danger-ink tabular">
              {count}
            </span>
            <ChevronRight className="size-icon-md text-mute" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {overdueKop > 0 ? (
        <>
          <HeroAmount kop={BigInt(overdueKop)} size="stat" className="text-danger-ink" />
          {aging ? <AgingBar buckets={aging} compact /> : null}
        </>
      ) : (
        <p className="flex items-center gap-xs text-body-strong text-tone-good-ink">
          <CircleCheck className="size-icon-md text-tone-good" aria-hidden="true" />
          {V.overdueNone}
        </p>
      )}
    </Card>
  );
}
