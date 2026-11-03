// Рейтинг клиента, формула v2 (05 §4.2, D-040). Эталон — docs/spec/rating.reference.mjs.
// Это не деньги: доли и веса — обычные числа, порядок операций как в эталоне.
//
// Исламские правила (research/01, HAL-41, 46, 91, 100, 102):
//  - отсрочка по трудностям (инзар) не даёт негатива: заменённые реструктуризацией
//    платежи в факты не входят, штрафа «за реструктуризацию» нет;
//  - «не вернул долг» — только при статусе «злостная просрочка» (мумтали) с причиной;
//  - умерший клиент рейтинг не получает (решается вне этой функции);
//  - давность: платежи старше 12 месяцев весят вдвое меньше.

/** Версия формулы хранится с результатом (person_scores.formula_version). */
export const FORMULA_VERSION = 2;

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

export type RatingTier = "new" | "excellent" | "good" | "fair" | "weak" | "risky";

export type RatingResult =
  | { tier: "new"; score: null; reasons: string[] }
  | { tier: Exclude<RatingTier, "new">; score: number; reasons: string[] };

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** «из 21 платежа», «из 11 платежей», «из 12 платежей». */
const paymentsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "платежа" : "платежей");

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
function applyCaps(f: RatingFacts, s: number, reasons: string[]): number {
  let capped = s;
  if (f.activeOverdueDays > 0) {
    const cap = f.activeOverdueDays > 30 ? 30 : f.activeOverdueDays > 7 ? 45 : 60;
    capped = Math.min(capped, cap);
    reasons.unshift(`Сейчас просрочка ${f.activeOverdueDays} дн.`);
  }
  if (f.procrastinator > 0) {
    capped = Math.min(capped, 30);
    reasons.unshift("Магазин отметил злостную просрочку");
    // «Не вернул долг» — только при статусе «злостная просрочка» (D-040).
    if (f.badDebts > 0) {
      capped = Math.min(capped, 10);
      reasons.unshift(`Не вернул долг: ${f.badDebts}`);
    }
  }
  return capped;
}

export function score(f: RatingFacts): RatingResult {
  const items = f.matured.map((m) => (typeof m === "number" ? { late: m, old: false } : m));
  const w = (m: { old?: boolean }) => (m.old ? 0.5 : 1);
  const wSumItems = items.reduce((a, m) => a + w(m), 0);
  if (items.length === 0 && f.closed === 0) {
    return { tier: "new", score: null, reasons: ["Пока нет истории на платформе"] };
  }

  const reasons: string[] = [];
  let s = 60;

  const confidence = Math.min(1, items.length / 12); // мало платежей — меньше уверенности
  const discipline = wSumItems
    ? items.reduce((a, m) => a + credit(m.late) * w(m), 0) / wSumItems
    : 1;
  s += clamp((discipline - 0.8) * 100 * confidence, -30, 20);
  const onTime = items.filter((m) => m.late === 0).length;
  if (items.length) {
    reasons.push(`Вовремя ${onTime} из ${items.length} ${paymentsWord(items.length)}`);
  }

  // Среднее опоздание на ОДИН платёж (а не на опоздавший) — разовый случай не топит историю.
  const meanLate = wSumItems ? items.reduce((a, m) => a + m.late * w(m), 0) / wSumItems : 0;
  s -= Math.min(10, meanLate);
  if (f.maxLate12m > 30) {
    s -= 10;
    reasons.push("Опоздание больше 30 дней за последний год");
  }

  s += Math.min(12, f.closed * 4);
  if (f.closed) reasons.push(`Закрыто рассрочек: ${f.closed}`);

  const rw = f.reviews.reduce((a, r) => a + r.weight, 0);
  if (rw > 0) {
    const avg = f.reviews.reduce((a, r) => a + r.stars * r.weight, 0) / rw;
    s += (avg - 3.5) * 6 * Math.min(1, f.reviews.length / 3);
    const stars = avg.toFixed(1).replace(".", ",");
    reasons.push(`Оценка магазинов ${stars} из 5 (${f.reviews.length})`);
  }

  const final = Math.round(clamp(applyCaps(f, s, reasons), 0, 100));
  return { tier: tierOf(final), score: final, reasons };
}
