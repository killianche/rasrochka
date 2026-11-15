// Build script: вариант UX «Люди · 1 · По сроку» (srok) на дизайне «Ночной сейф».
// Список покупателей — лента по следующему событию. Числа — из одной модели данных ниже, сверка — в CHECK.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/srok';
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

const dock = (active, badge = 3) => {
  const items = [
    ['today', 'Сегодня', '1-today.html'],
    ['inbox', 'Заявки', '2-applications.html'],
    ['users', 'Покупатели', '3-people.html'],
    ['grid', 'Ещё', '6-report.html'],
  ];
  return `<nav class="dockwrap" aria-label="Разделы"><div class="dock">${items
    .map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(k, 22)}${k === 'inbox' && badge ? `<span class="badge">${badge}</span>` : ''}<span>${l}</span></a>`)
    .join('')}</div><button class="paybtn" aria-label="Принять платёж">${ic('ruble', 22, 1.9)}<span>Принять</span></button></nav>`;
};

const page = (title, css, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b0b0d"><title>${title}</title>
<style>${CSS}${css}</style></head><body>${body}</body></html>`;


// =====================================================================
// ДАННЫЕ: люди, договоры, платежи. Всё на экранах считается отсюда.
// =====================================================================
const TODAY = '2026-11-15';
const dt = (s) => new Date(s + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, k) => iso(new Date(dt(s).getTime() + k * 864e5));
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);
const daysBetween = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const addMonths = (s, k) => {
  const [y, m, d] = s.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + k, d)));
};
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const MI = ['январём', 'февралём', 'мартом', 'апрелем', 'маем', 'июнем', 'июлем', 'августом', 'сентябрём', 'октябрём', 'ноябрём', 'декабрём'];
const MSN = ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WDL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
// Настоящий календарь: 15.11.2026 — воскресенье, 16.11 — понедельник.
const wd = (s) => WD[dt(s).getUTCDay()];
assert.equal(WDL[dt(TODAY).getUTCDay()], 'воскресенье', '15.11.2026 должно быть воскресеньем');
assert.equal(wd(TOMORROW), 'пн');
const mon = (s) => dt(s).getUTCMonth();
const dLong = (s) => `${dt(s).getUTCDate()} ${MG[mon(s)]}`;
const dShort = (s) => `${dt(s).getUTCDate()} ${MS[mon(s)]}`;
const dYear = (s) => `${dLong(s)} ${dt(s).getUTCFullYear()}`;
const relDay = (d) => (d === TODAY ? 'сегодня' : d === TOMORROW ? 'завтра' : d === YESTERDAY ? 'вчера' : dShort(d));
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Сотрудники — всегда с ролью, чтобы не путать с покупателями.
const STAFF = {
  tim: ['Тимур Евлоев', 'владелец', 'm'],
  ibr: ['Ибрагим Тумгоев', 'продавец', 'm'],
  lui: ['Луиза Гагиева', 'продавец', 'f'],
  ahm: ['Ахмед Барахоев', 'кассир', 'm'],
};
const who = (k) => `${STAFF[k][0].split(' ')[0]} (${STAFF[k][1]})`;

// Покупатели. closed — закрытые договоры (n платежей, lates — дни опозданий).
// promise — обещание принести деньги: срок d, сумма, когда и кому сказал(а).
const PEOPLE = {
  zarema: { n: 'Зарема Евлоева', g: 'f', ph: '+7 928 094-17-52', since: 2025,
    closed: [{ item: 'Xiaomi Redmi Note 12', span: 'март–сент. 2025', n: 6, lates: [5, 12] }] },
  magomed: { n: 'Магомед Белхароев', g: 'm', ph: '+7 928 512-33-08', since: 2026, closed: [] },
  hadizhat: { n: 'Хадижат Мутальева', g: 'f', ph: '+7 938 220-64-11', since: 2026, closed: [],
    promise: { d: '2026-11-16', amt: 4200, on: '2026-11-12', by: 'lui', how: 'в WhatsApp' } },
  beslan: { n: 'Беслан Цечоев', g: 'm', ph: '+7 928 731-40-17', since: 2024,
    promise: { d: '2026-11-20', amt: 6000, on: '2026-11-15', t: '11:20', by: 'ibr', how: 'по телефону', upto: true },
    closed: [
      { item: 'Телевизор Samsung 50″', span: 'март–сент. 2024', n: 6, lates: [] },
      { item: 'Микроволновка LG', span: 'янв.–май 2025', n: 4, lates: [] },
    ] },
  fatima: { n: 'Фатима Плиева', g: 'f', ph: '+7 928 640-18-90', since: 2026, closed: [],
    promise: { d: '2026-11-14', amt: 2200, on: '2026-11-08', by: 'ahm', how: 'в магазине' } },
  ruslan: { n: 'Руслан Галаев', g: 'm', ph: '+7 928 301-77-45', since: 2026, closed: [] },
  hava: { n: 'Хава Аушева', g: 'f', ph: '+7 928 455-02-36', since: 2026, closed: [] },
  islam: { n: 'Ислам Котиев', g: 'm', ph: '+7 938 017-55-20', since: 2025, closed: [{ item: 'Телевизор LG 43″', span: '2025', n: 8, lates: [] }] },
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
      { item: 'Samsung Galaxy A54', span: '2024', n: 10, lates: [] },
      { item: 'Холодильник Indesit', span: '2025', n: 6, lates: [] },
    ] },
  adam: { n: 'Адам Газиков', g: 'm', ph: '+7 928 584-12-70', since: 2026, closed: [] },
  maryam: { n: 'Марьям Оздоева', g: 'f', ph: '+7 938 431-66-02', since: 2026, closed: [] },
};
const gx = (pk, m, f) => (PEOPLE[pk].g === 'f' ? f : m);
const ini = (n) => n.split(' ').map((w) => w[0]).join('');
const first = (k) => PEOPLE[k].n.split(' ')[0];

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
  // Муса: договор с марта (в макете «Люди» был с мая) — теперь закрывает через 2 платежа и просит новый товар.
  ['Т-000007', 'musa', 'Телевизор LG 43″', 'm-appl', 32000, 5000, 9, '2026-03-21', [['2026-04-21', 3000, 'наличные', 'ahm'], ['2026-05-21', 3000, 'наличные', 'ahm'], ['2026-06-21', 3000, 'наличные', 'ahm'], ['2026-07-21', 3000, 'наличные', 'ahm'], ['2026-08-24', 3000, 'наличные', 'ahm'], ['2026-09-21', 3000, 'наличные', 'ahm'], ['2026-10-21', 3000, 'наличные', 'ahm']]],
  ['Т-000011', 'amina', 'Шкаф-купе «Лофт», 2,4 м', 'm-furn', 42000, 6000, 6, '2026-08-22', [['2026-09-22', 6000, 'перевод', 'lui'], ['2026-10-22', 6000, 'перевод', 'lui']]],
  ['Т-000016', 'yusup', 'Ноутбук Lenovo IdeaPad', 'm-phone', 64990, 10000, 10, '2026-09-28', [['2026-10-28', 5500, 'перевод', 'ibr']]],
  ['Т-000018', 'petimat', 'Кондиционер Haier', 'm-appl', 38000, 8000, 6, '2026-10-03', [['2026-11-03', 5000, 'наличные', 'ahm']]],
];

// Помесячная сумма: делим остаток после взноса, округляем вверх до 100 ₽; последний платёж добирает разницу.
const split = (fin, n) => {
  const m = Math.ceil(fin / n / 100) * 100;
  return { m, last: fin - m * (n - 1) };
};
const stamp = (p) => p.d + ' ' + (p.t || '').padStart(5, '0');

const calc = ([id, pk, item, skin, price, down, n, start, rawPays]) => {
  const fin = price - down;
  const { m, last } = split(fin, n);
  assert(last > 0 && last <= m, `${id}: последний платёж ${last}`);
  const inst = Array.from({ length: n }, (_, i) => ({ k: i + 1, due: addMonths(start, i + 1), amt: i === n - 1 ? last : m, paid: 0, paidOn: null, parts: [] }));
  const pays = [];
  if (down) pays.push({ d: start, amt: down, how: 'наличные', by: 'ahm', down: true });
  for (const [d, amt, how, by, t] of rawPays) pays.push({ d, amt, how, by, t });
  for (const p of pays.filter((x) => !x.down)) {
    let left = p.amt;
    for (const i of inst) {
      if (left <= 0) break;
      const need = i.amt - i.paid;
      if (need <= 0) continue;
      const x = Math.min(need, left);
      i.paid += x; left -= x; i.parts.push({ ...p, x });
      if (i.paid === i.amt) i.paidOn = p.d;
    }
    assert.equal(left, 0, `${id}: принято больше цены`);
  }
  const paidTotal = sum(pays, (p) => p.amt);
  const remaining = price - paidTotal; // «осталось заплатить» = цена − всё принятое
  assert.equal(remaining, sum(inst, (i) => i.amt - i.paid), `${id}: остаток ≠ график`);
  const lateInst = inst.filter((i) => i.due < TODAY && i.paid < i.amt);
  const overdue = sum(lateInst, (i) => i.amt - i.paid);
  const overdueDays = lateInst.length ? daysBetween(lateInst[0].due, TODAY) : 0;
  const todayInst = inst.find((i) => i.due === TODAY) || null;
  const todayLeft = todayInst ? todayInst.amt - todayInst.paid : 0;
  // ИСПРАВЛЕНО (макет «Люди», build.mjs:294 — `due > TODAY`): следующий платёж — ближайший неоплаченный со сроком сегодня или позже.
  const next = inst.find((i) => i.due >= TODAY && i.paid < i.amt) || null;
  const after = inst.find((i) => i.due > TODAY && i.paid < i.amt) || null;
  // «Вовремя N из M»: M — платежи, срок которых прошёл (+ сегодняшние, если уже оплачены), N — оплачены полностью не позже срока.
  const elapsed = inst.filter((i) => i.due < TODAY || (i.due === TODAY && i.paid === i.amt));
  const onTime = elapsed.filter((i) => i.paid === i.amt && i.paidOn <= i.due).length;
  const lates = inst.filter((i) => i.paidOn && i.paidOn > i.due).map((i) => daysBetween(i.due, i.paidOn));
  const paidCount = inst.filter((i) => i.paid === i.amt).length;
  const left = n - paidCount;
  const lastPay = [...pays].sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0] || null;
  return { id, pk, item, skin, price, down, n, start, fin, m, last, inst, pays, paidTotal, remaining, lateInst, overdue, overdueDays, todayInst, todayLeft, next, after, elapsed, onTime, lates, paidCount, left, lastPay };
};
const C = RAW.map(calc);

// Человек = сумма по его открытым договорам.
const person = (pk) => {
  const p = PEOPLE[pk];
  const cs = C.filter((c) => c.pk === pk);
  const total = sum(cs, (c) => c.remaining);
  const price = sum(cs, (c) => c.price);
  const overdue = sum(cs, (c) => c.overdue);
  const days = Math.max(0, ...cs.map((c) => c.overdueDays));
  const todayCs = cs.filter((c) => c.todayInst);
  const todayAmt = sum(todayCs, (c) => c.todayInst.amt);
  const todayLeft = sum(cs, (c) => c.todayLeft);
  const todayPaid = todayAmt - todayLeft;
  const todayT = cs.flatMap((c) => c.pays).find((x) => x.d === TODAY)?.t || null;
  // Следующий платёж после сегодняшнего дня (для тех, кто сегодня уже заплатил, и для «платит нормально»).
  const nexts = cs.map((c) => c.next).filter(Boolean);
  const nextDue = nexts.length ? nexts.map((i) => i.due).sort()[0] : null;
  const nextAmt = sum(nexts.filter((i) => i.due === nextDue), (i) => i.amt - i.paid);
  const nextC = cs.find((c) => c.next && c.next.due === nextDue) || null;
  const closedPays = sum(p.closed, (x) => x.n);
  const closedOn = sum(p.closed, (x) => x.n - x.lates.length);
  const M = closedPays + sum(cs, (c) => c.elapsed.length);
  const N = closedOn + sum(cs, (c) => c.onTime);
  const allLates = p.closed.flatMap((x) => x.lates).concat(cs.flatMap((c) => c.lates));
  const unpaidElapsed = sum(cs, (c) => c.lateInst.length);
  // Метка поведения: опоздания за последние 6 оплаченных платежей.
  const recent = cs.flatMap((c) => c.inst.filter((i) => i.due <= TODAY && i.paid === i.amt)).sort((a, b) => (a.due < b.due ? -1 : 1)).slice(-6);
  const recentLate = recent.some((i) => i.paidOn > i.due);
  const lastPay = cs.flatMap((c) => c.pays).sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0] || null;
  const monthly = sum(cs.filter((c) => c.remaining > 0), (c) => c.m);
  const promise = p.promise ? { ...p.promise, broken: p.promise.d < TODAY && overdue > 0 } : null;
  let state;
  if (overdue) state = promise ? 'promised' : 'late';
  else if (todayLeft) state = 'today';
  else if (todayCs.length) state = 'paidToday';
  else if (M === 0) state = 'new';
  else state = 'ok';
  const beh = M === 0 ? { w: 'новый', cls: 'mute', icon: 'userPlus' } : recentLate ? { w: 'бывают опоздания', cls: 'amber', icon: 'clock' } : { w: 'платит вовремя', cls: 'sage', icon: 'check' };
  const soon = !overdue && M > 0 && cs.every((c) => c.left <= 2);
  return { pk, ...p, cs, total, price, overdue, days, todayCs, todayAmt, todayLeft, todayPaid, todayT, nextDue, nextAmt, nextC, M, N, allLates, unpaidElapsed, lastPay, monthly, promise, state, beh, soon };
};
const activeKeys = [...new Set(C.map((c) => c.pk))];
const P_ = Object.fromEntries(activeKeys.map((k) => [k, person(k)]));
const peopleAll = Object.values(P_);

