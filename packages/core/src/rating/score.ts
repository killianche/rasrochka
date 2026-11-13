// Рейтинг клиента (05 §4.2, D-040, D-117). Эталон — docs/spec/rating.reference.mjs.
// Это не деньги: доли и веса — обычные числа, порядок операций как в эталоне.
// Тот же счёт в базе — app_rating_score (0062) тем же порядком действий;
// совпадение проверяет разностный тест apps/api/test/rating.test.ts. Поменяли
// счёт здесь — меняйте и там, и версию RATING.formulaVersion.
//
// Исламские правила (research/01, HAL-41, 46, 91, 100, 102):
//  - отсрочка по трудностям (инзар) не даёт негатива: заменённые реструктуризацией
//    платежи в факты не входят, штрафа «за реструктуризацию» нет;
//  - «не вернул долг» — только при статусе «злостная просрочка» (мумтали) с причиной;
//  - умерший клиент рейтинг не получает (решается вне этой функции);
//  - давность: платежи старше 12 месяцев весят вдвое меньше.
import { RATING, type RatingTierId } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";

/**
 * Версия формулы хранится с результатом (person_scores.formula_version).
 * 3 — счёт v2 без изменений, порог существенности в фактах (D-047, D-117).
 */
export const FORMULA_VERSION = RATING.formulaVersion;

/** Наступивший плановый платёж: дней опоздания (0 — вовремя с учётом льготных дней). */
export type MaturedPayment = number | { late: number; old?: boolean };

export interface Review {
  stars: number;
  /** 0..1: доверие к магазину × свежесть отзыва. */
  weight: number;
}

/** Факты по подтверждённым клиентом договорам за 36 месяцев. */
export interface RatingFacts {
  matured: readonly MaturedPayment[];
  /** Максимальное опоздание за последние 12 месяцев, дней. */
  maxLate12m: number;
  /** Закрыто договоров (полностью оплачены). */
  closed: number;
  /** Текущая максимальная просрочка, дней (0 — нет). */
  activeOverdueDays: number;
  /** Договоров со статусом «злостная просрочка» за 36 мес. */
  procrastinator: number;
  /** Из них признано безнадёжными. */
  badDebts: number;
  reviews: readonly Review[];
}

export type RatingTier = RatingTierId;

/** Причина кодом — так её хранит база (0062); текст — ratingReasonText. */
export type RatingReason =
  | { code: "noHistory" }
  | { code: "onTime"; onTime: number; total: number }
  | { code: "lateYear" }
  | { code: "closed"; n: number }
  | { code: "reviews"; avg: number; count: number }
  | { code: "overdueNow"; days: number }
  | { code: "malicious" }
  | { code: "badDebts"; n: number };

export type RatingOf<R> =
  | { tier: "new"; score: null; reasons: R[] }
  | { tier: Exclude<RatingTier, "new">; score: number; reasons: R[] };

export type RatingResult = RatingOf<string>;

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

const R = t.core.rating;

/** Текст причины (t.core.rating): «Вовремя 19 из 20 платежей». */
export function ratingReasonText(r: RatingReason): string {
  switch (r.code) {
    case "noHistory":
      return R.noHistory;
    case "onTime":
      return R.onTime(r.onTime, r.total, R.payments(r.total));
    case "lateYear":
      return R.lateYear;
    case "closed":
      return R.closed(r.n);
    case "reviews":
      return R.reviews(r.avg.toFixed(1).replace(".", ","), r.count);
    case "overdueNow":
      return R.overdueNow(r.days);
    case "malicious":
      return R.malicious;
    case "badDebts":
      return R.badDebts(r.n);
  }
}

/** Зачёт платежа по тяжести опоздания: пара дней — не то же самое, что месяц. */
const credit = (late: number) => (late === 0 ? 1 : late <= 7 ? 0.75 : late <= 30 ? 0.4 : 0);

function tierOf(s: number): Exclude<RatingTier, "new"> {
  if (s >= 85) return "excellent";
  if (s >= 70) return "good";
  if (s >= 55) return "fair";
  if (s >= 35) return "weak";
  return "risky";
}

/** Жёсткие потолки: текущая просрочка и злостность важнее прошлых заслуг. */
function applyCaps(f: RatingFacts, s: number, reasons: RatingReason[]): number {
  let capped = s;
  if (f.activeOverdueDays > 0) {
    const cap = f.activeOverdueDays > 30 ? 30 : f.activeOverdueDays > 7 ? 45 : 60;
    capped = Math.min(capped, cap);
    reasons.unshift({ code: "overdueNow", days: f.activeOverdueDays });
  }
  if (f.procrastinator > 0) {
    capped = Math.min(capped, 30);
    reasons.unshift({ code: "malicious" });
    // «Не вернул долг» — только при статусе «злостная просрочка» (D-040).
    if (f.badDebts > 0) {
      capped = Math.min(capped, 10);
      reasons.unshift({ code: "badDebts", n: f.badDebts });
    }
  }
  return capped;
}

/** Балл, уровень и причины кодами. */
export function rate(f: RatingFacts): RatingOf<RatingReason> {
  const items = f.matured.map((m) => (typeof m === "number" ? { late: m, old: false } : m));
  const w = (m: { old?: boolean }) => (m.old ? 0.5 : 1);
  const wSumItems = items.reduce((a, m) => a + w(m), 0);
  if (items.length === 0 && f.closed === 0) {
    return { tier: "new", score: null, reasons: [{ code: "noHistory" }] };
  }

  const reasons: RatingReason[] = [];
  let s = 60;

  const confidence = Math.min(1, items.length / 12); // мало платежей — меньше уверенности
  const discipline = wSumItems
    ? items.reduce((a, m) => a + credit(m.late) * w(m), 0) / wSumItems
    : 1;
  s += clamp((discipline - 0.8) * 100 * confidence, -30, 20);
  const onTime = items.filter((m) => m.late === 0).length;
  if (items.length) {
    reasons.push({ code: "onTime", onTime, total: items.length });
  }

  // Среднее опоздание на ОДИН платёж (а не на опоздавший) — разовый случай не топит историю.
  const meanLate = wSumItems ? items.reduce((a, m) => a + m.late * w(m), 0) / wSumItems : 0;
  s -= Math.min(10, meanLate);
  if (f.maxLate12m > 30) {
    s -= 10;
    reasons.push({ code: "lateYear" });
  }

  s += Math.min(12, f.closed * 4);
  if (f.closed) reasons.push({ code: "closed", n: f.closed });

  const rw = f.reviews.reduce((a, r) => a + r.weight, 0);
  if (rw > 0) {
    const avg = f.reviews.reduce((a, r) => a + r.stars * r.weight, 0) / rw;
    s += (avg - 3.5) * 6 * Math.min(1, f.reviews.length / 3);
    reasons.push({ code: "reviews", avg, count: f.reviews.length });
  }

  const final = Math.round(clamp(applyCaps(f, s, reasons), 0, 100));
  return { tier: tierOf(final), score: final, reasons };
}

/** Балл, уровень и причины текстом (как эталон). */
export function score(f: RatingFacts): RatingResult {
  const r = rate(f);
  const reasons = r.reasons.map(ratingReasonText);
  return r.tier === "new"
    ? { tier: "new", score: null, reasons }
    : { tier: r.tier, score: r.score, reasons };
}
