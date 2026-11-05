// Эталонный калькулятор рассрочки (спецификация, не продакшен-код). Запуск: node docs/spec/installments.reference.mjs
// Все суммы — в копейках (целые числа). Никаких float в деньгах.

const RUB = 100;

// Целочисленное деление неотрицательных целых: результат точный, пока числа < 2^53
// (копейки × bp до ~9·10^15 — с запасом). В packages/core то же самое на bigint.
const divFloor = (a, b) => Math.floor(a / b);
const divCeil = (a, b) => divFloor(a + b - 1, b);
const divRound = (a, b) => divFloor(2 * a + b, 2 * b); // половина — вверх

/**
 * Деление остатка на n платежей: обычный платёж округляется ВВЕРХ до кратности,
 * последний добирает остаток (он не больше обычного). Если кратность слишком
 * крупная и последний платёж уходит в ноль/минус — шаг уменьшается: 100 → 50 → 10 → 1 ₽ → 1 коп.
 */
export function split(remaining, n, unit) {
  const steps = [unit, 50 * RUB, 10 * RUB, RUB, 1].filter((u, i, a) => u <= unit && a.indexOf(u) === i);
  for (const u of steps) {
    const regular = divCeil(remaining, n * u) * u;
    const last = remaining - regular * (n - 1);
    if (last > 0) return { regular, last, unitUsed: u };
  }
  throw new Error("не удалось разделить остаток");
}

/**
 * Наценка по тарифу. Проценты — в базисных пунктах (1% = 100 bp), чтобы не было float.
 * Режимы покрывают формы тарифов рынка (research/01 §6.3):
 *   table        — таблица «срок → % за весь срок» (коэффициенты: ×1,1801 = 1801 bp);
 *   per_month    — плоский % в месяц × срок (только как внутренний метод);
 *   linear       — база + % за каждый месяц (1,09 + 0,03 × n → 900 + 300 × n);
 *   price_ranges — фиксированная сумма по диапазону цены и сроку:
 *                  [{ from, to, amounts: { срок: сумма } }], границы включительно,
 *                  диапазоны не пересекаются (проверяет редактор тарифа);
 *   fixed        — сумма вручную.
 * minMarkup — минимальная наценка в целых рублях (например, 500 ₽). Клиент всегда видит итоговую СУММУ.
 */
export function markup({ mode, base, financed, price, termMonths, table, perMonthBp, linear, ranges, fixed, minMarkup = 0, markupRound = RUB }) {
  const baseAmount = base === "price" ? price : financed;
  const pct = (bp) => divRound(baseAmount * bp, 10000 * markupRound) * markupRound; // base × bp / 10000, до рубля
  let m;
  if (mode === "table") {
    const bp = table[termMonths];
    if (bp === undefined) throw new Error(`нет наценки для срока ${termMonths} мес`);
    m = pct(bp);
  } else if (mode === "per_month") {
    m = pct(perMonthBp * termMonths);
  } else if (mode === "linear") {
    m = pct(linear.baseBp + linear.perMonthBp * termMonths);
  } else if (mode === "price_ranges") {
    const r = ranges.find((x) => price >= x.from && price <= x.to);
    if (!r) throw new Error("цена вне диапазонов тарифа");
    const amount = r.amounts[termMonths];
    if (amount === undefined) throw new Error(`нет наценки для срока ${termMonths} мес`);
    m = divRound(amount, markupRound) * markupRound;
  } else if (mode === "fixed") {
    m = divRound(fixed, markupRound) * markupRound;
  } else throw new Error("unknown mode");
  return Math.max(minMarkup, m); // наценка — в целых рублях, не меньше минимальной
}

/**
 * Проверка по профилю «ДУМ ЧР 2026» (рекомендация от 13.10.2026, research/01 §6.4):
 * наценка в % от цены товара за весь срок: ≤3 мес — 6%, ≤6 — 12%, ≤12 — 18%, ≤24 — 33%;
 * и не больше трети цены. Срок ровно 3 мес относим к 6% — строже из двух прочтений «до трёх месяцев».
 * Сравнение целочисленное: потолок = цена × bp / 10000, округлённый до рубля (как сама наценка),
 * поэтому превышение меньше 50 коп. от округления предупреждением не считается.
 * Это предупреждение, а не запрет (D-042). Вызывается и в редакторе тарифа, и в каждой котировке.
 */
