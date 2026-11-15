// «Сегодня» (03 п. 1.10, 08 §3, D-076) — главная кабинета.
// Этап 4 переноса «Ночного сейфа» (D-144, макет docs/prototype/redesign-20261115/
// ux2/smes/1-today, словарь цифр ux2/FINANCE.md): сверху «Пришло сегодня X из Y
// по графику» с полосой, две плитки по людям — «Ждём сегодня» и «Просрочено»;
// ниже стопки карточек тех же людей и одна свёрнутая строка «Уже заплатили».
// Каждый человек — ровно в одной группе (today-people.ts). «Проверьте» и
// «Клиент не подтвердил» — только когда в них что-то есть: это работа, которую
// нельзя терять. Прогноз — из «Отчётов», касса — своим разделом («Ещё»).
// На компьютере — та же логика в ширину: сводка 6 / 3 / 3, стопки рядом.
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
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode, useId, useState } from "react";
import { useCan } from "@/access/can";
import { type Today, type TodayRow, todayQueryOptions } from "@/api/adapter";
import { CardStack, hueOf, type StackCard } from "@/components/card-stack";
import { lazyPart } from "@/components/lazy-page";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  CalendarCheck,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Phone,
  TriangleAlert,
  Wallet,
} from "@/components/ui/icons";
import { Fact, ListRow } from "@/components/ui/list-row";
import { HeroAmount, MoneyHero } from "@/components/ui/money-hero";
import { Tag } from "@/components/ui/tag";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { RemindButton } from "@/features/contracts/remind";
import { useLivePollMs } from "@/features/live/live-events";
import type { AcceptTarget } from "@/features/payments/accept-dialog";
import { useMe } from "@/features/shell/me-context";
import { cn } from "@/lib/utils";
import { Block } from "./block";
import { ChecksBlock } from "./checks";
import { dayMoney } from "./day-money";
import { FirstSteps, firstStepsFor } from "./first-steps";
import { type PaidPerson, type TodayPeople, type TodayPerson, todayPeople } from "./today-people";

// Окна — отдельными кусками: «Сегодня» — первый экран, он грузится сразу.
const AcceptDialog = lazyPart(() => import("@/features/payments/accept-dialog"), "AcceptDialog");

const T = t.today;
const D = T.web.day;

/** Якоря стопок: плитки ведут к ним. */
const WAIT_ID = "today-wait";
const LATE_ID = "today-late";

export const shortName = (c: { lastName: string; firstName: string }) =>
  `${c.firstName} ${c.lastName.slice(0, 1)}.`;
const fullName = (c: { lastName: string; firstName: string }) => `${c.firstName} ${c.lastName}`;
const rub = (kop: number) => formatRub(BigInt(kop));

