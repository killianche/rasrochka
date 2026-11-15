// Build script: вариант UX «Люди · 3 · Доверие» (doverie) на дизайне «Ночной сейф».
// Главный вопрос о человеке — можно ли ему доверять, давать ли ещё товар и сколько.
// Все числа считаются из одной модели данных ниже; сверка — в ux2/doverie/CHECK.md.
// Сборка падает (assert), если числа не сходятся между экранами или на экране есть запрещённое слово.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/doverie';
mkdirSync(OUT, { recursive: true });

// ---------- helpers ----------
const NB = ' '; // narrow no-break space for thousands
const rub = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + ' ₽';
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB);

const P = (d) => d.map((x) => (x.startsWith('<') ? x : `<path d="${x}"/>`)).join('');
const svg = (inner, size = 22, sw = 1.6) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const I = {
  today: P(['<rect x="3" y="4.5" width="18" height="16.5" rx="3"/>', 'M8 2.5v4', 'M16 2.5v4', 'M3 10h18', '<circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>']),
  inbox: P(['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z']),
  cards: P(['<rect x="3" y="9" width="18" height="12" rx="2.5"/>', 'M5 6h14', 'M7.5 3h9', 'M3 13.5h18']),
  grid: P(['<rect x="3.5" y="3.5" width="7" height="7" rx="2"/>', '<rect x="13.5" y="3.5" width="7" height="7" rx="2"/>', '<rect x="3.5" y="13.5" width="7" height="7" rx="2"/>', '<rect x="13.5" y="13.5" width="7" height="7" rx="2"/>']),
  ruble: P(['M8.5 20V4.5h5a3.75 3.75 0 0 1 0 7.5H6.5', 'M6.5 16h8']),
  phone: P(['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z']),
  chat: P(['M7.9 20A9 9 0 1 0 4 16.1L2 22Z']),
  search: P(['<circle cx="11" cy="11" r="7.5"/>', 'm21 21-4.3-4.3']),
  check: P(['M20 6 9 17l-5-5']),
  chevR: P(['m9 18 6-6-6-6']),
  back: P(['m12 19-7-7 7-7', 'M19 12H5']),
  more: P(['<circle cx="5" cy="12" r="1.3" fill="currentColor"/>', '<circle cx="12" cy="12" r="1.3" fill="currentColor"/>', '<circle cx="19" cy="12" r="1.3" fill="currentColor"/>']),
  plus: P(['M5 12h14', 'M12 5v14']),
  x: P(['M18 6 6 18', 'm6 6 12 12']),
  alert: P(['M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01']),
  clock: P(['<circle cx="12" cy="12" r="9"/>', 'M12 7v5l3 2']),
  userPlus: P(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', '<circle cx="9" cy="7" r="4"/>', 'M19 8v6', 'M22 11h-6']),
  filePlus: P(['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M12 18v-6', 'M9 15h6']),
  wallet: P(['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4']),
  calc: P(['<rect x="4" y="2" width="16" height="20" rx="2.5"/>', 'M8 6h8', 'M16 14v4', 'M8 10h.01', 'M12 10h.01', 'M16 10h.01', 'M8 14h.01', 'M12 14h.01', 'M8 18h.01', 'M12 18h.01']),
  chart: P(['M3 3v18h18', 'M18 17V9', 'M13 17V5', 'M8 17v-3']),
  box: P(['M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z', 'M12 22V12', 'm3.3 7 7.7 4.73a2 2 0 0 0 2 0L20.7 7']),
  users: P(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', '<circle cx="9" cy="7" r="4"/>', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75']),
  percent: P(['M19 5 5 19', '<circle cx="6.5" cy="6.5" r="2.5"/>', '<circle cx="17.5" cy="17.5" r="2.5"/>']),
  sliders: P(['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M2 14h4', 'M10 8h4', 'M18 16h4']),
  shield: P(['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z']),
  pen: P(['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z']),
  lock: P(['<rect x="4" y="11" width="16" height="10" rx="2.5"/>', 'M8 11V7a4 4 0 0 1 8 0v4']),
  bell: P(['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0']),
};
const ic = (name, size, sw) => svg(I[name], size, sw);

// ---------- styles ----------
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Geologica:wght@200..700&display=swap');
:root{
  --bg:#0b0b0d; --s1:#141518; --s2:#1b1c20; --line:rgba(255,255,255,.07);
  --tx:#eeeae2; --tx2:#a9a49a; --tx3:#8c877d;
  --brass:#dcbb82; --brass2:#c39f63; --sage:#93c9a5; --coral:#f2917f; --amber:#e8b964;
  --r:16px;
}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg)}
body{width:390px;min-height:844px;font-family:'Geologica',system-ui,sans-serif;color:var(--tx);
  background:radial-gradient(130% 48% at 85% -8%,rgba(220,187,130,.10),transparent 62%),var(--bg);
  -webkit-font-smoothing:antialiased;font-size:15px;line-height:1.35;padding-bottom:16px;
  font-variant-numeric:tabular-nums}