// Лента «Покупатели»: Просрочено → Обещали → (ждут взноса/подписи) → по дате платежа → свёрнутые «Скоро закроют», «Закрыли».
const lateAll = peopleAll.filter((p) => p.overdue);
const latePlain = lateAll.filter((p) => !p.promise).sort((a, b) => b.days - a.days || b.overdue - a.overdue);
const promised = lateAll.filter((p) => p.promise).sort((a, b) => (a.promise.d < b.promise.d ? -1 : 1));
const dated = peopleAll.filter((p) => !p.overdue);
const dateKey = (p) => (p.state === 'today' || p.state === 'paidToday' ? TODAY : p.nextDue);
const ORD = { today: 0, paidToday: 1, new: 2, ok: 2 };
dated.sort((a, b) => (dateKey(a) < dateKey(b) ? -1 : dateKey(a) > dateKey(b) ? 1 : ORD[a.state] - ORD[b.state]));
const dateGroups = [];
for (const p of dated) {
  const d = dateKey(p);
  const g = dateGroups.find((x) => x.d === d);
  if (g) g.ps.push(p); else dateGroups.push({ d, ps: [p] });
}
const soonPeople = peopleAll.filter((p) => p.soon);
assert.equal(latePlain.length + promised.length + dated.length, peopleAll.length, 'лента: каждый человек ровно в одном разделе');
const totalOut = sum(peopleAll, (p) => p.total); // должны магазину
assert.equal(totalOut, sum(C, (c) => c.remaining));
const totalOverdue = sum(lateAll, (p) => p.overdue);
const latePlainSum = sum(latePlain, (p) => p.overdue);
const promisedSum = sum(promised, (p) => p.overdue);
assert.equal(latePlainSum + promisedSum, totalOverdue);

// Оформление: подписали, но нет взноса; одобрили, но не подписали.
const PENDING = [
  { pk: 'adam', item: 'Samsung Galaxy S24, 128 ГБ', short: 'Galaxy S24', down: 8000, on: '2026-11-13', need: 'down' },
  { pk: 'maryam', item: 'Холодильник Bosch KGN39', short: 'Холодильник', down: 0, on: '2026-11-14', need: 'sign' },
];
// Закрыли все договоры — кандидаты на новую покупку.
const CLOSED_PEOPLE = [
  { n: PEOPLE.aslan.n, item: 'Холодильник Indesit', y: 2025, pays: 16, lates: 0 },
  { n: 'Марем Албакова', item: 'Стиральная машина Bosch', y: 2026, pays: 6, lates: 0 },
  { n: 'Тамерлан Цороев', item: 'Телевизор Xiaomi 50″', y: 2026, pays: 8, lates: 1 },
  { n: 'Лиза Кодзоева', item: 'Пылесос Dyson V8', y: 2026, pays: 6, lates: 0 },
  { n: 'Хамзат Мержоев', item: 'iPhone 13, 128 ГБ', y: 2026, pays: 10, lates: 0 },
  { n: 'Рукият Келигова', item: 'Духовой шкаф Gorenje', y: 2025, pays: 4, lates: 0 },
  { n: 'Ильяс Хашагульгов', item: 'Ноутбук ASUS', y: 2025, pays: 8, lates: 2 },
];

// ---------- Сегодня ----------
const todayPeople = peopleAll.filter((p) => p.todayCs.length);
const planToday = sum(todayPeople, (p) => p.todayAmt);
const receivedToday = sum(C.flatMap((c) => c.pays).filter((x) => x.d === TODAY), (x) => x.amt);
const paidSchedToday = sum(todayPeople, (p) => p.todayPaid);
assert.equal(receivedToday, paidSchedToday, 'сегодня пришли только платежи по графику');
const waitToday = sum(todayPeople, (p) => p.todayLeft);
assert.equal(planToday, paidSchedToday + waitToday);
const waitPeople = todayPeople.filter((p) => p.todayLeft);
const paidPeople = todayPeople.filter((p) => !p.todayLeft);
const over30 = lateAll.filter((p) => p.days > 30);
const week = Array.from({ length: 7 }, (_, i) => {
  const d = addDays(TODAY, i + 1);
  const rows = [];
  for (const c of C) for (const x of c.inst) if (x.due === d && x.paid < x.amt) rows.push({ pk: c.pk, c, i: x, a: x.amt - x.paid });
  return { d, rows };
}).filter((w) => w.rows.length);
const weekSum = sum(week.flatMap((w) => w.rows), (r) => r.a);
const weekPeople = new Set(week.flatMap((w) => w.rows.map((r) => r.pk))).size;

// ---------- Отчёт за ноябрь ----------
const allInst = C.flatMap((c) => c.inst.map((i) => ({ ...i, c })));
const inMonth = (d, mm) => d.slice(0, 7) === mm;
const pastNov = allInst.filter((i) => i.due >= '2026-11-01' && i.due < TODAY);
const planPast = sum(pastNov, (i) => i.amt);
const collPast = sum(pastNov, (i) => i.paid);
const octInst = allInst.filter((i) => inMonth(i.due, '2026-10'));
const octPlan = sum(octInst, (i) => i.amt);
const octColl = sum(octInst, (i) => sum(i.parts.filter((x) => x.d <= '2026-10-31'), (x) => x.x));
const novPays = C.flatMap((c) => c.pays.map((p) => ({ ...p, c }))).filter((p) => inMonth(p.d, '2026-11'));
const novIn = sum(novPays, (p) => p.amt);
const novInDown = sum(novPays.filter((p) => p.down), (p) => p.amt);
const novInPays = novIn - novInDown;
const novWaitInst = allInst.filter((i) => i.due >= TODAY && i.due <= '2026-11-30' && i.paid < i.amt);
const novWait = sum(novWaitInst, (i) => i.amt - i.paid);
const novWaitLate = sum(novWaitInst.filter((i) => P_[i.c.pk].overdue), (i) => i.amt - i.paid);
const novWaitLatePeople = [...new Set(novWaitInst.filter((i) => P_[i.c.pk].overdue).map((i) => i.c.pk))];
const novPlan = sum(allInst.filter((i) => inMonth(i.due, '2026-11')), (i) => i.amt);
const novPaidAll = sum(allInst.filter((i) => inMonth(i.due, '2026-11')), (i) => i.paid);
const lateInstAll = allInst.filter((i) => i.due < TODAY && i.paid < i.amt);
const overdueNov = sum(lateInstAll.filter((i) => inMonth(i.due, '2026-11')), (i) => i.amt - i.paid);
const overdueOld = totalOverdue - overdueNov;
const BUCKETS = [
  ['до 2 недель', (d) => d <= 14],
  ['15–30 дней', (d) => d > 14 && d <= 30],
  ['больше месяца', (d) => d > 30],
].map(([w, f]) => { const ps = lateAll.filter((p) => f(p.days)); return { w, ps, a: sum(ps, (p) => p.overdue) }; });
const issuedNov = C.filter((c) => inMonth(c.start, '2026-11'));
// Сверка с FINANCE.md §4.4 (числа не зависят от сдвига договора Мусы).
assert.equal(planPast, 28600); assert.equal(collPast, 7200);
assert.equal(novIn, 26690); assert.equal(novInPays, 23700); assert.equal(novInDown, 2990);
assert.equal(novWait, 59600); assert.equal(novWaitLate, 16000);
assert.equal(overdueNov, 21400); assert.equal(overdueOld, 22000);
assert.equal(totalOverdue, 43400); assert.equal(planToday, 26600); assert.equal(receivedToday, 16500); assert.equal(waitToday, 10100);
assert.equal(weekSum, 28000); assert.equal(weekPeople, 5);
assert.equal(novPlan, novPaidAll + novWait + overdueNov, 'ноябрь: по графику = оплачено + ждём + просрочено за ноябрь');
assert.equal(sum(BUCKETS, (b) => b.a), totalOverdue, 'раскладка просрочки по срокам');
assert.equal(P_.beslan.N, 10); assert.equal(P_.beslan.M, 12);

// ---------- Заявки ----------
const APPS = [
  { pk: 'zarema', t: 'сегодня, 11:05', by: 'ibr', item: 'Пылесос Dyson V15', price: 54990, down: 5000, n: 6, confirm: true },
  { pk: 'aslan', t: 'сегодня, 10:42', by: 'lui', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12 },
  { pk: 'musa', t: 'вчера, 18:30', by: 'ibr', item: 'Холодильник LG GA-B509', price: 58900, down: 8900, n: 10 },
].map((a) => ({ ...a, ...split(a.price - a.down, a.n), fin: a.price - a.down, now: P_[a.pk] || null, end: addMonths(TODAY, a.n) }));
for (const a of APPS) {
  assert.equal(a.m * (a.n - 1) + a.last, a.fin, `заявка ${a.pk}`);
  a.afterTotal = (a.now ? a.now.total : 0) + a.fin;
  a.afterMonthly = (a.now ? a.now.monthly : 0) + a.m;
}

