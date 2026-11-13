// Сводка истории клиента (E2.1, D-116; 05 §3) — что в ней и в каком порядке:
// одна функция для кабинета (карточка клиента) и для приложения покупателя
// («Магазин увидит» — те же подписи, без цифр). Названий магазинов, сумм
// долга и телефонов в сводке нет по определению — их нет и во входе.
import { formatRub } from "@rasrochka/core";
import type { RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ratingTierView } from "./rating";
import { formatStars, type ReviewTagView, reviewTagView } from "./reviews";

const F = t.history.facts;
const RS = t.reviews.summary;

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
  /** Отзывы магазинов (E2.3) — без текста и названий магазинов. */
  reviews: {
    count: number;
    average: number | null;
    tags: readonly { tag: string; n: number }[];
    debtPaid: number;
  };
  /** «Злостная», видимая другим, по договорам с долгом. */
  malicious: number;
  /** «Злостная» по оплаченному договору — «Долг погашен». */
  maliciousRepaid: number;
}

export type HistoryFactTone = "good" | "danger" | "warning" | "neutral";

export interface HistoryFact {
  id:
    | "rating"
    | "closed"
    | "active"
    | "fresh"
    | "overdue"
    | "late"
    | "reviews"
    | "malicious"
    | "debtPaid";
  label: string;
  value: string;
  tone: HistoryFactTone;
}

export interface HistorySummaryView {
  /** Главная цифра — нагрузка в месяц (05 §3 «главный сигнал»). */
  hero: { label: string; amount: string };
  facts: HistoryFact[];
  /** Метки отзывов с числами — строкой под фактами. */
  reviewTags: (ReviewTagView & { n: number })[];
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
  RS.reviews,
  RS.malicious,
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
      {
        id: "reviews",
        label: RS.reviews,
        value:
          s.reviews.count > 0 && s.reviews.average !== null
            ? RS.reviewsValue(formatStars(s.reviews.average), s.reviews.count)
            : RS.reviewsNone,
        tone:
          s.reviews.count === 0 || s.reviews.average === null
            ? "neutral"
            : s.reviews.average >= 4
              ? "good"
              : s.reviews.average < 3
                ? "warning"
                : "neutral",
      },
      {
        id: "malicious",
        label: RS.malicious,
        value: s.malicious > 0 ? RS.maliciousValue(s.malicious) : RS.maliciousNone,
        tone: s.malicious > 0 ? "danger" : "good",
      },
      // «Долг погашен» — рядом с негативом и тем же размером (D-047).
      ...(s.maliciousRepaid + s.reviews.debtPaid > 0
        ? [
            {
              id: "debtPaid" as const,
              label: RS.debtPaid,
              value: RS.debtPaidValue(s.maliciousRepaid + s.reviews.debtPaid),
              tone: "good" as const,
            },
          ]
        : []),
    ],
    reviewTags: s.reviews.tags.map((x) => ({ ...reviewTagView(x.tag), n: x.n })),
    empty: s.closed === 0 && s.active === 0,
  };
}
