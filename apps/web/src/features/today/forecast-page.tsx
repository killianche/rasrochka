// «Придёт по графику» своим экраном (цикл 11, этап 2): переключатель «по
// неделям / по месяцам», столбики с суммой над каждым, касание столбика —
// список платежей этого периода (GET /org/collections/rows — та же выборка,
// что сумма столбика). Состояние — в адресе: ?view=&from=&to=. Право —
// today.forecast (владелец, управляющий, наблюдатель).
import { formatRub } from "@rasrochka/core";
import { rolesFor } from "@rasrochka/rules";
import { formatDayMonth, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useCan } from "@/access/can";
import { sectionById } from "@/access/sections";
import { collectionsQueryOptions, forecastRowsQueryOptions } from "@/api/adapter";
import { AgingBar } from "@/components/charts/aging-bar";
import { Bars } from "@/components/charts/bars";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHead, SectionTitle } from "@/components/ui/card";
import { Count } from "@/components/ui/count";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowLeft, CalendarRange, TriangleAlert } from "@/components/ui/icons";
import { Fact, List, ListRow } from "@/components/ui/list-row";
import { HeroAmount } from "@/components/ui/money-hero";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { NoAccess } from "@/features/sections/no-access";
import { FORECAST_PATH, type ForecastView, monthBars, weekBars } from "./collections";

const F = t.today.forecast;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export interface ForecastSearch {
  view?: ForecastView;
  from?: string;
  to?: string;
}

export function validateForecastSearch(raw: Record<string, unknown>): ForecastSearch {
  const out: ForecastSearch = {};
  if (raw.view === "weeks" || raw.view === "months") out.view = raw.view;
  if (typeof raw.from === "string" && ISO.test(raw.from)) out.from = raw.from;
  if (typeof raw.to === "string" && ISO.test(raw.to)) out.to = raw.to;
  return out;
}

export function ForecastPage() {
  const canForecast = useCan("today.forecast");
  // Раздел «Сегодня» кассиру открыт — нет только прогноза: так и пишем.
  if (!canForecast)
    return (
      <NoAccess
        section={sectionById("today")}
        reason={t.shell.noAccess.actionOnlyFor(
          t.today.forecast.title,
          t.domain.rolesDative(rolesFor("today.forecast")),
        )}
      />
    );
  return <Forecast />;
}

function Forecast() {
  // Адрес разбирается здесь, а не validateSearch маршрута: схема поиска одного
  // маршрута поменяла бы типы ссылок всего приложения (router.tsx).
  const search = validateForecastSearch(useSearch({ strict: false }) as Record<string, unknown>);
  const navigate = useNavigate();
  const q = useQuery(collectionsQueryOptions());
  const view: ForecastView = search.view ?? "weeks";
  const go = (next: ForecastSearch) => void navigate({ to: FORECAST_PATH, search: next as never });
  const back = (
    <IconButton asChild tone="raised" label={t.today.title}>
      <Link to={sectionById("today").path as string}>
        <ArrowLeft aria-hidden="true" />
      </Link>
    </IconButton>
  );
  if (q.data === undefined) {
    return (
      <Page title={F.pageTitle}>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : (
          <PageSkeleton />
        )}
      </Page>
    );
  }
  const items = view === "weeks" ? weekBars(q.data) : monthBars(q.data);
  const total = items.reduce((sum, i) => sum + i.amountKop, 0);
  const picked = items.find(
    (i) => i.key === (search.from && search.to ? `${search.from}_${search.to}` : ""),
  );
  return (
    <Page title={F.pageTitle}>
      <div data-wide className="flex flex-col gap-xl">
        {/* Редизайн 10.11.2026: назад кружком и сегмент в одну строку → сумма крупно
            над столбиками → возраст долга. Пояснения — в подсказке столбиков. */}
        <div className="flex items-center gap-md">
          {back}
          <Segmented
            legend={F.title}
            value={view}
            options={[
              { key: "weeks", label: F.byWeeks },
              { key: "months", label: F.byMonths },
            ]}
            onChange={(v) => go({ view: v })}
            className="min-w-0 flex-1 sm:max-w-form sm:flex-none"
          />
        </div>
        <section className="flex flex-col gap-lg card p-lg" title={F.note}>
          <div className="flex flex-col gap-xxs">
            <p className="text-label text-mute">
              {view === "weeks" ? F.aheadWeeks(items.length) : F.aheadMonths(items.length)}
            </p>
            <HeroAmount kop={BigInt(total)} size="stat" />
          </div>
          <Bars
            title={view === "weeks" ? F.byWeeks : F.byMonths}
            items={items}
            tall
            selectedKey={picked?.key ?? null}
            onPick={(key) => {
              const [from, to] = key.split("_");
              go(picked?.key === key ? { view } : { view, from, to });
            }}
          />
        </section>
        {picked && search.from && search.to ? (
          <PeriodRows from={search.from} to={search.to} label={picked.fullLabel} />
        ) : null}
        {/* Возраст долга целиком (группы, суммы, договоры) — переехал сюда с «Сегодня». */}
        <Card aria-label={t.today.aging.title} className="flex flex-col gap-md">
          <CardHead
            icon={TriangleAlert}
            tone="danger"
            title={t.today.aging.title}
            {...(q.data.overdueKop > 0
              ? { sub: t.today.aging.total(formatRub(BigInt(q.data.overdueKop))) }
              : {})}
          />
          <AgingBar buckets={q.data.aging} />
        </Card>
      </div>
    </Page>
  );
}

/** Кто должен заплатить в периоде: дата, имя с меткой, сумма, номер договора. */
function PeriodRows({ from, to, label }: { from: string; to: string; label: string }) {
  const q = useQuery(forecastRowsQueryOptions(from, to));
  if (q.data === undefined) {
    return q.isError ? (
      <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
    ) : (
      <div
        role="status"
        aria-label={t.states.loading}
        aria-busy="true"
        className="flex flex-col gap-sm"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-row" />
        ))}
      </div>
    );
  }
  const list = q.data;
  if (list.items.length === 0) {
    return (
      <StateCard icon={CalendarRange} art="calendar" title={F.periodEmpty(label)}>
        <p>{F.note}</p>
      </StateCard>
    );
  }
  return (
    <section aria-label={label} className="flex flex-col gap-md">
      <SectionTitle
        after={<span className="text-body-strong tabular">{formatRub(BigInt(list.totalKop))}</span>}
        count={
          <span aria-hidden="true">
            <Count value={list.items.length} />
          </span>
        }
      >
        {label}
      </SectionTitle>
      <span className="sr-only">
        {F.period(label, t.cash.payments(list.items.length), formatRub(BigInt(list.totalKop)))}
      </span>
      <List>
        {list.items.map((r, i) => {
          const who = `${r.client.firstName} ${r.client.lastName.slice(0, 1)}.`;
          return (
            <ListRow
              key={`${r.contractId}-${r.dueDate}`}
              step={i}
              link={{ to: "/contracts/$contractId", params: { contractId: r.contractId } }}
              leading={<Avatar name={who} mark={r.client.mark} />}
              title={who}
              fact={<Fact>{formatDayMonth(r.dueDate)}</Fact>}
              amount={formatRub(BigInt(r.amountKop))}
            />
          );
        })}
      </List>
    </section>
  );
}