export function TodayPage() {
  // Поток событий подключён — опрос редкий; нет — каждые 20 с (useLivePollMs).
  const pollMs = useLivePollMs();
  const today = useQuery({ ...todayQueryOptions(), refetchInterval: pollMs });
  const canAccept = useCan("payments.accept");
  const canReports = useCan("reports.view");
  const canRemind = useCan("contracts.remind");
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
      // Отчёты — маленькой ссылкой в шапке (этап 4): главное на экране — деньги и люди.
      action={
        canReports ? (
          <Link
            to={webPath("reports") as string}
            className="inline-flex min-h-touch items-center gap-xs rounded-md text-small-strong text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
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
            { data, people: todayPeople(data), accept, firstSteps, canRemind },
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

/** Что нужно блокам «Сегодня»: ответ дня, люди по группам, приём и права. */
interface TodayContext {
  data: Today;
  people: TodayPeople;
  /** «Принять» по договору; null — нет права приёма. */
  accept: ((r: TodayRow) => void) | null;
  firstSteps: boolean;
  canRemind: boolean;
}

/** Ступенька появления плитки: классы — литералами, чтобы их видел Tailwind. */
const RISE = ["rise", "rise [--rise-step:1]", "rise [--rise-step:2]", "rise [--rise-step:3]"];
const rise = (step: number) => RISE[Math.min(step, RISE.length - 1)];

/** Есть что показать сводкой: деньги сегодня, кого ждём, кто в просрочке. */
function hasGlance(d: Today, p: TodayPeople): boolean {
  return d.total.acceptedKop > 0 || p.late.length + p.wait.length + p.paid.length > 0;
}

/**
 * Блоки «Сегодня» — порядок и наличие в реестре окон (packages/rules/src/
 * screens/web.ts, today.blocks); группы glance и stacks — сетки со своими блоками.
 */
export const TODAY_BLOCKS: BlockImpls<TodayBlock, TodayContext, ReactNode> = {
  "first-steps": {
    render: ({ data, firstSteps }) => (firstSteps ? <FirstSteps setup={data.setup} /> : null),
  },
  glance: {
    render: ({ data, people, firstSteps }, { inner }) =>
      !firstSteps && hasGlance(data, people) ? (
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
      <DayHero data={data} className={cn(rise(step), "col-span-2 lg:col-span-6")} />
    ),
  },
  "wait-tile": {
    rises: true,
    render: ({ people }, { step }) => (
      <PeopleTile
        title={D.waitTitle}
        kop={people.waitKop}
        people={people.wait.length}
        target={WAIT_ID}
        none={D.waitNone}
        className={cn(rise(step), "lg:col-span-3")}
      />
    ),
  },
  "late-tile": {
    rises: true,
    render: ({ people }, { step }) => (
      <PeopleTile
        title={D.lateTitle}
        kop={people.lateKop}
        people={people.late.length}
        target={LATE_ID}
        none={t.visual.today.overdueNone}
        late
        className={cn(rise(step), "lg:col-span-3")}
      />
    ),
  },
  empty: {
    render: ({ data, people, firstSteps }) =>
      !firstSteps && !hasGlance(data, people) && data.disputes.length + data.checks.length === 0 ? (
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
  // Деньги могли прийти дважды (D-092) — выше стопок; пусто — блока нет.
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
  // ПК: две стопки рядом; телефон — одна под другой.
  stacks: {
    render: ({ people }, { inner }) =>
      people.wait.length + people.late.length > 0 ? (
        <div className="grid grid-cols-1 gap-xl lg:grid-cols-2 lg:items-start lg:gap-lg">
          {inner}
        </div>
      ) : null,
  },
  wait: {
    render: ({ data, people, accept }) =>
      people.wait.length > 0 ? (
        <StackSection id={WAIT_ID} title={D.waitTitle} people={people.wait.length}>
          <CardStack
            label={D.waitTitle}
            cards={people.wait.map((p) => waitCard(p, data.date, accept))}
          />
        </StackSection>
      ) : null,
  },
  late: {
    render: ({ people, accept, canRemind }) =>
      people.late.length > 0 ? (
        <StackSection id={LATE_ID} title={D.lateTitle} people={people.late.length}>
          <CardStack
            label={D.lateTitle}
            cards={people.late.map((p) => lateCard(p, accept, canRemind))}
          />
        </StackSection>
      ) : null,
  },
  paid: {
    render: ({ people }) =>
      people.paid.length > 0 ? <PaidRow paid={people.paid} totalKop={people.paidKop} /> : null,
  },
};

// ——— Сводка ———

/** «Пришло сегодня X ₽», полоса и «из Y ₽ по графику» (план — day-money.ts). */
function DayHero({ data, className }: { data: Today; className?: string }) {
  const { receivedKop, planKop, pct } = dayMoney(data);
  return (
    <section data-money aria-label={T.web.received} className={cn("min-w-0", className)}>
      <MoneyHero
        label={T.web.received}
        kop={BigInt(receivedKop)}
        bar={
          planKop > 0 ? (
            <span role="img" aria-label={D.scheduleBar(rub(receivedKop), rub(planKop))}>
              <span className="block h-progress-bar overflow-hidden rounded-full bg-material-track">
                <span
                  className="bar-fill block h-full rounded-full bg-material-fill"
                  style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }}
                />
              </span>
            </span>
          ) : undefined
        }
        sub={
          planKop > 0 ? (
            <>
              {D.ofSchedule}{" "}
              <span className="text-body-strong text-material-ink">{rub(planKop)}</span>{" "}
              {D.scheduleWord}
            </>
          ) : (
            D.nothingScheduled
          )
        }
      />
    </section>
  );
}

/** Плитка «Ждём сегодня» / «Просрочено»: сумма и сколько людей; ведёт к стопке ниже. */
function PeopleTile({
  title,
  kop,
  people,
  target,
  none,
  late = false,
  className,
}: {
  title: string;
  kop: number;
  people: number;
  /** id стопки на этой странице. */
  target: string;
  /** Никого: «Просрочки нет». */
  none: string;
  late?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-xs text-label text-mute">
        <span className="min-w-0 truncate">{title}</span>
        {people > 0 ? <ChevronDown className="size-icon-md shrink-0" aria-hidden="true" /> : null}
      </span>
      {people > 0 ? (
        <>
          <HeroAmount kop={BigInt(kop)} size="stat" className={late ? "text-danger-ink" : ""} />
          <span className="mt-auto text-small text-mute">{D.people(people)}</span>
        </>
      ) : (
        <span className="flex items-center gap-xs text-body-strong text-tone-good-ink">
          <CircleCheck className="size-icon-md shrink-0 text-tone-good" aria-hidden="true" />
          {none}
        </span>
      )}
    </>
  );
  const box = cn("card flex min-w-0 flex-col gap-xs p-lg", className);
  if (people === 0) {
    return (
      <div data-money className={box}>
        {body}
      </div>
    );
  }
  return (
    <a
      href={`#${target}`}
      data-money
      aria-label={`${D.toStack(title)}: ${rub(kop)}, ${D.people(people)}`}
      className={cn(
        box,
        "outline-none transition-colors hover:bg-surface-pressed focus-visible:ring-2 focus-visible:ring-brand",
      )}
    >
      {body}
    </a>
  );
}

// ——— Стопки ———

function StackSection({
  id,
  title,
  people,
  children,
}: {
  id: string;
  title: string;
  people: number;
  children: ReactNode;
}) {
  const headId = useId();
  return (
    <section id={id} aria-labelledby={headId} className="flex min-w-0 scroll-mt-xl flex-col gap-md">
      <div className="flex items-baseline justify-between gap-md px-xxs">
        <h2 id={headId} className="min-w-0 text-heading">
          {title}
          <span className="sr-only"> · {D.people(people)}</span>
        </h2>
        <span aria-hidden="true" className="shrink-0 text-small text-mute tabular">
          {D.people(people)}
        </span>
      </div>
      {children}
    </section>
  );
}

/** Сумма со словом-подписью рядом: «просрочено 15 000 ₽», «принято сегодня 3 000 ₽». */
function Money({
  label,
  kop,
  tone = "ink",
  className,
}: {
  label: string;
  kop: number;
  tone?: "ink" | "danger";
  className?: string;
}) {
  return (
    <span
      data-money
      className={cn("inline-flex items-baseline gap-xs whitespace-nowrap", className)}
    >
      <span className="text-caption text-mute">{label}</span>
      <span
        className={cn(
          "text-body-strong tabular",
          tone === "danger" ? "text-danger-ink" : "text-ink",
        )}
      >
        {rub(kop)}
      </span>
    </span>
  );
}

/** Крупная сумма раскрытой карточки с подписью сверху: «Сегодня / 7 100 ₽». */
function BigMoney({ label, kop, late = false }: { label: string; kop: number; late?: boolean }) {
  return (
    <div data-money className="flex min-w-0 flex-col gap-xxs">
      <span className="text-small text-mute">{label}</span>
      <HeroAmount kop={BigInt(kop)} size="stat" className={late ? "text-danger-ink" : ""} />
    </div>
  );
}

/** Товары человека одной строкой; товара нет — «Без товаров». */
const goodsLine = (p: TodayPerson) => (p.goods.length > 0 ? p.goods.join(", ") : D.noGoods);

/** Карточка «Ждём сегодня»: шапка — имя, «X ₽ · сегодня», товар. Больше ничего. */
function waitCard(
  p: TodayPerson,
  today: string,
  accept: ((r: TodayRow) => void) | null,
): StackCard {
  const first = p.rows[0] as TodayRow;
  // Льготные дни (К-1): срок был раньше — так и подписываем, а не «сегодня».
  const was = first.dueDate !== null && first.dueDate < today ? first.dueDate : null;
  const note = was ? T.dueWas(formatDayMonth(was)) : D.todayWord;
  return {
    id: p.personId,
    tone: hueOf(p.section, first.number),
    title: fullName(p.client),
    amount: (
      <span className="text-body-strong text-ink tabular whitespace-nowrap">{rub(p.todayKop)}</span>
    ),
    note: <span className="whitespace-nowrap">{note}</span>,
    sub: goodsLine(p),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          <BigMoney label={was ? T.dueWas(formatDayMonth(was)) : D.todayLabel} kop={p.todayKop} />
          {p.paidKop > 0 ? <Money label={D.acceptedToday} kop={p.paidKop} /> : null}
        </div>
        <CardActions person={p} accept={accept} canRemind={false} />
      </>
    ),
  };
}

/**
 * Карточка «Просрочено»: шапка — имя, «просрочено X ₽», крупно «N дн.», товар
 * (обещание — этап 7, на его месте). Нет слов «осталось», «из», «платёж», «вовремя».
 */
function lateCard(
  p: TodayPerson,
  accept: ((r: TodayRow) => void) | null,
  canRemind: boolean,
): StackCard {
  const days = D.days(p.overdueDays);
  return {
    id: p.personId,
    tone: "late",
    title: fullName(p.client),
    amount: <Money label={D.lateWord} kop={p.overdueKop} tone="danger" />,
    note: (
      <span className="whitespace-nowrap text-body-strong text-danger-ink tabular">
        <span aria-hidden="true">{days}</span>
        <span className="sr-only">{D.daysSpoken(p.overdueDays)}</span>
      </span>
    ),
    openAside: (
      <Tag tone="danger" className="shrink-0 gap-xxs text-small-strong tabular">
        <TriangleAlert className="size-icon-sm" aria-hidden="true" />
        <span aria-hidden="true">{days}</span>
        <span className="sr-only">{D.daysSpoken(p.overdueDays)}</span>
      </Tag>
    ),
    sub: goodsLine(p),
    body: (
      <>
        <div className="flex flex-wrap items-end justify-between gap-md">
          <BigMoney label={D.lateLabel} kop={p.overdueKop} late />
          <div className="flex min-w-0 flex-col items-end gap-xxs text-right">
            <span className="text-small text-mute">{D.lastPaid}</span>
            <span className="text-body-strong text-ink tabular">
              {p.lastPaidOn ? formatDayMonth(p.lastPaidOn) : D.neverPaid}
            </span>
          </div>
        </div>
        <RemindedLine person={p} />
        {p.todayKop > 0 || p.paidKop > 0 ? (
          <div className="flex flex-wrap gap-x-lg gap-y-xs">
            {p.todayKop > 0 ? <Money label={D.alsoToday} kop={p.todayKop} /> : null}
            {p.paidKop > 0 ? <Money label={D.acceptedToday} kop={p.paidKop} /> : null}
          </div>
        ) : null}
        <CardActions person={p} accept={accept} canRemind={canRemind} />
      </>
    ),
  };
}

/** Сегодня уже напоминали (сам магазин или приложение) — чтобы не напомнить дважды. */
function RemindedLine({ person }: { person: TodayPerson }) {
  const self = person.rows.some((r) => r.remindedToday > 0);
  const auto = person.rows.find((r) => r.autoReminded)?.autoReminded ?? null;
  if (!self && !auto) return null;
  return (
    <p className="flex flex-wrap gap-x-md text-small text-mute">
      {self ? (
        <span>
          <span className="sr-only">{t.reminders.remindedToday}</span>
          <span aria-hidden="true">{t.reminders.remindedShort}</span>
        </span>
      ) : null}
      {auto ? (
        <span>
          <span className="sr-only">{t.reminders.autoToday(auto)}</span>
          <span aria-hidden="true">{t.reminders.autoShort(auto)}</span>
        </span>
      ) : null}
    </p>
  );
}

/**
 * Действия раскрытой карточки: «Принять» (у человека с несколькими договорами —
 * по каждому, с его суммой), позвонить, WhatsApp, напомнить; ссылка на покупателя.
 */
function CardActions({
  person,
  accept,
  canRemind,
}: {
  person: TodayPerson;
  accept: ((r: TodayRow) => void) | null;
  canRemind: boolean;
}) {
  const who = shortName(person.client);
  const phone = person.client.phone;
  const single = person.rows.length === 1;
  const remindRow = person.rows[0] as TodayRow;
  return (
    <div className="flex flex-col gap-md">
      {accept && !single ? (
        <ul className="flex flex-col gap-xs">
          {person.rows.map((r) => (
            <li key={r.contractId} className="flex items-center gap-sm">
              <span className="min-w-0 flex-1 truncate text-small text-mute">
                {r.goods?.name ?? r.number}
              </span>
              <Money
                label={r.overdueKop > 0 ? D.lateWord : D.todayWord}
                kop={r.dueKop}
                tone={r.overdueKop > 0 ? "danger" : "ink"}
              />
              <Button
                size="sm"
                variant="soft"
                onClick={() => accept(r)}
                aria-label={T.acceptLabel(who, rub(r.dueKop))}
              >
                {t.payments.accept.open}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-sm">
        {accept && single ? (
          <Button
            onClick={() => accept(remindRow)}
            aria-label={T.acceptLabel(who, rub(remindRow.dueKop))}
          >
            <Wallet className="size-icon-md" aria-hidden="true" />
            {t.payments.accept.open}
          </Button>
        ) : null}
        {phone ? (
          <IconButton asChild label={T.callLabel(`${who} ${formatPhoneE164(phone)}`)}>
            <a href={`tel:${phone}`}>
              <Phone aria-hidden="true" />
            </a>
          </IconButton>
        ) : null}
        <WhatsAppButton phone={person.client.whatsapp} label={T.whatsappLabel(who)} />
        {canRemind && phone ? (
          <RemindButton contractId={remindRow.contractId} name={who} variant="soft" />
        ) : null}
        <Link
          to={webPath("client")}
          params={{ personId: person.personId }}
          className="ml-auto inline-flex min-h-touch items-center gap-xxs rounded-md text-small-strong text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
        >
          {D.toClient}
          <ChevronRight className="size-icon-sm" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

// ——— Уже заплатили ———

/** Одна свёрнутая строка «Уже заплатили · имена · принято X ₽»; нажатие раскрывает список. */
function PaidRow({ paid, totalKop }: { paid: readonly PaidPerson[]; totalKop: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const names = paid.map((p) => p.firstName).join(", ");
  return (
    <section aria-labelledby={`${id}-title`} className="card min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-w-0 cursor-pointer items-center gap-md rounded-lg p-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="grid size-touch shrink-0 place-items-center rounded-full bg-tone-good-soft text-tone-good-ink">
          <Check className="size-icon-md" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-xxs">
          <span id={`${id}-title`} className="text-body-strong text-ink">
            {D.paidTitle}
          </span>
          {/* Имён много — обрезаются они, а «· 8 человек» остаётся видно. */}
          <span className="flex min-w-0 text-small text-mute">
            <span className="truncate">{names}</span>
            <span className="shrink-0 whitespace-pre"> · {D.people(paid.length)}</span>
          </span>
        </span>
        <span data-money className="flex shrink-0 flex-col items-end gap-xxs">
          <span className="text-body-strong text-tone-good-ink tabular">{rub(totalKop)}</span>
          <span className="text-caption text-mute">{D.acceptedWord}</span>
        </span>
        <ChevronDown
          className={cn(
            "size-icon-md shrink-0 text-mute transition-transform duration-(--duration-rise) ease-premium",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      <div
        id={`${id}-list`}
        className={cn(
          "grid transition-[grid-template-rows] duration-(--duration-rise) ease-premium",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden" inert={!open}>
          <ul className="flex flex-col divide-y divide-hairline px-lg pb-sm">
            {paid.map((p) => (
              <li key={p.personId}>
                <Link
                  to={webPath("client")}
                  params={{ personId: p.personId }}
                  className="flex min-h-touch items-center justify-between gap-md rounded-md py-xs outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="min-w-0 truncate text-body text-ink">{fullName(p)}</span>
                  <Money label={D.acceptedWord} kop={p.amountKop} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ——— Клиент не подтвердил ———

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
