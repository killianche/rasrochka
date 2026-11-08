// «Придёт по графику» и «Возраст долга» (E1.9б, D-084; картинки — цикл 11) —
// правая колонка «Сегодня» у тех, кому положено (`today.forecast`). Суммы
// считает база (org_collections), границы групп и глубина — правило
// COLLECTIONS; экран только показывает: столбики ближайших недель со ссылкой
// «Подробнее» на экран прогноза и полоса возраста долга.
import type { AgingBucket } from "@rasrochka/core";
import { formatRub } from "@rasrochka/core";
import { COLLECTIONS } from "@rasrochka/rules";
import {
  formatDayMonth,
  formatDayMonthShort,
  formatMonth,
  formatMonthShort,
  t,
} from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type Collections, collectionsQueryOptions } from "@/api/adapter";
import { AgingBar } from "@/components/charts/aging-bar";
import { type BarItem, Bars } from "@/components/charts/bars";
import { ErrorState } from "@/components/states/error-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const T = t.today;
const rub = (kop: number) => formatRub(BigInt(kop));

/** Экран прогноза (forecast-page.tsx). */
export const FORECAST_PATH = "/today/forecast";

export type ForecastView = "weeks" | "months";

/** Столбик периода: ключ — «from_to», чтобы по нему открыть список платежей. */
export const periodKey = (p: { from: string; to: string }) => `${p.from}_${p.to}`;

export function weekBars(data: Collections): BarItem[] {
  return data.weeks.map((w) => ({
    key: periodKey(w),
    label: formatDayMonthShort(w.from),
    fullLabel: T.forecast.range(formatDayMonth(w.from), formatDayMonth(w.to)),
    amountKop: w.amountKop,
    count: w.payments,
  }));
}

export function monthBars(data: Collections): BarItem[] {
  const year = Number(data.date.slice(0, 4));
  return data.months.map((m) => ({
    key: periodKey(m),
    label: formatMonthShort(m.month),
    fullLabel: formatMonth(m.month, year),
    amountKop: m.amountKop,
    count: m.payments,
  }));
}

export function MoneyAhead() {
  const q = useQuery({ ...collectionsQueryOptions(), refetchInterval: 60_000 });
  if (q.data === undefined) {
    return q.isError ? (
      <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
    ) : (
      <div
        role="status"
        aria-label={t.states.loading}
        aria-busy="true"
        className="flex flex-col gap-md"
      >
        <Skeleton className="h-(--line-height-title) w-56 rounded-md" />
        <Skeleton className="h-bars rounded-lg" />
        <Skeleton className="h-row" />
      </div>
    );
  }
  return (
    <>
      <ForecastGlance data={q.data} />
      <AgingCard buckets={q.data.aging} overdueKop={q.data.overdueKop} />
    </>
  );
}

/** Ближайшие недели столбиками; касание столбика — экран прогноза с этим периодом. */
function ForecastGlance({ data }: { data: Collections }) {
  const F = T.forecast;
  const navigate = useNavigate();
  const items = weekBars(data).slice(0, COLLECTIONS.forecastGlanceWeeks);
  const total = items.reduce((s, i) => s + i.amountKop, 0);
  return (
    <section aria-label={F.title} className="flex flex-col gap-md rounded-lg bg-surface p-lg">
      {/* Заголовок и «Подробнее» — строкой, подпись — под ними во всю ширину:
          на 390 px ссылка не сжимает заголовок в две строки (снимки цикла 11). */}
      <div className="flex flex-col gap-xxs">
        <div className="flex items-center justify-between gap-md">
          <h2 className="min-w-0 text-heading">{F.title}</h2>
          <Link
            to={FORECAST_PATH}
            className={buttonVariants({ variant: "link", className: "min-h-touch shrink-0 px-0" })}
          >
            {t.common.details}
            <ChevronRight className="size-icon-md" aria-hidden="true" />
          </Link>
        </div>
        <p className="text-small text-mute tabular">{`${F.glance(items.length)} · ${rub(total)}`}</p>
      </div>
      <Bars
        title={F.title}
        items={items}
        onPick={(key) => {
          const [from, to] = key.split("_");
          void navigate({ to: FORECAST_PATH, search: { view: "weeks", from, to } as never });
        }}
      />
    </section>
  );
}

function AgingCard({
  buckets,
  overdueKop,
}: {
  buckets: readonly AgingBucket[];
  overdueKop: number;
}) {
  const A = T.aging;
  return (
    <section aria-label={A.title} className="flex flex-col gap-md rounded-lg bg-surface p-lg">
      <div className="flex flex-col gap-xxs">
        <h2 className="text-heading">{A.title}</h2>
        {overdueKop > 0 ? (
          <p className="text-small text-mute tabular">{A.total(rub(overdueKop))}</p>
        ) : null}
      </div>
      <AgingBar buckets={buckets} />
    </section>
  );
}