export function checkDumChr2026({ price, markup: m, termMonths }) {
  const capBp = termMonths <= 3 ? 600 : termMonths <= 6 ? 1200 : termMonths <= 12 ? 1800 : termMonths <= 24 ? 3300 : null;
  const shareBp = divRound(m * 10000, price); // доля наценки от цены, bp — для показа
  const warnings = [];
  if (capBp === null) warnings.push({ code: "dum_chr_term", text: "Срок больше 24 месяцев — вне рекомендаций ДУМ ЧР" });
  else if (m > divRound(price * capBp, 10000 * RUB) * RUB)
    warnings.push({ code: "dum_chr_cap", text: `Наценка ${pctText(shareBp)} от цены — ДУМ ЧР рекомендует до ${pctText(capBp)} на этот срок` });
  if (m * 3 > price) warnings.push({ code: "dum_chr_third", text: "Наценка больше трети цены товара" });
  return { shareOfPriceBp: shareBp, capBp, ok: warnings.length === 0, warnings };
}
/** 1409 bp → «14,09%» (для магазина; клиенту доля в % не показывается). */
const pctText = (bp) => (bp / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + "%";

/** Котировка: всё, что показывает калькулятор. */
export function quote(input) {
  const { price, down, termMonths, paymentRound = 50 * RUB, equalPayments = false, minDownBp, maxDownBp, allowZeroDown } = input;
  // D-030: минимум 3 ежемесячных платежа — правило платформы.
  if (termMonths < 3) throw new Error("срок рассрочки — не меньше 3 ежемесячных платежей");
  // allowZeroDown — тариф без взноса или клиент подходит под правило лояльности (tariffs.eligibility)
  const minDown = allowZeroDown ? 0 : divCeil(price * minDownBp, 10000 * RUB) * RUB;
  const maxDown = divFloor(price * maxDownBp, 10000 * RUB) * RUB;
  if (down < minDown || down > maxDown) throw new Error(`первый взнос вне диапазона ${minDown / RUB}–${maxDown / RUB}`);
  const financed = price - down;
  let m = markup({ ...input, financed, price });
  let remaining = financed + m;
  let { regular, last, unitUsed } = split(remaining, termMonths, paymentRound);
  if (equalPayments) {
    // Вариант «равные платежи»: наценка округляется вверх до кратности платежа.
    m = regular * termMonths - financed;
    remaining = financed + m;
    last = regular;
  }
  return { price, down, financed, markup: m, total: price + m, remaining, regular, last, termMonths, minDown, maxDown, unitUsed };
}

/** График: n платежей, день платежа 1–28, первый платёж через месяц (или указанная дата). */
export function schedule(q, firstDue /* 'YYYY-MM-DD' */) {
  const [y, mo, d] = firstDue.split("-").map(Number);
  if (d > 28) throw new Error("день платежа 1–28, чтобы не прыгать по концу месяца");
  const rows = [];
  for (let i = 0; i < q.termMonths; i++) {
    const dt = new Date(Date.UTC(y, mo - 1 + i, d));
    const amount = i === q.termMonths - 1 ? q.last : q.regular;
    rows.push({ seq: i + 1, due: dt.toISOString().slice(0, 10), amount, paid: 0 });
  }
  const sum = rows.reduce((s, r) => s + r.amount, 0);
  if (sum !== q.remaining) throw new Error(`сумма графика ${sum} != остатку ${q.remaining}`);
  return rows;
}

/** Открыто по строке: не оплачено и не списано магазином (waived — скидка, прощение, возврат). */
export const openOf = (r) => r.amount - r.paid - (r.waived ?? 0);

/** Разнесение платежа: по порядку (FIFO) или с конца графика. */
export function allocate(rows, amount, order = "fifo") {
  const left = rows.reduce((s, r) => s + openOf(r), 0);
  if (amount <= 0) throw new Error("сумма платежа > 0");
  if (amount > left) throw new Error(`платёж ${amount} больше остатка ${left}: используйте досрочное погашение`);
  const idx = rows.map((_, i) => i);
  if (order === "from_end") {
    // Сначала текущий просроченный/ближайший платёж, затем — с конца графика.
    const firstOpen = rows.findIndex((r) => openOf(r) > 0);
    idx.splice(0, idx.length, firstOpen, ...rows.map((_, i) => i).filter((i) => i !== firstOpen).reverse());
  }
  const out = [];
  let a = amount;
  for (const i of idx) {
    if (a === 0) break;
    const open = openOf(rows[i]);
    if (open <= 0) continue;
    const x = Math.min(open, a);
    rows[i].paid += x;
    a -= x;
    out.push({ seq: rows[i].seq, amount: x });
  }
  return out;
}

/** Реструктуризация: остаток переносится на новые даты; общий долг НЕ растёт. */
export function restructure(rows, { fromSeq, newCount, firstDue, paymentRound = 50 * RUB }) {
  const keep = rows.filter((r) => r.seq < fromSeq || openOf(r) <= 0);
  const open = rows.filter((r) => r.seq >= fromSeq && openOf(r) > 0);
  const rest = open.reduce((s, r) => s + openOf(r), 0);
  // Частично оплаченный (или прощённый) платёж закрываем на оплаченное и списанное, открытое — в новый график.
  const settled = (r) => r.paid + (r.waived ?? 0);
  const closedPartials = open.filter((r) => settled(r) > 0).map((r) => ({ ...r, amount: settled(r) }));
  // Оставшиеся строки уже есть в базе — их номера не переписываем; новые идут после наибольшего
  // номера всего графика: новый платёж не совпадает номером ни с одной прежней строкой (0027).
  const kept = [...keep, ...closedPartials];
  const nextSeq = rows.reduce((m, r) => Math.max(m, r.seq), 0) + 1; // после всех строк, включая перенесённые
  const fake = { termMonths: newCount, remaining: rest, ...split(rest, newCount, paymentRound) };
  const fresh = schedule(fake, firstDue).map((r, i) => ({ ...r, seq: nextSeq + i }));
  const before = rows.reduce((s, r) => s + r.amount, 0);
  const after = [...kept, ...fresh].reduce((s, r) => s + r.amount, 0);
  if (after > before) throw new Error("реструктуризация увеличила долг — запрещено");
  // Срок открытых денег только отодвигается: к любой дате открыто не больше, чем было
  // (иначе «отсрочка» — это ускорение: весь долг на завтра; ревью цикла 7).
  const openBy = (list, d) => list.reduce((s, r) => (r.due <= d ? s + openOf(r) : s), 0);
  const next = [...kept, ...fresh];
  for (const d of new Set([...rows, ...next].map((r) => r.due))) {
    if (openBy(next, d) > openBy(rows, d)) throw new Error("отсрочка приблизила платежи — запрещено");
  }
  const byDueThenSeq = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.seq - b.seq);
  return { rest, rows: [...kept, ...fresh].sort(byDueThenSeq) };
}

