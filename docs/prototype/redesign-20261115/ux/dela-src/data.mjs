// Data model for variant A «Список дел». Every number on every screen is derived from here.
// Today: Saturday, 15 November 2026, 15:10.

export const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const SHORT = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

export const D = (y, m, d) => Date.UTC(y, m - 1, d);
export const TODAY = D(2026, 11, 15);
const DAY = 86400000;
export const days = (a, b) => Math.round((b - a) / DAY);
export const dt = (t) => new Date(t);
export const fmt = (t, short = false) => {
  const x = dt(t);
  const s = `${x.getUTCDate()} ${(short ? SHORT : GEN)[x.getUTCMonth()]}`;
  return x.getUTCFullYear() !== 2026 ? `${s} ${x.getUTCFullYear()}` : s;
};
// The brief fixes «суббота, 15 ноября 2026» (in the real calendar it is Sunday), so weekdays are shifted by one day to match it.
export const wd = (t) => WD[(dt(t).getUTCDay() + 6) % 7];
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return D(y, m, d); };
const addMonths = (y, m, d, k) => { const mm = m - 1 + k; return D(y + Math.floor(mm / 12), (mm % 12) + 1, d); };

// Equal payments rounded up to 100 ₽; the last one takes the remainder, so the total equals the price exactly.
export function terms(price, down, n) {
  const fin = price - down;
  const m = Math.ceil(fin / n / 100) * 100;
  const last = fin - m * (n - 1);
  if (last <= 0 || last > m) throw new Error(`bad terms ${price}/${down}/${n}`);
  return { fin, m, last };
}

const STAFF_ROT = ['Ибрагим', 'Мурад', 'Тимур'];

function K(id, name, item, cat, price, down, n, [y, mo, day], { k = 0, extra = [], phone = '' } = {}) {
  const { fin, m, last } = terms(price, down, n);
  const start = D(y, mo, day);
  const sched = [{ due: start, amt: down, kind: 'down', idx: 0 }];
  for (let i = 1; i <= n; i++) sched.push({ due: addMonths(y, mo, day, i), amt: i === n ? last : m, kind: 'inst', idx: i });
  const pays = [];
  if (down) pays.push({ date: start, amt: down, by: STAFF_ROT[id.length % 3], how: 'наличные' });
  for (let i = 1; i <= k; i++) pays.push({ date: sched[i].due, amt: sched[i].amt, by: STAFF_ROT[(i + name.length) % 3], how: i % 2 ? 'перевод' : 'наличные' });
  for (const [s, amt, by, how, time] of extra) pays.push({ date: parse(s), amt, by, how, time });
  pays.sort((a, b) => a.date - b.date);
  // FIFO: each payment covers the oldest unpaid line first.
  for (const s of sched) { s.paid = 0; s.parts = []; }
  for (const p of pays) {
    let left = p.amt;
    for (const s of sched) {
      if (!left) break;
      const need = s.amt - s.paid;
      if (need <= 0) continue;
      const take = Math.min(need, left);
      s.paid += take; left -= take;
      s.parts.push({ ...p, amt: take, late: Math.max(0, days(s.due, p.date)) });
    }
    if (left) throw new Error(`overpay ${name}`);
  }
  const paidTotal = pays.reduce((a, p) => a + p.amt, 0);
  const remaining = price - paidTotal; // «осталось» = whole unpaid part of the contract, everywhere
  const overdueLines = sched.filter((s) => s.due < TODAY && s.paid < s.amt);
  const overdue = overdueLines.reduce((a, s) => a + s.amt - s.paid, 0);
  const lateDays = overdueLines.length ? days(overdueLines[0].due, TODAY) : 0;
  const todayLine = sched.find((s) => s.due === TODAY);
  const dueToday = todayLine ? todayLine.amt - todayLine.paid : 0;
  const next = sched.find((s) => s.due > TODAY && s.paid < s.amt);
  const paidToday = pays.filter((p) => p.date === TODAY);
  const novDue = sched.filter((s) => s.kind === 'inst' && dt(s.due).getUTCMonth() === 10 && dt(s.due).getUTCFullYear() === 2026).reduce((a, s) => a + s.amt, 0);
  const initials = name.split(' ').map((w) => w[0]).join('');
  return { id, name, first: name.split(' ')[0], initials, item, cat, price, down, n, m, last, fin, start, sched, pays, paidTotal, remaining, overdue, lateDays, todayLine, dueToday, next, paidToday, novDue, phone };
}