::selection{background:rgba(220,187,130,.32);color:#fff}
:focus-visible{outline:2px solid var(--brass);outline-offset:3px}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.page{padding:0 16px}
.num{font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap}
.cur{color:var(--tx2);font-weight:300}

/* header */
.top{display:flex;align-items:flex-end;justify-content:space-between;padding:26px 4px 18px}
.top h1{font-size:30px;line-height:1.1;font-weight:500;letter-spacing:-.025em}
.top .sub{margin-top:6px;color:var(--tx2);font-size:14px}
.monogram{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;letter-spacing:.02em;
  color:#1c160c;background:linear-gradient(145deg,#ead1a3,#b8925a);box-shadow:0 4px 12px -4px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.45)}
.iconbtn{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);color:var(--tx)}

/* section heads */
.sh{display:flex;align-items:baseline;justify-content:space-between;padding:30px 4px 12px}
.sh h2{font-size:19px;font-weight:500;letter-spacing:-.015em}
.sh .meta{color:var(--tx2);font-size:14px}
.sh .meta b{color:var(--tx);font-weight:500}
.sh .meta b.coral{color:var(--coral)}

/* buttons */
.btn{height:48px;border-radius:14px;font-weight:500;font-size:15px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 18px;white-space:nowrap}
.btn-brass{background:linear-gradient(180deg,#e6c890,#c9a466);color:#1b140a;box-shadow:0 8px 18px -8px rgba(220,187,130,.55),inset 0 1px 0 rgba(255,255,255,.45)}
.btn-glass{background:rgba(255,255,255,.08);color:var(--tx)}
.btn-line{background:transparent;color:var(--tx);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}
.btn svg{flex:none}

/* chips */
.chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;font-size:12.5px;font-weight:500;white-space:nowrap}
.chip.coral{background:rgba(242,145,127,.14);color:#f6a798}
.chip.amber{background:rgba(232,185,100,.13);color:#efc57a}
.chip.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.chip.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.chip.mute{background:rgba(255,255,255,.07);color:var(--tx2)}

/* wallet cards */
.stack{position:relative}
.wcard{position:relative;border-radius:var(--r);padding:14px 16px 16px;overflow:hidden;
  box-shadow:0 -10px 22px -10px rgba(0,0,0,.75),0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.09)}
.wcard::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(110% 70% at 100% 0%,rgba(255,255,255,.07),transparent 55%)}
.wcard>*{position:relative}
.wcard.peek{height:132px;margin-bottom:-72px}
.m-phone{background:linear-gradient(155deg,#212c3d 0%,#161d29 55%,#11161f 100%)}
.m-furn{background:linear-gradient(155deg,#272b21 0%,#1a1d16 55%,#141611 100%)}
.m-appl{background:linear-gradient(155deg,#2a2631 0%,#1c1922 55%,#16141a 100%)}
.m-late{background:linear-gradient(155deg,#3d1c1e 0%,#271314 55%,#1c0f10 100%);
  box-shadow:0 -10px 22px -10px rgba(0,0,0,.8),0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.38)}
.m-late .t2,.m-late .lbl{color:#cfb2ad}
.band{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.band .n{font-size:15.5px;font-weight:500;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band .p{font-size:13px;color:var(--tx2);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.band .l{min-width:0}
.band .r{text-align:right;flex:none}
.band .a{font-size:15.5px;font-weight:500}
.band .d{font-size:13px;color:var(--tx2);margin-top:3px}
.m-late .band .p,.m-late .band .d{color:#cfb2ad}
.coral{color:var(--coral)}
.t2{color:var(--tx2)}

.ticks{display:flex;gap:4px}
.ticks i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.13)}
.ticks i.paid{background:var(--sage)}
.ticks i.now{background:var(--brass)}
.ticks i.late{background:var(--coral)}

/* dock */
.dockwrap{position:sticky;bottom:14px;z-index:40;display:flex;gap:8px;padding:0 16px;margin-top:32px}
.dock{flex:1;height:66px;border-radius:22px;display:flex;padding:6px;
  background:rgba(26,27,31,.88);backdrop-filter:blur(18px) saturate(1.3);-webkit-backdrop-filter:blur(18px) saturate(1.3);
  box-shadow:0 14px 30px -10px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.08)}
.dock a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-radius:16px;color:var(--tx2);font-size:11px;font-weight:500;position:relative}
.dock a.on{color:var(--tx);background:rgba(220,187,130,.11)}
.dock a.on svg{color:var(--brass)}
.dock .badge{position:absolute;top:6px;left:calc(50% + 6px);min-width:17px;height:17px;border-radius:9px;padding:0 5px;background:var(--brass);color:#1b140a;font-size:10.5px;font-weight:600;display:grid;place-items:center}
.paybtn{width:78px;height:66px;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:600;
  background:linear-gradient(170deg,#e9cc95,#c39f63);color:#1b140a;box-shadow:0 14px 26px -12px rgba(220,187,130,.6),0 10px 24px -10px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.5)}
`;

const page = (title, css, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b0b0d"><title>${title}</title>
<style>${CSS}${css}</style></head><body>${body}</body></html>`;



// =====================================================================
// ДАННЫЕ: люди, договоры, платежи. Всё на экранах считается отсюда.
// =====================================================================
const TODAY = '2026-11-15'; // воскресенье по настоящему календарю
const CUT6 = '2026-05-15'; // «за последние 6 мес.» — платежи со сроком с этой даты
const dt = (s) => new Date(s + 'T00:00:00Z');
const daysBetween = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const addMonths = (s, k) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + k, d)).toISOString().slice(0, 10);
};
const addDays = (s, k) => new Date(dt(s).getTime() + k * 864e5).toISOString().slice(0, 10);
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const MN = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MI = ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WDL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const dShort = (s) => `${dt(s).getUTCDate()} ${MS[dt(s).getUTCMonth()]}`;
const dYear = (s) => `${dShort(s)} ${dt(s).getUTCFullYear()}`;
const wd = (s) => WD[dt(s).getUTCDay()]; // настоящий календарь: 15.11.2026 — вс, 16.11 — пн
const dRel = (s) => (s === TODAY ? 'сегодня' : daysBetween(s, TODAY) === 1 ? 'вчера' : daysBetween(TODAY, s) === 1 ? 'завтра' : dShort(s));
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
assert.equal(wd(TODAY), 'вс');
assert.equal(wd('2026-11-16'), 'пн');

// Сотрудники — всегда с ролью.
const STAFF = {
  tim: ['Тимур Евлоев', 'владелец'],
  ibr: ['Ибрагим Тумгоев', 'продавец'],
  lui: ['Луиза Гагиева', 'продавец'],
  ahm: ['Ахмед Барахоев', 'кассир'],
};
const who = (k) => `${STAFF[k][0].split(' ')[0]} (${STAFF[k][1]})`;

// Покупатели. closed — закрытые договоры (цена, сколько платежей, опоздания в днях, когда закрыт).
// promise — обещание принести деньги (дата). last — последний разговор.
const PEOPLE = {
  zarema: { n: 'Зарема Евлоева', g: 'f', ph: '+7 928 094-17-52', since: 2025, promise: '2026-11-10',
    last: ['2026-11-13', '', 'Ибрагим (продавец) звонил — не ответила'],
    closed: [{ item: 'Xiaomi Redmi Note 12', price: 24000, n: 6, lates: [5, 12], ended: '2025-09-06' }] },
  magomed: { n: 'Магомед Белхароев', g: 'm', ph: '+7 928 512-33-08', since: 2026, last: ['2026-11-15', '9:00', 'напоминание в WhatsApp · прочитал'], closed: [] },
  hadizhat: { n: 'Хадижат Мутальева', g: 'f', ph: '+7 938 220-64-11', since: 2026, promise: '2026-11-16', last: ['2026-11-12', '', 'Луиза (продавец) писала — обещала принести'], closed: [] },
  beslan: { n: 'Беслан Цечоев', g: 'm', ph: '+7 928 731-40-17', since: 2024, promise: '2026-11-20', promiseUntil: true,
    last: ['2026-11-15', '11:20', 'Ибрагим (продавец) звонил: «Задержали зарплату, принесу до 20-го»'],
    closed: [
      { item: 'Телевизор Samsung 50″', price: 45000, n: 6, lates: [], ended: '2024-09-12' },
      { item: 'Микроволновка LG', price: 14000, n: 4, lates: [], ended: '2025-05-10' },
    ] },
  fatima: { n: 'Фатима Плиева', g: 'f', ph: '+7 928 640-18-90', since: 2026, last: ['2026-11-08', '', 'внесла 2 200 из 4 400 за 5 нояб.'], closed: [] },
  ruslan: { n: 'Руслан Галаев', g: 'm', ph: '+7 928 301-77-45', since: 2026, closed: [] },
  hava: { n: 'Хава Аушева', g: 'f', ph: '+7 928 455-02-36', since: 2026, closed: [] },
  islam: { n: 'Ислам Котиев', g: 'm', ph: '+7 938 017-55-20', since: 2025, last: ['2026-11-15', '10:05', 'принёс платёж сам, принял Ахмед (кассир)'],
    closed: [{ item: 'Телевизор LG 43″', price: 32000, n: 8, lates: [], ended: '2025-11-20' }] },
  zalina: { n: 'Залина Хамхоева', g: 'f', ph: '+7 928 777-10-62', since: 2026, closed: [] },
  hasan: { n: 'Хасан Яндиев', g: 'm', ph: '+7 928 019-48-73', since: 2026, closed: [] },
  madina: { n: 'Мадина Ахильгова', g: 'f', ph: '+7 938 556-21-04', since: 2026, closed: [] },
  leila: { n: 'Лейла Мальсагова', g: 'f', ph: '+7 928 260-93-15', since: 2026, closed: [] },
  musa: { n: 'Муса Оздоев', g: 'm', ph: '+7 928 148-60-27', since: 2026, closed: [] },
  amina: { n: 'Амина Дзаурова', g: 'f', ph: '+7 928 903-44-81', since: 2026, closed: [] },
  yusup: { n: 'Юсуп Картоев', g: 'm', ph: '+7 938 702-35-16', since: 2026, closed: [] },
  petimat: { n: 'Петимат Гадаборшева', g: 'f', ph: '+7 928 365-81-59', since: 2026, closed: [] },
  aslan: { n: 'Аслан Мальсагов', g: 'm', ph: '+7 928 410-26-93', since: 2024,
    closed: [
      { item: 'Samsung Galaxy A54', price: 42000, n: 10, lates: [], ended: '2024-12-18' },
      { item: 'Холодильник Bosch', price: 74990, n: 6, lates: [], ended: '2025-10-02' },
    ] },
  tamara: { n: 'Тамара Кодзоева', g: 'f', ph: '+7 938 512-07-44', since: 2025,
    closed: [{ item: 'Пылесос Philips', price: 18000, n: 6, lates: [], ended: '2025-08-14' }] },
  bashir: { n: 'Башир Албаков', g: 'm', ph: '+7 928 676-30-19', since: 2025,
    closed: [{ item: 'Телевизор Xiaomi 50″', price: 36000, n: 8, lates: [2], ended: '2025-10-25' }] },
};
const ini = (k) => PEOPLE[k].n.split(' ').map((w) => w[0]).join('');
const first = (k) => PEOPLE[k].n.split(' ')[0];
const G = (pk, m, f) => (PEOPLE[pk].g === 'f' ? f : m);
// Все закрытые договоры закончились раньше чем 6 мес. назад — их опоздания в «бывают опоздания (6 мес.)» не входят.
for (const [k, p] of Object.entries(PEOPLE)) for (const x of p.closed) assert(x.ended < CUT6, `${k}: закрытый договор ${x.item}`);
// Короткое имя товара для составов: «iPhone», «телевизор», «стиральная машина».
const lcFirst = (t) => (/^[А-ЯЁ][а-яё]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const short = (s) => {
  const w = s.replace(/,.*$/, '').split(' ');
  const t = /^Стиральная/.test(w[0]) ? w.slice(0, 2).join(' ') : w[0].replace(/-.*/, '');
  return /^[А-ЯЁ]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
};

// Действующие договоры. pays: [дата, сумма, как, кто, время]. Взнос — отдельным платежом в день договора.
const RAW = [
  ['Т-000012', 'zarema', 'iPhone 15, 128 ГБ', 'm-phone', 84000, 12000, 8, '2026-08-06', [['2026-09-06', 9000, 'наличные', 'ahm'], ['2026-10-20', 3000, 'перевод', 'ibr']]],
  ['Т-000009', 'magomed', 'Холодильник Side-by-Side', 'm-appl', 129900, 20000, 10, '2026-07-26', [['2026-08-26', 11000, 'наличные', 'ahm'], ['2026-09-28', 11000, 'наличные', 'ahm']]],
  ['Т-000015', 'magomed', 'Стиральная машина Haier', 'm-appl', 36000, 6000, 6, '2026-09-26', []],
  ['Т-000006', 'hadizhat', 'AirPods Pro 2', 'm-phone', 24990, 0, 6, '2026-06-01', [['2026-07-01', 4200, 'перевод', 'lui'], ['2026-08-01', 4200, 'перевод', 'lui'], ['2026-09-01', 4200, 'перевод', 'lui'], ['2026-10-01', 4200, 'перевод', 'lui']]],
  ['Т-000017', 'beslan', 'Диван угловой «Верона»', 'm-furn', 48000, 12000, 6, '2026-09-05', [['2026-10-09', 6000, 'перевод', 'ibr']]],
  ['Т-000013', 'fatima', 'Пылесос Samsung Jet 75', 'm-appl', 32900, 6500, 6, '2026-08-05', [['2026-09-05', 4400, 'наличные', 'ahm'], ['2026-10-06', 4400, 'наличные', 'ahm'], ['2026-11-08', 2200, 'наличные', 'ahm']]],
  ['Т-000005', 'ruslan', 'Стиральная машина LG', 'm-appl', 21000, 3000, 6, '2026-06-15', [['2026-07-15', 3000, 'наличные', 'ahm'], ['2026-08-15', 3000, 'наличные', 'ahm'], ['2026-09-15', 3000, 'наличные', 'ahm'], ['2026-10-15', 3000, 'наличные', 'ahm']]],
  ['Т-000021', 'ruslan', 'Микроволновка Bosch', 'm-appl', 14990, 2990, 4, '2026-11-11', []],
  ['Т-000014', 'hava', 'Диван-кровать «Милан»', 'm-furn', 46600, 5000, 8, '2026-09-15', [['2026-10-15', 5200, 'перевод', 'lui']]],
  ['Т-000004', 'hava', 'Микроволновка Samsung', 'm-appl', 12900, 0, 6, '2026-05-15', [['2026-06-15', 2200, 'перевод', 'lui'], ['2026-07-15', 2200, 'перевод', 'lui'], ['2026-08-15', 2200, 'перевод', 'lui'], ['2026-09-15', 2200, 'перевод', 'lui'], ['2026-10-15', 2200, 'перевод', 'lui']]],
  ['Т-000010', 'islam', 'Холодильник Samsung RS62', 'm-appl', 144000, 24000, 10, '2026-08-15', [['2026-09-15', 12000, 'наличные', 'ahm'], ['2026-10-15', 12000, 'наличные', 'ahm'], ['2026-11-15', 12000, 'наличные', 'ahm', '10:05']]],
  ['Т-000003', 'zalina', 'Телевизор Samsung 55″', 'm-appl', 55000, 10000, 10, '2026-03-15',
    ['04', '05', '06', '07', '08', '09', '10'].map((m) => [`2026-${m}-15`, 4500, 'перевод', 'lui']).concat([['2026-11-15', 4500, 'перевод', 'lui', '9:40']])],
  ['Т-000019', 'hasan', 'Samsung Galaxy S24, 256 ГБ', 'm-phone', 89990, 10000, 10, '2026-10-16', []],
  ['Т-000008', 'madina', 'Samsung Galaxy S24, 128 ГБ', 'm-phone', 79990, 8000, 12, '2026-07-18', [['2026-08-18', 6000, 'перевод', 'ibr'], ['2026-09-23', 6000, 'перевод', 'ibr'], ['2026-10-18', 6000, 'перевод', 'ibr']]],
  ['Т-000002', 'leila', 'Пылесос Dyson V12', 'm-appl', 59990, 9990, 10, '2026-04-20', ['05', '06', '07', '08', '09', '10'].map((m) => [`2026-${m}-20`, 5000, 'перевод', 'lui'])],
  ['Т-000007', 'musa', 'Телевизор LG 43″', 'm-appl', 32000, 5000, 9, '2026-05-21', [['2026-06-21', 3000, 'наличные', 'ahm'], ['2026-07-21', 3000, 'наличные', 'ahm'], ['2026-08-24', 3000, 'наличные', 'ahm'], ['2026-09-21', 3000, 'наличные', 'ahm'], ['2026-10-21', 3000, 'наличные', 'ahm']]],
  ['Т-000011', 'amina', 'Шкаф-купе «Лофт», 2,4 м', 'm-furn', 42000, 6000, 6, '2026-08-22', [['2026-09-22', 6000, 'перевод', 'lui'], ['2026-10-22', 6000, 'перевод', 'lui']]],
  ['Т-000016', 'yusup', 'Ноутбук Lenovo IdeaPad', 'm-phone', 64990, 10000, 10, '2026-09-28', [['2026-10-28', 5500, 'перевод', 'ibr']]],
  ['Т-000018', 'petimat', 'Кондиционер Haier', 'm-appl', 38000, 8000, 6, '2026-10-03', [['2026-11-03', 5000, 'наличные', 'ahm']]],
];

// Помесячная сумма: делим остаток после взноса, округляем вверх до 100 ₽; последний платёж добирает разницу.
const split = (fin, n) => {
  const m = Math.ceil(fin / n / 100) * 100;
  return { m, last: fin - m * (n - 1) };
};

// Разнести платежи по графику (по порядку срока). upto — учитывать только деньги, принятые раньше этой даты.
const allocate = (inst, pays, upto) => {
  const rows = inst.map((i) => ({ ...i, paid: 0, paidOn: null, parts: [] }));
  for (const p of pays.filter((x) => !x.down && (!upto || x.d < upto))) {
    let left = p.amt;
    for (const i of rows) {
      if (left <= 0) break;
      const need = i.amt - i.paid;
      if (need <= 0) continue;
      const x = Math.min(need, left);
      i.paid += x; left -= x; i.parts.push({ ...p, x });
      if (i.paid === i.amt) i.paidOn = p.d;
    }
    assert.equal(left, 0, 'переплата по графику');
  }
  return rows;
};

const calc = ([id, pk, item, skin, price, down, n, start, rawPays]) => {
  const fin = price - down;
  const { m, last } = split(fin, n);
  assert(last > 0 && last <= m, `${id}: последний платёж ${last}`);
  const plan = Array.from({ length: n }, (_, i) => ({ k: i + 1, due: addMonths(start, i + 1), amt: i === n - 1 ? last : m }));
  const pays = [];
  if (down) pays.push({ d: start, amt: down, how: 'наличные', by: 'ahm', down: true });
  for (const [d, amt, how, by, t] of rawPays) pays.push({ d, amt, how, by, t });
  const inst = allocate(plan, pays);
  const paidTotal = sum(pays, (p) => p.amt);
  const remaining = price - paidTotal; // «осталось заплатить» = цена − всё принятое
  assert.equal(remaining, sum(inst, (i) => i.amt - i.paid), `${id}: остаток ≠ график`);
  const lateInst = inst.filter((i) => i.due < TODAY && i.paid < i.amt);
  const overdue = sum(lateInst, (i) => i.amt - i.paid);
  const overdueDays = lateInst.length ? daysBetween(lateInst[0].due, TODAY) : 0;
  const todayInst = inst.find((i) => i.due === TODAY) || null;
  // Исправление ошибки макета: сегодняшний неоплаченный платёж — это и есть «следующий» (>=, а не >).
  const next = inst.find((i) => i.due >= TODAY && i.paid < i.amt) || null;
  const lates = inst.filter((i) => i.paidOn && i.paidOn > i.due).map((i) => ({ due: i.due, on: i.paidOn, days: daysBetween(i.due, i.paidOn) }));
  const paidCount = inst.filter((i) => i.paid === i.amt).length;
  const unpaid = inst.filter((i) => i.paid < i.amt);
  return { id, pk, item, skin, price, down, n, start, fin, m, last, inst, pays, paidTotal, remaining, overdue, overdueDays, lateInst, todayInst, next, lates, paidCount, unpaid, end: plan[n - 1].due };
};
const C = RAW.map(calc);
const byId = Object.fromEntries(C.map((c) => [c.id, c]));

// ---------- человек ----------
const GROUPS = {
  late: { t: 'Сейчас просрочено', rule: 'Срок платежа прошёл, а денег нет.', tone: 'coral', icon: 'alert' },
  slow: { t: 'Бывают опоздания', t2: '(за последние 6 мес.)', rule: 'Сейчас просрочки нет, но хоть один платёж пришёл позже срока.', tone: 'amber', icon: 'clock' },
  ok: { t: 'Всегда вовремя', rule: '3 платежа и больше, за полгода ни одного опоздания.', tone: 'sage', icon: 'check' },
  new: { t: 'Новые', t2: '(меньше 3 платежей)', rule: 'Истории пока мало, судить рано.', tone: 'mute', icon: 'userPlus' },
  closed: { t: 'Закрыли все договоры', rule: 'Сейчас ничего не должны — можно предложить новое.', tone: 'brass', icon: 'check' },
};

const mkPerson = (pk) => {
  const p = PEOPLE[pk];
  const cs = C.filter((c) => c.pk === pk);
  const total = sum(cs, (c) => c.remaining);
  const priceSum = sum(cs, (c) => c.price);
  const overdue = sum(cs, (c) => c.overdue);
  const days = Math.max(0, ...cs.map((c) => c.overdueDays));
  // Последние деньги (вместе со взносом).
  // «Оплатил» — последний платёж по графику; если платежей ещё не было — взнос.
  const allP = cs.flatMap((c) => c.pays.map((x) => ({ ...x, id: c.id })));
  const pays = allP.some((x) => !x.down) ? allP.filter((x) => !x.down) : allP;
  const lastD = pays.length ? pays.map((x) => x.d).sort().at(-1) : null;
  const lastOn = pays.filter((x) => x.d === lastD);
  const last = lastD ? { d: lastD, amt: sum(lastOn, (x) => x.amt), down: lastOn.every((x) => x.down), t: lastOn.find((x) => x.t)?.t } : null;
  // «Вовремя N из M»: M — платежи со сроком раньше сегодня (и сегодняшние, если уже оплачены), включая закрытые договоры;
  // N — из них оплаченные полностью не позже срока. Неоплаченный просроченный входит в M и не входит в N.
  const counted = cs.flatMap((c) => c.inst.filter((i) => i.due < TODAY || (i.due === TODAY && i.paid === i.amt)));
  const M = counted.length + sum(p.closed, (x) => x.n);
  const N = counted.filter((i) => i.paid === i.amt && i.paidOn <= i.due).length + sum(p.closed, (x) => x.n - x.lates.length);
  const lates = cs.flatMap((c) => c.lates);
  const lates6 = lates.filter((l) => l.due >= CUT6);
  const closedLates = p.closed.flatMap((x) => x.lates);
  let grp;
  if (overdue) grp = 'late';
  else if (!cs.length) grp = 'closed';
  else if (M < 3) grp = 'new';
  else if (lates6.length) grp = 'slow';
  else grp = 'ok';
  const monthly = sum(cs, (c) => c.m);
  const todayDue = sum(cs.filter((c) => c.todayInst), (c) => c.todayInst.amt);
  const todayPaid = sum(cs.filter((c) => c.todayInst), (c) => sum(c.todayInst.parts.filter((x) => x.d === TODAY), (x) => x.x));
  const nexts = cs.map((c) => c.next).filter(Boolean).sort((a, b) => (a.due < b.due ? -1 : 1));
  const next = nexts.find((i) => i.due > TODAY) || null;
  const promise = p.promise ? { d: p.promise, until: !!p.promiseUntil, broken: p.promise < TODAY && overdue > 0 } : null;
  return { pk, ...p, cs, total, priceSum, overdue, days, last, M, N, lates, lates6, closedLates, grp, monthly, todayDue, todayPaid, next, promise };
};
const PP = Object.fromEntries(Object.keys(PEOPLE).map((k) => [k, mkPerson(k)]));
const listed = Object.values(PP).filter((p) => p.cs.length || p.closed.length);

// ---------- правило «давать ли ещё» (вердикт) и подсказка «сколько» ----------
const lateText = (p, ls) => {
  if (!ls.length) return '';
  const o = G(p.pk, 'опоздал', 'опоздала');
  if (ls.length === 1) return `${o} 1 раз на ${ls[0].days} дн. (${MS[dt(ls[0].due).getUTCMonth()]})`;
  return `${o} ${ls.length} ${plural(ls.length, 'раз', 'раза', 'раз')}, до ${Math.max(...ls.map((l) => l.days))} дн.`;
};
const closedText = (p) => {
  const k = p.closed.length;
  const z = G(p.pk, 'закрыл', 'закрыла');
  return k ? `${z} ${k} ${plural(k, 'договор', 'договора', 'договоров')}` : '';
};
const ontime = (p) => `${p.N} из ${p.M} ${plural(p.M, 'платежа', 'платежей', 'платежей')} вовремя`;

// Подсказка «сколько можно дать» (не правило, решает хозяин):
// без взноса — до цены самой крупной покупки, которую человек закрыл без опозданий, если сейчас платит вовремя;
// со взносом — вдвое больше. Нет такой покупки или бывают опоздания — только со взносом, до цены самой крупной его покупки.
// Новым (меньше 3 платежей) — только со взносом, сумму решает хозяин. При просрочке — сначала просрочка.
const limits = (p) => {
  const best = [...p.closed].filter((x) => !x.lates.length).sort((a, b) => b.price - a.price)[0] || null;
  const base = [...p.closed, ...p.cs].sort((a, b) => b.price - a.price)[0];
  if (p.grp === 'new') return { kind: 'new' };
  const reliable = p.grp === 'ok' || p.grp === 'closed';
  if (reliable && best) return { kind: 'full', no: best.price, with: best.price * 2, basis: best };
  return { kind: 'with', no: null, with: base.price, basis: base, why: best ? 'бывают опоздания' : `${G(p.pk, 'ещё не закрыл', 'ещё не закрыла')} ни одного договора без опозданий` };
};
const verdict = (p) => {
  const L = limits(p);
  if (p.grp === 'late') {
    const hist = p.closed.length ? ` Раньше ${closedText(p)}${p.closedLates.length ? `, ${G(p.pk, 'опаздывал', 'опаздывала')} до ${Math.max(...p.closedLates)} дн.` : ' без опозданий'}.` : '';
    return { tone: 'stop', icon: 'alert', title: `Сначала закрыть просрочку ${rub(p.overdue)}`, short: `сначала закрыть просрочку ${num(p.overdue)}`,
      why: `Просрочено ${p.days} дн., последний платёж ${dShort(p.last.d)} — ${rub(p.last.amt)}.${hist} Всего ${ontime(p)}.`, L };
  }
  if (p.grp === 'new') return { tone: 'warn', icon: 'userPlus', title: 'Истории мало — только со взносом', short: 'истории мало, только со взносом',
    why: p.M ? `${p.M} ${plural(p.M, 'платёж', 'платежа', 'платежей')} по графику, ${p.lates.length ? lateText(p, p.lates) : 'все вовремя'}.` : 'Сроков платежей ещё не было.', L };
  if (p.grp === 'slow') return { tone: 'warn', icon: 'clock', title: 'Можно, со взносом', short: 'можно, со взносом',
    why: `${ontime(p)[0].toUpperCase()}${ontime(p).slice(1)}: ${lateText(p, p.lates6)}. Сейчас просрочки нет.`, L };
  if (L.kind === 'full') return { tone: 'ok', icon: 'check', title: 'Можно давать ещё', short: 'можно давать ещё',
    why: `${closedText(p)[0].toUpperCase()}${closedText(p).slice(1)}, ${ontime(p)}.`, L };
  return { tone: 'ok', icon: 'check', title: 'Можно давать ещё, со взносом', short: 'можно, со взносом',
    why: `${ontime(p)[0].toUpperCase()}${ontime(p).slice(1)}. ${p.closed.length ? `${closedText(p)[0].toUpperCase()}${closedText(p).slice(1)}, были опоздания.` : `Договоров ${G(p.pk, 'ещё не закрывал', 'ещё не закрывала')}.`}`, L };
};
const V = Object.fromEntries(listed.map((p) => [p.pk, verdict(p)]));

// Факт в строке списка: без оценок, только что было.
const factLine = (p) => {
  if (p.grp === 'late') return `вовремя ${p.N} из ${p.M}`;
  if (p.grp === 'slow') return lateText(p, p.lates6);
  if (p.grp === 'ok') return `вовремя ${p.N} из ${p.M}`;
  if (p.grp === 'new') return p.M ? `${p.M} ${plural(p.M, 'платёж', 'платежа', 'платежей')} · ${p.lates.length ? lateText(p, p.lates) : 'вовремя'}` : 'платежей ещё не было';
  return `${closedText(p)} · вовремя ${p.N} из ${p.M}`;
};

// ---------- магазин ----------
const active = listed.filter((p) => p.cs.length);
const totalOut = sum(C, (c) => c.remaining);
assert.equal(totalOut, sum(active, (p) => p.total), 'должны магазину: договоры ≠ люди');
const latePeople = listed.filter((p) => p.grp === 'late').sort((a, b) => b.days - a.days || b.overdue - a.overdue);
const totalOverdue = sum(latePeople, (p) => p.overdue);
assert.equal(totalOverdue, sum(C, (c) => c.overdue));

// Группы списка «Покупатели». Сортировка: просрочка — по дням; остальные — сегодня, потом по дате следующего платежа.
const ord = (p) => (p.todayDue > p.todayPaid ? '0' : p.todayDue ? '1' : '2') + (p.next ? p.next.due : '9');
const groups = Object.keys(GROUPS).map((k) => ({ k, ...GROUPS[k], people: k === 'late' ? latePeople : listed.filter((p) => p.grp === k).sort((a, b) => (ord(a) < ord(b) ? -1 : 1)) }));
assert.equal(sum(groups, (g) => g.people.length), listed.length, 'каждый человек ровно в одной группе');

// Сегодня.
const dueTodayP = active.filter((p) => p.todayDue);
const planToday = sum(dueTodayP, (p) => p.todayDue);
const paidTodaySched = sum(dueTodayP, (p) => p.todayPaid);
const allPays = C.flatMap((c) => c.pays.map((x) => ({ ...x, id: c.id, pk: c.pk })));
const receivedToday = sum(allPays.filter((x) => x.d === TODAY), (x) => x.amt); // все деньги за день
const waitP = dueTodayP.filter((p) => p.todayPaid < p.todayDue);
const paidP = dueTodayP.filter((p) => p.todayPaid === p.todayDue);
const waitToday = sum(waitP, (p) => p.todayDue - p.todayPaid);
assert.equal(planToday, paidTodaySched + waitToday);
assert.equal(receivedToday, 16500); assert.equal(planToday, 26600); assert.equal(waitToday, 10100);
// Ruslan и Хава платят сегодня (ошибка макета «след. 11 дек.» / «след. 15 дек.» исправлена).
assert(PP.ruslan.todayDue === 3000 && PP.ruslan.todayPaid === 0);
assert(PP.hava.todayDue === 7100 && PP.hava.todayPaid === 0);

// Ближайшие 7 дней (16–22 ноября).
const week = Array.from({ length: 7 }, (_, i) => {
  const d = addDays(TODAY, i + 1);
  const rows = [];
  for (const c of C) for (const x of c.inst) if (x.due === d && x.paid < x.amt) rows.push({ pk: c.pk, c, i: x, amt: x.amt - x.paid });
  return { d, rows };
});
const weekRows = week.flatMap((w) => w.rows.map((r) => ({ ...r, d: w.d })));
const weekSum = sum(weekRows, (r) => r.amt);
const weekPeople = new Set(weekRows.map((r) => r.pk)).size;
assert.equal(weekSum, 28000); assert.equal(weekPeople, 5);

// Просрочка по срокам (дни — максимум у человека).
const buckets = [
  { k: 'до 2 недель', f: (d) => d <= 14 },
  { k: '15–30 дн.', f: (d) => d > 14 && d <= 30 },
  { k: 'больше месяца', f: (d) => d > 30 },
].map((b) => ({ ...b, ps: latePeople.filter((p) => b.f(p.days)), amt: sum(latePeople.filter((p) => b.f(p.days)), (p) => p.overdue) }));
assert.equal(sum(buckets, (b) => b.amt), totalOverdue, 'раскладка просрочки ≠ просрочено всего');

// Просрочка месяц назад (на утро 15 октября) — из тех же договоров.
const MONTH_AGO = '2026-10-15';
const overdueAt = (date) => {
  const rows = C.filter((c) => c.start < date).map((c) => {
    const inst = allocate(c.inst.map(({ k, due, amt }) => ({ k, due, amt })), c.pays, date);
    return { pk: c.pk, amt: sum(inst.filter((i) => i.due < date), (i) => i.amt - i.paid) };
  }).filter((r) => r.amt);
  return { amt: sum(rows, (r) => r.amt), people: new Set(rows.map((r) => r.pk)).size };
};
const agoOverdue = overdueAt(MONTH_AGO);
assert.equal(overdueAt(TODAY).amt, totalOverdue, 'просрочка «на сегодня» двумя способами');

// Ноябрь.
const inNov = (d) => d >= '2026-11-01' && d <= '2026-11-30';
const novInst = C.flatMap((c) => c.inst.map((i) => ({ ...i, pk: c.pk, id: c.id, item: c.item })));
const novPast = novInst.filter((i) => i.due >= '2026-11-01' && i.due < TODAY); // 1–14 ноября
const collectedPlan = sum(novPast, (i) => i.amt);
const collectedPaid = sum(novPast, (i) => i.paid);
const collectedPct = Math.round((collectedPaid / collectedPlan) * 100);
const novPays = allPays.filter((p) => inNov(p.d));
const novIn = sum(novPays, (p) => p.amt);
const novInSched = sum(novPays.filter((p) => !p.down), (p) => p.amt);
const novInDown = sum(novPays.filter((p) => p.down), (p) => p.amt);
const novWaitRows = novInst.filter((i) => i.due >= TODAY && inNov(i.due) && i.paid < i.amt);
const novWait = sum(novWaitRows, (i) => i.amt - i.paid);
const novWaitLate = sum(novWaitRows.filter((i) => PP[i.pk].grp === 'late'), (i) => i.amt - i.paid);
const novPlan = sum(novInst.filter((i) => inNov(i.due)), (i) => i.amt);
const novPaid = sum(novInst.filter((i) => inNov(i.due)), (i) => i.paid);
const novOverdue = sum(novInst.filter((i) => inNov(i.due) && i.due < TODAY), (i) => i.amt - i.paid);
assert.equal(novPlan, novPaid + novWait + novOverdue, 'ноябрь: оплачено + ждём + просрочено ≠ по графику');
assert.equal(collectedPlan, 28600); assert.equal(collectedPaid, 7200); assert.equal(novIn, 26690); assert.equal(novWait, 59600);
const novIssued = C.filter((c) => inNov(c.start));
const novClosed = C.filter((c) => c.remaining === 0).length;
const overdueNov = novOverdue;
const overdueOld = totalOverdue - overdueNov;

// Заявки. Договор начнётся сегодня, первый платёж через месяц.
const APPS = [
  { pk: 'musa', gen: 'Мусы', t: 'вчера, 18:30', by: 'lui', item: 'Стиральная машина Samsung, 7 кг', price: 31900, down: 6900, n: 10 },
  { pk: 'zarema', t: 'сегодня, 11:05', by: 'ibr', item: 'Пылесос Dyson V15', price: 54990, down: 5000, n: 6 },
  { pk: 'aslan', t: 'сегодня, 10:42', by: 'lui', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12 },
].map((a) => {
  const fin = a.price - a.down;
  const { m, last } = split(fin, a.n);
  assert.equal(m * (a.n - 1) + last, fin, `заявка ${a.pk}: график ≠ в рассрочку`);
  const p = PP[a.pk];
  const cur = p.cs.map((c) => ({ item: c.item, m: c.m, left: c.unpaid.length, end: c.end, rem: c.remaining }));
  const after = { total: p.total + a.price - a.down, monthly: p.monthly + m };
  assert.equal(after.total, sum(cur, (x) => x.rem) + fin);
  assert.equal(after.monthly, sum(cur, (x) => x.m) + m);
  const L = V[a.pk].L;
  const fits = p.grp === 'late' ? false : L.kind === 'new' ? null : a.down ? a.price <= L.with : L.no != null && a.price <= L.no;
  return { ...a, fin, m, last, p, cur, after, fits, end: addMonths(TODAY, a.n) };
});

// =====================================================================
// ВЁРСТКА
// =====================================================================
const nav = (active, badge = APPS.length) => {
  const items = [
    ['today', 'Сегодня', '1-today.html'],
    ['inbox', 'Заявки', '2-application.html'],
    ['users', 'Покупатели', '3-people.html'],
    ['grid', 'Ещё', '6-month.html'],
  ];
  return `<nav class="dockwrap" aria-label="Разделы"><div class="dock">${items
    .map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(k, 22)}${k === 'inbox' && badge ? `<span class="badge">${badge}</span>` : ''}<span>${l}</span></a>`)
    .join('')}</div><button class="paybtn" aria-label="Принять платёж">${ic('ruble', 22, 1.9)}<span>Принять</span></button></nav>`;
};

const X = `
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(255,255,255,.08);color:var(--tx)}
.av.coral{background:rgba(242,145,127,.13);color:#f6b0a3}
.av.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.av.amber{background:rgba(232,185,100,.13);color:#efc57a}
.av.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.av.mute{background:rgba(255,255,255,.08);color:var(--tx2)}
.cap{font-size:11.5px;color:var(--tx3);letter-spacing:.01em;white-space:nowrap}
.sage{color:var(--sage)} .amber{color:var(--amber)} .brass{color:var(--brass)}
.list{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:2px 0}
.list.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.prow{display:flex;gap:12px;padding:13px 16px;align-items:flex-start}
.prow+.prow{border-top:1px solid var(--line)}
.list.lt .prow+.prow{border-top-color:rgba(242,145,127,.10)}
.prow .body{flex:1;min-width:0}
.prow .ptop{display:flex;gap:10px;align-items:flex-start}
.prow .l{flex:1;min-width:0}
.prow .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.prow .n small{font-size:12.5px;color:var(--tx2);font-weight:400}
.prow .p{font-size:12.5px;color:var(--tx2);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.prow .lft{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:12.5px;color:var(--tx2);white-space:nowrap}
.prow .lft b{color:var(--tx);font-weight:500}
.mbar{flex:1;max-width:56px;height:3px;border-radius:2px;background:rgba(255,255,255,.1);position:relative;overflow:hidden}
.mbar i{position:absolute;left:0;top:0;bottom:0;background:var(--sage);border-radius:2px}
.list.lt .mbar i{background:#c79a8f}
.prow .f{margin-top:5px;font-size:12.5px;color:var(--tx2);line-height:1.4}
.list.lt .prow .p,.list.lt .prow .f,.list.lt .prow .lft{color:#c4aaa5}
.prow .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.prow .chips .chip{height:22px;font-size:11.5px;padding:0 8px}
.prow .r{text-align:right;flex:none;padding-top:1px}
.prow .r .a{font-size:16px;font-weight:500;margin-top:2px}
.prow .r .s{font-size:12px;color:var(--tx2);margin-top:2px;white-space:nowrap}
.list.lt .prow .r .s{color:#e5a395}
.gh{padding:28px 4px 10px}
.gh .t{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.gh h2{font-size:18px;font-weight:500;letter-spacing:-.015em;line-height:1.3}
.gh h2 small{display:block;font-size:13px;font-weight:400;color:var(--tx2);margin:1px 0 0 29px}
.gh .meta{font-size:13px;color:var(--tx2);white-space:nowrap}
.gh .meta b{color:var(--tx);font-weight:500}
.gh .rule{font-size:12.5px;color:var(--tx3);margin-top:4px;line-height:1.4}
.sh{padding:28px 4px 10px}
.bar{display:flex;align-items:center;justify-content:space-between;padding:16px 0 6px}
.bar .bk{display:flex;align-items:center;gap:8px;color:var(--tx2);font-size:14px}
.bar .bk .iconbtn{width:38px;height:38px}
.who{display:flex;gap:12px;align-items:center;padding:10px 4px 14px}
.who .av{width:50px;height:50px;font-size:16px}
.who h1{font-size:24px;font-weight:500;letter-spacing:-.02em;line-height:1.15}
.who .sub{font-size:13px;color:var(--tx2);margin-top:3px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.verdict{position:relative;border-radius:20px;padding:16px 18px 16px;overflow:hidden}
.verdict.ok{background:radial-gradient(120% 90% at 0% 0%,rgba(147,201,165,.16),transparent 55%),linear-gradient(165deg,#18211b,#111512);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(147,201,165,.28)}
.verdict.warn{background:radial-gradient(120% 90% at 0% 0%,rgba(232,185,100,.16),transparent 55%),linear-gradient(165deg,#221d14,#15130e);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(232,185,100,.28)}
.verdict.stop{background:radial-gradient(120% 90% at 0% 0%,rgba(242,145,127,.18),transparent 55%),linear-gradient(165deg,#2e1718,#190e0f);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(242,145,127,.32)}
.verdict .k{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;letter-spacing:.02em}
.verdict.ok .k{color:var(--sage)} .verdict.warn .k{color:var(--amber)} .verdict.stop .k{color:var(--coral)}
.verdict h2{font-size:23px;font-weight:500;letter-spacing:-.02em;margin-top:8px;line-height:1.2}
.verdict .why{font-size:14px;color:#d8d2c7;margin-top:8px;line-height:1.45}
.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:14px}
.fact{background:rgba(0,0,0,.25);border-radius:12px;padding:9px 10px}
.fact .v{font-size:15px;font-weight:500;margin-top:3px;white-space:nowrap}
.fact .s{font-size:11.5px;color:var(--tx2);margin-top:2px;line-height:1.3}
.hint{margin-top:10px;border-radius:16px;background:var(--s1);padding:14px 16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.hint .hd{font-size:13px;color:var(--tx2);display:flex;justify-content:space-between;gap:8px}
.hint .hd b{color:var(--tx);font-weight:500}
.hint .cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:10px}
.hint .v{font-size:17px;font-weight:500;margin-top:3px}
.hint .v.no{color:var(--tx2);font-size:15px;font-weight:400}
.hint .s{font-size:12px;color:var(--tx2);margin-top:3px;line-height:1.35}
.hint .now{font-size:13.5px;color:#f0b3a7;margin-top:8px;line-height:1.4}
.hint .rule{font-size:11.5px;color:var(--tx3);margin-top:12px;padding-top:10px;border-top:1px solid var(--line);line-height:1.45}
.get{margin-top:10px;border-radius:18px;padding:16px;background:linear-gradient(165deg,#1f1e21,#141416);box-shadow:0 18px 36px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.08)}
.get .amt{font-size:38px;font-weight:300;letter-spacing:-.025em;line-height:1;margin:8px 0 10px}
.get .amt .cur{font-size:22px;margin-left:4px;color:var(--brass)}
.get .comp{font-size:13.5px;color:var(--tx2);line-height:1.5}
.get .comp b{color:var(--tx);font-weight:500}
.get .acts{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-top:14px}
.calmbox{margin-top:10px;border-radius:18px;padding:16px;background:rgba(147,201,165,.06);box-shadow:inset 0 0 0 1px rgba(147,201,165,.14)}
.calmbox .t{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:500;color:#cfe8d7}
.calmbox .t svg{color:var(--sage)}
.calmbox .comp{font-size:13.5px;color:var(--tx2);margin-top:8px;line-height:1.55}
.calmbox .comp b{color:var(--tx);font-weight:500}
.ct{border-radius:var(--r);padding:14px 16px 16px}
.ct .hdr{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.ct .nm{font-size:15.5px;font-weight:500}
.ct .id{font-size:12.5px;color:var(--tx2);margin-top:3px}
.ct .kv{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 12px}
.ct .kv .v{font-size:17px;font-weight:500;margin-top:3px}
.ct .kv .s{font-size:12px;color:var(--tx2);margin-top:2px}
.ct .tk{font-size:12px;color:var(--tx2);margin-top:7px}
.hist .prow .r .a{font-size:14px}
.note{font-size:12.5px;color:var(--tx3);line-height:1.45;padding:10px 4px 0}
`;

const avCls = { late: 'coral', slow: 'amber', ok: 'sage', new: 'mute', closed: 'brass' };
const oplatil = (p) => G(p.pk, 'оплатил', 'оплатила');
const lastText = (p) => {
  if (!p.last) return '';
  if (p.last.down) return `${G(p.pk, 'внёс', 'внесла')} взнос ${dRel(p.last.d)}`;
  return `${oplatil(p)} ${dRel(p.last.d)}`;
};
const promiseChip = (p) => {
  if (!p.promise) return '';
  const ob = G(p.pk, 'обещал', 'обещала');
  if (p.promise.broken) return `<span class="chip coral">${ob} ${dShort(p.promise.d)} — не ${G(p.pk, 'принёс', 'принесла')}</span>`;
  return `<span class="chip brass">${ic('clock', 12, 2)}${ob} ${p.promise.until ? 'до ' : ''}${dShort(p.promise.d)}</span>`;
};
const stageLine = (p) => {
  if (p.cs.length === 1) { const c = p.cs[0]; return `оплачено ${c.paidCount} из ${c.n} · ${c.item}`; }
  if (p.cs.length > 1) return `${p.cs.length} договора · ${p.cs.map((c) => short(c.item)).join(', ')}`;
  const x = p.closed.at(-1);
  return `${x.item}, ${MI[dt(x.ended).getUTCMonth()]} ${dt(x.ended).getUTCFullYear()}`;
};
const leftLine = (p) => {
  if (!p.cs.length) return '';
  const pct = Math.round(((p.priceSum - p.total) / p.priceSum) * 100);
  return `<div class="lft"><span>осталось <b class="num">${num(p.total)}</b> из <span class="num">${num(p.priceSum)}</span></span><span class="mbar" aria-hidden="true"><i style="width:${pct}%"></i></span></div>`;
};
// Справа — главная цифра по состоянию (FINANCE §2), подпись над суммой, срок под ней.
const rightBlock = (p) => {
  if (p.grp === 'late') return `<div class="r"><span class="cap">просрочено</span><div class="a num coral">${rub(p.overdue)}</div><div class="s">${p.days} дн.</div></div>`;
  if (p.todayDue > p.todayPaid) return `<div class="r"><span class="cap">ждём сегодня</span><div class="a num">${rub(p.todayDue - p.todayPaid)}</div><div class="s">${p.cs.filter((c) => c.todayInst).length > 1 ? '2 платежа' : `платёж ${p.cs.find((c) => c.todayInst).todayInst.k} из ${p.cs.find((c) => c.todayInst).n}`}</div></div>`;
  if (p.todayDue) return `<div class="r"><span class="cap">${oplatil(p)} сегодня</span><div class="a num sage">${rub(p.todayPaid)}</div><div class="s">${ic('check', 11, 2.4)} в ${p.last.t}</div></div>`;
  if (p.next) return `<div class="r"><span class="cap">${p.M === 0 && !p.closed.length ? 'первый платёж' : 'следующий'}</span><div class="a num">${rub(p.next.amt)}</div><div class="s">${dRel(p.next.due)}</div></div>`;
  return `<div class="r"><span class="chip sage">${ic('check', 12, 2)}всё закрыто</span></div>`;
};
const appFor = (pk) => APPS.find((a) => a.pk === pk);
const personRow = (p, href = '4-person.html') => {
  const chips = [promiseChip(p), appFor(p.pk) ? `<span class="chip brass">${ic('inbox', 12, 2)}заявка ждёт</span>` : ''].filter(Boolean).join('');
  const f = [lastText(p), factLine(p)].filter(Boolean).join(' · ');
  return `<a class="prow" href="${href}"><div class="body">
    <div class="ptop"><div class="l"><div class="n">${p.n}</div><div class="p">${stageLine(p)}</div>${leftLine(p)}</div>${rightBlock(p)}</div>
    <div class="f">${f}</div>${chips ? `<div class="chips">${chips}</div>` : ''}
  </div></a>`;
};

const page2 = (title, css, body) => page(title, X + css, body);

// =====================================================================
// 1. СЕГОДНЯ — 4 числа (FINANCE §4.1)
// =====================================================================
const todayCSS = `
.day{position:relative;border-radius:20px;padding:18px 20px 16px;overflow:hidden;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.20),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.day .rw{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.day .big{font-size:54px;line-height:1;font-weight:250;letter-spacing:-.03em;margin:12px 0 18px}
.day .big .cur{font-size:30px;margin-left:6px;color:var(--brass);font-weight:300}
.track{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-bottom:10px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.day .rw b{color:var(--tx);font-weight:500}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.tile{border-radius:14px;background:var(--s1);padding:11px 11px 12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.tile.lt{background:linear-gradient(170deg,#241516,#170f10);box-shadow:inset 0 1px 0 rgba(242,145,127,.25)}
.tile .v{font-size:17px;font-weight:500;margin-top:4px}
.tile .s{font-size:12px;color:var(--tx2);margin-top:2px}
.tile .cap{display:block;white-space:normal;line-height:1.25;min-height:29px}
.trow{display:flex;gap:12px;padding:12px 16px;align-items:center}
.trow+.trow{border-top:1px solid var(--line)}
.trow .l{flex:1;min-width:0}
.trow .n{font-size:15px;font-weight:500}
.trow .p{font-size:12.5px;color:var(--tx2);margin-top:2px;line-height:1.35}
.trow .r{text-align:right;flex:none}
.trow .a{font-size:15px;font-weight:500}
.trow .s{font-size:12px;color:var(--tx2);margin-top:2px}
.trow .dd{width:34px;flex:none;font-size:12.5px;color:var(--tx2);line-height:1.25}
.trow .dd b{display:block;color:var(--tx);font-weight:500;font-size:15px}
.wcard2{border-radius:var(--r);padding:14px 16px 14px;background:linear-gradient(155deg,#272b21 0%,#1a1d16 55%,#141611 100%);box-shadow:0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.09)}
.wcard2+.wcard2{margin-top:8px}
.wcard2 .hdr{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.wcard2 .n{font-size:16px;font-weight:500}
.wcard2 .f{font-size:12.5px;color:var(--tx2);margin-top:3px}
.wcard2 .r{text-align:right}
.wcard2 .a{font-size:20px;font-weight:500}
.parts{margin-top:10px;border-top:1px solid var(--line)}
.parts div{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:8px 0;border-bottom:1px solid var(--line)}
.parts span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.parts .k{color:var(--tx2);font-size:12.5px;flex:none}
.parts .num{width:62px;text-align:right;flex:none}
.wcard2 .acts{display:grid;grid-template-columns:1fr 1.35fr;gap:8px;margin-top:12px}
.wcard2 .btn{height:44px}
`;
const waitCard = (p) => {
  const cs = p.cs.filter((c) => c.todayInst && c.todayInst.paid < c.todayInst.amt);
  const amt = p.todayDue - p.todayPaid;
  return `<article class="wcard2"><div class="hdr"><div><div class="n">${p.n}</div><div class="f">раньше: вовремя ${p.N} из ${p.M}</div></div>
    <div class="r"><span class="cap">ждём сегодня</span><div class="a num">${rub(amt)}</div></div></div>
    <div class="parts">${cs.map((c) => `<div><span>${c.item}</span><span class="k">платёж ${c.todayInst.k} из ${c.n}</span><span class="num">${rub(c.todayInst.amt - c.todayInst.paid)}</span></div>`).join('')}</div>
    <div class="acts"><button class="btn btn-glass">${ic('phone', 18)}Позвонить</button><button class="btn btn-brass">${ic('ruble', 18, 1.9)}Принять ${num(amt)}</button></div></article>`;
};
const lateTodayRow = (p) => {
  const lastL = p.last ? `последние деньги ${dShort(p.last.d)} · ${rub(p.last.amt)}` : 'не платил';
  return `<a class="prow" href="4-person.html"><div class="body">
    <div class="ptop"><div class="l"><div class="n">${p.n}</div><div class="p">${lastL}</div></div><div class="r"><span class="cap">просрочено</span><div class="a num coral">${rub(p.overdue)}</div><div class="s">${p.days} дн.</div></div></div>
    <div class="f">${PEOPLE[p.pk].last ? `${dRel(PEOPLE[p.pk].last[0])}: ${PEOPLE[p.pk].last[2]}` : ''}</div>${p.promise ? `<div class="chips">${promiseChip(p)}</div>` : ''}
  </div></a>`;
};

const fullDate = `${WDL[dt(TODAY).getUTCDay()]}, ${dt(TODAY).getUTCDate()} ${MG[dt(TODAY).getUTCMonth()]}`;
const today = page2('Сегодня', todayCSS, `
<main class="page">
  <header class="top"><div><h1>Сегодня</h1><div class="sub">${fullDate}</div></div><a class="monogram" href="6-month.html" aria-label="Магазин">ЭН</a></header>

  <section class="day" aria-label="Пришло сегодня">
    <div class="rw"><span>Пришло сегодня</span><span>заплатили ${paidP.length} из ${dueTodayP.length}</span></div>
    <div class="big num">${num(receivedToday)}<span class="cur">₽</span></div>
    <div class="track" aria-hidden="true"><i style="width:${Math.round((paidTodaySched / planToday) * 100)}%"></i></div>
    <div class="rw"><span>по графику на сегодня <b class="num">${rub(planToday)}</b></span></div>
  </section>
  <div class="tiles">
    <div class="tile"><span class="cap">Ждём сегодня</span><div class="v num">${rub(waitToday)}</div><div class="s">${waitP.length} чел.</div></div>
    <div class="tile lt"><span class="cap">Просрочено</span><div class="v num coral">${rub(totalOverdue)}</div><div class="s">${latePeople.length} чел. · всего</div></div>
    <div class="tile"><span class="cap">Ближайшие 7 дней</span><div class="v num">${rub(weekSum)}</div><div class="s">${weekPeople} чел.</div></div>
  </div>

  <div class="gh"><div class="t"><h2>Ждём сегодня</h2><span class="meta">${waitP.length} чел.</span></div></div>
  ${waitP.map(waitCard).join('')}

  <div class="gh"><div class="t"><h2>Просрочено</h2><span class="meta">${latePeople.length} чел.</span></div><div class="rule">Сначала те, кто дольше всех. Обещания — отдельной меткой.</div></div>
  <div class="list lt">${latePeople.map(lateTodayRow).join('')}</div>

  <div class="gh"><div class="t"><h2>Уже заплатили</h2><span class="meta">${paidP.length} чел.</span></div></div>
  <div class="list">${paidP.map((p) => { const c = p.cs.find((x) => x.todayInst); return `<div class="trow"><span class="ok-dot" style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(147,201,165,.13);color:var(--sage)">${ic('check', 15, 2.2)}</span><div class="l"><div class="n">${p.n}</div><div class="p">платёж ${c.todayInst.k} из ${c.n} · ${c.item}</div></div><div class="r"><span class="cap">${oplatil(p)}</span><div class="a num">${rub(p.todayPaid)}</div><div class="s">в ${p.last.t}</div></div></div>`; }).join('')}</div>

  <div class="gh"><div class="t"><h2>Ближайшие 7 дней</h2><span class="meta">${dt(week[0].d).getUTCDate()}–${dt(week[6].d).getUTCDate()} ${MS[dt(week[6].d).getUTCMonth()]} · ${weekPeople} чел.</span></div><div class="rule">Дни без платежей не показываем. Рядом — как человек платил раньше.</div></div>
  <div class="list">${weekRows.map((r) => { const p = PP[r.pk]; return `<div class="trow"><div class="dd"><b>${dt(r.d).getUTCDate()}</b>${wd(r.d)}</div><div class="l"><div class="n">${p.n}</div><div class="p">${p.grp === 'new' ? (p.M ? factLine(p) : 'новый, первый платёж') : factLine(p)}</div></div><div class="r"><div class="a num">${rub(r.amt)}</div><div class="s">платёж ${r.i.k} из ${r.c.n}</div></div></div>`; }).join('')}</div>
</main>
${nav('today')}`);

// =====================================================================
// 2. ЗАЯВКА — главный экран варианта
// =====================================================================
const appCSS = `
.tabs{display:flex;gap:6px;background:var(--s1);border-radius:14px;padding:4px;margin:4px 0 14px}
.tabs a{flex:1;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:14px;color:var(--tx2)}
.tabs a.on{background:rgba(220,187,130,.12);color:var(--tx)}
.tabs a b{color:var(--brass);font-weight:500;margin-left:4px}
.prod{margin-top:10px;border-radius:18px;padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.prod .nm{font-size:17px;font-weight:500}
.prod .id{font-size:12.5px;color:var(--tx2);margin-top:3px}
.prod .kv{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:12px}
.prod .kv .v{font-size:15px;font-weight:500;margin-top:3px}
.prod .eq{display:flex;justify-content:space-between;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13.5px;color:var(--tx2)}
.prod .eq b{color:var(--tx);font-weight:500}
.after{margin-top:10px;border-radius:18px;padding:16px;background:linear-gradient(165deg,#1f1e21,#141416);box-shadow:0 18px 36px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(220,187,130,.22)}
.after .hd{font-size:13px;color:var(--brass);font-weight:500}
.after .big2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}
.after .v{font-size:26px;font-weight:300;letter-spacing:-.02em;margin-top:3px}
.after .v .cur{font-size:16px;color:var(--brass);margin-left:3px}
.after .rows{margin-top:12px;border-top:1px solid var(--line)}
.after .rows div{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:8px 0;border-bottom:1px solid var(--line)}
.after .rows div span:first-child{color:var(--tx2);min-width:0}
.after .rows div b{font-weight:500}
.after .rows div.tot span:first-child{color:var(--coral)}
.after .rows div.sec{padding:12px 0 4px;border-bottom:0;font-size:11.5px;letter-spacing:.02em}
.after .rows div.sec span{color:var(--tx3)}
.after .foot{font-size:12.5px;color:var(--tx2);margin-top:10px;line-height:1.45}
.confirm{margin-top:12px;border-radius:18px;padding:16px;background:rgba(220,187,130,.07);box-shadow:inset 0 0 0 1px rgba(220,187,130,.35)}
.confirm .t{font-size:16px;font-weight:500;line-height:1.3}
.confirm ul{list-style:none;margin-top:10px}
.confirm li{display:flex;gap:8px;font-size:13.5px;color:#d8d2c7;line-height:1.4;padding:4px 0}
.confirm li svg{flex:none;color:var(--brass);margin-top:2px}
.confirm .acts{display:grid;grid-template-columns:1fr 1.5fr;gap:8px;margin-top:12px}
.mini{border-radius:var(--r);background:var(--s1);padding:14px 16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.mini+.mini{margin-top:8px}
.mini .hdr{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.mini .n{font-size:15.5px;font-weight:500}
.mini .t2{font-size:12.5px}
.mini .it{font-size:13px;color:var(--tx2);margin-top:3px}
.mini .vd{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:14px;font-weight:500}
.mini .vd.stop{color:var(--coral)} .mini .vd.ok{color:var(--sage)} .mini .vd.warn{color:var(--amber)}
.mini .why{font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.4}
.mini .af{margin-top:10px;padding-top:10px;border-top:1px solid var(--line);font-size:13px;line-height:1.5;color:var(--tx2)}
.mini .af b{color:var(--tx);font-weight:500}
`;
const verdictBlock = (p, { facts = true } = {}) => {
  const v = V[p.pk];
  const fx = [];
  fx.push(`<div class="fact"><span class="cap">Вовремя</span><div class="v num">${p.N} из ${p.M}</div><div class="s">${plural(p.M, 'платежа', 'платежей', 'платежей')} за всё время</div></div>`);
  if (p.last) fx.push(`<div class="fact"><span class="cap">${p.last.down ? 'Взнос' : 'Посл. оплата'}</span><div class="v">${dRel(p.last.d)}</div><div class="s num">${rub(p.last.amt)}</div></div>`);
  if (p.promise && !p.promise.broken) fx.push(`<div class="fact"><span class="cap">${G(p.pk, 'Обещал', 'Обещала')}</span><div class="v">${p.promise.until ? 'до ' : ''}${dShort(p.promise.d)}</div><div class="s">${PEOPLE[p.pk].last ? `${G(p.pk, 'сказал', 'сказала')} ${dRel(PEOPLE[p.pk].last[0])}` : ''}</div></div>`);
  else if (p.promise) fx.push(`<div class="fact"><span class="cap">${G(p.pk, 'Обещал', 'Обещала')}</span><div class="v coral">${dShort(p.promise.d)}</div><div class="s">не ${G(p.pk, 'принёс', 'принесла')}</div></div>`);
  else fx.push(`<div class="fact"><span class="cap">Платит в месяц</span><div class="v num">${p.monthly ? rub(p.monthly) : '—'}</div><div class="s">${p.cs.length ? `${p.cs.length} ${plural(p.cs.length, 'договор', 'договора', 'договоров')}` : 'сейчас ничего'}</div></div>`);
  return `<section class="verdict ${v.tone}" aria-label="Давать ли ещё товар">
    <div class="k">${ic(v.icon, 14, 2.2)}Давать ли ещё товар</div>
    <h2>${v.title}</h2><p class="why">${v.why}</p>
    ${facts ? `<div class="facts">${fx.slice(0, 3).join('')}</div>` : ''}
  </section>`;
};
const hintBlock = (p, app) => {
  const L = V[p.pk].L;
  const head = `<div class="hd"><span>Сколько можно дать</span><span>подсказка, решаете вы</span></div>`;
  const rule = `<div class="rule">Как считаем: без взноса — до цены самой крупной покупки, которую человек закрыл без опозданий; со взносом — вдвое больше. Нет такой покупки или бывают опоздания — только со взносом, до цены самой крупной его покупки. Новым — только со взносом.</div>`;
  if (L.kind === 'new') return `<section class="hint">${head}<div class="cols"><div><span class="cap">Без взноса</span><div class="v no">не советуем</div><div class="s">истории мало</div></div><div><span class="cap">Со взносом</span><div class="v no">на ваше усмотрение</div><div class="s">пока ${p.M} ${plural(p.M, 'платёж', 'платежа', 'платежей')}</div></div></div>${rule}</section>`;
  const noCol = L.no != null
    ? `<div><span class="cap">Без взноса</span><div class="v num">до ${rub(L.no)}</div><div class="s">как ${lcFirst(L.basis.item)}, ${G(p.pk, 'закрыл', 'закрыла')} без опозданий</div></div>`
    : `<div><span class="cap">Без взноса</span><div class="v no">не советуем</div><div class="s">${L.why}</div></div>`;
  const withCol = `<div><span class="cap">Со взносом</span><div class="v num">до ${rub(L.with)}</div><div class="s">${L.no != null ? 'вдвое больше' : `как ${lcFirst(L.basis.item)}`}</div></div>`;
  const now = p.overdue ? `<div class="now">Сейчас — ничего нового, пока не закроет просрочку ${rub(p.overdue)}. Когда закроет:</div>` : '';
  const fit = app ? `<div class="now" style="color:${app.fits ? '#b9dcc4' : '#f0b3a7'}">${app.fits ? `${ic('check', 13, 2.2)} Эта покупка — ${rub(app.price)} со взносом: в пределах подсказки.` : `Эта покупка — ${rub(app.price)}: больше подсказки.`}</div>` : '';
  return `<section class="hint">${head}${now}<div class="cols">${noCol}${withCol}</div>${fit}${rule}</section>`;
};
const afterBlock = (a) => {
  const p = a.p;
  const g = (m, f) => G(p.pk, m, f);
  const curRows = a.cur.map((x) => `<div><span>${short(x.item)} · ещё ${x.left} ${plural(x.left, 'платёж', 'платежа', 'платежей')}, до ${dShort(x.end)}</span><b class="num">${rub(x.m)}</b></div>`).join('');
  const lastCurEnd = a.cur.map((x) => x.end).sort().at(-1);
  const foot = a.cur.length
    ? `Сейчас ${g('платит', 'платит')} ${rub(p.monthly)} в месяц. С ${MG[dt(addMonths(lastCurEnd, 1)).getUTCMonth()]} — только новый платёж ${rub(a.m)}. ${g('Закончит', 'Закончит')} платить ${dYear(a.end)}.`
    : `Других платежей сейчас нет. ${g('Закончит', 'Закончит')} платить ${dYear(a.end)}.`;
  return `<section class="after" aria-label="После покупки">
    <div class="hd">После покупки</div>
    <div class="big2"><div><span class="cap">будет ${g('должен', 'должна')} всего</span><div class="v num">${num(a.after.total)}<span class="cur">₽</span></div></div>
    <div><span class="cap">в месяц</span><div class="v num">${num(a.after.monthly)}<span class="cur">₽</span></div></div></div>
    <div class="rows">
      <div class="sec"><span>Из чего «всего»</span></div>
      ${a.cur.map((x) => `<div><span>${x.item} · осталось заплатить</span><b class="num">${rub(x.rem)}</b></div>`).join('')}
      <div><span>${a.cur.length ? '+ ' : ''}новый · в рассрочку</span><b class="num">${rub(a.fin)}</b></div>
      <div class="sec"><span>Из чего «в месяц»</span></div>
      ${curRows}
      <div><span>${a.cur.length ? '+ ' : ''}новый · ${a.n} ${plural(a.n, 'платёж', 'платежа', 'платежей')} с ${dShort(addMonths(TODAY, 1))}</span><b class="num">${rub(a.m)}</b></div>
      ${p.overdue ? `<div class="tot"><span class="coral">и сначала просрочка</span><b class="num coral">${rub(p.overdue)}</b></div>` : ''}
    </div>
    <div class="foot">${foot}</div>
  </section>`;
};
const A = APPS[0];
const pa = A.p;
const miniApp = (a) => {
  const v = V[a.pk];
  const g = (m, f) => G(a.pk, m, f);
  const comp = [...a.cur.map((x) => `${num(x.m)} ${short(x.item)}`), `${num(a.m)} новый`].join(' + ');
  return `<article class="mini"><div class="hdr"><div class="n">${a.p.n}</div><span class="t2">${a.t}</span></div>
    <div class="it">${a.item} · цена ${rub(a.price)} · взнос ${rub(a.down)} · ${a.n} мес.</div>
    <div class="vd ${v.tone}">${ic(v.icon, 15, 2.2)}${v.title}</div><div class="why">${v.why}</div>
    <div class="af">После покупки будет ${g('должен', 'должна')} <b class="num">${rub(a.after.total)}</b>, в месяц <b class="num">${rub(a.after.monthly)}</b>${a.cur.length ? ` = ${comp}` : ' — других платежей нет'}${a.p.overdue ? `. <span class="coral">И сначала просрочка ${rub(a.p.overdue)}.</span>` : '.'}</div>
  </article>`;
};
const application = page2('Заявка', appCSS, `
<main class="page">
  <header class="top" style="padding-bottom:12px"><div><h1>Заявки</h1><div class="sub">решение — по истории человека</div></div></header>
  <nav class="tabs"><a class="on" href="#">Новые<b>${APPS.length}</b></a><a href="#">Решённые</a></nav>

  <div class="who" style="padding-top:2px"><span class="av amber">${ini(pa.pk)}</span><div><h1>${pa.n}</h1><div class="sub">покупает с ${pa.since} г. · заявку ${A.by === 'lui' ? 'оформила' : 'оформил'} ${who(A.by)}, ${A.t}</div></div></div>
  ${verdictBlock(pa)}
  ${hintBlock(pa, A)}

  <section class="prod" aria-label="Что покупает">
    <span class="cap">Хочет купить</span>
    <div class="nm" style="margin-top:4px">${A.item}</div>
    <div class="kv"><div><span class="cap">Цена</span><div class="v num">${rub(A.price)}</div></div><div><span class="cap">Взнос</span><div class="v num">${rub(A.down)}</div></div><div><span class="cap">Срок</span><div class="v">${A.n} мес.</div></div></div>
    <div class="eq"><span>Отдаёте в рассрочку</span><b class="num">${rub(A.fin)} = ${A.n} × ${num(A.m)}</b></div>
  </section>

  ${afterBlock(A)}

  <section class="confirm" aria-label="Подтвердите одобрение">
    <div class="t">Одобрить заявку ${A.gen}?</div>
    <ul>
      <li>${ic('check', 15, 2.2)}<span>Товар выдать после взноса ${rub(A.down)}.</span></li>
      <li>${ic('check', 15, 2.2)}<span>Будет ${G(pa.pk, 'должен', 'должна')} ${rub(A.after.total)} и платить ${rub(A.after.monthly)} в месяц, с ${MG[dt(addMonths(A.cur.map((x) => x.end).sort().at(-1), 1)).getUTCMonth()]} — ${rub(A.m)}.</span></li>
      <li>${ic('check', 15, 2.2)}<span>Договор подпишет в телефоне, ${who(A.by)} увидит одобрение сразу.</span></li>
    </ul>
    <div class="acts"><button class="btn btn-line">Назад</button><button class="btn btn-brass">${ic('check', 18, 2)}Да, одобрить</button></div>
  </section>

  <div class="gh"><div class="t"><h2>Другие заявки</h2><span class="meta">${APPS.length - 1}</span></div></div>
  ${APPS.slice(1).map(miniApp).join('')}
</main>
${nav('inbox')}`);

// =====================================================================
// 3. ПОКУПАТЕЛИ — группы по поведению, правило в заголовке
// =====================================================================
const peopleCSS2 = `
.search{display:flex;align-items:center;gap:10px;height:44px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
.sum2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}
.sum2 .tile{border-radius:14px;background:var(--s1);padding:11px 12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.sum2 .tile.lt{background:linear-gradient(170deg,#241516,#170f10);box-shadow:inset 0 1px 0 rgba(242,145,127,.25)}
.sum2 .v{font-size:18px;font-weight:500;margin-top:3px}
.sum2 .s{font-size:12px;color:var(--tx2);margin-top:2px}
.gh h2 .ico{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;vertical-align:-3px;margin-right:7px}
.gh h2 .ico.coral{background:rgba(242,145,127,.15);color:var(--coral)} .gh h2 .ico.amber{background:rgba(232,185,100,.14);color:var(--amber)}
.gh h2 .ico.sage{background:rgba(147,201,165,.14);color:var(--sage)} .gh h2 .ico.mute{background:rgba(255,255,255,.08);color:var(--tx2)} .gh h2 .ico.brass{background:rgba(220,187,130,.14);color:var(--brass)}
`;
const groupMeta = (g) => (g.k === 'late' ? `<span class="meta">просрочено <b class="num coral">${rub(totalOverdue)}</b></span>` : `<span class="meta">${g.people.length} чел.</span>`);
const people = page2('Покупатели', peopleCSS2, `
<main class="page">
  <header class="top"><div><h1>Покупатели</h1><div class="sub">кому можно доверять и почему</div></div><button class="iconbtn" aria-label="Новый покупатель">${ic('plus', 20)}</button></header>
  <div class="sum2">
    <div class="tile"><span class="cap">Должны магазину</span><div class="v num">${rub(totalOut)}</div><div class="s">всего у людей</div></div>
    <div class="tile lt"><span class="cap">Из них просрочено</span><div class="v num coral">${rub(totalOverdue)}</div><div class="s">у ${latePeople.length} чел.</div></div>
  </div>
  <div class="search">${ic('search', 18)}Имя или телефон</div>
  ${groups.map((g) => `
  <div class="gh"><div class="t"><h2><span class="ico ${g.tone}">${ic(g.icon, 13, 2.2)}</span>${g.t}${g.t2 ? ` <small>${g.t2}</small>` : ''}</h2>${groupMeta(g)}</div><div class="rule">${g.rule}${g.k === 'late' ? ` ${latePeople.length} чел., сначала те, кто дольше.` : ''}</div></div>
  <div class="list${g.k === 'late' ? ' lt' : ''}">${g.people.map((p) => personRow(p, p.pk === 'beslan' ? '4-person.html' : p.pk === 'islam' ? '5-person-calm.html' : '4-person.html')).join('')}</div>`).join('')}
</main>
${nav('users')}`);

// =====================================================================
// 4 и 5. КАРТОЧКА ПОКУПАТЕЛЯ — вердикт, подсказка, что получить, история
// =====================================================================
const cardCSS = `
.m-furn{background:linear-gradient(155deg,#272b21 0%,#1a1d16 55%,#141611 100%)}
.m-appl{background:linear-gradient(155deg,#2a2631 0%,#1c1922 55%,#16141a 100%)}
.m-late{background:linear-gradient(155deg,#3d1c1e 0%,#271314 55%,#1c0f10 100%);box-shadow:0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.38)}
.m-calm{background:linear-gradient(155deg,#2a2631 0%,#1c1922 55%,#16141a 100%);box-shadow:0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.09)}
.ticks i.paid{background:var(--sage)} .ticks i.late{background:var(--coral)} .ticks i.paidlate{background:linear-gradient(90deg,var(--sage) 50%,var(--amber) 50%)}
.hrow{display:flex;gap:12px;padding:11px 16px;align-items:center;font-size:13.5px}
.hrow+.hrow{border-top:1px solid var(--line)}
.hrow .l{flex:1;min-width:0}
.hrow .p{font-size:12.5px;color:var(--tx2);margin-top:2px}
.hrow .r{text-align:right;flex:none}
.hrow .ico{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none}
.hrow .ico.sage{background:rgba(147,201,165,.13);color:var(--sage)} .hrow .ico.amber{background:rgba(232,185,100,.13);color:var(--amber)} .hrow .ico.coral{background:rgba(242,145,127,.13);color:var(--coral)} .hrow .ico.mute{background:rgba(255,255,255,.07);color:var(--tx2)}
.talk{border-radius:var(--r);background:var(--s1);padding:13px 16px;font-size:14px;line-height:1.45}
.talk .p{font-size:12.5px;color:var(--tx2);margin-bottom:4px}
`;
const ticks = (c) => `<div class="ticks" aria-hidden="true">${c.inst.map((i) => `<i class="${i.paid === i.amt ? (i.paidOn > i.due ? 'paidlate' : 'paid') : i.due < TODAY ? 'late' : ''}"></i>`).join('')}</div>`;
const contractCard = (c, p) => {
  const late = c.overdue > 0;
  const tail = late
    ? `<div><span class="cap">Просрочено</span><div class="v num coral">${rub(c.overdue)}</div><div class="s">${c.overdueDays} дн. · платёж ${dShort(c.lateInst[0].due)}</div></div>`
    : `<div><span class="cap">Следующий</span><div class="v num">${rub(c.next.amt)}</div><div class="s">${dShort(c.next.due)} · платёж ${c.next.k} из ${c.n}</div></div>`;
  const lateCnt = c.inst.filter((i) => i.due < TODAY && i.paid < i.amt).length;
  return `<article class="ct ${late ? 'm-late' : c.skin}"><div class="hdr"><div><div class="nm">${c.item}</div><div class="id">${c.id} · с ${dShort(c.start)} · ${c.n} мес.</div></div>${late ? `<span class="chip coral">${ic('alert', 12, 2)}${c.overdueDays} дн.</span>` : ''}</div>
    <div class="kv"><div><span class="cap">Осталось заплатить</span><div class="v num">${rub(c.remaining)}</div><div class="s">из ${rub(c.price)}</div></div>${tail}</div>
    ${ticks(c)}<div class="tk">оплачено ${c.paidCount} из ${c.n} платежей${lateCnt ? ` · ${lateCnt} ${plural(lateCnt, 'просрочен', 'просрочены', 'просрочены')}` : ''}${c.lates.length ? ` · ${c.lates.length} с опозданием` : ''}</div>
  </article>`;
};
const histRows = (p) => {
  const rows = [];
  for (const c of p.cs) for (const i of [...c.inst].reverse()) {
    if (i.due > TODAY || (i.due === TODAY && i.paid < i.amt)) continue;
    let ico, txt, r;
    if (i.paid === i.amt && i.paidOn <= i.due) { ico = ['sage', 'check']; txt = `${G(p.pk, 'оплатил', 'оплатила')} ${dRel(i.paidOn)}, в срок`; }
    else if (i.paid === i.amt) { ico = ['amber', 'clock']; txt = `${G(p.pk, 'оплатил', 'оплатила')} ${dShort(i.paidOn)} — на ${daysBetween(i.due, i.paidOn)} дн. позже`; }
    else { ico = ['coral', 'alert']; txt = i.paid ? `${G(p.pk, 'внёс', 'внесла')} ${rub(i.paid)} из ${rub(i.amt)}` : 'не оплачен'; }
    r = `<span class="num">${rub(i.amt)}</span>`;
    rows.push(`<div class="hrow"><span class="ico ${ico[0]}">${ic(ico[1], 14, 2.2)}</span><div class="l"><div>платёж ${dShort(i.due)} · ${short(c.item)}</div><div class="p">${txt}</div></div><div class="r">${r}</div></div>`);
  }
  return rows;
};
const personCard = (pk, file, back) => {
  const p = PP[pk];
  const g = (m, f) => G(pk, m, f);
  const getNow = p.overdue + (p.todayDue - p.todayPaid);
  const nowBlock = getNow
    ? `<section class="get" aria-label="Получить сейчас"><span class="cap">Получить сейчас</span><div class="amt num">${num(getNow)}<span class="cur">₽</span></div>
        <div class="comp">${p.cs.filter((c) => c.overdue).map((c) => `просрочено <b class="num">${rub(c.overdue)}</b> · ${c.overdueDays} дн. (платёж ${dShort(c.lateInst[0].due)}, ${short(c.item)})`).join('<br>')}${p.todayDue > p.todayPaid ? `<br>+ сегодня <b class="num">${rub(p.todayDue - p.todayPaid)}</b>` : ''}
        ${p.promise ? `<div style="margin-top:8px">${promiseChip(p)}</div>` : ''}</div>
        <div class="acts"><button class="btn btn-glass">${ic('phone', 18)}Позвонить</button><button class="btn btn-brass">${ic('ruble', 18, 1.9)}Принять ${num(getNow)}</button></div></section>`
    : `<section class="calmbox" aria-label="Сейчас"><div class="t">${ic('check', 18, 2.2)}Сейчас ничего не ${g('должен', 'должна')}</div>
        <div class="comp">${p.todayPaid ? `Сегодня ${g('оплатил', 'оплатила')} <b class="num">${rub(p.todayPaid)}</b> в ${p.last.t} — в срок.<br>` : ''}Следующий платёж ${dShort(p.next.due)} — <b class="num">${rub(p.next.amt)}</b>.</div></section>`;
  const totalTile = p.cs.length > 1 ? `<div class="note">Всего ${g('должен', 'должна')} <b class="num">${rub(p.total)}</b> по ${p.cs.length} договорам.</div>` : '';
  const hist = histRows(p);
  const closedRows = p.closed.map((x) => `<div class="hrow"><span class="ico ${x.lates.length ? 'amber' : 'sage'}">${ic(x.lates.length ? 'clock' : 'check', 14, 2.2)}</span><div class="l"><div>${x.item}</div><div class="p">${g('закрыл', 'закрыла')} ${MI[dt(x.ended).getUTCMonth()]} ${dt(x.ended).getUTCFullYear()} · ${x.n - x.lates.length} из ${x.n} вовремя</div></div><div class="r"><span class="cap">цена</span><div class="num">${rub(x.price)}</div></div></div>`).join('');
  const lt = PEOPLE[pk].last;
  return page2(p.n, cardCSS, `
<main class="page">
  <div class="bar"><a class="bk" href="3-people.html"><span class="iconbtn">${ic('back', 18)}</span>${back}</a><button class="iconbtn" aria-label="Ещё">${ic('more', 20)}</button></div>
  <div class="who"><span class="av ${avCls[p.grp]}">${ini(pk)}</span><div><h1>${p.n}</h1><div class="sub">${p.ph} · покупает с ${p.since} г.</div></div></div>
  <div class="two" style="margin-bottom:12px"><button class="btn btn-glass">${ic('phone', 18)}Позвонить</button><button class="btn btn-glass">${ic('chat', 18)}WhatsApp</button></div>

  ${verdictBlock(p)}
  ${hintBlock(p)}
  ${nowBlock}

  <div class="gh"><div class="t"><h2>${p.cs.length > 1 ? 'Договоры' : 'Договор'}</h2><span class="meta">${g('платит', 'платит')} в месяц <b class="num">${rub(p.monthly)}</b></span></div></div>
  ${p.cs.map((c) => contractCard(c, p)).join('<div style="height:8px"></div>')}${totalTile}

  <div class="gh"><div class="t"><h2>История</h2><span class="meta">вовремя ${p.N} из ${p.M}</span></div><div class="rule">Каждый платёж с датой: в срок, позже или не оплачен.</div></div>
  <div class="list hist">${hist.slice(0, 4).join('')}${closedRows}</div>
  ${lt ? `<div class="gh"><div class="t"><h2>Последний разговор</h2></div></div><div class="talk"><div class="p">${dRel(lt[0])}${lt[1] ? `, ${lt[1]}` : ''}</div>${lt[2]}</div>` : ''}
</main>
${nav('users')}`);
};
const person = personCard('beslan', '4-person', 'Покупатели');
const calm = personCard('islam', '5-person-calm', 'Покупатели');

// =====================================================================
// 6. ОТЧЁТ ЗА НОЯБРЬ — коротко (FINANCE §4.4)
// =====================================================================
const repCSS = `
.rep{border-radius:18px;padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.rep+.rep{margin-top:10px}
.rep.main{background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.18),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.rep .hd{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;color:var(--tx2)}
.rep .hd b{color:var(--tx);font-weight:500}
.rep .big{font-size:34px;font-weight:300;letter-spacing:-.025em;margin:8px 0 4px}
.rep .big small{font-size:17px;color:var(--tx2);font-weight:300}
.rep .big .cur{font-size:20px;color:var(--brass);margin-left:4px}
.rep .s{font-size:13px;color:var(--tx2);line-height:1.45}
.rep .s b{color:var(--tx);font-weight:500}
.track{position:relative;height:5px;border-radius:3px;background:rgba(255,255,255,.09);margin:12px 0 10px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.seg{display:flex;gap:3px;height:6px;margin:12px 0 10px}
.seg i{border-radius:2px}
.rl{margin-top:8px;border-top:1px solid var(--line)}
.rl div{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:7px 0;border-bottom:1px solid var(--line)}
.rl div:last-child{border-bottom:0}
.rl span:first-child{color:var(--tx2);min-width:0}
.rl .num{flex:none}
`;
const segCol = ['#e8b964', '#ec9f7f', '#f2917f'];
const collectedRows = novPast.sort((a, b) => (a.due < b.due ? -1 : 1)).map((i) => `<div><span>${dShort(i.due)} · ${PP[i.pk].n}</span><span class="num ${i.paid === i.amt ? 'sage' : i.paid ? 'amber' : 'coral'}">${i.paid === i.amt ? `${ic('check', 11, 2.4)} ${rub(i.amt)}` : i.paid ? `${num(i.paid)} из ${rub(i.amt)}` : `0 из ${rub(i.amt)}`}</span></div>`).join('');
const month = page2('Ноябрь', repCSS, `
<main class="page">
  <div class="bar"><a class="bk" href="#"><span class="iconbtn">${ic('back', 18)}</span>Ещё</a></div>
  <header class="top" style="padding-top:6px"><div><h1>Ноябрь</h1><div class="sub">отчёт на 15 ноября</div></div></header>

  <section class="rep main"><div class="hd"><span>Собрали по графику</span><span>1–14 нояб.</span></div>
    <div class="big num">${num(collectedPaid)} <small>из ${num(collectedPlan)}</small><span class="cur">₽</span></div>
    <div class="track" aria-hidden="true"><i style="width:${collectedPct}%"></i></div>
    <div class="s">Это <b>${collectedPct} %</b> того, что должно было прийти по графику за первые две недели. Сегодняшние платежи войдут сюда, когда день закончится.</div>
    <div class="rl">${collectedRows}</div>
  </section>

  <section class="rep"><div class="hd"><span>Пришло в ноябре</span><span>1–15 нояб.</span></div>
    <div class="big num">${num(novIn)}<span class="cur">₽</span></div>
    <div class="s">платежи <b class="num">${rub(novInSched)}</b> + взносы <b class="num">${rub(novInDown)}</b></div>
  </section>

  <section class="rep"><div class="hd"><span>Просрочено на сегодня</span><span>${latePeople.length} чел.</span></div>
    <div class="big num coral">${num(totalOverdue)}<span class="cur">₽</span></div>
    <div class="seg" aria-hidden="true">${buckets.map((b, k) => `<i style="flex:${b.amt};background:${segCol[k]}"></i>`).join('')}</div>
    <div class="rl">${buckets.map((b, k) => `<div><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${segCol[k]};margin-right:7px"></i>${b.k} · ${b.ps.map((p) => first(p.pk)).join(', ')}</span><span class="num">${rub(b.amt)}</span></div>`).join('')}</div>
    <div class="s" style="margin-top:8px">Месяц назад, на 15 окт., было просрочено <b class="num">${rub(agoOverdue.amt)}</b> у ${agoOverdue.people} чел. Из сегодняшних — за ноябрь <b class="num">${rub(overdueNov)}</b>, за прошлые месяцы <b class="num">${rub(overdueOld)}</b>.</div>
  </section>

  <section class="rep"><div class="hd"><span>Ждём до 30 нояб.</span><span>по графику</span></div>
    <div class="big num">${num(novWait)}<span class="cur">₽</span></div>
    <div class="s">из них <b class="num">${rub(novWaitLate)}</b> — от тех, у кого уже есть просрочка (${[...new Set(novWaitRows.filter((i) => PP[i.pk].grp === 'late').map((i) => `${first(i.pk)}, ${PP[i.pk].days} дн.`))].join('; ')})</div>
  </section>

  <section class="rep"><div class="hd"><span>Должны магазину</span><span>всего у людей</span></div>
    <div class="big num">${num(totalOut)}<span class="cur">₽</span></div>
    <div class="s">Выдано в ноябре: <b>${novIssued.length} ${plural(novIssued.length, 'договор', 'договора', 'договоров')}</b> — ${novIssued.map((c) => `${c.item}, в рассрочку <b class="num">${rub(c.fin)}</b>`).join('; ')}. Закрыто договоров: <b>${novClosed}</b>.</div>
  </section>
</main>
${nav('grid')}`);

// =====================================================================
// ЗАПИСЬ И ПРОВЕРКИ ТЕКСТА
// =====================================================================
const SCREENS = { '1-today': today, '2-application': application, '3-people': people, '4-person': person, '5-person-calm': calm, '6-month': month };
const visible = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<title>[\s\S]*?<\/title>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
const BAD = [/долг/i, /кредит/i, /(^|[^а-яё])за[её]й?м/i, /процент/i, /ставк/i, /переплат/i, /(^|[^а-яё])пен[яиюе]([^а-яё]|$)/i, /под риском/i, /опаздывает/i, /undefined|NaN|null/];
for (const [name, html] of Object.entries(SCREENS)) {
  const t = visible(html);
  for (const re of BAD) assert(!re.test(t), `${name}: запрещённое слово ${re} → «${t.match(re)?.[0]}»`);
  if (name !== '6-month') assert(!t.includes('%'), `${name}: знак % только в отчёте`);
  assert(!/просрочено\s*0\s/.test(t), `${name}: «просрочено 0»`);
  writeFileSync(`${OUT}/${name}.html`, html);
}

// Одно и то же число про одного человека — одинаково на всех экранах.
for (const p of latePeople) {
  assert(visible(today).includes(rub(p.overdue)), `Сегодня: нет просрочки ${p.n}`);
  assert(visible(people).includes(rub(p.overdue)), `Покупатели: нет просрочки ${p.n}`);
}
assert(visible(person).includes(`${PP.beslan.N} из ${PP.beslan.M}`) && PP.beslan.N === 10 && PP.beslan.M === 12, 'Беслан: вовремя 10 из 12');
assert(visible(application).includes(rub(APPS[0].after.total)) && visible(application).includes(rub(APPS[1].after.total)) && visible(application).includes(rub(APPS[2].after.total)), 'у каждой заявки «будет должен»');

// =====================================================================
// CHECK.md
// =====================================================================
const t = (rows) => rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
const check = `# Сверка чисел — вариант «Люди · 3 · Доверие» (doverie)

Файл пишет \`ux2/doverie-src/build.mjs\` из той же модели данных, что и экраны. Сборка падает (\`assert\`), если:
остаток договора ≠ сумме неоплаченного графика; «должны магазину» по договорам ≠ по людям; человек попал не ровно в одну группу;
раскладка просрочки по срокам ≠ «просрочено всего»; просрочка «на сегодня», посчитанная двумя способами, расходится;
ноябрь: оплачено + ждём + просрочено ≠ по графику; график заявки ≠ сумме в рассрочку; «после покупки» ≠ сумме состава;
у человека из «Просрочено» на «Сегодня» и в «Покупателях» разные суммы; на экране есть «долг», «кредит», «заём», «процент»,
«ставка», «переплата», «пеня», «под риском», «опаздывает», «undefined/NaN/null», знак % вне отчёта или «просрочено 0».

Дата: **воскресенье, 15 ноября 2026** (настоящий календарь, проверено в сборке: 15.11 — вс, 16.11 — пн).

## Правила

- **Осталось заплатить** = цена − всё принятое (со взносом) = сумма неоплаченных строк графика. «из Y» в строке — сумма цен открытых договоров.
- **Просрочено** = неоплаченные части платежей со сроком раньше сегодня. Дни — от самого раннего такого платежа. Сегодняшний платёж до конца дня не просрочен.
- **Следующий платёж** — первый неоплаченный со сроком **сегодня или позже** (ошибка макета \`i.due > TODAY\` исправлена).
- **Вовремя N из M**: M — платежи со сроком раньше сегодня + сегодняшние, если уже оплачены, по всем договорам, включая закрытые; N — оплаченные полностью не позже срока.
- **Группы** (правило написано в заголовке группы): есть просрочка → «Сейчас просрочено»; нет открытых договоров → «Закрыли все договоры»;
  M < 3 → «Новые»; было опоздание по платежу со сроком с ${dShort(CUT6)} (6 мес.) → «Бывают опоздания»; иначе → «Всегда вовремя».
- **Подсказка «сколько дать»** (не правило): без взноса — до цены самой крупной покупки, закрытой без опозданий (если человек в «Всегда вовремя» или «Закрыли»); со взносом — вдвое больше.
  Нет такой покупки или бывают опоздания — только со взносом, до цены самой крупной его покупки. Новые — только со взносом, сумму решает хозяин. При просрочке — сначала просрочка.

## Договоры

${t([['№', 'Покупатель', 'Товар', 'Цена', 'Взнос', 'Платёж × мес.', 'Последний', 'Принято', 'Осталось', 'Оплачено', 'Просрочено', 'Дней', 'Следующий'], ['---', '---', '---', '---:', '---:', '---', '---:', '---:', '---:', '---', '---:', '---:', '---'],
  ...C.map((c) => [c.id, PP[c.pk].n, c.item, num(c.price), num(c.down), `${num(c.m)} × ${c.n}`, num(c.last), num(c.paidTotal), num(c.remaining), `${c.paidCount} из ${c.n}`, num(c.overdue), c.overdueDays || '', c.next ? `${dShort(c.next.due)} · ${num(c.next.amt)}` : '—']),
  ['', '**Итого**', `${C.length} договоров`, '', '', '', '', '', `**${num(totalOut)}**`, '', `**${num(totalOverdue)}**`, '', '']])}

## Люди: группа, вердикт, подсказка

${t([['Человек', 'Группа', 'Всего должен', 'Просрочено', 'Вовремя', 'Опоздания за 6 мес.', 'Последние деньги', 'Обещание', 'Вердикт', 'Без взноса', 'Со взносом'], ['---', '---', '---:', '---:', '---', '---', '---', '---', '---', '---:', '---:'],
  ...groups.flatMap((g) => g.people.map((p) => { const v = V[p.pk]; const L = v.L; return [p.n, GROUPS[p.grp].t, num(p.total), num(p.overdue), `${p.N} из ${p.M}`, p.lates6.map((l) => `${dShort(l.due)} +${l.days} дн.`).join(', ') || '—', p.last ? `${dShort(p.last.d)} · ${num(p.last.amt)}${p.last.down ? ' (взнос)' : ''}` : '—', p.promise ? `${dShort(p.promise.d)}${p.promise.broken ? ' — сорвано' : ''}` : '—', v.title.replace(/ /g, ' '), L.kind === 'new' ? '—' : L.no != null ? num(L.no) : 'не советуем', L.kind === 'new' ? 'на усмотрение' : num(L.with)]; }))])}

Группы: ${groups.map((g) => `${g.t} — ${g.people.length}`).join(', ')}; всего ${listed.length} чел. (${active.length} с открытыми договорами).
У людей из «Сейчас просрочено» подсказка в карточке идёт под заголовком «Сейчас — ничего нового, пока не закроет просрочку. Когда закроет:» — значения в таблице относятся к этому «когда закроет».

## «Сегодня» (4 числа)

| Показатель | Формула | Значение |
|---|---|---:|
| Пришло сегодня | все деньги, принятые 15.11 | ${num(receivedToday)} |
| (мелко) по графику на сегодня | Σ платежей со сроком 15.11 | ${num(planToday)} = оплачено ${num(paidTodaySched)} + ждём ${num(waitToday)} |
| Ждём сегодня | неоплаченные части платежей со сроком 15.11 | ${num(waitToday)} · ${waitP.length} чел. (${waitP.map((p) => `${first(p.pk)} ${num(p.todayDue - p.todayPaid)}`).join(', ')}) |
| Просрочено, всего | Σ просрочки по людям | ${num(totalOverdue)} · ${latePeople.length} чел. |
| Ближайшие 7 дней | платежи со сроком 16–22.11 | ${num(weekSum)} · ${weekPeople} чел. (${weekRows.map((r) => `${dShort(r.d)} ${first(r.pk)} ${num(r.amt)}`).join(', ')}) |

## Отчёт за ноябрь

| Показатель | Значение |
|---|---|
| Собрали по графику (сроки 1–14.11) | ${num(collectedPaid)} из ${num(collectedPlan)} = ${collectedPct} % (${novPast.map((i) => `${first(i.pk)} ${dShort(i.due)}: ${num(i.paid)} из ${num(i.amt)}`).join('; ')}) |
| Пришло в ноябре | ${num(novIn)} = платежи ${num(novInSched)} + взносы ${num(novInDown)} |
| Просрочено на сегодня | ${num(totalOverdue)} = ${buckets.map((b) => `${b.k} ${num(b.amt)}`).join(' + ')}; за ноябрь ${num(overdueNov)}, раньше ${num(overdueOld)} |
| Просрочено месяц назад (утро 15.10) | ${num(agoOverdue.amt)} · ${agoOverdue.people} чел. |
| Ждём до 30.11 | ${num(novWait)}, из них у людей с просрочкой ${num(novWaitLate)} |
| Должны магазину | ${num(totalOut)} · выдано ${novIssued.length} (${novIssued.map((c) => `${c.item}, в рассрочку ${num(c.fin)}`).join('; ')}) · закрыто ${novClosed} |
| Сходимость ноября | по графику ${num(novPlan)} = оплачено ${num(novPaid)} + ждём ${num(novWait)} + просрочено за ноябрь ${num(novOverdue)} ✓ |

## Заявки: «после покупки»

${t([['Кто', 'Товар', 'Цена', 'Взнос', 'В рассрочку', 'Платёж × мес.', 'Сейчас осталось', 'Будет должен', 'Сейчас в месяц', 'Будет в месяц', 'Просрочка', 'Подсказка'], ['---', '---', '---:', '---:', '---:', '---', '---:', '---:', '---:', '---:', '---:', '---'],
  ...APPS.map((a) => [a.p.n, a.item, num(a.price), num(a.down), num(a.fin), `${num(a.m)} × ${a.n - 1} + ${num(a.last)}`, num(a.p.total), `${num(a.after.total)} = ${num(a.p.total)} + ${num(a.fin)}`, num(a.p.monthly), `${num(a.after.monthly)} = ${[...a.cur.map((x) => num(x.m)), num(a.m)].join(' + ')}`, num(a.p.overdue), a.fits === true ? 'в пределах' : a.fits === false ? 'сначала просрочка' : 'на усмотрение'])])}

## Исправленные ошибки макета «Люди»

- Руслан и Хава: «след. 11 дек.» / «след. 15 дек.» → «ждём сегодня 3 000 / 7 100» (условие \`>=\`).
- Беслан: «10 из 11 вовремя» → «${PP.beslan.N} из ${PP.beslan.M}» (неоплаченный 5 нояб. входит в M).
- Мадина и Муса: «опаздывает» → группа «Бывают опоздания (за последние 6 мес.)» и факт «${lateText(PP.madina, PP.madina.lates6)}», «${lateText(PP.musa, PP.musa.lates6)}».
- Справа в строке — сумма по состоянию с подписью («просрочено», «ждём сегодня», «следующий», «оплатил сегодня»), «всего должен» — только как «осталось X из Y».
- Кнопка «весь долг» убрана; в карточке — «Получить сейчас» с составом и кнопка «Принять ${num(PP.beslan.overdue)}».
- У каждой заявки — «после покупки будет должен X, в месяц Y» с составом; у Заремы — «и сначала просрочка».
- Отчёт месяца: главная цифра «собрали по графику ${num(collectedPaid)} из ${num(collectedPlan)}», периоды не смешаны.
- «Под риском» и «у них 645 260» не показываем; вместо этого «Должны магазину» и «Из них просрочено».
- Дни недели — по настоящему календарю (раньше были сдвинуты под «субботу»).
`;
writeFileSync(`${OUT}/CHECK.md`, check);
console.log('ok', Object.keys(SCREENS).join(', '), '| должны', totalOut, '| просрочено', totalOverdue, '| группы', groups.map((g) => `${g.k}:${g.people.length}`).join(' '));