// ---------------------------------------------------------------- операции после подписи (04 §7, D-083)
// Подписанная сумма графика не меняется: долг уменьшают только списания (waived).

/** Списать amount с последних платежей; мутирует rows, возвращает [{seq, amount}]. */
function waiveTail(rows, amount) {
  const out = [];
  let a = amount;
  for (let i = rows.length - 1; i >= 0 && a > 0; i--) {
    const x = Math.min(openOf(rows[i]), a);
    if (x <= 0) continue;
    rows[i].waived = (rows[i].waived ?? 0) + x;
    a -= x;
    out.push({ seq: rows[i].seq, amount: x });
  }
  return out;
}

const leftOf = (rows) => rows.reduce((s, r) => s + openOf(r), 0);

/** Досрочно весь остаток: скидка магазина (0 ≤ скидка < остатка) — с конца, остальное — платёж FIFO. */
export function earlyPayoff(rows, discount = 0) {
  const left = leftOf(rows);
  if (left <= 0) throw new Error("график полностью оплачен");
  if (discount < 0 || discount >= left) throw new Error("скидка — от 0 и меньше остатка");
  const next = rows.map((r) => ({ ...r }));
  const waivers = waiveTail(next, discount);
  const allocations = allocate(next, left - discount);
  return { pay: left - discount, discount, allocations, waivers, rows: next };
}

/** Прощение части долга / уменьшение цены (арш): с последних платежей, 0 < сумма ≤ остатка. */
export function waiveFromEnd(rows, amount) {
  const left = leftOf(rows);
  if (left <= 0) throw new Error("график полностью оплачен");
  if (amount <= 0) throw new Error("сумма > 0");
  if (amount > left) throw new Error("сумма больше остатка");
  const next = rows.map((r) => ({ ...r }));
  const waivers = waiveTail(next, amount);
  return { amount, waivers, rows: next, closes: amount === left };
}

