// «Табло» на «Сегодня» (голос владельца 12.11.2026: «дизайн очень плохой… дай
// кардинально другие варианты»; выбран вариант 2 из трёх, макет
// docs/prototype/today/2-tablo.html). Вместо стопки списков — плитки, всё
// видно с одного взгляда: «Пришло сегодня» с кольцом «из плана», «Просрочено»
// с возрастом долга, «Ждём» с кнопкой «Принять», «С кого начинать» — полосами
// дней просрочки (длина — дни, цвет — от жёлтого к красному), «Придёт» —
// графиком недель, «Касса» — числом платежей и кто сколько принял.
// Цифры не повторяются: «пришло» — только в первой плитке.
import { type AgingBucket, agingBar, barList, formatRub, formatRubCompact } from "@rasrochka/core";
import { COLLECTIONS } from "@rasrochka/rules";
import { formatDayMonth, formatPhoneE164, t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useId } from "react";
import { sectionById } from "@/access/sections";
import type { Collections, Today, TodayRow } from "@/api/adapter";
import { AGING_MARK } from "@/components/charts/aging-bar";
import { type RowAction, RowMenu } from "@/components/row-menu";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Count } from "@/components/ui/count";
import { IconButton } from "@/components/ui/icon-button";
import {
  ArrowDownWideNarrow,
  ChevronRight,
  CircleCheck,
  MessageCircle,
  Phone,
  Wallet,
} from "@/components/ui/icons";
import { HeroAmount } from "@/components/ui/money-hero";
import { Skeleton } from "@/components/ui/skeleton";
import { useReminder } from "@/features/contracts/remind";
import { cn } from "@/lib/utils";
import { FORECAST_PATH } from "./collections";
import { dayMoney } from "./day-money";

const T = t.today;
const B = T.web.board;
const V = t.visual.today;

export const shortName = (c: { lastName: string; firstName: string }) =>
  `${c.firstName} ${c.lastName.slice(0, 1)}.`;

/** Плитка-ссылка: вся плитка ведёт в раздел, «›» в углу подписи. */
const TILE_LINK =
  "card flex min-w-0 flex-col gap-sm p-lg outline-none transition-colors hover:bg-surface-pressed focus-visible:ring-2 focus-visible:ring-brand";

function TileLabel({ children, link = false }: { children: ReactNode; link?: boolean }) {
  return (
    <span className="flex items-center justify-between gap-xs text-label text-mute">
      <span className="min-w-0 truncate">{children}</span>
      {link ? <ChevronRight className="size-icon-md shrink-0" aria-hidden="true" /> : null}
    </span>
  );
}

// ——— Пришло сегодня ———

const RING_R = 40;
const RING_C = 2 * Math.PI * RING_R;

/** Кольцо «пришло из плана дня»: число в середине, смысл — в подписи плитки. */
function BoardRing({ pct }: { pct: number }) {
  return (
    <div className="relative size-board-ring shrink-0">
      <svg viewBox="0 0 96 96" className="size-board-ring -rotate-90" aria-hidden="true">
        <circle
          cx={48}
          cy={48}
          r={RING_R}
          className="fill-none stroke-surface-2"
          strokeWidth={10}
        />
        {pct > 0 ? (
          <circle
            cx={48}
            cy={48}
            r={RING_R}
            className="ring-draw fill-none stroke-brand"
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={`${(RING_C * Math.min(pct, 100)) / 100} ${RING_C}`}
          />
        ) : null}
      </svg>
      <span
        className="absolute inset-0 grid place-items-center text-heading tabular"
        aria-hidden="true"
      >
        {B.ringPct(pct)}
      </span>
      <span className="sr-only">{B.ringLabel(pct)}</span>
    </div>
  );
}

