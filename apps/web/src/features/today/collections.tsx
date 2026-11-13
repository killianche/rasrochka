import { webPath } from "@rasrochka/rules";
import {
  formatDayMonth,
  formatDayMonthShort,
  formatMonth,
  formatMonthShort,
  t,
} from "@rasrochka/texts";
import type { Collections } from "@/api/adapter";
import type { BarItem } from "@/components/charts/bars";

const T = t.today;

/** Экран прогноза (forecast-page.tsx). */
export const FORECAST_PATH = webPath("today-forecast");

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
