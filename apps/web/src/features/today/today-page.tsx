// «Сегодня» (03 п. 1.10, 08 §3, D-076) — главная кабинета.
// «Табло» (12.11.2026, голос владельца «дизайн очень плохой… кардинально
// другое решение»; выбран вариант 2 из трёх — docs/prototype/today/2-tablo.html):
// сверху плитки — «Пришло сегодня» с кольцом «из плана», «Просрочено» с
// возрастом долга, «Ждём» с «Принять»; ниже по срочности «Проверьте»,
// «Клиент не подтвердил», «С кого начинать» полосами дней просрочки, «Ждём
// сегодня» списком (если ждём больше одного), «Придёт» графиком и «Касса».
// Плитки — board.tsx. ПК: 6 / 3 / 3 сверху, очередь 8 / правая колонка 4.
// «Сообщили об оплате» и «Просят отсрочку» убраны (D-097).
// Блоки и их порядок — реестр окон (packages/rules/src/screens/web.ts,
// today.blocks): переставить блок — одна строка там; код блоков — TODAY_BLOCKS.
import { formatRub } from "@rasrochka/core";
import {
  type BlockIdOf,
  type BlockImpls,
  LISTS,
  renderBlocks,
  WEB_SCREENS,
  webPath,
} from "@rasrochka/rules";
import { formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode, useState } from "react";
import { useCan } from "@/access/can";
import {
  type Collections,
  collectionsQueryOptions,
  type Today,
  type TodayRow,
  todayQueryOptions,
} from "@/api/adapter";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { GoodsLine } from "@/components/ui/contract-brief";
import { IconButton } from "@/components/ui/icon-button";
import { CalendarCheck, ChartColumn, Phone, Wallet } from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { Tag } from "@/components/ui/tag";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { useLivePollMs } from "@/features/live/live-events";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { Block } from "./block";
import {
  CashTile,
  DebtTile,
  ForecastTile,
  QueueTile,
  ReceivedTile,
  shortName,
  WaitTile,
} from "./board";
import { ChecksBlock } from "./checks";
import { FirstSteps, firstStepsFor } from "./first-steps";

// Окна — отдельными кусками: «Сегодня» — первый экран, он грузится сразу.
const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");

const T = t.today;

export function TodayPage() {
  // Поток событий подключён — опрос редкий; нет — каждые 20 с (useLivePollMs).
  const pollMs = useLivePollMs();
  const today = useQuery({ ...todayQueryOptions(), refetchInterval: pollMs });
  const canAccept = useCan("payments.accept");
  const canForecast = useCan("today.forecast");
  const canReports = useCan("reports.view");
  const canRemind = useCan("contracts.remind");
  // Н-6 (цикл 12): прогноз запрашивается сразу, вместе с «Сегодня», а не после
  // его ответа — плитки берут готовое из общего кэша (тот же ключ).
  const collections = useQuery({
    ...collectionsQueryOptions(),
    enabled: canForecast,
    refetchInterval: pollMs,
  });
  const [accepting, setAccepting] = useState<AcceptTarget | null>(null);
  const accept = canAccept ? (r: TodayRow) => setAccepting(targetOf(r)) : null;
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
            to={webPath("reports") as string}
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
        // data-wide — на компьютере шире обычной колонки (как мастер договора).
        <div data-wide className="flex flex-col gap-xl">
          {renderBlocks(
            WEB_SCREENS.today.blocks,
            TODAY_BLOCKS,
            { data, collections, accept, firstSteps, canForecast, canRemind },
            (id, node: ReactNode) => (
              <Fragment key={id}>{node}</Fragment>
            ),
          )}
        </div>
      )}
      {accepting ? <AcceptDialog target={accepting} onClose={() => setAccepting(null)} /> : null}
    </Page>
  );
}

type TodayBlock = BlockIdOf<typeof WEB_SCREENS.today>;

/** Что нужно блокам «Сегодня»: ответ дня, прогноз, приём и права. */
interface TodayContext {
  data: Today;
  collections: UseQueryResult<Collections>;
  /** «Принять» по строке; null — нет права приёма. */
  accept: ((r: TodayRow) => void) | null;
  firstSteps: boolean;
  canForecast: boolean;
  canRemind: boolean;
}

/** Ступенька появления плитки: классы — литералами, чтобы их видел Tailwind. */
const RISE = ["rise", "rise [--rise-step:1]", "rise [--rise-step:2]", "rise [--rise-step:3]"];
const rise = (step: number) => RISE[Math.min(step, RISE.length - 1)];

/**
 * Блоки «Сегодня» — порядок и наличие в реестре окон (packages/rules/src/
 * screens/web.ts, today.blocks); группы glance и board — сетки плиток.
 */
