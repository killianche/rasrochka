// Эталон формулы рейтинга клиента (спецификация, не продакшен-код).
// Запуск: node docs/spec/rating.reference.mjs
// Версия формулы хранится вместе с результатом (person_scores.formula_version),
// чтобы изменение формулы можно было выкатить и откатить.
//
// Исламские правила (research/01, HAL-41, 46, 91, 100, 102):
//  - отсрочка по трудностям (инзар) не даёт негатива: заменённые реструктуризацией
//    платежи в расчёт не входят, штрафа «за реструктуризацию» нет;
//  - «не вернул долг» и «злостная просрочка» — только если магазин поставил статус
//    procrastinator (мумтали) с причиной; прощённый долг — не негатив;
//  - умерший клиент рейтинг не получает (считается вне этой функции);
//  - давность: платежи старше 12 месяцев весят вдвое меньше.
//
// Версия 3 (E2.2, D-117): счёт тот же, что v2; меняются факты — порог
// существенности D-047: строка графика — опоздание, только если позже срока
// (после льготных дней) пришло или не пришло не меньше 500 ₽; текущая
// просрочка — по договору с долгом от 500 ₽. Факты собирает база
// (app_rating_facts, 0062).
//
// Версия 4 (E2.3, D-118): счёт тот же; в фактах — «злостная», видимая другим
// магазинам (7 дней, без открытого спора), «не вернул долг» и отзывы магазинов
// с весом свежести (0063).

export const FORMULA_VERSION = 4;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// «из 21 платежа», «из 11 платежей», «из 12 платежей»
const paymentsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? "платежа" : "платежей");

/**
 * @param f — факты по ПОДТВЕРЖДЁННЫМ клиентом договорам за 36 месяцев:
 *   matured    — по каждому наступившему активному плановому платежу:
 *                { late: дней опоздания (0 — вовремя с учётом льготных дней;
 *                  для неоплаченного — дней просрочки на сегодня), old: старше 12 мес? }
 *   maxLate12m — максимальное опоздание за последние 12 месяцев
 *   closed     — закрыто договоров (полностью оплачены)
 *   activeOverdueDays — текущая максимальная просрочка (0 — нет)
 *   procrastinator — договоров со статусом «злостная просрочка» (мумтали) за 36 мес
 *   badDebts   — из них признано безнадёжными (только при статусе мумтали)
 *   reviews    — [{ stars: 1..5, weight: 0..1 }] (вес = доверие к магазину × свежесть)
 */
export function score(f) {
  const items = f.matured.map((m) => (typeof m === "number" ? { late: m, old: false } : m));
  const w = (m) => (m.old ? 0.5 : 1);
  const wSumItems = items.reduce((a, m) => a + w(m), 0);
  if (items.length === 0 && f.closed === 0) return { tier: "new", score: null, reasons: ["Пока нет истории на платформе"] };

  const reasons = [];
  let s = 60;

  // Дисциплина с учётом тяжести: опоздание на пару дней — не то же самое, что на месяц.
  const credit = (d) => (d === 0 ? 1 : d <= 7 ? 0.75 : d <= 30 ? 0.4 : 0);
  const confidence = Math.min(1, items.length / 12); // мало платежей — меньше уверенности
  const discipline = wSumItems ? items.reduce((a, m) => a + credit(m.late) * w(m), 0) / wSumItems : 1;
  s += clamp((discipline - 0.8) * 100 * confidence, -30, 20);
  const onTime = items.filter((m) => m.late === 0).length;
  if (items.length) reasons.push(`Вовремя ${onTime} из ${items.length} ${paymentsWord(items.length)}`);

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
    reasons.push(`Оценка магазинов ${avg.toFixed(1).replace(".", ",")} из 5 (${f.reviews.length})`);
  }

  // Жёсткие потолки: текущая просрочка и злостность важнее прошлых заслуг.
  if (f.activeOverdueDays > 30) { s = Math.min(s, 30); reasons.unshift(`Сейчас просрочка ${f.activeOverdueDays} дн.`); }
  else if (f.activeOverdueDays > 7) { s = Math.min(s, 45); reasons.unshift(`Сейчас просрочка ${f.activeOverdueDays} дн.`); }
  else if (f.activeOverdueDays > 0) { s = Math.min(s, 60); reasons.unshift(`Сейчас просрочка ${f.activeOverdueDays} дн.`); }
  if (f.procrastinator > 0) { s = Math.min(s, 30); reasons.unshift("Магазин отметил злостную просрочку"); }
  // «Не вернул долг» — только при статусе «злостная просрочка» (D-040).
  if (f.procrastinator > 0 && f.badDebts > 0) { s = Math.min(s, 10); reasons.unshift(`Не вернул долг: ${f.badDebts}`); }

  s = Math.round(clamp(s, 0, 100));
  const tier = s >= 85 ? "excellent" : s >= 70 ? "good" : s >= 55 ? "fair" : s >= 35 ? "weak" : "risky";
  return { tier, score: s, reasons };
}