// =====================================================================
// ОБЩИЕ КУСКИ: строка покупателя (одна на всех экранах)
// =====================================================================
const baseCSS = `
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(255,255,255,.08);color:var(--tx)}
.av.coral{background:rgba(242,145,127,.13);color:#f6b0a3}
.av.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.av.amber{background:rgba(232,185,100,.13);color:#efc57a}
.av.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.st{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:500;white-space:nowrap}
.st.coral{color:var(--coral)} .st.sage{color:var(--sage)} .st.amber{color:var(--amber)} .st.mute{color:var(--tx2)}
.list{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:2px 0}
.list.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.list.pr{background:linear-gradient(170deg,#1d1713,#15110e);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(232,185,100,.22)}
.sub2{margin:-4px 4px 12px;font-size:13px;color:var(--tx2);line-height:1.4}
.sub2 b{color:var(--tx);font-weight:500}
/* строка покупателя */
.prow{display:flex;gap:12px;padding:13px 16px 14px;align-items:flex-start}
.prow .bd{flex:1;min-width:0}
.prow .r1,.prow .r2{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.prow .r1 .n,.prow .r2 .p{min-width:0;flex:1}
.prow .r1 .a,.prow .r2 .k{flex:none}
.prow+.prow,.dh+.prow{border-top:1px solid var(--line)}
.list.lt .prow+.prow{border-top-color:rgba(242,145,127,.10)}
.list.pr .prow+.prow{border-top-color:rgba(232,185,100,.10)}
.prow .av{margin-top:1px}
.prow .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3}
.prow .a{text-align:right;font-size:16px;font-weight:500;line-height:1.3}
.prow .a .cur{font-size:14px;margin-left:1px}
.prow .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.prow .k{text-align:right;font-size:12.5px;color:var(--tx2);margin-top:3px;white-space:nowrap;display:flex;align-items:center;justify-content:flex-end;gap:4px}
.prow .k.coral{color:var(--coral)} .prow .k.sage{color:var(--sage)} .prow .k.amber{color:var(--amber)}
.prow .a.coral{color:#f7a99a} .prow .a.sage{color:#bfe0c9}
.prow .rest{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:12.5px;color:var(--tx2);white-space:nowrap}
.prow .rest,.prow .last{}
.prow .rest b{color:var(--tx);font-weight:500}
.bar{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.10);position:relative;overflow:hidden;min-width:40px}
.bar b{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.prow .last{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:7px;font-size:12.5px;color:var(--tx2)}
.prow .last .dot{width:3px;height:3px;border-radius:50%;background:var(--tx3)}
.tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;font-size:12px;font-weight:500;white-space:nowrap}
.tag.coral{background:rgba(242,145,127,.15);color:#f8ae9f;box-shadow:inset 0 0 0 1px rgba(242,145,127,.35)}
.tag.amber{background:rgba(232,185,100,.13);color:#efc57a}
.tag.sage{background:rgba(147,201,165,.12);color:#a6d6b6}
.tag.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.tag.mute{background:rgba(255,255,255,.07);color:var(--tx2)}
.dh{display:flex;justify-content:space-between;align-items:baseline;padding:12px 16px 4px;font-size:12.5px;color:var(--tx2)}
.dh b{color:var(--tx);font-weight:500;font-size:13.5px}
.dh:first-child{padding-top:10px}
.prow+.dh{border-top:1px solid var(--line);margin-top:0}
.fold{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);margin-top:10px}
.fold .l{flex:1;min-width:0}
.fold .n{font-size:15px;font-weight:500;display:flex;gap:8px;align-items:baseline}
.fold .n .c{font-size:13px;color:var(--tx2);font-weight:400}
.fold .p{font-size:13px;color:var(--tx2);margin-top:3px;line-height:1.4}
.fold .ch{color:var(--tx3);transform:rotate(90deg);display:grid}
.fold .ib{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none}
.fold .ib.brass{background:rgba(220,187,130,.12);color:var(--brass)}
.fold .ib.sage{background:rgba(147,201,165,.12);color:var(--sage)}
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px;gap:10px}
.crumb{flex:1;font-size:14px;color:var(--tx2)}
`;

const cur = '<span class="cur">₽</span>';
const amtHTML = (n) => `${num(n)} ${cur}`;
const HREF = { beslan: '4-person.html', leila: '5-person-calm.html' };

// Главная цифра справа — по состоянию (FINANCE.md §2). Под ней всегда подпись.
const mainOf = (P) => {
  switch (P.state) {
    case 'late':
    case 'promised':
      return P.todayLeft
        ? { a: P.overdue + P.todayLeft, k: `получить · ${P.days} дн.`, cls: 'coral', icon: 'alert' }
        : { a: P.overdue, k: `просрочено · ${P.days} дн.`, cls: 'coral', icon: 'alert' };
    case 'today': return { a: P.todayLeft, k: 'к оплате сегодня', cls: '', short: 'сегодня' };
    case 'paidToday': return { a: P.todayPaid, k: `принято в ${P.todayT}`, cls: 'sage', icon: 'check' };
    case 'new': return { a: P.nextAmt, k: `первый · ${relDay(P.nextDue)}`, cls: '' };
    default: return { a: P.nextAmt, k: `следующий · ${relDay(P.nextDue)}`, cls: '' };
  }
};
// Этап: номер платежа (или «2 договора») и товар.
const stageOf = (P) => {
  if (P.cs.length > 1) {
    const cn = `${P.cs.length} ${plural(P.cs.length, 'договор', 'договора', 'договоров')}`;
    if (P.todayCs.length === 1) { const c = P.todayCs[0]; return `${cn} · платёж ${c.todayInst.k} из ${c.n} · ${c.item}`; }
    if (P.todayCs.length > 1) return `${cn} · ${P.todayCs.length} платежа · ${P.todayCs.map((c) => c.item.split(',')[0]).join(', ')}`;
    return `${cn} · ${P.cs.map((c) => c.item.split(',')[0]).join(', ')}`;
  }
  const c = P.cs[0];
  let s;
  if (c.overdue) {
    const ks = c.lateInst.map((i) => i.k);
    s = ks.length > 1 ? `платежи ${ks[0]}–${ks[ks.length - 1]} из ${c.n}` : `платёж ${ks[0]} из ${c.n}`;
  } else if (c.todayInst) s = `платёж ${c.todayInst.k} из ${c.n}`;
  else s = `платёж ${c.next.k} из ${c.n}`;
  return `${s} · ${c.item}`;
};
const promiseTag = (P) => {
  const pr = P.promise;
  if (!pr) return '';
  const said = gx(P.pk, 'обещал', 'обещала');
  if (pr.broken) return `<span class="tag coral">${ic('alert', 12, 2.2)}${said} ${dShort(pr.d)} — не ${gx(P.pk, 'принёс', 'принесла')}</span>`;
  return `<span class="tag amber">${ic('clock', 12, 2.2)}${said} ${pr.upto ? 'до ' : ''}${dShort(pr.d)}${pr.d === TOMORROW ? ' · завтра' : pr.d === TODAY ? ' · сегодня' : ''}</span>`;
};
const lastText = (P) => {
  const lp = P.lastPay;
  if (!lp) return 'ещё не платил';
  if (lp.down && P.M === 0) return `${gx(P.pk, 'внёс', 'внесла')} взнос ${relDay(lp.d)} · ${num(lp.amt)}`;
  return `${gx(P.pk, 'оплатил', 'оплатила')} ${relDay(lp.d)} · ${num(lp.amt)}${lp.down ? ' взнос' : ''}`;
};
const prow = (P) => {
  const m = mainOf(P);
  const avc = P.overdue ? 'coral' : P.beh.cls === 'mute' ? '' : P.beh.cls;
  const tags = [];
  if (P.promise) tags.push(promiseTag(P));
  if (!P.overdue) tags.push(`<span class="st ${P.beh.cls}">${ic(P.beh.icon, 12, 2.2)}${P.beh.w}</span>`);
  if (P.soon) tags.push(`<span class="tag brass">скоро ${gx(P.pk, 'закроет', 'закроет')}</span>`);
  const paidShare = pct(P.price - P.total, P.price);
  return `<a class="prow" href="${HREF[P.pk] || '#'}">
    <span class="av ${avc}">${ini(P.n)}</span>
    <span class="bd">
    <span class="r1"><span class="n">${P.n}</span><span class="a num ${m.cls}">${amtHTML(m.a)}</span></span>
    <span class="r2"><span class="p">${stageOf(P)}</span><span class="k ${m.cls}">${m.icon ? ic(m.icon, 12, 2.2) : ''}${m.short || m.k}</span></span>
    <span class="rest"><span>осталось <b class="num">${num(P.total)}</b> из <span class="num">${num(P.price)}</span></span><i class="bar" aria-label="оплачено ${paidShare}%"><b style="width:${paidShare}%"></b></i></span>
    <span class="last"><span>${lastText(P)}</span>${tags.join('')}</span>
    </span>
  </a>`;
};
const dayHead = (d, right = '') => {
  const lbl = d === TODAY ? '<b>Сегодня</b> · ' : d === TOMORROW ? '<b>Завтра</b> · ' : '';
  return `<div class="dh"><span>${lbl}${lbl ? `${wd(d)}, ${dShort(d)}` : `<b>${wd(d)}, ${dShort(d)}</b>`}</span><span>${right}</span></div>`;
};

// =====================================================================
// 1. СЕГОДНЯ — 4 числа и лента людей
// =====================================================================
const todayCSS = `
.day{position:relative;border-radius:20px;padding:20px 20px 18px;overflow:hidden;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.20),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.day .rw{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.day .rw b{color:var(--tx);font-weight:500}
.day .big{font-size:56px;line-height:1;font-weight:250;letter-spacing:-.03em;margin:14px 0 20px}
.day .big .cur{font-size:30px;margin-left:6px;color:var(--brass);font-weight:300}
.track{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-bottom:12px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.track i::after{content:"";position:absolute;right:-5px;top:-4px;width:12px;height:12px;border-radius:50%;background:#f0d7a6;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.tiles>a{border-radius:14px;padding:12px 12px 11px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);display:block}
.tiles .k{font-size:12.5px;color:var(--tx2);line-height:1.25;min-height:32px}
.tiles .v{font-size:17px;font-weight:500;margin-top:6px}
.tiles .v .cur{font-size:14px}
.tiles .v.cr{color:#f7a99a}
.tiles .s{font-size:12px;color:var(--tx3);margin-top:3px;line-height:1.3}
.tiles>a.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:inset 0 1px 0 rgba(242,145,127,.22)}
.note{display:flex;gap:7px;align-items:center;margin:-4px 4px 12px;font-size:13px;color:var(--tx2)}
.note svg{color:var(--brass);flex:none}
.wrow{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:12px;padding:11px 16px}
.wrow .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wrow .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wrow .a{font-size:15px;font-weight:500;text-align:right}
.wrow .a .cur{font-size:13px}
.wrow .k{font-size:12.5px;color:var(--tx2);text-align:right;margin-top:2px;white-space:nowrap}
.wrow+.wrow{border-top:1px solid var(--line)}
.dh+.wrow{border-top:1px solid var(--line)}
.wrow+.dh{border-top:1px solid var(--line)}
`;
const wrow = (r) => {
  const P = P_[r.pk];
  const firstPay = r.i.k === 1;
  return `<a class="wrow" href="${HREF[r.pk] || '#'}"><span><div class="n">${P.n}</div><div class="p">платёж ${r.i.k} из ${r.c.n} · ${P.beh.w} · ${r.c.item}</div></span><span><div class="a num">${amtHTML(r.a)}</div><div class="k">${firstPay ? 'первый платёж' : 'следующий'}</div></span></a>`;
};

const today = page('Сегодня', baseCSS + todayCSS, `
<main class="page">
  <header class="top">
    <div><h1>Сегодня</h1><div class="sub">${WDL[dt(TODAY).getUTCDay()]}, ${dLong(TODAY)}</div></div>
    <a class="monogram" href="6-report.html" aria-label="Магазин">ЭН</a>
  </header>

  <section class="day" aria-label="Деньги за день">
    <div class="rw"><span>Пришло сегодня</span><span>заплатили <b>${paidPeople.length} из ${todayPeople.length}</b> человек</span></div>
    <div class="big num">${num(receivedToday)}<span class="cur">₽</span></div>
    <div class="track" aria-label="по графику сегодня"><i style="width:${pct(paidSchedToday, planToday)}%"></i></div>
    <div class="rw"><span>из <b class="num">${rub(planToday)}</b> по графику на сегодня</span></div>
  </section>

  <section class="tiles" aria-label="Сводка">
    <a href="#wait"><div class="k">Ждём сегодня</div><div class="v num">${amtHTML(waitToday)}</div><div class="s">${waitPeople.length} ${plural(waitPeople.length, 'человек', 'человека', 'человек')}</div></a>
    <a href="#late" class="lt"><div class="k">Просрочено на сегодня</div><div class="v cr num">${amtHTML(totalOverdue)}</div><div class="s">${lateAll.length} человек</div></a>
    <a href="#week"><div class="k">Ближайшие 7 дней</div><div class="v num">${amtHTML(weekSum)}</div><div class="s">${dt(addDays(TODAY, 1)).getUTCDate()}–${dShort(addDays(TODAY, 7))}</div></a>
  </section>

  <div class="sh" id="wait"><h2>Ждём сегодня</h2><span class="meta">${waitPeople.length} ${plural(waitPeople.length, 'человек', 'человека', 'человек')}</span></div>
  <p class="note">${ic('bell', 14, 2)}Напоминание в WhatsApp ушло всем в 9:00 — второй раз не пишите.</p>
  <section class="list">${waitPeople.map(prow).join('')}</section>

  <div class="sh" id="late"><h2>Просрочено</h2><span class="meta">${lateAll.length} чел. · <b class="num coral">${rub(totalOverdue)}</b></span></div>
  <p class="sub2">Больше месяца — <b class="num">${rub(sum(over30, (p) => p.overdue))}</b> (${over30.map((p) => p.n.split(' ')[0]).join(', ')}). Сверху те, кто ничего не обещал, — им звонить; ниже — кто обещал и когда.</p>
  <section class="list lt">${latePlain.map(prow).join('')}</section>
  <section class="list pr" style="margin-top:10px">${promised.map(prow).join('')}</section>

  <div class="sh"><h2>Уже заплатили</h2><span class="meta">${paidPeople.length} ${plural(paidPeople.length, 'человек', 'человека', 'человек')} · <b class="num">${rub(paidSchedToday)}</b></span></div>
  <section class="list">${paidPeople.map(prow).join('')}</section>

  <div class="sh" id="week"><h2>Ближайшие 7 дней</h2><span class="meta">${weekPeople} чел. · <b class="num">${rub(weekSum)}</b></span></div>
  <section class="list">
    ${week.map((w) => dayHead(w.d) + w.rows.map(wrow).join('')).join('')}
  </section>
  <p class="sub2" style="margin-top:10px">Дни без платежей не показаны.</p>
</main>
${dock('today')}
`);