/** Возврат всего товара: остаток аннулирован, к возврату — взнос и всё оплаченное (HAL-80/81). */
export function returnFull(rows, down) {
  if (down < 0) throw new Error("взнос не отрицательный");
  const next = rows.map((r) => ({ ...r }));
  const annulled = leftOf(next);
  const waivers = waiveTail(next, annulled);
  return { annulled, refund: down + next.reduce((s, r) => s + r.paid, 0), waivers, rows: next };
}

// ---------------------------------------------------------------- примеры
const fmt = (k) => (k / RUB).toLocaleString("ru-RU").replace(/ /g, " ") + " ₽";
const show = (title, q) =>
  console.log(
    `\n${title}\n  цена ${fmt(q.price)}, взнос ${fmt(q.down)} (мин ${fmt(q.minDown)}, макс ${fmt(q.maxDown)}), в рассрочку ${fmt(q.financed)}\n  наценка ${fmt(q.markup)}, итого ${fmt(q.total)}, остаток после взноса ${fmt(q.remaining)}\n  платёж ${fmt(q.regular)} × ${q.termMonths - 1} + последний ${fmt(q.last)}`,
  );

// 1. Плоское приближение тарифа со скриншота: 10 000, взнос 2 500, 3 мес, 6%/мес на сумму рассрочки
const q1 = quote({ price: 10000 * RUB, down: 2500 * RUB, termMonths: 3, mode: "per_month", base: "financed", perMonthBp: 600, minDownBp: 2500, maxDownBp: 8000 });
show("Пример 1 — плоское приближение «Экспресс»: 6% в месяц", q1);

// 1б. Как на скриншоте: тариф «Тасним Экспресс», коэффициент ×1,1801 на 3 мес (research/01 §6.3).
// Их калькулятор показывает наценку 1 351 ₽ и платёж 2 950 ₽ — график на 1 ₽ меньше итоговой цены.
// Наш движок: наценка 1 351 ₽, график 2 951 + 2 951 + 2 949 = 8 851 ₽ — равен остатку до рубля.
const q1b = quote({ price: 10000 * RUB, down: 2500 * RUB, termMonths: 3, mode: "table", base: "financed", table: { 3: 1801 }, minDownBp: 2500, maxDownBp: 8000, paymentRound: RUB });
show("Пример 1б — как на скриншоте: «Тасним Экспресс» ×1,1801, кратность 1 ₽", q1b);
console.log(`  проверка: ${fmt(q1b.regular)} × 2 + ${fmt(q1b.last)} = ${fmt(q1b.regular * 2 + q1b.last)} = остаток ${fmt(q1b.remaining)}`);

// 2. Таблица наценок за срок (рекомендуемый «исламский» вид — фиксированная наценка за весь срок)
const table = { 3: 1000, 4: 1300, 6: 1800, 9: 2400, 12: 3000 }; // 10%, 13%, 18%, 24%, 30%
const q2 = quote({ price: 45990 * RUB, down: 10000 * RUB, termMonths: 6, mode: "table", base: "financed", table, minDownBp: 2000, maxDownBp: 8000 });
show("Пример 2 — смартфон 45 990, взнос 10 000, 6 мес, наценка 18% за срок", q2);
const s2 = schedule(q2, "2026-12-05");
console.log("  график:", s2.map((r) => `${r.seq}) ${r.due} ${fmt(r.amount)}`).join("; "));

const q2e = quote({ price: 45990 * RUB, down: 10000 * RUB, termMonths: 6, mode: "table", base: "financed", table, minDownBp: 2000, maxDownBp: 8000, equalPayments: true });
show("Пример 2б — тот же смартфон, режим «равные платежи»", q2e);
console.log(`  разница для клиента: +${fmt(q2e.markup - q2.markup)} к наценке`);

