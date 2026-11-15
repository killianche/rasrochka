// «Отчёты» (docs/08 §«Отчёты»; 11.11.2026 — владелец просил «более
// расширенную и качественную аналитику»). Один запрос GET /org/reports:
// четыре плитки (должны всего, просрочено, платят вовремя, собрано в месяце),
// поступления по месяцам против графика, как платят, новые рассрочки, возраст
// долга и сотрудники за месяц. Картинки — общими кусками components/charts;
// у каждой — подпись для диктора, у двух рядов — легенда.
import { formatRub, formatRubCompact } from "@rasrochka/core";
import { formatMonth, formatMonthShort, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import { type Reports, reportsQueryOptions } from "@/api/adapter";
import { AgingBar } from "@/components/charts/aging-bar";
import { Bars } from "@/components/charts/bars";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHead } from "@/components/ui/card";
import {
  CalendarRange,
  ChartColumn,
  CircleCheck,
  FilePlus,
  TriangleAlert,
  Users,
} from "@/components/ui/icons";
import { HeroAmount } from "@/components/ui/money-hero";
import { NoAccess } from "@/features/sections/no-access";
import { FORECAST_PATH } from "@/features/today/collections";
import { cn } from "@/lib/utils";

const R = t.reports;

export function ReportsPage() {
  const can = useCan("reports.view");
  const canForecast = useCan("today.forecast");
  const q = useQuery({ ...reportsQueryOptions(), enabled: can });
  const section = sectionById("reports");
  if (!can) return <NoAccess section={section} />;
  return (
    <Page
      title={section.title}
      // Прогноз по графику (E1.9б) — отсюда: с «Сегодня» его убрали (этап 4 «Сейфа»).
      action={
        canForecast ? (
          <Link
            to={FORECAST_PATH}
            className="inline-flex min-h-touch items-center gap-xs rounded-md text-small-strong text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand"
          >
            <CalendarRange className="size-icon-md" aria-hidden="true" />
            {R.forecast}
          </Link>
        ) : null
      }
    >
      {q.data === undefined ? (
        q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : (
          <PageSkeleton />
        )
      ) : q.data.portfolio.activeContracts + q.data.portfolio.completedContracts === 0 ? (
        <StateCard icon={section.icon} title={section.empty.title}>
          <p>{section.empty.text}</p>
        </StateCard>
      ) : (
        <ReportBody data={q.data} />
      )}
    </Page>
  );
}

/** Доля целым числом: 0 из 0 — null (показывать нечего). */
function share(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part * 100) / whole) : null;
}