// =====================================================================
// 2. ЗАЯВКИ — у каждой «после покупки будет должен X, в месяц Y»
// =====================================================================
const appsCSS = `
.seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--s1);margin-bottom:6px}
.seg a{flex:1;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--tx2)}
.seg a.on{background:var(--s2);color:var(--tx);box-shadow:0 2px 8px -2px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07)}
.seg .c{font-size:12.5px;color:var(--brass)}
.app{position:relative;border-radius:var(--r);padding:16px;margin-top:12px;
  background:radial-gradient(100% 70% at 100% 0%,rgba(220,187,130,.08),transparent 55%),linear-gradient(170deg,#1a1b1f,#131417);
  box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(220,187,130,.22)}
.app.risk{box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(242,145,127,.35)}
.app .hd{display:flex;align-items:center;gap:12px}
.app .hd .l{flex:1;min-width:0}
.app .hd .n{font-size:17px;font-weight:500;letter-spacing:-.01em}
.app .hd .p{font-size:13px;color:var(--tx2);margin-top:2px}
.app .hd .t{font-size:12.5px;color:var(--tx3);align-self:flex-start;white-space:nowrap;text-align:right}
.ctx{margin-top:14px;border-radius:12px;padding:11px 13px;font-size:13.5px;line-height:1.4}
.ctx .k{display:flex;align-items:center;gap:7px;font-weight:500;font-size:14.5px}
.ctx .k .num{margin-left:auto}
.ctx .v{margin-top:4px;color:var(--tx2)}
.ctx .v b{color:var(--tx);font-weight:500}
.ctx.coral{background:rgba(242,145,127,.10);box-shadow:inset 0 0 0 1px rgba(242,145,127,.22)} .ctx.coral .k{color:#f6a798}
.ctx.sage{background:rgba(147,201,165,.08);box-shadow:inset 0 0 0 1px rgba(147,201,165,.14)} .ctx.sage .k{color:#a6d6b6}
.ctx.amber{background:rgba(232,185,100,.08);box-shadow:inset 0 0 0 1px rgba(232,185,100,.16)} .ctx.amber .k{color:#efc57a}
.app h3{font-size:17px;font-weight:500;letter-spacing:-.01em;margin-top:16px;line-height:1.25}
.app .how{font-size:13px;color:var(--tx2);margin-top:3px}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.terms>div{border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.04)}
.terms .k{font-size:12px;color:var(--tx2)}
.terms .v{font-size:17px;font-weight:500;margin-top:3px}
.terms .v.br{color:var(--brass)}
.terms .s{font-size:12px;color:var(--tx3);margin-top:2px}
.after{margin-top:12px;border-radius:12px;padding:4px 12px;box-shadow:inset 0 0 0 1px rgba(220,187,130,.22);background:rgba(220,187,130,.04)}
.after .h{font-size:12.5px;color:var(--brass);font-weight:500;padding:8px 0 2px}
.after .r{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:8px 0}
.after .r+.r{border-top:1px solid var(--line)}
.after .r .k{font-size:13.5px}
.after .r .s{font-size:12px;color:var(--tx2);margin-top:2px}
.after .r .v{font-size:16px;font-weight:500;white-space:nowrap;text-align:right}
.after .r .v.cr{color:#f7a99a}
.acts3{display:grid;grid-template-columns:48px 1fr 1.3fr;gap:8px;margin-top:14px}
.acts3 .btn{padding:0}
.confirm{margin-top:14px;border-radius:14px;padding:14px;background:#211415;box-shadow:inset 0 0 0 1px rgba(242,145,127,.30)}
.confirm .q{font-size:15px;font-weight:500;display:flex;gap:8px;align-items:center}
.confirm .q svg{color:var(--coral)}
.confirm .e{font-size:13.5px;color:#d6bcb6;margin-top:6px;line-height:1.45}
.confirm .e b{color:var(--tx);font-weight:500}
.confirm .bb{display:grid;grid-template-columns:1fr;gap:8px;margin-top:12px}
.confirm .bb .btn{padding:0 10px;font-size:14px}
.btn-warn{background:transparent;color:#f6a798;box-shadow:inset 0 0 0 1px rgba(242,145,127,.45)}
.byl{font-size:12.5px;color:var(--tx3);margin-top:12px}
.done{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.drow{display:flex;align-items:center;gap:12px;padding:13px 16px}
.drow+.drow{border-top:1px solid var(--line)}
.drow .sd{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none}
.drow .sd.ok{background:rgba(147,201,165,.13);color:var(--sage)}
.drow .sd.no{background:rgba(255,255,255,.07);color:var(--tx2)}
.drow .l{flex:1;min-width:0}
.drow .n{font-size:15px;font-weight:500}
.drow .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.drow .r{font-size:13px;color:var(--tx2);text-align:right;flex:none}
`;
const latesText = (pk, lates) => (lates.length ? `${lates.length === 1 ? `1 раз на ${lates[0]} дн.` : `${lates.length} ${plural(lates.length, 'раз', 'раза', 'раз')}, до ${Math.max(...lates)} дн.`}` : '');
const appCard = (a) => {
  const p = PEOPLE[a.pk];
  const now = a.now;
  const closedN = p.closed.length;
  const closedPays = sum(p.closed, (x) => x.n);
  const closedLates = p.closed.flatMap((x) => x.lates);
  const he = (m, f) => gx(a.pk, m, f);
  let ctx;
  if (now && now.overdue) {
    ctx = `<div class="ctx coral"><div class="k">${ic('alert', 16, 2)}Просрочено<span class="num">${rub(now.overdue)} · ${now.days} дн.</span></div>
      <div class="v">${lastText(now)} · вовремя <b>${now.N} из ${now.M}</b></div>
      <div class="v">всего ${he('должен', 'должна')} <b class="num">${num(now.total)}</b> из <span class="num">${num(now.price)}</span> · ${now.cs[0].item}</div>
      ${closedN ? `<div class="v">Прошлый договор ${he('закрыл', 'закрыла')}, ${he('опаздывал', 'опаздывала')} ${latesText(a.pk, closedLates)}</div>` : ''}</div>`;
  } else if (now) {
    const c = now.cs[0];
    const lastDue = c.inst[c.n - 1].due;
    ctx = `<div class="ctx ${now.beh.cls}"><div class="k">${ic(now.beh.icon, 16, 2)}Просрочки нет · ${now.beh.w}</div>
      <div class="v">${now.allLates.length ? `опоздал${he('', 'а')} ${latesText(a.pk, now.allLates)} · ` : ''}вовремя <b>${now.N} из ${now.M}</b> · ${lastText(now)}</div>
      <div class="v">осталось <b class="num">${num(now.total)}</b> из <span class="num">${num(now.price)}</span> · ещё ${c.left} ${plural(c.left, 'платёж', 'платежа', 'платежей')}, последний ${dShort(lastDue)}</div></div>`;
  } else {
    ctx = `<div class="ctx sage"><div class="k">${ic('check', 16, 2)}Сейчас ничего не ${he('должен', 'должна')}</div>
      <div class="v">${he('Закрыл', 'Закрыла')} ${closedN} ${plural(closedN, 'договор', 'договора', 'договоров')}, ${closedPays} платежей — ${closedLates.length ? `опозданий ${closedLates.length}` : 'все вовремя'}</div></div>`;
  }
  const nowMonthly = now ? now.monthly : 0;
  const oldEnd = now ? now.cs.map((c) => c.inst[c.n - 1].due).sort().pop() : null;
  const firstNew = addMonths(TODAY, 1);
  let monthNote = '';
  if (now && oldEnd < addMonths(firstNew, 1)) monthNote = `<div class="s">с ${MSN[mon(addMonths(oldEnd, 1))]} — <span class="num">${num(a.m)}</span>, когда закроет ${now.cs[0].item.split(' ')[0].toLowerCase()}</div>`;
  const after = `<div class="after" aria-label="После покупки">
      <div class="h">После покупки</div>
      <div class="r"><div><div class="k">Всего будет ${he('должен', 'должна')}</div><div class="s">${now ? `<span class="num">${num(now.total)}</span> сейчас + <span class="num">${num(a.fin)}</span> новый` : 'только новый договор'}</div></div><div class="v num">${rub(a.afterTotal)}</div></div>
      <div class="r"><div><div class="k">Платить в месяц</div><div class="s">${now ? `<span class="num">${num(nowMonthly)}</span> старый + <span class="num">${num(a.m)}</span> новый` : 'только новый договор'}</div>${monthNote}</div><div class="v num">${rub(a.afterMonthly)}</div></div>
      ${now && now.overdue ? `<div class="r"><div><div class="k">И сначала просрочка</div><div class="s">${now.days} дн., не входит в «в месяц»</div></div><div class="v cr num">${rub(now.overdue)}</div></div>` : ''}
      <div class="r"><div><div class="k">Закончит платить</div><div class="s">${a.n} мес., первый ${dShort(firstNew)}</div></div><div class="v">${dYear(a.end)}</div></div>
    </div>`;
  const terms = `<div class="terms">
      <div><div class="k">Отдаёте в рассрочку</div><div class="v num">${rub(a.fin)}</div><div class="s">цена − взнос</div></div>
      <div><div class="k">В месяц по новому</div><div class="v br num">${rub(a.m)}</div><div class="s">${a.last !== a.m ? `последний — <span class="num">${rub(a.last)}</span>` : `${a.n} одинаковых`}</div></div>
    </div>`;
  const acts = a.confirm
    ? `<div class="confirm" role="alertdialog" aria-label="Подтверждение">
        <div class="q">${ic('lock', 17, 2)}Одобрить при просрочке ${now.days} дн.?</div>
        <div class="e">Сейчас просрочено <b class="num">${rub(now.overdue)}</b>, ${now.days} дн. После одобрения всего будет ${he('должен', 'должна')} <b class="num">${rub(a.afterTotal)}</b> и платить <b class="num">${rub(a.afterMonthly)}</b> в месяц.</div>
        <div class="bb"><button class="btn btn-glass">Сначала просрочку <span class="num">${num(now.overdue)}</span></button><button class="btn btn-warn">Да, одобрить</button></div>
      </div>`
    : `<div class="acts3">
        <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
        <button class="btn btn-line">Отклонить</button>
        <button class="btn btn-brass">${ic('check', 18, 2)}Одобрить</button>
      </div>`;
  const cnum = closedN + (now ? now.cs.length : 0) + 1;
  return `<article class="app${now && now.overdue ? ' risk' : ''}">
    <div class="hd"><span class="av ${now && now.overdue ? 'coral' : now ? now.beh.cls : 'sage'}">${ini(p.n)}</span><div class="l"><div class="n">${p.n}</div><div class="p">${cnum}-й договор · покупает с ${p.since} г.</div></div></div>
    ${ctx}
    <h3>${a.item}</h3>
    <div class="how">цена <span class="num">${rub(a.price)}</span> · взнос <span class="num">${rub(a.down)}</span> · ${a.n} мес.</div>
    ${terms}
    ${after}
    ${acts}
    <div class="byl">${STAFF[a.by][2] === 'f' ? 'Оформила' : 'Оформил'} ${who(a.by)} · ${a.t}</div>
  </article>`;
};
const DECIDED = [
  ['ok', 'Марьям Оздоева', 'Холодильник Bosch · одобрена, ждёт подписи', '14 нояб.'],
  ['ok', 'Адам Газиков', 'Galaxy S24 · подписан, ждём взнос', '13 нояб.'],
  ['no', 'Иса Дзейтов', 'Телевизор LG 55″ · отказ', '12 нояб.'],
  ['ok', 'Руслан Галаев', 'Микроволновка Bosch · выдана', '11 нояб.'],
];
const applications = page('Заявки', baseCSS + appsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Заявки</h1><div class="sub">у каждой — что будет после покупки</div></div>
  </header>
  <nav class="seg"><a class="on" href="#">Новые <span class="c">${APPS.length}</span></a><a href="#">Решённые</a></nav>
  ${APPS.map(appCard).join('')}
  <div class="sh"><h2>Решены на неделе</h2><span class="meta">${DECIDED.length}</span></div>
  <section class="done">
    ${DECIDED.map(([s, n, p, d]) => `<div class="drow"><span class="sd ${s}">${ic(s === 'ok' ? 'check' : 'x', 16, 2)}</span><div class="l"><div class="n">${n}</div><div class="p">${p}</div></div><div class="r">${d}</div></div>`).join('')}
  </section>
</main>
${dock('inbox')}
`);

// =====================================================================
// 3. ПОКУПАТЕЛИ — одна лента по следующему событию
// =====================================================================
const listCSS = `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2);line-height:1.45}
.sum b{color:var(--tx);font-weight:500}
.sum b.coral{color:var(--coral)}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.filters{display:flex;gap:6px;margin-top:12px;overflow:hidden}
.filters a{height:34px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:500;color:var(--tx2);background:var(--s1);white-space:nowrap}
.filters a.on{background:var(--tx);color:#141414}
.filters a .c{color:var(--tx3)}
.filters a.on .c{color:#6c665c}
.filters a .c.cr{color:var(--coral)}
.pend{display:flex;align-items:flex-start;gap:12px;padding:13px 16px}
.pend .w{font-size:12.5px;color:var(--amber);margin-top:4px}
.pend+.pend{border-top:1px solid var(--line)}
.pend .l{flex:1;min-width:0}
.pend .n{font-size:15px;font-weight:500}
.pend .p{font-size:13px;color:var(--tx2);margin-top:2px;line-height:1.35}
.pend .r{text-align:right;flex:none}
.pend .a{font-size:16px;font-weight:500}
.pend .a .cur{font-size:14px}
.pend .k{font-size:12.5px;color:var(--tx2);margin-top:3px;white-space:nowrap}
.pend .k.amber{color:var(--amber)}
`;
const pendRow = (x) => {
  const p = PEOPLE[x.pk];
  const days = daysBetween(x.on, TODAY);
  const sub = x.need === 'down'
    ? `${x.short} · ${gx(x.pk, 'подписал', 'подписала')} ${dShort(x.on)}</div><div class="w">взнос не внесён — товар не выдавать`
    : `${x.short} · одобрено ${dShort(x.on)}</div><div class="w">не ${gx(x.pk, 'подписал', 'подписала')} договор`;
  const [s1, s2] = sub.split('</div><div class="w">');
  return `<a class="prow" href="#"><span class="av brass">${ini(p.n)}</span><span class="bd">
    <span class="r1"><span class="n">${p.n}</span>${x.need === 'down' ? `<span class="a num">${amtHTML(x.down)}</span>` : ''}</span>
    <span class="r2"><span class="p">${s1}</span><span class="k amber">${x.need === 'down' ? 'взнос' : `ждёт ${days} дн.`}</span></span>
    <span class="last"><span class="st amber">${ic('alert', 12, 2.2)}${s2}</span></span></span></a>`;
};
const people = page('Покупатели', baseCSS + listCSS, `
<main class="page">
  <header class="top">
    <div><h1>Покупатели</h1><div class="sub">${peopleAll.length} человек · по сроку платежа</div></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">Должны магазину <b class="num">${rub(totalOut)}</b><br>просрочено <b class="num coral">${rub(totalOverdue)}</b> у ${lateAll.length} чел.</p>
  <label class="search">${ic('search', 19)}<span>Имя или телефон</span></label>
  <nav class="filters"><a href="#">Просрочено <span class="c cr">${lateAll.length}</span></a><a href="#">Обещали <span class="c">${promised.length}</span></a><a href="#">Скоро закроют <span class="c">${soonPeople.length}</span></a></nav>

  <div class="sh"><h2>Просрочено</h2><span class="meta">${latePlain.length} чел. · <b class="num coral">${rub(latePlainSum)}</b></span></div>
  <p class="sub2">Ничего не обещали. Сначала самые давние.</p>
  <section class="list lt">${latePlain.map(prow).join('')}</section>

  <div class="sh"><h2>Обещали</h2><span class="meta">${promised.length} чел. · просрочено <b class="num coral">${rub(promisedSum)}</b></span></div>
  <p class="sub2">По дате обещания. Сорванное — красным.</p>
  <section class="list pr">${promised.map(prow).join('')}</section>

  <div class="sh"><h2>Ждут взноса или подписи</h2><span class="meta">${PENDING.length}</span></div>
  <section class="list">${PENDING.map(pendRow).join('')}</section>

  <div class="sh"><h2>По дате платежа</h2><span class="meta">${dated.length} чел. · просрочки нет</span></div>
  <section class="list">
    ${dateGroups.map((g) => dayHead(g.d, g.d === TODAY ? `ждём <span class="num">${num(waitToday)}</span> · пришло <span class="num">${num(paidSchedToday)}</span>` : '') + g.ps.map(prow).join('')).join('')}
  </section>

  <a class="fold" href="#"><span class="ib brass">${ic('clock', 17, 2)}</span><span class="l"><div class="n">Скоро закроют <span class="c">${soonPeople.length} чел.</span></div><div class="p">${soonPeople.map((p) => p.n).join(', ')} · осталось 1–2 платежа, можно предложить новое</div></span><span class="ch">${ic('chevR', 17, 1.8)}</span></a>
  <a class="fold" href="#"><span class="ib sage">${ic('check', 17, 2.2)}</span><span class="l"><div class="n">Закрыли все договоры <span class="c">${CLOSED_PEOPLE.length} чел.</span></div><div class="p">${CLOSED_PEOPLE.slice(0, 2).map((x) => x.n).join(', ')} и ещё ${CLOSED_PEOPLE.length - 2} · ничего не должны</div></span><span class="ch">${ic('chevR', 17, 1.8)}</span></a>
</main>
${dock('users')}
`);

// =====================================================================
// 4–5. КАРТОЧКА ПОКУПАТЕЛЯ: сначала «получить сейчас», потом «давать ли ещё»
// =====================================================================
const CONTACTS = {
  beslan: [
    ['2026-11-15', '11:20', 'phone', who('ibr'), 'Звонок: «Задержали зарплату, принесу до 20-го»'],
    ['2026-11-12', '9:00', 'chat', 'WhatsApp, само', 'Напоминание: 6 000 ₽ за 5 ноября не пришли · прочитал'],
    ['2026-11-05', '9:00', 'chat', 'WhatsApp, само', '«Сегодня платёж 6 000 ₽» · прочитал'],
  ],
  leila: [
    ['2026-10-20', '12:10', 'ruble', who('lui'), 'Приняла 5 000 ₽ переводом'],
    ['2026-10-20', '9:00', 'chat', 'WhatsApp, само', '«Сегодня платёж 5 000 ₽» · прочитала'],
  ],
};
const cardCSS = `
.who{display:flex;gap:12px;align-items:center;padding:2px 2px 0}
.who .av{width:52px;height:52px;font-size:16px}
.who .n{font-size:22px;font-weight:500;letter-spacing:-.02em}
.who .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.callbar{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}
.now{padding:18px;border-radius:18px;margin-top:16px}
.now .lbl{font-size:13px;color:#cfb2ad;display:flex;justify-content:space-between}
.now .big{font-size:48px;font-weight:250;letter-spacing:-.03em;line-height:1;margin-top:8px}
.now .big .cur{font-size:26px;margin-left:6px;color:#cfb2ad;font-weight:300}
.now .parts{margin-top:14px;border-top:1px solid rgba(242,145,127,.16)}
.now .parts div{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;padding:9px 0;border-bottom:1px solid rgba(242,145,127,.12);color:#e9d3ce}
.prom{display:flex;gap:9px;align-items:flex-start;margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(232,185,100,.10);box-shadow:inset 0 0 0 1px rgba(232,185,100,.22);font-size:13.5px;line-height:1.4;color:#efd3a0}
.prom.broken{background:rgba(242,145,127,.12);box-shadow:inset 0 0 0 1px rgba(242,145,127,.35);color:#f8b9ab}
.prom svg{flex:none;margin-top:2px}
.prom small{display:block;font-size:12.5px;color:var(--tx2);margin-top:2px}
.now .btn.wide{width:100%;height:52px;margin-top:14px;font-size:16px}
.pick{display:flex;gap:6px;margin-top:10px;align-items:center}
.pt{font-size:12.5px;color:#cfb2ad;margin-top:12px}
.pick a{flex:1;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:5px;font-size:13.5px;font-weight:500;background:rgba(255,255,255,.07);white-space:nowrap}
.pick a small{font-size:12px;color:var(--tx2);font-weight:400}
.hint{font-size:12.5px;color:#cfb2ad;margin-top:10px;line-height:1.4}
.m-ok{background:linear-gradient(155deg,#1e2a23 0%,#151d18 55%,#111613 100%);box-shadow:0 -10px 22px -10px rgba(0,0,0,.75),0 18px 36px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(147,201,165,.30)}
.m-ok .lbl{color:#a6d6b6}
.m-ok .big .cur{color:#9fb8a7}
.calmline{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:500;color:#bfe0c9}
.calmline svg{color:var(--sage)}
.m-ok .sub{font-size:13.5px;color:#a9bdaf;margin-top:6px}
.tiles4{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tiles4>div{border-radius:14px;padding:12px 14px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.tiles4 .k{font-size:12.5px;color:var(--tx2)}
.tiles4 .v{font-size:20px;font-weight:500;margin-top:6px;letter-spacing:-.01em}
.tiles4 .v .cur{font-size:15px}
.tiles4 .v.am{color:var(--amber)} .tiles4 .v.sg{color:#bfe0c9}
.tiles4 .s{font-size:12px;color:var(--tx3);margin-top:3px;line-height:1.35}
.hist{margin-top:10px;font-size:13.5px;color:var(--tx2);line-height:1.45;padding:0 4px}
.hist b{color:var(--tx);font-weight:500}
.oc{display:block;padding:16px}
.oc .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.oc .n{font-size:16px;font-weight:500}
.oc .p{font-size:13px;color:var(--tx2);margin-top:3px}
.m-late .oc .p,.oc.m-late .p{color:#cfb2ad}
.oc .mid{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin:16px 0 12px}
.oc .lbl{font-size:12.5px;color:var(--tx2);margin-bottom:4px}
.oc.m-late .lbl{color:#cfb2ad}
.oc .v1{font-size:24px;font-weight:300;letter-spacing:-.02em}
.oc .v1 small{font-size:14px;color:var(--tx2);margin-left:4px}
.oc .v2{font-size:15px;font-weight:500;text-align:right}
.oc .tk{display:flex;justify-content:space-between;font-size:12.5px;color:var(--tx2);margin-top:7px}
.sched{margin-top:12px;border-top:1px solid rgba(255,255,255,.08)}
.srow{display:grid;grid-template-columns:24px 1fr auto;gap:10px;align-items:center;padding:8px 0}
.srow+.srow{border-top:1px solid rgba(255,255,255,.05)}
.sdot{width:22px;height:22px;border-radius:50%;display:grid;place-items:center}
.sdot.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.sdot.slow{background:rgba(232,185,100,.14);color:var(--amber)}
.sdot.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.sdot.next{box-shadow:inset 0 0 0 1.5px var(--brass)}
.sdot.wait{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.18)}
.srow .d{font-size:14px;font-weight:500}
.srow .d small{font-size:12px;color:var(--tx2);font-weight:400}
.srow .s{font-size:12px;color:var(--tx2);margin-top:1px}
.srow .s.cr{color:var(--coral)} .srow .s.am{color:var(--amber)}
.srow .a{font-size:14px;font-weight:500;text-align:right}
.srow.mut .d,.srow.mut .a{color:var(--tx2);font-weight:400}
.crow{display:flex;align-items:center;gap:12px;padding:12px 16px}
.crow+.crow{border-top:1px solid var(--line)}
.crow .l{flex:1;min-width:0}
.crow .n{font-size:15px;font-weight:500}
.crow .p{font-size:13px;color:var(--tx2);margin-top:2px}
.ok-dot{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(147,201,165,.13);color:var(--sage)}
.feed .crow{align-items:flex-start}
.feed .fi{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(255,255,255,.07);color:var(--tx2);margin-top:1px}
.feed .crow .p{color:var(--tx);font-size:14px;margin-top:3px;line-height:1.4}
.feed .crow .n{font-size:12.5px;color:var(--tx2);font-weight:400}
.addc{display:flex;align-items:center;justify-content:center;gap:8px;height:46px;border-radius:14px;margin-top:10px;color:var(--tx2);font-size:14px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);width:100%}
`;
const schedRows = (c) => {
  const rows = [];
  const dp = c.pays.find((x) => x.down);
  if (dp) rows.push(`<div class="srow"><span class="sdot ok">${ic('check', 12, 2.4)}</span><div><div class="d">${dLong(dp.d)}</div><div class="s">взнос · ${dp.how}</div></div><div class="a num">${rub(dp.amt)}</div></div>`);
  // Подряд оплаченные в срок — одной строкой, если их больше двух.
  let run = [];
  const flush = () => {
    if (!run.length) return;
    if (run.length > 2) rows.push(`<div class="srow"><span class="sdot ok">${ic('check', 12, 2.4)}</span><div><div class="d">${dShort(run[0].due)} – ${dShort(run[run.length - 1].due)}</div><div class="s">${run.length} ${plural(run.length, 'платёж', 'платежа', 'платежей')} оплачены в срок</div></div><div class="a num">${rub(sum(run, (i) => i.amt))}</div></div>`);
    else for (const i of run) rows.push(`<div class="srow"><span class="sdot ok">${ic('check', 12, 2.4)}</span><div><div class="d">${dLong(i.due)} <small>· ${i.k} из ${c.n}</small></div><div class="s">оплачен в срок</div></div><div class="a num">${rub(i.amt)}</div></div>`);
    run = [];
  };
  for (const i of c.inst) {
    if (i.paid === i.amt && i.paidOn <= i.due) { run.push(i); continue; }
    flush();
    if (i.paid === i.amt) {
      const late = daysBetween(i.due, i.paidOn);
      rows.push(`<div class="srow"><span class="sdot slow">${ic('clock', 12, 2.4)}</span><div><div class="d">${dLong(i.due)} <small>· ${i.k} из ${c.n}</small></div><div class="s am">оплачен ${dShort(i.paidOn)}, на ${late} дн. позже</div></div><div class="a num">${rub(i.amt)}</div></div>`);
    } else if (i.due < TODAY) {
      rows.push(`<div class="srow"><span class="sdot bad">${ic('alert', 12, 2.2)}</span><div><div class="d">${dLong(i.due)} <small>· ${i.k} из ${c.n}</small></div><div class="s cr">не оплачен · ${daysBetween(i.due, TODAY)} дн.${i.paid ? `, внесено ${num(i.paid)}` : ''}</div></div><div class="a num coral">${rub(i.amt - i.paid)}</div></div>`);
    } else {
      const isNext = i === c.next;
      rows.push(`<div class="srow ${isNext ? '' : 'mut'}"><span class="sdot ${isNext ? 'next' : 'wait'}"></span><div><div class="d">${dLong(i.due)} <small>· ${i.k} из ${c.n}</small></div>${isNext ? '<div class="s">следующий</div>' : i.k === c.n ? '<div class="s">последний</div>' : ''}</div><div class="a num">${rub(i.amt)}</div></div>`);
    }
  }
  flush();
  return rows.join('');
};
const contractCard = (c) => {
  const late = c.overdue > 0;
  const right = late
    ? `<div class="lbl" style="text-align:right">Просрочено · ${c.overdueDays} дн.</div><div class="v2 num coral">${rub(c.overdue)}</div>`
    : `<div class="lbl" style="text-align:right">Следующий · ${dShort(c.next.due)}</div><div class="v2 num">${rub(c.next.amt - c.next.paid)}</div>`;
  return `<article class="wcard ${late ? 'm-late' : c.skin} oc">
    <div class="head"><div><div class="n">${c.item}</div><div class="p">${c.id} · ${gx(c.pk, 'взял', 'взяла')} ${dLong(c.start)}</div></div>${late ? `<span class="chip coral">${ic('alert', 13, 2)}${c.overdueDays} дн.</span>` : ''}</div>
    <div class="mid">
      <div><div class="lbl">Осталось заплатить</div><div class="v1 num">${num(c.remaining)}<small>из ${num(c.price)}</small></div></div>
      <div>${right}</div>
    </div>
    <div class="ticks">${c.inst.map((i) => `<i class="${i.paid === i.amt ? 'paid' : i.due < TODAY ? 'late' : i.due === TODAY ? 'now' : ''}"></i>`).join('')}</div>
    <div class="tk"><span>оплачено ${c.paidCount} из ${c.n}</span><span>принято <span class="num">${num(c.paidTotal)}</span> со взносом</span></div>
    <div class="sched">${schedRows(c)}</div>
  </article>`;
};
const cardScreen = (pk) => {
  const P = P_[pk];
  const now = P.overdue + P.todayLeft;
  let block;
  if (now) {
    const parts = [];
    for (const c of P.cs) if (c.overdue) {
      const f = c.lateInst[0];
      parts.push(`<div><span>просрочено ${c.overdueDays} дн. · платёж ${dShort(f.due)}</span><span class="num">${rub(c.overdue)}</span></div>`);
    }
    for (const c of P.cs) if (c.todayLeft) parts.push(`<div><span>сегодня по графику · платёж ${c.todayInst.k} из ${c.n}</span><span class="num">${rub(c.todayLeft)}</span></div>`);
    const c0 = P.cs.find((c) => c.overdue) || P.cs[0];
    const part = Math.round(P.overdue / 2 / 100) * 100;
    const withNext = c0.after ? P.overdue + c0.after.amt : null;
    const pr = P.promise;
    const prom = pr ? `<div class="prom ${pr.broken ? 'broken' : ''}">${ic(pr.broken ? 'alert' : 'clock', 16, 2)}<span>${pr.broken ? `${gx(pk, 'Обещал', 'Обещала')} ${dShort(pr.d)} — не ${gx(pk, 'принёс', 'принесла')}` : `${gx(pk, 'Обещал', 'Обещала')} принести ${pr.upto ? 'до ' : ''}${dLong(pr.d)}`} · <span class="num">${rub(pr.amt)}</span><small>${relDay(pr.on)}${pr.t ? ` в ${pr.t}` : ''}, ${pr.how}, ${who(pr.by)}</small></span></div>` : '';
    block = `<section class="wcard m-late now" aria-label="Получить сейчас">
      <div class="lbl"><span>Получить сейчас</span></div>
      <div class="big num">${num(now)}<span class="cur">₽</span></div>
      <div class="parts">${parts.join('')}</div>
      ${prom}
      <button class="btn btn-brass wide">${ic('ruble', 19, 1.9)}Принять ${rub(now)}</button>
      <div class="pt">или другая сумма</div><div class="pick"><a href="#"><span class="num">${num(part)}</span><small>часть</small></a>${withNext ? `<a href="#"><span class="num">${num(withNext)}</span><small>с ${MI[mon(c0.after.due)]}</small></a>` : ''}</div>
      <div class="hint">Если ${gx(pk, 'принесёт', 'принесёт')} <span class="num">${num(part)}</span>: просрочено останется <span class="num">${num(P.overdue - part)}</span>, всего будет ${gx(pk, 'должен', 'должна')} <span class="num">${num(P.total - part)}</span>.</div>
    </section>`;
  } else {
    const c = P.nextC;
    block = `<section class="wcard m-ok now" aria-label="Сейчас">
      <div class="calmline">${ic('check', 18, 2.2)}Сейчас ничего не ${gx(pk, 'должен', 'должна')}</div>
      <div class="lbl" style="margin-top:16px"><span>Следующий платёж · ${wd(P.nextDue)}, ${dLong(P.nextDue)}</span></div>
      <div class="big num">${num(P.nextAmt)}<span class="cur">₽</span></div>
      <div class="sub">платёж ${c.next.k} из ${c.n} · ${c.item} · через ${daysBetween(TODAY, P.nextDue)} дн.</div>
      <button class="btn btn-glass wide">${ic('ruble', 19, 1.9)}Принять оплату заранее</button>
    </section>`;
  }
  const lp = P.lastPay;
  const lpAgo = daysBetween(lp.d, TODAY);
  const lateNote = [P.allLates.length ? `${gx(pk, 'опоздал', 'опоздала')} ${latesText(pk, P.allLates)}` : 'опозданий не было', P.unpaidElapsed ? `${P.unpaidElapsed} не оплачен` : ''].filter(Boolean).join(' · ');
  const tiles = `<section class="tiles4" aria-label="Давать ли ещё">
      <div><div class="k">Последняя оплата</div><div class="v num">${dShort(lp.d)}</div><div class="s"><span class="num">${num(lp.amt)}</span>${lp.down ? ' взнос' : ''} · ${lpAgo} дн. назад</div></div>
      <div><div class="k">Вовремя</div><div class="v num ${P.N === P.M ? 'sg' : 'am'}">${P.N} из ${P.M}</div><div class="s">${lateNote}</div></div>
      <div><div class="k">Платит в месяц</div><div class="v num">${amtHTML(P.monthly)}</div><div class="s">${P.cs.length > 1 ? `по ${P.cs.length} договорам` : 'по 1 договору'}</div></div>
      <div><div class="k">Всего ${gx(pk, 'должен', 'должна')}</div><div class="v num">${amtHTML(P.total)}</div><div class="s">из <span class="num">${num(P.price)}</span> · ${P.cs.length > 1 ? `${P.cs.length} договора` : 'договор ниже'}</div></div>
    </section>`;
  const closedPays = sum(P.closed, (x) => x.n);
  const closedLates = P.closed.flatMap((x) => x.lates);
  const hist = P.closed.length
    ? `${gx(pk, 'Закрыл', 'Закрыла')} <b>${P.closed.length} ${plural(P.closed.length, 'договор', 'договора', 'договоров')}</b> — ${closedLates.length ? `опозданий ${closedLates.length} из ${closedPays}` : `все ${closedPays} платежей вовремя`}. Покупает с ${P.since} г.`
    : `Первый договор в магазине, покупает с ${P.since} г.`;
  const contacts = CONTACTS[pk] || [];
  return page(P.n, baseCSS + cardCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-people.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="crumb">Покупатели</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <section class="who"><span class="av ${P.overdue ? 'coral' : P.beh.cls}">${ini(P.n)}</span><div><div class="n">${P.n}</div><div class="p num">${P.ph}</div></div></section>
  <div class="callbar"><button class="btn btn-glass">${ic('phone', 17)}Позвонить</button><button class="btn btn-glass">${ic('chat', 17)}WhatsApp</button></div>

  ${block}

  <div class="sh"><h2>Давать ли ещё</h2><span class="meta">за всё время</span></div>
  ${tiles}
  <p class="hist">${hist}</p>

  <div class="sh"><h2>Договоры</h2><span class="meta">${P.cs.length} ${plural(P.cs.length, 'открыт', 'открыто', 'открыто')}${P.closed.length ? ` · ${P.closed.length} закрыто` : ''}</span></div>
  ${P.cs.map(contractCard).join('')}
  ${P.closed.length ? `<section class="list" style="margin-top:10px">${P.closed.map((x) => `<div class="crow"><span class="ok-dot">${ic('check', 15, 2.2)}</span><span class="l"><div class="n">${x.item}</div><div class="p">${x.span} · вовремя ${x.n - x.lates.length} из ${x.n}</div></span><span class="st sage">закрыт</span></div>`).join('')}</section>` : ''}

  <div class="sh"><h2>Контакты</h2><span class="meta">кто и когда писал</span></div>
  <section class="list feed">
    ${contacts.map(([d, t, icon, by, text]) => `<div class="crow"><span class="fi">${ic(icon, 15, 1.9)}</span><span class="l"><div class="n">${relDay(d)} ${t} · ${by}</div><div class="p">${text}</div></span></div>`).join('')}
  </section>
  <button class="addc">${ic('pen', 17)}Записать разговор</button>
</main>
${dock('users')}
`);
};
const personLate = cardScreen('beslan');
const personCalm = cardScreen('leila');

// =====================================================================
// 6. ОТЧЁТ ЗА МЕСЯЦ (FINANCE.md §4.4) — открывается из «Ещё»
// =====================================================================
const repCSS = `
.hero{border-radius:20px;padding:20px;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.18),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.hero .k{font-size:14px;color:var(--tx2);display:flex;justify-content:space-between}
.hero .big{font-size:44px;font-weight:250;letter-spacing:-.03em;line-height:1;margin:12px 0 4px}
.hero .big small{font-size:20px;color:var(--tx2);font-weight:300;margin-left:6px}
.hero .of{font-size:14px;color:var(--tx2);margin-bottom:16px}
.hero .of b{color:var(--tx);font-weight:500}
.hero .track{position:relative;height:6px;border-radius:3px;background:rgba(255,255,255,.09)}
.hero .track i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.hero .cmp{font-size:13px;color:var(--tx2);margin-top:12px;line-height:1.45}
.hero .cmp b{color:var(--tx);font-weight:500}
.lines{margin-top:14px;border-top:1px solid var(--line)}
.ln{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:baseline;padding:8px 0;font-size:13.5px;border-bottom:1px solid var(--line)}
.ln .w{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ln .w small{color:var(--tx2);font-size:12.5px}
.ln .s{font-size:12.5px;color:var(--tx2);white-space:nowrap}
.ln .s.cr{color:var(--coral)} .ln .s.sg{color:var(--sage)} .ln .s.am{color:var(--amber)}
.ln .a{text-align:right;font-weight:500;white-space:nowrap}
.blk{border-radius:var(--r);padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.blk.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:inset 0 1px 0 rgba(242,145,127,.22)}
.blk .hk{font-size:13px;color:var(--tx2);display:flex;justify-content:space-between}
.blk .hv{font-size:28px;font-weight:300;letter-spacing:-.02em;margin-top:6px}
.blk .hv.cr{color:#f7a99a}
.blk .hv small{font-size:16px;color:var(--tx2);margin-left:4px}
.blk .hs{font-size:13px;color:var(--tx2);margin-top:4px;line-height:1.4}
.blk .hs b{color:var(--tx);font-weight:500}
.seg3{display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px;margin:14px 0 4px}
.seg3 i{display:block;height:100%}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.three>div{border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.04)}
.three .k{font-size:12px;color:var(--tx2);line-height:1.3}
.three .v{font-size:16px;font-weight:500;margin-top:4px}
.three .s{font-size:11.5px;color:var(--tx3);margin-top:2px;line-height:1.3}
`;
const segCol = ['#e8b964', '#ee9e78', '#f2917f'];
const report = page('Отчёт за ноябрь', baseCSS + repCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="#" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="crumb">Ещё</span>
    <button class="iconbtn" aria-label="Выгрузить в Excel">${ic('chart', 19)}</button>
  </div>
  <header class="top" style="padding-top:4px"><div><h1>Ноябрь</h1><div class="sub">отчёт на ${dLong(TODAY)}, ${WDL[dt(TODAY).getUTCDay()]}</div></div></header>

  <section class="hero" aria-label="Собрали по графику">
    <div class="k"><span>Собрали по графику</span><span>платежи 1–${dt(YESTERDAY).getUTCDate()} нояб.</span></div>
    <div class="big num">${num(collPast)}<small>₽</small></div>
    <div class="of">из <b class="num">${rub(planPast)}</b> по графику · <b>${pct(collPast, planPast)} %</b></div>
    <div class="track"><i style="width:${pct(collPast, planPast)}%"></i></div>
    <div class="lines">
      ${pastNov.sort((a, b) => (a.due < b.due ? -1 : 1)).map((i) => `<div class="ln"><span class="w">${PEOPLE[i.c.pk].n.split(' ')[0]} <small>· ${dShort(i.due)}</small></span><span class="s ${i.paid === i.amt ? 'sg' : i.paid ? 'am' : 'cr'}">${i.paid === i.amt ? 'оплачен' : i.paid ? `внесено ${num(i.paid)}` : 'не оплачен'}</span><span class="a num">${num(i.amt)}</span></div>`).join('')}
    </div>
    <p class="cmp">Сегодняшние платежи (<span class="num">${num(planToday)}</span>, пришло <span class="num">${num(paidSchedToday)}</span>) войдут сюда завтра. В октябре к 31-му собрали <b class="num">${num(octColl)}</b> из <b class="num">${num(octPlan)}</b> — ${pct(octColl, octPlan)} %.</p>
  </section>

  <div class="sh"><h2>Пришло в ноябре</h2><span class="meta">1–${dt(TODAY).getUTCDate()} нояб.</span></div>
  <section class="blk">
    <div class="hv num">${num(novIn)}<small>₽</small></div>
    <div class="hs">платежи <b class="num">${num(novInPays)}</b> + взносы <b class="num">${num(novInDown)}</b> · все деньги, что принял магазин</div>
  </section>

  <div class="sh"><h2>Просрочено</h2><span class="meta">на ${dShort(TODAY)} · ${lateAll.length} чел.</span></div>
  <section class="blk lt">
    <div class="hv cr num">${num(totalOverdue)}<small>₽</small></div>
    <div class="seg3">${BUCKETS.map((b, k) => `<i style="width:${pct(b.a, totalOverdue)}%;background:${segCol[k]}"></i>`).join('')}</div>
    <div class="three">${BUCKETS.map((b, k) => `<div><div class="k" style="color:${segCol[k]}">${b.w}</div><div class="v num">${num(b.a)}</div><div class="s">${b.ps.map((p) => p.n.split(' ')[0]).join(', ')}</div></div>`).join('')}</div>
    <div class="hs" style="margin-top:10px">за все месяцы; по сроку платежа — ноябрьские <b class="num">${num(overdueNov)}</b>, октябрьские <b class="num">${num(overdueOld)}</b></div>
  </section>

  <div class="sh"><h2>Ждём до 30 ноября</h2><span class="meta">${dt(TODAY).getUTCDate()}–30 нояб.</span></div>
  <section class="blk">
    <div class="hv num">${num(novWait)}<small>₽</small></div>
    <div class="hs">неоплаченные платежи по графику, вместе с сегодняшними <span class="num">${num(waitToday)}</span>. Из них <b class="num">${num(novWaitLate)}</b> — у ${novWaitLatePeople.map((k) => PEOPLE[k].n.split(' ')[0] + 'а').join(', ')}, у которого уже ${P_[novWaitLatePeople[0]].days} дн. просрочки.</div>
  </section>

  <div class="sh"><h2>Должны магазину</h2><span class="meta">всего у людей</span></div>
  <section class="blk">
    <div class="hv num">${num(totalOut)}<small>₽</small></div>
    <div class="hs">остаток по ${C.length} открытым договорам у ${peopleAll.length} человек</div>
    <div class="lines">
      <div class="ln"><span class="w" style="white-space:normal">Выдано в ноябре <small>· ${issuedNov.map((c) => c.item).join(', ')}</small></span><span class="s"></span><span class="a">${issuedNov.length} ${plural(issuedNov.length, 'договор', 'договора', 'договоров')}</span></div>
      <div class="ln"><span class="w">В рассрочку по новым <small>· цена − взнос</small></span><span class="s"></span><span class="a num">${rub(sum(issuedNov, (c) => c.fin))}</span></div>
      <div class="ln" style="border-bottom:0"><span class="w">Закрыто в ноябре</span><span class="s"></span><span class="a">0 договоров</span></div>
    </div>
  </section>
</main>
${dock('grid')}
`);

const files = { '1-today': today, '2-applications': applications, '3-people': people, '4-person': personLate, '5-person-calm': personCalm, '6-report': report };
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);

// =====================================================================
// ПРОВЕРКИ ТЕКСТА: запрещённые слова, «долг», «просрочено 0», голые суммы в строках
// =====================================================================
for (const [k, v] of Object.entries(files)) {
  const text = v.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const w of ['кредит', 'заём', 'займ', 'процент', 'ставк', 'переплат', 'пен[яиеюь]', 'долг', 'под риском', 'у них', 'опаздывает']) assert(!new RegExp(`(^|[^а-яё])${w}`, 'i').test(text), `${k}: слово «${w}»`);
  assert(!/просрочено\s*·?\s*0(\D|$)/.test(text), `${k}: «просрочено 0»`);
  // В каждой строке покупателя у суммы справа есть подпись.
  const rows = v.match(/<a class="prow"[\s\S]*?<\/a>/g) || [];
  for (const r of rows) assert(/<span class="k[^"]*">(?:<svg[\s\S]*?<\/svg>)?[^<]{3,}<\/span>/.test(r), `${k}: строка без подписи суммы`);
}

// =====================================================================
// СВЕРКА ЧИСЕЛ → CHECK.md
// =====================================================================
{
  const L = [];
  const r = (n) => num(n);
  const nm = (pk) => PEOPLE[pk].n;
  L.push('# Сверка чисел — вариант «Люди · 1 · По сроку» (srok)', '');
  L.push('Файл пишет `ux2/srok-src/build.mjs` из той же модели данных, что и экраны. Сборка падает (`assert`), если остаток договора ≠ сумме неоплаченного графика, если человек попал в ленту дважды или не попал совсем, если суммы разделов не сходятся с итогом, если сводки расходятся с FINANCE.md §4, если в тексте есть запрещённое слово («долг», «кредит», «процент», «под риском», «у них», «опаздывает» …), «просрочено 0» или сумма в строке покупателя без подписи.', '');
  L.push(`Дата: **${WDL[dt(TODAY).getUTCDay()]}, ${dYear(TODAY)}** — настоящий календарь (16.11 — ${WDL[dt(TOMORROW).getUTCDay()]}).`, '');
  L.push('Правила: «осталось заплатить» = цена − всё принятое (со взносом) = сумма неоплаченных строк графика. Помесячно = (цена − взнос) / мес., вверх до 100 ₽; последний добирает разницу. «Следующий платёж» — ближайший неоплаченный со сроком **сегодня или позже**. «Вовремя N из M» — M: платежи со сроком в прошлом (и сегодняшние, если оплачены), включая закрытые договоры; N: оплаченные полностью не позже срока.', '');
  L.push('Изменение данных против макета «Люди»: договор Мусы Оздоева (Т-000007) начат 21 марта, а не 21 мая — теперь у него 2 платежа до конца, он «скоро закроет» и просит новый холодильник. Поэтому «Должны магазину» = 639 260 (в макете было 645 260); ноябрьские суммы FINANCE.md §4.4 от этого не меняются.', '');

  L.push('## Договоры', '', '| № | Покупатель | Товар | Цена | Взнос | Мес. × платёж | Последний | Принято | Осталось | Просрочено | Дней | Следующий |', '|---|---|---|---:|---:|---|---:|---:|---:|---:|---:|---|');
  for (const c of C) L.push(`| ${c.id} | ${nm(c.pk)} | ${c.item} | ${r(c.price)} | ${r(c.down)} | ${c.n} × ${r(c.m)} | ${r(c.last)} | ${r(c.paidTotal)} | ${r(c.remaining)} | ${r(c.overdue)} | ${c.overdueDays || ''} | ${c.next ? `${dShort(c.next.due)} · ${r(c.next.amt - c.next.paid)} (${c.next.k} из ${c.n})` : '—'} |`);
  L.push(`| | **Итого** | ${C.length} договоров | | | | | | **${r(sum(C, (c) => c.remaining))}** | **${r(sum(C, (c) => c.overdue))}** | | |`, '');

  L.push('## Лента «Покупатели»: каждая строка', '', '| Раздел | Человек | Справа крупно | Подпись под суммой | Этап | Осталось из | Последняя оплата | Метка / обещание | Вовремя |', '|---|---|---:|---|---|---|---|---|---|');
  const sect = (P) => (P.state === 'late' ? 'Просрочено' : P.state === 'promised' ? 'Обещали' : `По дате: ${relDay(dateKey(P))}`);
  for (const P of [...latePlain, ...promised, ...dated]) {
    const m = mainOf(P);
    const tag = P.promise ? `${P.promise.broken ? 'сорвано' : 'обещание'} ${dShort(P.promise.d)}` : P.overdue ? 'просрочка (метка поведения не показывается)' : P.beh.w;
    L.push(`| ${sect(P)} | ${P.n} | ${r(m.a)} | ${m.k} | ${stageOf(P).split(' · ')[0]} | ${r(P.total)} из ${r(P.price)} | ${lastText(P)} | ${tag}${P.soon ? ', скоро закроет' : ''} | ${P.N} из ${P.M} |`);
  }
  L.push('');
  L.push(`- Всего людей с открытыми договорами: ${peopleAll.length} = просрочено без обещаний ${latePlain.length} + обещали ${promised.length} + по дате платежа ${dated.length} ✓ (каждый ровно в одном разделе).`);
  L.push(`- Должны магазину ${r(totalOut)} = сумма «осталось» ${C.length} договоров ✓.`);
  L.push(`- Просрочено ${r(totalOverdue)} у ${lateAll.length} чел. = раздел «Просрочено» ${r(latePlainSum)} (${latePlain.map((p) => `${p.n.split(' ')[0]} ${r(p.overdue)}`).join(' + ')}) + «Обещали» ${r(promisedSum)} (${promised.map((p) => `${p.n.split(' ')[0]} ${r(p.overdue)}`).join(' + ')}) ✓.`);
  L.push(`- Обещания: ${promised.map((p) => `${p.n} — ${dShort(p.promise.d)}, ${r(p.promise.amt)}${p.promise.broken ? ' — срок прошёл, денег нет → «не принесла/принёс», красным' : ''}`).join('; ')}.`);
  L.push(`- Порядок «По дате платежа»: ${dateGroups.map((g) => `${relDay(g.d)} (${g.ps.map((p) => p.n.split(' ')[0]).join(', ')})`).join(' → ')}.`);
  L.push(`- ИСПРАВЛЕНО: Руслан и Хава стоят в «Сегодня», а не «след. 11 дек.» / «след. 15 дек.»: Руслан ${r(P_.ruslan.todayLeft)} (Т-000005, платёж ${byIdTodayK('ruslan')}), Хава ${r(P_.hava.todayLeft)} (${P_.hava.todayCs.map((c) => `${c.id} ${r(c.todayInst.amt)}`).join(' + ')}).`);
  L.push(`- ИСПРАВЛЕНО: Мадина и Муса — «бывают опоздания», а не «опаздывает» (просрочки нет; Мадина 1 раз на ${P_.madina.allLates[0]} дн., Муса 1 раз на ${P_.musa.allLates[0]} дн.).`);
  L.push(`- Скоро закроют (1–2 платежа до конца, без просрочки): ${soonPeople.map((p) => `${p.n} — ${p.cs[0].left} платежа, ${r(p.total)}`).join('; ')}. Они же стоят в ленте по своей дате; свёрнутый блок — быстрый список для новой продажи.`);
  L.push(`- Закрыли все договоры: ${CLOSED_PEOPLE.length} чел. (${CLOSED_PEOPLE.map((x) => x.n).join(', ')}), в «Должны магазину» не входят.`);
  L.push(`- Ждут взноса или подписи: Адам — взнос ${r(8000)} не внесён (товар не выдан), Марьям — не подписала с 14 нояб.; в 16 человек и в суммы не входят.`, '');

  L.push('## Сегодня, 15 ноября (4 числа — FINANCE.md §4.1)', '');
  L.push('| Человек | Платежи по графику сегодня | Сумма | Пришло |', '|---|---|---:|---:|');
  for (const P of todayPeople) L.push(`| ${P.n} | ${P.todayCs.map((c) => `${c.id} платёж ${c.todayInst.k} из ${c.n}: ${r(c.todayInst.amt)}`).join('; ')} | ${r(P.todayAmt)} | ${r(P.todayPaid)}${P.todayT ? ` в ${P.todayT}` : ''} |`);
  L.push('');
  L.push(`1. Пришло сегодня ${r(receivedToday)} — все деньги за день; сегодня это только платежи по графику (взносов и просрочки не приносили), поэтому полоска «${r(paidSchedToday)} из ${r(planToday)} по графику» не может перевалить за 100 % ✓. Заплатили ${paidPeople.length} из ${todayPeople.length} человек.`);
  L.push(`2. Ждём сегодня ${r(waitToday)} = ${waitPeople.map((p) => `${p.n.split(' ')[0]} ${r(p.todayLeft)}`).join(' + ')}; ${r(planToday)} = ${r(paidSchedToday)} + ${r(waitToday)} ✓.`);
  L.push(`3. Просрочено ${r(totalOverdue)} у ${lateAll.length} чел.; больше месяца — ${r(sum(over30, (p) => p.overdue))} (${over30.map((p) => p.n).join(', ')}) ✓.`);
  L.push(`4. Ближайшие 7 дней (${dShort(addDays(TODAY, 1))} – ${dShort(addDays(TODAY, 7))}): ${week.map((w) => `${wd(w.d)} ${dt(w.d).getUTCDate()}: ${w.rows.map((x) => `${PEOPLE[x.pk].n.split(' ')[0]} ${r(x.a)}`).join(', ')}`).join('; ')} → ${r(weekSum)}, ${weekPeople} чел. ✓ Дни без платежей не показаны.`, '');

  L.push('## Карточка Беслана (4-person) и Лейлы (5-person-calm)', '');
  const B = P_.beslan, BV = B.cs[0];
  L.push(`- Беслан, получить сейчас ${r(B.overdue + B.todayLeft)} = просрочено ${r(B.overdue)} (платёж ${dShort(BV.lateInst[0].due)}, ${BV.lateInst[0].k} из ${BV.n}, ${BV.overdueDays} дн.) + сегодня ${r(B.todayLeft)} ✓. Кнопка «Принять ${r(B.overdue)}».`);
  L.push(`- ИСПРАВЛЕНО: вместо «6 000 · весь долг» — сумма «Получить сейчас» на кнопке и варианты «${r(Math.round(B.overdue / 2 / 100) * 100)} часть», «${r(B.overdue + BV.after.amt)} с декабрём» (просрочка + платёж ${dShort(BV.after.due)}). Если принесёт часть: просрочено ${r(B.overdue - 3000)}, всего должен ${r(B.total - 3000)} ✓.`);
  L.push(`- Последняя оплата ${dShort(B.lastPay.d)} · ${r(B.lastPay.amt)}, ${daysBetween(B.lastPay.d, TODAY)} дн. назад ✓.`);
  L.push(`- ИСПРАВЛЕНО: вовремя ${B.N} из ${B.M} (было «10 из 11»): закрытые ${B.closed.map((x) => `${x.item} ${x.n}`).join(' + ')} = ${sum(B.closed, (x) => x.n)} в срок; диван — 5 окт. оплачен 9 окт. (опоздание 4 дн.), 5 нояб. не оплачен → ${sum(B.closed, (x) => x.n)} + 0 из ${sum(B.closed, (x) => x.n)} + 2 ✓.`);
  L.push(`- Платит в месяц ${r(B.monthly)}; всего должен ${r(B.total)} из ${r(B.price)} = цена ${r(BV.price)} − принято ${r(BV.paidTotal)} (${BV.pays.map((x) => `${r(x.amt)} ${dShort(x.d)}${x.down ? ' взнос' : ''}`).join(' + ')}) ✓. Полоска договора: оплачено ${BV.paidCount} из ${BV.n} (5 окт.), красный — 5 нояб., остальное серое; совпадает с графиком ✓.`);
  L.push(`- Обещание: «до ${dShort(B.promise.d)} · ${r(B.promise.amt)}», сказал Ибрагиму (продавец) сегодня в 11:20 — из журнала контактов поднято в первый блок.`);
  const LL = P_.leila, LV = LL.cs[0];
  L.push(`- Лейла (спокойное состояние): просрочки нет, сегодня платежа нет → «Сейчас ничего не должна», следующий ${dShort(LL.nextDue)} (${wd(LL.nextDue)}) · ${r(LL.nextAmt)}, платёж ${LV.next.k} из ${LV.n}. Вовремя ${LL.N} из ${LL.M}; последняя оплата ${dShort(LL.lastPay.d)} · ${r(LL.lastPay.amt)}; платит в месяц ${r(LL.monthly)}; всего должна ${r(LL.total)} из ${r(LL.price)} = 4 × ${r(LV.m)} ✓.`, '');

  L.push('## Заявки', '', '| Человек | Товар | Цена | Взнос | В рассрочку | Мес. | Платёж | Последний | Проверка | Сейчас должен | Будет должен | В месяц сейчас + новый | Закончит |', '|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|---|');
  for (const a of APPS) L.push(`| ${nm(a.pk)} | ${a.item} | ${r(a.price)} | ${r(a.down)} | ${r(a.fin)} | ${a.n} | ${r(a.m)} | ${r(a.last)} | ${a.n - 1}×${r(a.m)}+${r(a.last)}=${r(a.m * (a.n - 1) + a.last)} ✓ | ${r(a.now ? a.now.total : 0)} | ${r(a.afterTotal)} | ${r(a.now ? a.now.monthly : 0)} + ${r(a.m)} = ${r(a.afterMonthly)} | ${dShort(a.end)} ${dt(a.end).getUTCFullYear()} |`);
  L.push('', `- Зарема: кроме «в месяц ${r(APPS[0].afterMonthly)}» отдельной строкой «и сначала просрочка ${r(P_.zarema.overdue)}». Кнопка «Сначала просрочку ${r(P_.zarema.overdue)}» вместо «Сначала долг». Вовремя ${P_.zarema.N} из ${P_.zarema.M} (закрытый Redmi 4 из 6 + iPhone 1 из 3).`);
  L.push(`- Муса: старый договор кончается ${dShort(P_.musa.cs[0].inst[P_.musa.cs[0].n - 1].due)}, поэтому «с янв. — ${r(APPS[2].m)}».`);
  L.push(`- Аслан: ничего не должен, закрыл 2 договора, 16 платежей вовремя → будет должен только новый ${r(APPS[1].fin)}.`, '');

  L.push('## Отчёт за ноябрь (FINANCE.md §4.4)', '');
  L.push(`1. Собрали по графику ${r(collPast)} из ${r(planPast)} = ${pct(collPast, planPast)} %: ${pastNov.map((i) => `${PEOPLE[i.c.pk].n.split(' ')[0]} ${r(i.amt)} (${dShort(i.due)}) — оплачено ${r(i.paid)}`).join('; ')} ✓. Сегодняшние не входят. Для сравнения: октябрь — ${r(octColl)} из ${r(octPlan)} (${pct(octColl, octPlan)} %), оплаты до 31 окт.`);
  L.push(`2. Пришло в ноябре ${r(novIn)} = платежи ${r(novInPays)} + взносы ${r(novInDown)}: ${novPays.map((x) => `${PEOPLE[x.c.pk].n.split(' ')[0]} ${r(x.amt)}${x.down ? ' (взнос)' : ''}`).join(' + ')} ✓.`);
  L.push(`3. Просрочено ${r(totalOverdue)}: ${BUCKETS.map((b) => `${b.w} ${r(b.a)} (${b.ps.map((p) => p.n.split(' ')[0]).join(', ')})`).join(' · ')} ✓; по сроку платежа ноябрьские ${r(overdueNov)} + октябрьские ${r(overdueOld)} ✓.`);
  L.push(`4. Ждём до 30 нояб. ${r(novWait)} (с сегодняшними ${r(waitToday)}), из них у людей с просрочкой ${r(novWaitLate)} (${novWaitLatePeople.map(nm).join(', ')}) ✓.`);
  L.push(`5. Должны магазину ${r(totalOut)}; выдано в ноябре ${issuedNov.length} (${issuedNov.map((c) => `${c.item}, в рассрочку ${r(c.fin)}`).join('; ')}); закрыто 0.`);
  L.push(`- Сходимость ноября: по графику ${r(novPlan)} = оплачено ${r(novPaidAll)} + ждём ${r(novWait)} + просрочено за ноябрь ${r(overdueNov)} ✓.`, '');

  L.push('## Слова', '', '- «Осталось заплатить» — остаток договора; «Всего должен/должна» — остаток человека; «Должны магазину» — остаток магазина; «Просрочено» — неоплаченное после срока; «Ждём сегодня» / «к оплате сегодня» — сегодняшнее до конца дня; «Получить сейчас» — сумма на кнопке «Принять».', '- Слова «долг», «под риском», «у них», «опаздывает», «кредит», «заём», «процент», «ставка», «переплата», «пеня» — проверяются сборкой, их нет.', '- Под каждой суммой в строке покупателя — подпись (проверяется сборкой).');
  writeFileSync(`${OUT}/CHECK.md`, L.join('\n') + '\n');
  console.log('CHECK.md written');
}
function byIdTodayK(pk) { const c = P_[pk].todayCs[0]; return `${c.todayInst.k} из ${c.n}`; }