// 3. Платёж больше текущего (переплата) — FIFO
const rows3 = s2.map((r) => ({ ...r }));
console.log("\nПример 3 — клиент принёс 10 000 вместо", fmt(rows3[0].amount), "→ разнесение FIFO:", allocate(rows3, 10000 * RUB).map((x) => `№${x.seq}: ${fmt(x.amount)}`).join(", "));
const rows3b = s2.map((r) => ({ ...r }));
console.log("  то же «с конца»:", allocate(rows3b, 10000 * RUB, "from_end").map((x) => `№${x.seq}: ${fmt(x.amount)}`).join(", "));

// 4. Без первого взноса, 12 мес, равные платежи
const q4 = quote({ price: 120000 * RUB, down: 0, termMonths: 12, mode: "table", base: "financed", table, allowZeroDown: true, minDownBp: 0, maxDownBp: 8000, paymentRound: 100 * RUB });
show("Пример 4 — диван 120 000 без взноса, 12 мес, последний платёж меньше", q4);
const q4e = quote({ price: 120000 * RUB, down: 0, termMonths: 12, mode: "table", base: "financed", table, allowZeroDown: true, minDownBp: 0, maxDownBp: 8000, paymentRound: 100 * RUB, equalPayments: true });
show("Пример 4б — то же, «равные платежи» (наценка округлена вверх)", q4e);

// 5. Реструктуризация: оплачено 2 платежа, клиент просит растянуть остаток на 6 мес — долг не растёт
const rows5 = schedule(q2, "2026-12-05");
allocate(rows5, rows5[0].amount + rows5[1].amount);
allocate(rows5, 3000 * RUB); // частичный третий
const r5 = restructure(rows5, { fromSeq: 3, newCount: 6, firstDue: "2027-03-05" });
console.log(`\nПример 5 — реструктуризация: остаток ${fmt(r5.rest)} растянут на 6 платежей; сумма графика до ${fmt(rows5.reduce((s, r) => s + r.amount, 0))}, после ${fmt(r5.rows.reduce((s, r) => s + r.amount, 0))}`);
console.log("  ", r5.rows.map((r) => `${r.seq}) ${r.due} ${fmt(r.amount)}${r.paid ? " (опл. " + fmt(r.paid) + ")" : ""}`).join("; "));

// 6. Крупная кратность — проверка запасного ветвления
const q6 = quote({ price: 3000 * RUB, down: 1000 * RUB, termMonths: 12, mode: "table", base: "financed", table, minDownBp: 2000, maxDownBp: 8000, paymentRound: 100 * RUB });
show("Пример 6 — маленькая сумма на длинный срок (кратность 100 ₽)", q6);
console.log(`  кратность автоматически уменьшена до ${q6.unitUsed / RUB} ₽`);

// 7. Досрочное погашение со скидкой по решению магазина (скидка не обещана в договоре)
const rows7 = schedule(q2, "2026-12-05");
allocate(rows7, rows7[0].amount);
const left7 = rows7.reduce((s, r) => s + r.amount - r.paid, 0);
const discount = 2000 * RUB;
console.log(`\nПример 7 — досрочно после 1-го платежа: остаток ${fmt(left7)}, магазин сам решил простить ${fmt(discount)} → к оплате ${fmt(left7 - discount)}`);

// 8. Линейная формула (как у ФинЛайт «Старт»: 1,09 + 0,03 × мес) и минимальная наценка 500 ₽
const q8 = quote({ price: 30000 * RUB, down: 6000 * RUB, termMonths: 6, mode: "linear", base: "financed", linear: { baseBp: 900, perMonthBp: 300 }, minMarkup: 500 * RUB, minDownBp: 2000, maxDownBp: 8000 });
show("Пример 8 — линейная формула 9% + 3%×6 мес = 27% от суммы рассрочки", q8);
const q8b = quote({ price: 2000 * RUB, down: 400 * RUB, termMonths: 3, mode: "linear", base: "financed", linear: { baseBp: 900, perMonthBp: 300 }, minMarkup: 500 * RUB, minDownBp: 2000, maxDownBp: 8000, paymentRound: 10 * RUB });
show("Пример 8б — тот же тариф на 2 000 ₽: по формуле 288 ₽, сработала минимальная наценка", q8b);

