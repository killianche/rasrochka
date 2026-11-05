// «Придёт по графику» и «Возраст долга» (E1.9б, D-084) — правая колонка
// «Сегодня» у тех, кому положено (`today.forecast`). Суммы считает база
// (org_collections), границы групп и глубина — правило COLLECTIONS; экран
// только показывает.
import { formatRub } from "@rasrochka/core";
import { formatDayMonth, formatMonth, t } from "@rasrochka/texts";
import { useQuery } from "@tanstack/react-query";
import { type Collections, collectionsQueryOptions } from "@/api/adapter";
import { ErrorState } from "@/components/states/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Block } from "./block";

const T = t.today;
const rub = (kop: number) => formatRub(BigInt(kop));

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
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-row" />
        ))}
      </div>
    );
  }
  return (
    <>
      <Forecast data={q.data} />
      <Aging data={q.data} />
    </>
  );
}

function Forecast({ data }: { data: Collections }) {
  const F = T.forecast;
  const year = Number(data.date.slice(0, 4));
  const week = data.weeks[0];
  const month = data.months[0];
  return (
    <Block title={F.title} hint={F.note}>
      <li className="grid grid-cols-1 gap-lg border-b border-hairline px-lg py-md sm:grid-cols-2">
        {week ? <Lead label={F.week} amountKop={week.amountKop} payments={week.payments} /> : null}
        {month ? (
          <Lead
            label={F.month(formatMonth(month.month, year))}
            amountKop={month.amountKop}
            payments={month.payments}
          />
        ) : null}
      </li>
      <Rows
        title={F.weeks}
        rows={data.weeks.map((w) => ({
          key: w.from,
          label: F.range(formatDayMonth(w.from), formatDayMonth(w.to)),
          amountKop: w.amountKop,
          payments: w.payments,
        }))}
      />
      <Rows
        title={F.months}
        rows={data.months.map((m) => ({
          key: m.month,
          label: formatMonth(m.month, year),
          amountKop: m.amountKop,
          payments: m.payments,
        }))}
      />
    </Block>
  );
}

function Lead({
  label,
  amountKop,
  payments,
}: {
  label: string;
  amountKop: number;
  payments: number;
}) {
  return (
    <div className="flex flex-col gap-xxs">
      <span className="text-small text-mute">{label}</span>
      <span className="text-title tabular">{rub(amountKop)}</span>
      <span className="text-small text-mute tabular">{T.forecast.payments(payments)}</span>
    </div>
  );
}

function Rows({
  title,
  rows,
}: {
  title: string;
  rows: { key: string; label: string; amountKop: number; payments: number }[];
}) {
  return (
    <li className="flex flex-col gap-xs border-b border-hairline px-lg py-md last:border-b-0">
      <h3 className="text-small-strong text-mute">{title}</h3>
      <dl className="flex flex-col">
        {rows.map((r) => (
          <div key={r.key} className="flex min-h-touch items-baseline justify-between gap-md py-xs">
            <dt className="text-body">{r.label}</dt>
            <dd className="text-right text-body tabular">
              {rub(r.amountKop)}{" "}
              <span className="text-small text-mute">· {T.forecast.payments(r.payments)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function Aging({ data }: { data: Collections }) {
  const A = T.aging;
  return (
    <Block title={A.title} hint={data.overdueKop > 0 ? A.total(rub(data.overdueKop)) : A.empty}>
      {data.aging.map((a) => (
        <li
          key={a.fromDays}
          className="flex min-h-touch items-baseline justify-between gap-md border-b border-hairline px-lg py-md last:border-b-0"
        >
          <span className="text-body">{A.bucket(a.fromDays, a.toDays)}</span>
          <span
            className={
              a.contracts > 0 && a.toDays === null
                ? "text-right text-body text-danger-ink tabular"
                : "text-right text-body tabular"
            }
          >
            {rub(a.amountKop)}{" "}
            <span className="text-small text-mute">· {A.contracts(a.contracts)}</span>
          </span>
        </li>
      ))}
    </Block>
  );
}