export const TODAY_BLOCKS: BlockImpls<TodayBlock, TodayContext, ReactNode> = {
  "first-steps": {
    render: ({ data, firstSteps }) => (firstSteps ? <FirstSteps setup={data.setup} /> : null),
  },
  glance: {
    render: ({ data, firstSteps }, { inner }) =>
      !firstSteps && hasGlance(data) ? (
        <section
          aria-label={t.visual.today.title}
          className="grid grid-cols-2 gap-md lg:grid-cols-12 lg:gap-lg"
        >
          {inner}
        </section>
      ) : null,
  },
  received: {
    rises: true,
    render: ({ data }, { step }) => (
      <ReceivedTile data={data} className={cn(rise(step), "col-span-2 lg:col-span-6")} />
    ),
  },
  debt: {
    rises: true,
    render: ({ data, collections }, { step }) => (
      <DebtTile
        data={data}
        aging={collections.data?.aging}
        className={cn(rise(step), "lg:col-span-3")}
      />
    ),
  },
  wait: {
    rises: true,
    render: ({ data, accept }, { step }) => (
      <WaitTile data={data} onAccept={accept} className={cn(rise(step), "lg:col-span-3")} />
    ),
  },
  empty: {
    render: ({ data, firstSteps }) =>
      !firstSteps &&
      !hasGlance(data) &&
      data.overdue.length + data.dueToday.length + data.disputes.length + data.checks.length ===
        0 ? (
        <StateCard
          icon={CalendarCheck}
          art="calendar"
          title={T.emptyTitle}
          action={
            <Link
              to={webPath("contracts") as string}
              className={buttonVariants({ variant: "soft" })}
            >
              {T.toContracts}
            </Link>
          }
        >
          <p>{T.emptyText}</p>
        </StateCard>
      ) : null,
  },
  // Деньги могли прийти дважды (D-092) — выше очереди.
  checks: { render: ({ data }) => <ChecksBlock checks={data.checks} /> },
  disputes: {
    render: ({ data }) =>
      data.disputes.length > 0 ? (
        <Block title={T.disputes} count={data.disputes.length} limit={LISTS.previewRows}>
          {data.disputes.map((d, i) => (
            <DisputeRow key={d.contractId} dispute={d} step={i} />
          ))}
        </Block>
      ) : null,
  },
  board: {
    render: (_ctx, { inner }) => (
      <div className="grid grid-cols-2 gap-md lg:grid-cols-12 lg:items-start lg:gap-lg">
        {inner}
      </div>
    ),
  },
  queue: {
    render: ({ data, canRemind, accept }) =>
      data.overdue.length > 0 ? (
        <QueueTile
          rows={data.overdue}
          canRemind={canRemind}
          onAccept={accept}
          className="col-span-2 lg:col-span-8 lg:row-span-3"
        />
      ) : null,
  },
  // Один, кого ждём, — в плитке «Ждём» с кнопкой; несколько — списком.
  "due-today": {
    render: ({ data, accept }) =>
      data.dueToday.length > 1 ? (
        <div className="col-span-2 lg:col-span-4">
          <Block title={T.dueToday} count={data.dueToday.length} live limit={LISTS.previewRows}>
            {data.dueToday.map((r, i) => (
              <DueRow
                key={r.contractId}
                row={r}
                step={i}
                today={data.date}
                onAccept={accept ? () => accept(r) : null}
              />
            ))}
          </Block>
        </div>
      ) : null,
  },
  forecast: {
    render: ({ collections, canForecast }) =>
      canForecast ? (
        <ForecastTile
          data={collections.data}
          failed={collections.isError}
          onRetry={() => void collections.refetch()}
          className="lg:col-span-4"
        />
      ) : null,
  },
  cash: {
    render: ({ data, canForecast }) => (
      <CashTile
        total={data.total}
        className={cn(canForecast ? "col-span-1" : "col-span-2", "lg:col-span-4")}
      />
    ),
  },
};

/** «Клиент не подтвердил» (D-081): кто, почему, договор; позвонить — первым делом. */
function DisputeRow({ dispute, step }: { dispute: Today["disputes"][number]; step: number }) {
  const who = shortName(dispute.client);
  const reason =
    t.contracts.disputeReason[dispute.reason as keyof typeof t.contracts.disputeReason] ??
    dispute.reason;
  return (
    <ListRow
      step={step}
      link={{ to: webPath("contract"), params: { contractId: dispute.contractId } }}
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

/** Строка «Ждём сегодня» (когда ждём больше одного): сумма, «срок был …» и «Принять». */
function DueRow({
  row,
  today,
  step,
  onAccept,
}: {
  row: TodayRow;
  step: number;
  /** Бизнес-день «Сегодня»: дата раньше него — «срок был …» (льготные дни, К-1). */
  today: string;
  onAccept: (() => void) | null;
}) {
  const late = row.dueDate !== null && row.dueDate < today;
  const who = shortName(row.client);
  const amount = formatRub(BigInt(row.dueKop));
  return (
    <ListRow
      step={step}
      link={{ to: webPath("contract"), params: { contractId: row.contractId } }}
      leading={<Avatar name={who} mark={row.client.mark} />}
      title={who}
      sub={<GoodsLine goods={row.goods} />}
      fact={
        <>
          <Fact>{amount}</Fact>
          {late && row.dueDate ? <Fact>{T.dueWas(formatDayMonth(row.dueDate))}</Fact> : null}
        </>
      }
      action={
        onAccept ? (
          // Залитая кнопка на экране одна — «Принять» в плитке «Ждём»; здесь тихие.
          <Button
            size="sm"
            variant="soft"
            onClick={onAccept}
            aria-label={T.acceptLabel(who, amount)}
          >
            <Wallet className="size-icon-md" aria-hidden="true" />
            {t.payments.accept.open}
          </Button>
        ) : null
      }
    />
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