// 9. Фиксированная наценка по диапазону цены и сроку (границы включительно)
const ranges = [
  { from: 1 * RUB, to: 20000 * RUB, amounts: { 3: 2000 * RUB, 4: 3000 * RUB, 6: 4000 * RUB } },
  { from: 20000 * RUB + 1, to: 60000 * RUB, amounts: { 3: 6000 * RUB, 4: 9000 * RUB, 6: 12000 * RUB } },
];
const q9 = quote({ price: 18500 * RUB, down: 5000 * RUB, termMonths: 4, mode: "price_ranges", base: "financed", ranges, minDownBp: 2000, maxDownBp: 8000 });
show("Пример 9 — фиксированная наценка: цена до 20 000 ₽, 4 мес → 3 000 ₽", q9);

// 10. Профиль «ДУМ ЧР 2026»: пример 2 и тот же смартфон по тарифу в пределах сетки
console.log("\nПример 10 — проверка по рекомендациям ДУМ ЧР 2026");
const say = (c) => (c.ok ? "в пределах рекомендации" : "предупреждение: " + c.warnings.map((w) => w.text).join("; "));
const c1 = checkDumChr2026({ price: q2.price, markup: q2.markup, termMonths: 6 });
console.log(`  пример 2 (наценка ${fmt(q2.markup)}, ${c1.shareOfPriceBp} bp от цены) → ${say(c1)}`);
const q10 = quote({ price: 45990 * RUB, down: 10000 * RUB, termMonths: 6, mode: "table", base: "price", table: { 6: 1200 }, minDownBp: 2000, maxDownBp: 8000 });
show("  тот же смартфон по тарифу «12% от цены за 6 мес»", q10);
const c2 = checkDumChr2026({ price: q10.price, markup: q10.markup, termMonths: 6 });
console.log(`  проверка: 12% от 45 990 ₽ = 5 518,80 ₽, наценка ${fmt(q10.markup)} → ${say(c2)} (разница 20 коп. — округление до рубля)`);
const c3 = checkDumChr2026({ price: 10000 * RUB, markup: q1b.markup, termMonths: 3 });
console.log(`  пример 1б на 3 мес (наценка ${fmt(q1b.markup)} на цену 10 000 ₽) → ${say(c3)}`);

// 11–14. Операции после подписи (04 §7, D-083): долг не растёт, сумма графика та же.
const total = (rows) => rows.reduce((s, r) => s + r.amount, 0);
const rows11 = schedule(q2, "2026-12-05");
allocate(rows11, rows11[0].amount);
const p11 = earlyPayoff(rows11, 2000 * RUB);
console.log(`\nПример 11 — досрочно после 1-го платежа со скидкой: остаток ${fmt(leftOf(rows11))}, скидка ${fmt(p11.discount)} (с последнего платежа №${p11.waivers[0].seq}) → платёж ${fmt(p11.pay)}; после — остаток ${fmt(leftOf(p11.rows))}, сумма графика ${fmt(total(p11.rows))} = ${fmt(total(rows11))}`);
const w12 = waiveFromEnd(rows11, 3000 * RUB);
console.log(`Пример 12 — магазин простил ${fmt(w12.amount)}: списано ${w12.waivers.map((x) => `№${x.seq} ${fmt(x.amount)}`).join(", ")}; долг ${fmt(leftOf(rows11))} → ${fmt(leftOf(w12.rows))}, ближайший платёж тот же ${fmt(openOf(w12.rows[1]))}`);
const rows13 = schedule(q2, "2026-12-05");
allocate(rows13, rows13[0].amount + rows13[1].amount);
const r13 = returnFull(rows13, q2.down);
console.log(`Пример 13 — возврат товара после 2 платежей: аннулировано ${fmt(r13.annulled)}, вернуть клиенту ${fmt(r13.refund)} (взнос ${fmt(q2.down)} + платежи), удержаний нет`);
const rows14 = schedule(q2, "2026-12-05");
allocate(rows14, rows14[0].amount + 3000 * RUB);
Object.assign(rows14.at(-1), waiveFromEnd(rows14, 500 * RUB).rows.at(-1)); // раньше магазин простил 500 ₽
const r14 = restructure(rows14, { fromSeq: 2, newCount: 8, firstDue: "2027-01-10" });
console.log(`Пример 14 — отсрочка: частично оплаченный №2 закрыт на 3 000 ₽, прощённые 500 ₽ остались за №${rows14.at(-1).seq}; долг ${fmt(leftOf(rows14))} → ${fmt(leftOf(r14.rows))}, сумма графика ${fmt(total(rows14))} → ${fmt(total(r14.rows))}`);