export const contracts = [
  // in arrears
  K('Т-000009', 'Зарема Евлоева', 'iPhone 15, 128 ГБ', 'phone', 79990, 10000, 8, [2026, 8, 6], { k: 1 }),
  K('Т-000006', 'Магомед Белхароев', 'Холодильник Haier Side-by-Side', 'appl', 129900, 30000, 10, [2026, 7, 26], { k: 2 }),
  K('Т-000010', 'Хадижат Мутальева', 'AirPods Pro 2', 'phone', 25990, 0, 6, [2026, 8, 1], { k: 2 }),
  K('Т-000017', 'Беслан Цечоев', 'Диван угловой «Верона»', 'furn', 48000, 12000, 6, [2026, 9, 5], {
    k: 0, phone: '+7 928 731-40-17',
    extra: [['2026-10-05', 4000, 'Ибрагим', 'наличные'], ['2026-10-09', 2000, 'Ибрагим', 'перевод']],
  }),
  K('Т-000011', 'Фатима Плиева', 'Пылесос Samsung Jet 75', 'appl', 32990, 5000, 6, [2026, 8, 5], { k: 2, extra: [['2026-11-15', 2000, 'Ибрагим', 'наличные', '14:10']] }),
  // due today
  K('Т-000005', 'Хасан Яндиев', 'Samsung Galaxy S24, 256 ГБ', 'phone', 89990, 15000, 10, [2026, 7, 15], { k: 3, phone: '+7 938 004-17-52', extra: [['2026-11-15', 7500, 'Ибрагим', 'наличные', '10:05']] }),
  K('Т-000016', 'Лейла Барахоева', 'Пылесос Dyson V12', 'appl', 54990, 10000, 6, [2026, 9, 15], { k: 1, extra: [['2026-11-15', 7500, 'Мурад', 'перевод', '11:45']] }),
  K('Т-000002', 'Руслан Галаев', 'Стиральная машина LG', 'appl', 33000, 15000, 6, [2026, 6, 15], { k: 4 }),
  K('Т-000018', 'Хава Аушева', 'Диван-кровать «Милан»', 'furn', 46600, 5000, 8, [2026, 9, 15], { k: 1 }),
  K('Т-000008', 'Ислам Котиев', 'Холодильник Samsung RS62', 'appl', 154000, 10000, 12, [2026, 8, 15], { k: 2 }),
  // paid a 3-day-late payment today
  K('Т-000007', 'Залина Хамхоева', 'Телевизор Xiaomi 50″', 'appl', 37990, 7990, 6, [2026, 8, 12], { k: 2, extra: [['2026-11-15', 5000, 'Мурад', 'перевод', '12:40']] }),
  // on schedule
  K('Т-000003', 'Мадина Ахильгова', 'Samsung Galaxy S24, 128 ГБ', 'phone', 79990, 10000, 10, [2026, 6, 18], { k: 4 }),
  K('Т-000015', 'Петимат Гандалоева', 'Шкаф-купе «Лофт», 2,4 м', 'furn', 59000, 9000, 10, [2026, 9, 19], { k: 1 }),
  K('Т-000014', 'Микаил Озиев', 'Ноутбук Lenovo IdeaPad 5', 'phone', 64990, 15000, 10, [2026, 9, 17], { k: 1 }),
  K('Т-000001', 'Аминат Костоева', 'Кухня «Прованс», 3 м', 'furn', 120000, 30000, 12, [2026, 6, 10], { k: 5 }),
  K('Т-000004', 'Башир Арчаков', 'Телевизор Samsung 65″', 'appl', 99990, 20000, 12, [2026, 7, 21], { k: 3 }),
  K('Т-000019', 'Луиза Евкурова', 'Стиральная машина Bosch', 'appl', 52990, 8000, 6, [2026, 10, 3], { k: 1 }),
  K('Т-000012', 'Умар Гагиев', 'iPhone 15 Pro, 256 ГБ', 'phone', 119990, 30000, 12, [2026, 8, 22], { k: 2 }),
  K('Т-000020', 'Мовсар Цороев', 'Кровать «Ника» с матрасом', 'furn', 42000, 6000, 6, [2026, 7, 19], { k: 3 }),
  K('Т-000013', 'Танзила Албакова', 'Посудомойка Midea', 'appl', 36990, 6990, 6, [2026, 9, 8], { k: 2 }),
  K('Т-000021', 'Рустам Мержоев', 'PlayStation 5', 'phone', 59990, 10000, 10, [2026, 6, 28], { k: 4 }),
  K('Т-000022', 'Седа Тумгоева', 'Микроволновка Bosch', 'appl', 18990, 0, 3, [2026, 9, 25], { k: 1 }),
  K('Т-000023', 'Яхья Дударов', 'Кондиционер Haier', 'appl', 45990, 10000, 6, [2026, 7, 12], { k: 4 }),
  K('Т-000024', 'Марьям Хаутиева', 'Диван «Бостон»', 'furn', 69900, 9900, 12, [2026, 9, 2], { k: 2 }),
  K('Т-000025', 'Зелимхан Оздоев', 'Samsung Galaxy A55', 'phone', 39990, 5000, 6, [2026, 9, 16], { k: 1 }),
];
export const by = (name) => contracts.find((c) => c.name === name);

