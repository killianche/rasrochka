// Расчёт для макета — копия split / markup (режим table) / quote из
// docs/spec/installments.reference.mjs (эталон). Сверка: node docs/shots/catalog-storyboard/check-calc.mjs
// Все суммы — в копейках.
export const RUB = 100;
const divFloor = (a, b) => Math.floor(a / b);
const divCeil = (a, b) => divFloor(a + b - 1, b);
const divRound = (a, b) => divFloor(2 * a + b, 2 * b);

export function split(remaining, n, unit) {
  const steps = [unit, 50 * RUB, 10 * RUB, RUB, 1].filter((u, i, a) => u <= unit && a.indexOf(u) === i);
  for (const u of steps) {
    const regular = divCeil(remaining, n * u) * u;
    const last = remaining - regular * (n - 1);
    if (last > 0) return { regular, last, unitUsed: u };
  }
  throw new Error("не удалось разделить остаток");
}

export function markup({ base, financed, price, termMonths, table, minMarkup = 0, markupRound = RUB }) {
  const baseAmount = base === "price" ? price : financed;
  const bp = table[termMonths];
  const m = divRound(baseAmount * bp, 10000 * markupRound) * markupRound;
  return Math.max(minMarkup, m);
}

export function quote(input) {
  const { price, down, termMonths, paymentRound = 50 * RUB, minDownBp, maxDownBp, allowZeroDown } = input;
  const minDown = allowZeroDown ? 0 : divCeil(price * minDownBp, 10000 * RUB) * RUB;
  const maxDown = divFloor(price * maxDownBp, 10000 * RUB) * RUB;
  const d = down == null ? minDown : Math.min(Math.max(down, minDown), maxDown);
  const financed = price - d;
  const m = markup({ ...input, financed, price });
  const remaining = financed + m;
  const { regular, last } = split(remaining, termMonths, paymentRound);
  return { price, down: d, financed, markup: m, total: price + m, remaining, regular, last, termMonths, minDown, maxDown };
}

/** Условия «Основные» — как в эталоне (пример 2): 18 за 6 мес, взнос 20–80, кратность 50 ₽. */
export const MAIN = {
  name: "Основные",
  table: { 3: 1000, 6: 1800, 10: 2600, 12: 3000 },
  terms: [3, 6, 10, 12],
  minDownBp: 2000,
  maxDownBp: 8000,
  paymentRound: 50 * RUB,
  base: "financed",
};
export const SHORT = {
  name: "Без взноса",
  table: { 3: 1200, 4: 1500, 6: 2200 },
  terms: [3, 4, 6],
  minDownBp: 0,
  maxDownBp: 5000,
  allowZeroDown: true,
  paymentRound: 50 * RUB,
  base: "financed",
};

export const q = (t, priceRub, termMonths, downRub) =>
  quote({ ...t, price: priceRub * RUB, down: downRub == null ? null : downRub * RUB, termMonths });

/** «от X ₽/мес»: самый длинный срок при минимальном взносе — подпись срока рядом. */
export const fromMonthly = (t, priceRub) => {
  const n = t.terms[t.terms.length - 1];
  return { ...q(t, priceRub, n), n };
};

const NB = " ";
export const num = (kop) => Math.round(kop / RUB).toLocaleString("ru-RU").replace(/\s/g, NB);
export const rub = (kop) => num(kop) + NB + "₽";
export const plural = (n, one, few, many) =>
  n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many;
export const months = (n) => n + NB + plural(n, "месяц", "месяца", "месяцев");
