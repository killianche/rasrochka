// Сводка истории клиента (E2.1, D-116; 05 §3) — что в ней и в каком порядке:
// одна функция для кабинета (карточка клиента) и для приложения покупателя
// («Магазин увидит» — те же подписи, без цифр). Названий магазинов, сумм
// долга и телефонов в сводке нет по определению — их нет и во входе.
import { formatRub } from "@rasrochka/core";
import type { RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ratingTierView } from "./rating";

const F = t.history.facts;

export interface HistorySummaryInput {
  closed: number;
  closedKop: number;
  active: number;
  monthlyLoadKop: number;
  fresh: number;
  overdueNow: boolean;
  seriousLate: boolean;
  /** Уровень рейтинга (E2.2) — без баллов и причин. */
  ratingTier: RatingTierId;
}

export type HistoryFactTone = "good" | "danger" | "warning" | "neutral";

export interface HistoryFact {
  id: "rating" | "closed" | "active" | "fresh" | "overdue" | "late";
  label: string;
  value: string;
  tone: HistoryFactTone;
}

export interface HistorySummaryView {
  /** Главная цифра — нагрузка в месяц (05 §3 «главный сигнал»). */
  hero: { label: string; amount: string };
  facts: HistoryFact[];
  /** Подтверждённых рассрочек нет — «это не минус». */
  empty: boolean;
}

const rub = (kop: number) => formatRub(BigInt(kop));
const valueTone = (v: { label: string; tone: HistoryFactTone }) => ({
  value: v.label,
  tone: v.tone,
});

/** Подписи строк сводки по порядку — «Магазин увидит» у покупателя. */
export const HISTORY_FACT_LABELS: readonly string[] = [
  F.load,
  t.rating.summaryLabel,
  F.closed,
  F.active,
  F.fresh,
  F.overdue,
  F.late,
];

export function historySummaryView(s: HistorySummaryInput): HistorySummaryView {
  return {
    hero: { label: F.load, amount: rub(s.monthlyLoadKop) },
    facts: [
      { id: "rating", label: t.rating.summaryLabel, ...valueTone(ratingTierView(s.ratingTier)) },
      {
        id: "closed",
        label: F.closed,
        value: s.closed > 0 ? F.closedValue(s.closed, rub(s.closedKop)) : "0",
        tone: "neutral",
      },
      { id: "active", label: F.active, value: String(s.active), tone: "neutral" },
      { id: "fresh", label: F.fresh, value: String(s.fresh), tone: "neutral" },
      {
        id: "overdue",
        label: F.overdue,
        value: s.overdueNow ? F.yes : F.no,
        tone: s.overdueNow ? "danger" : "good",
      },
      {
        id: "late",
        label: F.late,
        value: s.seriousLate ? F.lateYes : F.lateNo,
        tone: s.seriousLate ? "warning" : "good",
      },
    ],
    empty: s.closed === 0 && s.active === 0,
  };
}
