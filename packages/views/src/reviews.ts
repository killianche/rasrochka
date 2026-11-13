// Отзыв (E2.3, D-118; 05 §5, D-047) — что показывают кабинет, админка и
// приложение покупателя: звёзды, метки с тоном (хорошая / плохая), строка
// состояния («Другие магазины увидят с …», «Спор на проверке», «Скрыт
// модератором») и «Долг погашен» тем же размером, что негатив.
import { REVIEW_TAGS, type ReviewDirection, reviewIsNegative } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";

const R = t.reviews;

export type ReviewTone = "good" | "warning" | "neutral";

export interface ReviewInput {
  direction: ReviewDirection;
  stars: number;
  tags: readonly string[];
  hidden: boolean;
  othersFrom: string | null;
  dispute: { status: "open" | "upheld" | "removed" } | null;
  debtPaid: boolean;
}

export interface ReviewTagView {
  label: string;
  tone: ReviewTone;
}

export interface ReviewView {
  stars: number;
  starsLabel: string;
  tags: ReviewTagView[];
  negative: boolean;
  state: { text: string; tone: ReviewTone } | null;
  /** «Долг погашен» — показывать рядом с оценкой, тем же размером. */
  debtPaid: string | null;
}

/** Подпись и тон метки: плохая метка любой стороны — жёлтым. */
export function reviewTagView(tag: string): ReviewTagView {
  const label = (R.tags as Record<string, string>)[tag] ?? tag;
  const bad = Object.values(REVIEW_TAGS).some((side) =>
    (side.bad as readonly string[]).includes(tag),
  );
  return { label, tone: bad ? "warning" : "good" };
}

export function reviewView(r: ReviewInput, now: Date = new Date()): ReviewView {
  let state: ReviewView["state"] = null;
  if (r.hidden) state = { text: R.state.hidden, tone: "neutral" };
  else if (r.dispute?.status === "open") state = { text: R.state.disputeOpen, tone: "warning" };
  else if (r.dispute?.status === "upheld") state = { text: R.state.disputeUpheld, tone: "neutral" };
  else if (r.othersFrom !== null) {
    state =
      Date.parse(r.othersFrom) > now.getTime()
        ? { text: R.state.others(formatDate(r.othersFrom)), tone: "warning" }
        : { text: R.state.othersNow, tone: "neutral" };
  }
  return {
    stars: r.stars,
    starsLabel: R.stars(r.stars),
    tags: r.tags.map(reviewTagView),
    negative: reviewIsNegative(r.direction, r.stars, r.tags),
    state,
    debtPaid: r.debtPaid ? R.debtPaid : null,
  };
}

/** Средняя оценка одним знаком: 4.3 → «4,3». */
export const formatStars = (avg: number) => avg.toFixed(1).replace(".", ",");
