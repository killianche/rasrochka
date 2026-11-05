// Буква клиента (цикл 10, D-090): А — легко, Б — бывают задержки, В — тяжело,
// Н — истории ещё нет. Новой формулы нет: буква строится из рейтинга v2
// (score.ts, 05 §4.2) и его фактов. Одних баллов мало — по эталону «первая
// рассрочка, 4 из 4 вовремя» даёт 67, а «часто опаздывает на 3–5 дней» — 69,
// поэтому «Б» ставят и факты: регулярные опоздания за год, текущая просрочка.
//
// Исламские правила рейтинга сохраняются: отсрочка по трудностям букву не
// портит (заменённые платежи в факты не входят), старые опоздания (> 12 мес.)
// для «Б» не считаются, «злостную» ставит только магазин с причиной.
// Пороги — CLIENT_LETTER (packages/rules), подписи — t.clientMark.
import { CLIENT_LETTER, type ClientLetter } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { type RatingFacts, type RatingTier, score } from "./score";

export interface LetterResult {
  letter: ClientLetter;
  /** Короткое пояснение: главное первым, не больше CLIENT_LETTER.reasonsMax. */
  reasons: string[];
  tier: RatingTier;
}

/** Чем больше, тем легче с клиентом: для сравнения «лучше / хуже». */
export const LETTER_RANK: Readonly<Record<ClientLetter, number>> = { V: 0, B: 1, N: 2, A: 3 };

const R = t.clientMark.reasons;

export function clientLetter(f: RatingFacts): LetterResult {
  const rating = score(f);
  const items = f.matured.map((m) => (typeof m === "number" ? { late: m, old: false } : m));
  const recent = items.filter((m) => !m.old);
  const lateRecent = recent.filter((m) => m.late > 0).length;
  const onTime = items.filter((m) => m.late === 0).length;
  const reasons: string[] = [];

  // «Истории нет» — только если и просрочки, и отметок тоже нет.
  if (
    rating.tier === "new" &&
    f.activeOverdueDays === 0 &&
    f.procrastinator === 0 &&
    f.badDebts === 0
  ) {
    return { letter: "N", reasons: [R.noHistory], tier: "new" };
  }

  const { regularLate, heavyOverdueDays } = CLIENT_LETTER;
  const regular =
    lateRecent >= regularLate.minCount &&
    recent.length > 0 &&
    lateRecent / recent.length >= regularLate.minShare;
  const tierV = (CLIENT_LETTER.tierV as readonly RatingTier[]).includes(rating.tier);
  const tierB = (CLIENT_LETTER.tierB as readonly RatingTier[]).includes(rating.tier);

  if (f.activeOverdueDays > 0) reasons.push(R.overdueNow(f.activeOverdueDays));
  if (f.procrastinator > 0) reasons.push(f.badDebts > 0 ? R.badDebt : R.malicious);

  let letter: ClientLetter;
  if (f.procrastinator > 0 || f.badDebts > 0 || f.activeOverdueDays > heavyOverdueDays || tierV) {
    letter = "V";
    if (tierV && reasons.length === 0) reasons.push(R.risky);
  } else if (f.activeOverdueDays > 0 || regular || tierB) {
    letter = "B";
    if (tierB && reasons.length === 0 && !regular) reasons.push(R.weak);
  } else {
    letter = "A";
  }
  if (regular || (letter !== "A" && lateRecent > 0)) {
    reasons.push(R.late(lateRecent, recent.length));
  }
  if (items.length > 0) reasons.push(R.onTime(onTime, items.length));
  if (letter === "A" && f.closed > 0) reasons.push(R.closed(f.closed));
  return { letter, reasons: reasons.slice(0, CLIENT_LETTER.reasonsMax), tier: rating.tier };
}

/** Тон буквы (packages/tokens TONES): те же цвета, что у статусов платежа. */
export const LETTER_TONE = {
  A: "good",
  B: "warning",
  V: "danger",
  N: "neutral",
} as const satisfies Record<ClientLetter, "good" | "warning" | "danger" | "neutral">;