const TIER_RU = { new: "Новый клиент", excellent: "Отличная история", good: "Хорошая", fair: "Нормальная", weak: "Слабая", risky: "Рискованная" };

const rep = (n, v) => Array(n).fill(v);
const base = { maxLate12m: 0, closed: 0, activeOverdueDays: 0, procrastinator: 0, badDebts: 0, reviews: [] };
export const personas = [
  ["Новый клиент", { ...base, matured: [] }],
  ["3 рассрочки, всё вовремя, отзывы 5★", { ...base, matured: rep(24, 0), closed: 3, reviews: [{ stars: 5, weight: 1 }, { stars: 5, weight: 1 }, { stars: 5, weight: 0.8 }] }],
  ["Первая рассрочка, 4 платежа из 4 вовремя", { ...base, matured: rep(4, 0) }],
  ["Платит, но часто опаздывает на 3–5 дней", { ...base, matured: [...rep(6, 0), 3, 4, 5, 3, 5, 4], maxLate12m: 5, closed: 1, reviews: [{ stars: 3, weight: 1 }] }],
  ["Хорошая история, но сейчас просрочка 15 дней", { ...base, matured: [...rep(16, 0), 2, 15], maxLate12m: 15, closed: 2, activeOverdueDays: 15, reviews: [{ stars: 5, weight: 1 }] }],
  ["Один раз сильно опоздал (45 дн.), в остальном отлично", { ...base, matured: [...rep(19, 0), 45], maxLate12m: 45, closed: 2, reviews: [{ stars: 4, weight: 1 }, { stars: 5, weight: 1 }] }],
  ["Трудности: магазин дал отсрочку (инзар), новый график платит вовремя", { ...base, matured: rep(10, 0) }],
  ["Злостная просрочка (мумтали), долг не вернул", { ...base, matured: [...rep(5, 0), 10, 20, 30, 60, 90], maxLate12m: 90, closed: 1, procrastinator: 1, badDebts: 1, reviews: [{ stars: 1, weight: 1 }] }],
  ["Систематически опаздывает на 2–4 недели", { ...base, matured: [...rep(3, 0), 14, 20, 25, 18, 28, 21, 16, 22, 26], maxLate12m: 28, closed: 1, reviews: [{ stars: 2, weight: 1 }, { stars: 3, weight: 1 }] }],
  ["Те же опоздания, но 2 года назад; последний год — вовремя", { ...base, matured: [...rep(12, 0), ...[14, 20, 25, 18, 28, 21, 16, 22, 26].map((late) => ({ late, old: true }))], closed: 2, reviews: [{ stars: 4, weight: 1 }] }],
];

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [name, f] of personas) {
    const r = score(f);
    console.log(`${name.padEnd(66)} → ${String(r.score ?? "—").padStart(3)}  ${TIER_RU[r.tier].padEnd(17)} | ${r.reasons.join("; ")}`);
  }
}