function ReportBody({ data }: { data: Reports }) {
  const p = data.portfolio;
  const year = Number(data.date.slice(0, 4));
  const mtd = data.monthToDate;
  const onTimeShare = share(data.onTime.onTime, data.onTime.due);
  const overdueShare = share(p.overdueKop, p.remainingKop) ?? 0;
  const freshCount = data.months.reduce((s, m) => s + m.newContracts, 0);
  const freshKop = data.months.reduce((s, m) => s + m.newKop, 0);
  return (
    <div data-wide className="flex flex-col gap-lg">
      <div className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          step={0}
          icon={ChartColumn}
          label={R.owed}
          value={<HeroAmount kop={BigInt(p.remainingKop)} size="stat" />}
          sub={R.owedSub(p.activeContracts, p.clients)}
        />
        <StatTile
          step={1}
          icon={TriangleAlert}
          tone={p.overdueKop > 0 ? "danger" : "neutral"}
          label={R.overdue}
          value={
            <HeroAmount
              kop={BigInt(p.overdueKop)}
              size="stat"
              className={p.overdueKop > 0 ? "text-danger-ink" : undefined}
            />
          }
          sub={R.overdueSub(overdueShare, p.overdueContracts)}
        />
        <StatTile
          step={2}
          icon={CircleCheck}
          label={R.onTime}
          value={
            onTimeShare === null ? (
              <span className="text-body text-mute">{R.onTimeEmpty}</span>
            ) : (
              <span className="text-stat tabular">{onTimeShare} %</span>
            )
          }
          sub={R.onTimeSub(data.onTime.days, data.onTime.due)}
        />
        <StatTile
          step={3}
          icon={CalendarRange}
          label={R.month}
          // «Собрали по графику» (FINANCE §4.4): сроки с 1-го по вчера, а не все деньги
          // месяца против всего графика; «Пришло» — отдельной строкой, платежи + взносы.
          value={
            mtd.scheduledKop > 0 ? (
              <HeroAmount kop={BigInt(mtd.paidKop)} size="stat" />
            ) : (
              <span className="text-body text-mute">{R.monthNoPlan}</span>
            )
          }
          sub={mtd.scheduledKop > 0 ? R.monthSub(formatRub(BigInt(mtd.scheduledKop))) : ""}
          extra={R.monthCame(
            formatRub(BigInt(mtd.paymentsKop + mtd.downPaymentsKop)),
            formatRub(BigInt(mtd.paymentsKop)),
            formatRub(BigInt(mtd.downPaymentsKop)),
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-lg lg:grid-cols-12">
        <Card className="rise flex flex-col gap-md [--rise-step:2] lg:col-span-7">
          <CardHead icon={ChartColumn} title={R.collected.title} sub={R.collected.sub} />
          <PlanBars months={data.months} year={year} />
        </Card>
        <Card className="rise flex flex-col gap-md [--rise-step:3] lg:col-span-5">
          <CardHead
            icon={CircleCheck}
            title={R.punctual.title}
            sub={R.onTimeSub(data.onTime.days, data.onTime.due)}
          />
          <Punctual onTime={data.onTime} />
          <div className="border-t border-hairline pt-md">
            <p className="pb-sm text-label text-mute">{R.aging}</p>
            <AgingBar buckets={data.aging} compact />
          </div>
        </Card>
        <Card className="rise flex flex-col gap-md [--rise-step:4] lg:col-span-7">
          <CardHead
            icon={FilePlus}
            title={R.fresh.title}
            sub={R.fresh.sub(freshCount, formatRub(BigInt(freshKop)))}
          />
          <Bars
            title={R.fresh.title}
            items={data.months.map((m) => ({
              key: m.month,
              label: formatMonthShort(m.month),
              fullLabel: formatMonth(m.month, year),
              amountKop: m.newKop,
              count: m.newContracts,
            }))}
          />
        </Card>
        <Card className="rise flex flex-col gap-md [--rise-step:5] lg:col-span-5">
          <CardHead icon={Users} title={R.staff.title(formatMonth(data.date.slice(0, 7)))} />
          <StaffList staff={data.staff} />
        </Card>
      </div>
    </div>
  );
}

function StatTile({
  icon: Glyph,
  label,
  value,
  sub,
  extra,
  tone = "neutral",
  step,
}: {
  icon: typeof ChartColumn;
  label: string;
  value: ReactNode;
  sub: string;
  /** Вторая мелкая строка под подписью (расшифровка). */
  extra?: string;
  tone?: "neutral" | "danger";
  step: number;
}) {
  return (
    <Card
      data-tile
      className="rise flex min-w-0 flex-col gap-sm"
      style={{ ["--rise-step" as string]: step }}
    >
      <p className="flex items-center gap-sm text-label text-mute">
        <span
          className={cn(
            "grid size-touch place-items-center rounded-full",
            tone === "danger" ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand-soft-ink",
          )}
        >
          <Glyph className="size-icon-md" aria-hidden="true" />
        </span>
        {label}
      </p>
      {value}
      {sub ? <p className="text-small text-mute tabular">{sub}</p> : null}
      {extra ? <p className="text-small text-mute tabular">{extra}</p> : null}
    </Card>
  );
}

/**
 * Пришло против графика: на каждый месяц — контур «по графику» и заливка
 * «пришло» рядом (одна шкала, без второй оси), сумма «пришло» сверху.
 */
function PlanBars({ months, year }: { months: Reports["months"]; year: number }) {
  const C = R.collected;
  const max = Math.max(1, ...months.flatMap((m) => [m.collectedKop, m.scheduledKop]));
  const label = C.label(
    months.map((m) =>
      C.part(
        formatMonth(m.month, year),
        formatRub(BigInt(m.collectedKop)),
        formatRub(BigInt(m.scheduledKop)),
      ),
    ),
  );
  return (
    <div className="flex flex-col gap-md">
      <div
        role="img"
        aria-label={label}
        className="grid gap-x-sm"
        style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
      >
        {months.map((m) => (
          <div
            key={m.month}
            className="flex min-w-0 flex-col items-center gap-xxs"
            aria-hidden="true"
          >
            <span className="text-caption leading-tight tabular [font-weight:var(--font-weight-small-strong)]">
              {m.collectedKop > 0 ? formatRubCompact(BigInt(m.collectedKop)) : "—"}
            </span>
            <span className="flex h-bars-tall w-full items-end justify-center gap-xxs">
              <span
                className="bar-grow block w-full max-w-avatar-cap origin-bottom rounded-t-md border-2 border-brand"
                style={{ height: `${Math.max(2, (m.scheduledKop / max) * 100)}%` }}
                title={`${C.planned}: ${formatRub(BigInt(m.scheduledKop))}`}
              />
              <span
                className="bar-grow block w-full max-w-avatar-cap origin-bottom rounded-t-md bg-brand"
                style={{ height: `${Math.max(2, (m.collectedKop / max) * 100)}%` }}
                title={`${C.came}: ${formatRub(BigInt(m.collectedKop))}`}
              />
            </span>
            <span className="text-caption leading-tight text-mute">
              {formatMonthShort(m.month)}
            </span>
          </div>
        ))}
      </div>
      <p aria-hidden="true" className="flex flex-wrap gap-x-lg gap-y-xs text-caption text-mute">
        <span className="flex items-center gap-xs">
          <span className="size-dot-legend rounded-full bg-brand" />
          {C.came}
        </span>
        <span className="flex items-center gap-xs">
          <span className="size-dot-legend rounded-full border-2 border-brand" />
          {C.planned}
        </span>
      </p>
    </div>
  );
}

/** Как платят: вовремя / с опозданием / ещё не оплачено — одна полоса и легенда с числами. */
function Punctual({ onTime }: { onTime: Reports["onTime"] }) {
  const P = R.punctual;
  const parts = [
    { key: "on", name: P.onTime, n: onTime.onTime, fill: "bg-tone-good" },
    { key: "late", name: P.late, n: onTime.late, fill: "bg-tone-warning" },
    { key: "unpaid", name: P.unpaid, n: onTime.unpaid, fill: "bg-danger" },
  ];
  if (onTime.due === 0) return <p className="text-body text-mute">{R.onTimeEmpty}</p>;
  return (
    <div className="flex flex-col gap-sm">
      <div aria-hidden="true" className="flex h-aging-bar gap-xxs">
        {parts
          .filter((x) => x.n > 0)
          .map((x) => (
            <span
              key={x.key}
              className={cn("bar-fill h-full rounded-full", x.fill)}
              style={{ flexGrow: x.n, flexBasis: 0 }}
            />
          ))}
      </div>
      <dl className="flex flex-col gap-xs">
        {parts.map((x) => (
          <div key={x.key} className="flex items-center justify-between gap-md">
            <dt className="flex items-center gap-sm text-body text-mute">
              <span className={cn("size-dot-legend shrink-0 rounded-full", x.fill)} />
              {x.name}
            </dt>
            <dd className="text-body-strong tabular">
              {x.n}
              <span className="sr-only"> · {P.part(x.name, x.n)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function StaffList({ staff }: { staff: Reports["staff"] }) {
  const S = R.staff;
  if (staff.length === 0) return <p className="text-body text-mute">{S.empty}</p>;
  return (
    <ul className="flex flex-col gap-md">
      {staff.map((s) => {
        const name = s.name ?? S.noName;
        return (
          <li key={s.userId} className="flex items-center gap-md">
            <Avatar name={name} />
            <span className="flex min-w-0 flex-col">
              <span className="text-body-strong wrap-anywhere">{name}</span>
              {s.payments > 0 ? (
                <span className="text-small text-mute tabular">
                  {S.accepted(s.payments, formatRub(BigInt(s.acceptedKop)))}
                </span>
              ) : null}
              {s.contracts > 0 ? (
                <span className="text-small text-mute tabular">
                  {S.sold(s.contracts, formatRub(BigInt(s.contractsKop)))}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