export function ReceivedTile({ data, className }: { data: Today; className?: string }) {
  const { receivedKop, waitingKop, planKop, pct } = dayMoney(data);
  return (
    <Card aria-label={T.web.received} className={cn("flex items-center gap-lg", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-sm">
        <TileLabel>{T.web.received}</TileLabel>
        <HeroAmount kop={BigInt(receivedKop)} size="stat" />
        <p className="text-small text-mute tabular">
          {waitingKop > 0 ? (
            <>
              {B.ofPlan}{" "}
              <span className="text-small-strong text-ink">{formatRub(BigInt(planKop))}</span>
            </>
          ) : data.total.count > 0 ? (
            V.allIn
          ) : (
            V.nothingDue
          )}
        </p>
      </div>
      {planKop > 0 ? <BoardRing pct={pct} /> : null}
    </Card>
  );
}

// ——— Просрочено ———

export function DebtTile({
  data,
  aging,
  className,
}: {
  data: Today;
  aging?: readonly AgingBucket[] | undefined;
  className?: string;
}) {
  const overdueKop = data.overdue.reduce((s, r) => s + r.overdueKop, 0);
  const contracts = data.overdue.length;
  const count = V.overdueCount(contracts);
  if (overdueKop === 0) {
    return (
      <Card aria-label={V.overdueTitle} className={cn("flex flex-col gap-sm", className)}>
        <TileLabel>{T.web.overdue}</TileLabel>
        <p className="flex items-center gap-xs text-body-strong text-tone-good-ink">
          <CircleCheck className="size-icon-md shrink-0 text-tone-good" aria-hidden="true" />
          {V.overdueNone}
        </p>
      </Card>
    );
  }
  const a = aging ? agingBar(aging) : null;
  // Группы возраста — и диктору (раньше их читал AgingBar), список на экране скрыт от него.
  const agingSpoken =
    a && !a.empty
      ? t.visual.aging.label(
          formatRub(BigInt(a.totalKop)),
          a.segments.map((s) =>
            T.aging.part(
              T.aging.bucket(s.fromDays, s.toDays),
              formatRub(BigInt(s.amountKop)),
              T.aging.contracts(s.contracts),
            ),
          ),
        )
      : null;
  return (
    <Link
      to={sectionById("contracts").path as string}
      search={{ overdue: "1" } as never}
      aria-label={[
        `${V.overdueTitle}: ${formatRub(BigInt(overdueKop))}`,
        T.web.overdueLink(count),
        agingSpoken,
      ]
        .filter(Boolean)
        .join(". ")}
      className={cn(TILE_LINK, className)}
    >
      <TileLabel link>{T.web.overdue}</TileLabel>
      <HeroAmount kop={BigInt(overdueKop)} size="stat" className="text-danger-ink" />
      {a && !a.empty ? (
        // Возраст долга — короткие полосы: подпись группы, число договоров, доля долга.
        <ul className="mt-auto flex flex-col gap-xs" aria-hidden="true">
          {a.segments.map((s) => (
            <li key={s.fromDays} className="flex flex-col gap-xxs">
              <span className="flex justify-between gap-xs text-caption text-mute tabular">
                <span className="truncate">{T.aging.bucket(s.fromDays, s.toDays)}</span>
                <span>{s.contracts}</span>
              </span>
              <span className="h-staff-bar overflow-hidden rounded-full bg-surface-2">
                <span
                  className={cn(
                    "bar-fill block h-full rounded-full",
                    AGING_MARK[s.level] ?? AGING_MARK.at(-1),
                  )}
                  style={{ width: `${Math.max(s.fraction * 100, 4)}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small text-mute">{count}</p>
      )}
    </Link>
  );
}

// ——— Ждём ———

export function WaitTile({
  data,
  onAccept,
  className,
}: {
  data: Today;
  /** Принять у единственного, кого ждём; несколько — список «Ждём сегодня» ниже. */
  onAccept: ((r: TodayRow) => void) | null;
  className?: string;
}) {
  const { waitingKop } = dayMoney(data);
  const rows = data.dueToday;
  // Людей, а не договоров: у одного клиента бывает два договора на сегодня.
  const clients = new Set(rows.map((r) => r.client.personId)).size;
  const one = rows.length === 1 ? rows[0] : undefined;
  const first = rows[0];
  const label =
    clients === 0
      ? B.wait
      : B.waitWho(clients === 1 && first ? shortName(first.client) : B.clients(clients));
  return (
    <Card aria-label={label} className={cn("flex flex-col gap-sm", className)}>
      <TileLabel>{label}</TileLabel>
      {waitingKop > 0 ? (
        <>
          <HeroAmount kop={BigInt(waitingKop)} size="stat" />
          {/* Единственный, кого ждём: товар и «срок был …» (льготные дни) — ссылкой на договор. */}
          {one ? (
            <Link
              to="/contracts/$contractId"
              params={{ contractId: one.contractId }}
              className="flex min-h-touch min-w-0 items-center gap-xxs rounded-md text-small text-mute outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span className="min-w-0 truncate">
                {[
                  one.goods?.name ?? one.number,
                  one.dueDate && one.dueDate < data.date
                    ? T.dueWas(formatDayMonth(one.dueDate))
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <ChevronRight className="size-icon-sm shrink-0" aria-hidden="true" />
            </Link>
          ) : null}
          {one && onAccept ? (
            <Button
              className="mt-auto w-full"
              onClick={() => onAccept(one)}
              aria-label={T.acceptLabel(shortName(one.client), formatRub(BigInt(one.dueKop)))}
            >
              <Wallet className="size-icon-md" aria-hidden="true" />
              {t.payments.accept.open}
            </Button>
          ) : null}
        </>
      ) : (
        <p className="text-body-strong text-tone-good-ink">
          {data.total.count > 0 ? V.allIn : V.nothingDue}
        </p>
      )}
    </Card>
  );
}

// ——— С кого начинать ———

export function QueueTile({
  rows,
  canRemind,
  onAccept,
  className,
}: {
  rows: readonly TodayRow[];
  canRemind: boolean;
  onAccept: ((r: TodayRow) => void) | null;
  className?: string;
}) {
  const id = useId();
  const maxDays = Math.max(1, ...rows.map((r) => r.overdueDays));
  const items = rows.map((r) => (
    <QueueRow
      key={r.contractId}
      row={r}
      maxDays={maxDays}
      canRemind={canRemind}
      onAccept={onAccept ? () => onAccept(r) : null}
    />
  ));
  const more = useShowMore(items, COLLECTIONS.queueSize);
  const why = T.queue.why[COLLECTIONS.priority];
  return (
    <Card as="section" aria-labelledby={id} className={cn("flex flex-col gap-sm", className)}>
      <div className="flex items-center gap-sm">
        <h2 id={id} className="min-w-0 flex-1 text-heading">
          {T.queue.title}
          <span className="sr-only"> · {rows.length}</span>
        </h2>
        <span aria-hidden="true">
          <Count value={rows.length} tone="danger" />
        </span>
        <span className="text-mute" title={why}>
          <ArrowDownWideNarrow className="size-icon-md" aria-hidden="true" />
          <span className="sr-only">{why}</span>
        </span>
      </div>
      <ul id={`${id}-list`} className="flex flex-col divide-y divide-hairline">
        {more.visible}
      </ul>
      {more.hidden > 0 ? (
        <ShowMoreButton
          open={more.open}
          total={rows.length}
          controls={`${id}-list`}
          onToggle={more.toggle}
        />
      ) : null}
    </Card>
  );
}

/** Самая долгая просрочка — 68 % дорожки (справа — место числу), самая короткая — не меньше 8 %. */
const BAR_MAX = 68;
const BAR_MIN = 8;

/**
 * Строка очереди: имя и товар (или «напомнили»), полоса дней просрочки с числом,
 * сколько просрочено и круглый звонок. Остальное (принять, напомнить) — «⋯» на ПК
 * и в карточке договора на телефоне.
 */
function QueueRow({
  row,
  maxDays,
  canRemind,
  onAccept,
}: {
  row: TodayRow;
  maxDays: number;
  canRemind: boolean;
  onAccept: (() => void) | null;
}) {
  const who = shortName(row.client);
  const amount = formatRub(BigInt(row.overdueKop));
  const phone = row.client.phone;
  const remind = useReminder(row.contractId);
  const menu: RowAction[] = [];
  if (phone && onAccept) {
    menu.push({
      key: "accept",
      label: t.payments.accept.open,
      icon: Wallet,
      ariaLabel: T.acceptLabel(who, amount),
      onSelect: onAccept,
    });
  }
  if (canRemind && phone) {
    menu.push({
      key: "remind",
      label: t.reminders.button,
      icon: MessageCircle,
      ariaLabel: t.reminders.buttonLabel(who),
      disabled: remind.pending,
      onSelect: remind.start,
    });
  }
  const share = Math.max(Math.min(row.overdueDays / maxDays, 1) * BAR_MAX, BAR_MIN);
  const days = T.overdueDays(row.overdueDays);
  return (
    <li className="flex items-center gap-sm py-xs">
      <Link
        to="/contracts/$contractId"
        params={{ contractId: row.contractId }}
        className="grid min-h-touch min-w-0 flex-1 grid-cols-[minmax(0,var(--size-queue-name))_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,var(--size-queue-name-wide))_minmax(0,1fr)_auto] items-center gap-sm rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-strong">{who}</span>
          <span className="truncate text-caption text-mute">
            {row.remindedToday > 0 ? (
              <>
                <span className="sr-only">{t.reminders.remindedToday}</span>
                <span aria-hidden="true">{t.reminders.remindedShort}</span>
              </>
            ) : (
              (row.goods?.name ??
              (row.lastPaidOn ? T.paidSince(formatDayMonth(row.lastPaidOn)) : T.neverPaid))
            )}
          </span>
        </span>
        {/* Полоса: длина — дни от самого долгого в очереди (он — 68 % дорожки, справа
            остаётся место числу); градиент `heat` → `danger` привязан к самой длинной
            полосе, поэтому короткая — янтарная, длинная доходит до красного. */}
        <span className="flex h-days-bar min-w-0 items-center gap-xs" aria-hidden="true">
          <span
            className="bar-fill h-full shrink-0 rounded-sm"
            style={{
              width: `${share}%`,
              backgroundImage: "linear-gradient(90deg, var(--color-heat), var(--color-danger))",
              backgroundSize: `${(BAR_MAX / share) * 100}% 100%`,
            }}
          />
          <span className="text-small-strong text-mute tabular">{row.overdueDays}</span>
        </span>
        <span className="text-body-strong tabular whitespace-nowrap">
          <span className="sr-only">
            {B.daysSpoken(days)}. {T.overdueSpoken(amount, formatRub(BigInt(row.remainingKop)))}.{" "}
            {row.lastPaidOn ? T.paidSince(formatDayMonth(row.lastPaidOn)) : T.neverPaid}
          </span>
          <span aria-hidden="true">{amount}</span>
        </span>
      </Link>
      {phone ? (
        <IconButton asChild label={T.callLabel(`${who} ${formatPhoneE164(phone)}`)}>
          <a href={`tel:${phone}`}>
            <Phone aria-hidden="true" />
          </a>
        </IconButton>
      ) : onAccept ? (
        <IconButton label={T.acceptLabel(who, amount)} onClick={onAccept}>
          <Wallet aria-hidden="true" />
        </IconButton>
      ) : null}
      {menu.length > 0 ? (
        <span className="max-sm:hidden">
          <RowMenu who={who} actions={menu} />
        </span>
      ) : null}
      {remind.dialog}
    </li>
  );
}

// ——— Придёт по графику ———

export function ForecastTile({
  data,
  failed,
  onRetry,
  className,
}: {
  data: Collections | undefined;
  failed: boolean;
  onRetry: () => void;
  className?: string;
}) {
  const gid = `fc-${useId().replace(/:/g, "")}`;
  const weeks = (data?.weeks ?? []).slice(0, COLLECTIONS.forecastGlanceWeeks);
  const total = weeks.reduce((s, w) => s + w.amountKop, 0);
  if (data === undefined) {
    return (
      <Card className={cn("flex flex-col gap-sm", className)}>
        <TileLabel>{T.forecast.title}</TileLabel>
        {failed ? (
          <>
            <p className="text-small text-mute">{t.states.error.loadFailed}</p>
            <Button variant="link" size="sm" className="self-start" onClick={onRetry}>
              {t.common.retry}
            </Button>
          </>
        ) : (
          <div
            role="status"
            aria-label={t.states.loading}
            aria-busy="true"
            className="flex flex-col gap-sm"
          >
            <Skeleton className="h-(--line-height-stat) w-3/4 rounded-md" />
            <Skeleton className="h-bars rounded-md" />
          </div>
        )}
      </Card>
    );
  }
  const max = Math.max(1, ...weeks.map((w) => w.amountKop));
  // Точки по неделям: x — равные шаги, y — доля от лучшей недели (сверху — больше).
  const pts = weeks.map((w, i) => ({
    x: weeks.length > 1 ? (i * 100) / (weeks.length - 1) : 50,
    y: 4 + (1 - w.amountKop / max) * 36,
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return (
    <Link
      to={FORECAST_PATH}
      aria-label={`${T.forecast.title}: ${T.web.forecastSub(formatRub(BigInt(total)), weeks.length)}`}
      className={cn(TILE_LINK, className)}
    >
      <TileLabel link>{B.forecast}</TileLabel>
      <HeroAmount kop={BigInt(total)} size="stat" />
      {weeks.length > 0 ? (
        <span className="mt-auto flex flex-col gap-xxs text-brand" aria-hidden="true">
          <svg
            viewBox="0 0 100 44"
            preserveAspectRatio="none"
            className="h-bars w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.4" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L100 44 L0 44 Z`} fill={`url(#${gid})`} />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className="flex justify-between text-caption text-mute tabular">
            {weeks.map((w) => (
              <span key={w.from}>{Number(w.from.slice(8, 10))}</span>
            ))}
          </span>
        </span>
      ) : null}
    </Link>
  );
}

// ——— Касса ———

export function CashTile({ total, className }: { total: Today["total"]; className?: string }) {
  const full =
    total.reversedCount === 0
      ? t.cash.payments(total.count)
      : [
          t.cash.accepted(t.cash.payments(total.count), formatRub(BigInt(total.acceptedKop))),
          t.cash.reversed(total.reversedCount, formatRub(BigInt(total.reversedKop))),
        ].join(" · ");
  const all = barList(total.byStaff);
  // На плитке — двое лучших; диктору — все, как в «Кассе».
  const staff = all.slice(0, 2);
  const staffName = (n: string | null) => n ?? T.staffNoName;
  const spoken = [
    `${T.toCash}: ${full}`,
    total.amountKop < 0 ? `${T.dayTotal} ${formatRub(BigInt(total.amountKop))}` : null,
    all.length > 0
      ? t.visual.staffBars(
          all.map(
            (r) =>
              `${staffName(r.name)} — ${formatRub(BigInt(r.amountKop))}, ${t.cash.payments(r.count)}`,
          ),
        )
      : null,
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <Link
      to={sectionById("cash").path as string}
      aria-label={spoken}
      className={cn(TILE_LINK, className)}
    >
      <TileLabel link>{B.cash}</TileLabel>
      <span className="flex items-baseline gap-xs" aria-hidden="true">
        <span className="text-stat tabular">{total.count}</span>
        <span className="text-small text-mute">{B.paymentsWord(total.count)}</span>
      </span>
      {/* Сторно вчерашнего увело итог ниже нуля — итог виден здесь (в «Пришло» — 0). */}
      {total.amountKop < 0 ? (
        <span className="flex justify-between gap-xs text-small text-mute tabular">
          {T.dayTotal}
          <span className="text-small-strong text-ink">{formatRub(BigInt(total.amountKop))}</span>
        </span>
      ) : total.reversedCount > 0 ? (
        <span className="text-small text-mute" aria-hidden="true">
          {B.reversed(total.reversedCount)}
        </span>
      ) : null}
      {staff.length > 0 ? (
        <span className="mt-auto flex flex-col gap-xs" aria-hidden="true">
          {staff.map((s, i) => (
            <span key={`${i}-${s.name}`} className="flex flex-col gap-xxs">
              <span className="flex justify-between gap-xs text-small tabular">
                <span className="min-w-0 truncate text-mute">
                  {s.name ? s.name.split(" ")[0] : staffName(null)}
                </span>
                <span className="whitespace-nowrap">{formatRubCompact(BigInt(s.amountKop))}</span>
              </span>
              <span className="h-staff-bar overflow-hidden rounded-full bg-surface-2">
                <span
                  className="bar-fill block h-full rounded-full bg-brand"
                  style={{ width: `${Math.max(s.fraction * 100, 3)}%` }}
                />
              </span>
            </span>
          ))}
        </span>
      ) : null}
    </Link>
  );
}
