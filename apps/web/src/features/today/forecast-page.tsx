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
import { Bars } from "@/components/charts/bars";
import { ClientMark } from "@/components/client-mark";
import { Page } from "@/components/page";
import { ErrorState } from "@/components/states/error-state";
import { PageSkeleton } from "@/components/states/page-skeleton";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { ArrowLeft, CalendarRange } from "@/components/ui/icons";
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
    <Link
      to={sectionById("today").path as string}
      className={buttonVariants({ variant: "link", className: "min-h-touch self-start" })}
    >
      <ArrowLeft className="size-icon-md" aria-hidden="true" />
      {t.today.title}
    </Link>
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
  const picked = items.find(
    (i) => i.key === (search.from && search.to ? `${search.from}_${search.to}` : ""),
  );
  return (
    <Page title={F.pageTitle}>
      <div data-wide className="flex flex-col gap-xl">
        {back}
        <p className="text-small text-mute">{F.note}</p>
        <section className="flex flex-col gap-lg rounded-lg bg-surface p-lg">
          <ChoiceChips
            legend={F.title}
            value={view}
            options={[
              { value: "weeks", label: F.byWeeks },
              { value: "months", label: F.byMonths },
            ]}
            onChange={(v) => go({ view: v })}
          />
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
          {picked ? null : <p className="text-small text-mute">{F.pickBar}</p>}
        </section>
        {picked && search.from && search.to ? (
          <PeriodRows from={search.from} to={search.to} label={picked.fullLabel} />
        ) : null}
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
      <h2 className="text-heading tabular">
        {F.period(label, t.cash.payments(list.items.length), formatRub(BigInt(list.totalKop)))}
      </h2>
      <ul className="flex flex-col overflow-hidden rounded-lg bg-surface">
        {list.items.map((r) => (
          <li
            key={`${r.contractId}-${r.dueDate}`}
            className="border-b border-hairline last:border-b-0"
          >
            <Link
              to="/contracts/$contractId"
              params={{ contractId: r.contractId }}
              className="flex min-h-row items-center justify-between gap-md px-lg py-md hover:bg-surface-pressed"
            >
              <span className="flex min-w-0 flex-col gap-xxs">
                <span className="flex flex-wrap items-center gap-sm">
                  <span className="text-body-strong">{`${r.client.firstName} ${r.client.lastName.slice(0, 1)}.`}</span>
                  <ClientMark mark={r.client.mark} size="sm" interactive={false} />
                </span>
                <span className="text-small text-mute tabular">
                  {[formatDayMonth(r.dueDate), r.number].join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-body tabular">{formatRub(BigInt(r.amountKop))}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