// Drafts: contract prepared, not signed — not counted in «осталось у покупателей».
export const drafts = [
  { name: 'Марьям Оздоева', initials: 'МО', item: 'Холодильник Bosch KGN39', price: 89990, down: 10000, n: 10, note: 'взнос 10 000 при подписи' },
  { name: 'Адам Газиков', initials: 'АГ', item: 'Samsung Galaxy S24, 128 ГБ', price: 79990, down: 0, n: 10, note: 'без взноса' },
].map((x) => ({ ...x, ...terms(x.price, x.down, x.n) }));

export const apps = [
  { name: 'Аслан Мальсагов', initials: 'АМ', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12, from: 'WhatsApp', at: '10:42', closed: 2 },
  { name: 'Магомед Белхароев', initials: 'МБ', item: 'Телевизор LG 55″', price: 64990, down: 0, n: 10, from: 'витрина', at: '13:15' },
  { name: 'Ахмед Дзейтов', initials: 'АД', item: 'Холодильник LG GA-B509', price: 58900, down: 8900, n: 10, from: 'в магазине', at: '14:50', isNew: true },
].map((x) => ({ ...x, ...terms(x.price, x.down, x.n) }));

// Log of what the shop staff did today. Payments must match contract payments dated today (checked below).
export const log = [
  { t: '10:05', who: 'Ибрагим', kind: 'pay', name: 'Хасан Яндиев', amt: 7500, how: 'наличные' },
  { t: '10:30', who: 'Мурад', kind: 'remind', name: 'Хава Аушева' },
  { t: '11:20', who: 'Ибрагим', kind: 'remind', name: 'Беслан Цечоев', note: 'Задержали зарплату, обещал до 20-го' },
  { t: '11:45', who: 'Мурад', kind: 'pay', name: 'Лейла Барахоева', amt: 7500, how: 'перевод' },
  { t: '12:05', who: 'Тимур', kind: 'call', name: 'Магомед Белхароев', note: 'Обещал заплатить в понедельник' },
  { t: '12:40', who: 'Мурад', kind: 'pay', name: 'Залина Хамхоева', amt: 5000, how: 'перевод' },
  { t: '14:10', who: 'Ибрагим', kind: 'pay', name: 'Фатима Плиева', amt: 2000, how: 'наличные' },
];
export const touchedToday = new Set(log.map((l) => l.name));

// ---------- derived totals ----------
export const active = contracts;
export const late = contracts.filter((c) => c.overdue > 0).sort((a, b) => b.lateDays - a.lateDays || b.overdue - a.overdue);
export const waitToday = contracts.filter((c) => c.dueToday > 0);
export const paidTodayAll = contracts.flatMap((c) => c.paidToday.map((p) => ({ ...p, name: c.name })));
export const T = {
  activeN: active.length,
  outstanding: active.reduce((a, c) => a + c.remaining, 0),
  lateN: late.length,
  lateSum: late.reduce((a, c) => a + c.overdue, 0),
  atRisk: late.reduce((a, c) => a + c.remaining, 0),
  waitN: waitToday.length,
  waitSum: waitToday.reduce((a, c) => a + c.dueToday, 0),
  paidN: paidTodayAll.length,
  paidSum: paidTodayAll.reduce((a, p) => a + p.amt, 0),
  novDue: contracts.reduce((a, c) => a + c.novDue, 0),
};
// next 7 days, empty day shown as «—»
export const week = Array.from({ length: 7 }, (_, i) => {
  const t = TODAY + (i + 1) * DAY;
  const items = contracts.flatMap((c) => c.sched.filter((s) => s.due === t && s.paid < s.amt).map((s) => ({ name: c.name, amt: s.amt - s.paid })));
  return { t, n: items.length, sum: items.reduce((a, x) => a + x.amt, 0), items };
});

// Sanity checks: fail the build if numbers do not add up.
const assert = (c, m) => { if (!c) throw new Error('CHECK FAILED: ' + m); };
for (const l of log.filter((l) => l.kind === 'pay')) {
  assert(paidTodayAll.some((p) => p.name === l.name && p.amt === l.amt && p.by === l.who && p.how === l.how), `log pay ${l.name}`);
}
assert(log.filter((l) => l.kind === 'pay').length === paidTodayAll.length, 'log pays = contract pays today');
for (const c of contracts) {
  assert(c.sched.reduce((a, s) => a + s.amt, 0) === c.price, `schedule = price ${c.name}`);
  assert(c.sched.reduce((a, s) => a + s.paid, 0) === c.paidTotal, `paid lines = paid ${c.name}`);
  assert(c.remaining === c.sched.reduce((a, s) => a + s.amt - s.paid, 0), `remaining ${c.name}`);
}
