// Build script: вариант UX «Люди · 2 · По этапу» (etap) на дизайне «Ночной сейф».
// Главное в строке покупателя — шкала этапа договора. Все числа считаются из одной модели данных ниже, сверка — в CHECK.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/etap';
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

Object.assign(I, {
  target: P(['<circle cx="12" cy="12" r="8"/>', '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>']),
  gift: P(['<rect x="3" y="8" width="18" height="4" rx="1"/>', 'M12 8v13', 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7', 'M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5']),
  flag: P(['M4 22V4', 'M4 4h12l-2 4 2 4H4']),
});

const dock = (active, badge = 3) => {
  const items = [
    ['today', 'Сегодня', '1-today.html'],
    ['inbox', 'Заявки', '4-applications.html'],
    ['users', 'Покупатели', '2-people.html'],
    ['grid', 'Ещё', '#'],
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
const daysBetween = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const addMonths = (s, k) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + k, d)).toISOString().slice(0, 10);
};
const addDays = (s, k) => new Date(dt(s).getTime() + k * 864e5).toISOString().slice(0, 10);
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const MN = ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const MP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const MI = ['январём', 'февралём', 'мартом', 'апрелем', 'маем', 'июнем', 'июлем', 'августом', 'сентябрём', 'октябрём', 'ноябрём', 'декабрём'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WDL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const dLong = (s) => `${dt(s).getUTCDate()} ${MG[dt(s).getUTCMonth()]}`;
const dShort = (s) => `${dt(s).getUTCDate()} ${MS[dt(s).getUTCMonth()]}`;
const wd = (s) => WD[dt(s).getUTCDay()]; // настоящий календарь
assert.equal(WDL[dt(TODAY).getUTCDay()], 'воскресенье', '15.11.2026 — воскресенье');
assert.equal(wd('2026-11-16'), 'пн');
const inMonthP = (s) => `в ${MP[dt(s).getUTCMonth()]} ${dt(s).getUTCFullYear()}`;
const ym = (s) => s.slice(0, 7);
const ymLabel = (s) => `${MN[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

const STAFF = {
  tim: ['Тимур Евлоев', 'владелец', 'всё, включая отмену платежей'],
  ibr: ['Ибрагим Тумгоев', 'продавец', 'заявки, договоры, приём денег'],
  lui: ['Луиза Гагиева', 'продавец', 'заявки, договоры, приём денег'],
  ahm: ['Ахмед Барахоев', 'кассир', 'только приём денег'],
};
const who = (k) => `${STAFF[k][0].split(' ')[0]} (${STAFF[k][1]})`;

// Покупатели. closed — закрытые договоры (месяц начала и конца, платежей, опоздания в днях).
// promise — обещание принести деньги (дата); сорвано, если дата прошла, а денег после неё не было.
const PEOPLE = {
  zarema: { n: 'Зарема Евлоева', g: 'f', ph: '+7 928 094-17-52', since: 2025, last: ['2026-11-13', '', who('ibr'), 'Звонок: не ответила'],
    closed: [{ item: 'Xiaomi Redmi Note 12', from: '2025-03', to: '2025-09', n: 6, lates: [5, 12] }] },
  magomed: { n: 'Магомед Белхароев', g: 'm', ph: '+7 928 512-33-08', since: 2026, promise: '2026-11-12', last: ['2026-11-15', '9:00', 'WhatsApp, само', 'Напоминание · прочитал'], closed: [] },
  hadizhat: { n: 'Хадижат Мутальева', g: 'f', ph: '+7 938 220-64-11', since: 2026, promise: '2026-11-16', last: ['2026-11-12', '', who('lui'), 'Писала · обещала 16-го'], closed: [] },
  beslan: { n: 'Беслан Цечоев', g: 'm', ph: '+7 928 731-40-17', since: 2024, promise: '2026-11-20', promiseBy: true,
    last: ['2026-11-15', '11:20', who('ibr'), 'Звонок: «Задержали зарплату, принесу до 20-го»'],
    closed: [
      { item: 'Телевизор Samsung 50″', from: '2024-03', to: '2024-09', n: 6, lates: [] },
      { item: 'Микроволновка LG', from: '2025-01', to: '2025-05', n: 4, lates: [] },
    ] },
  fatima: { n: 'Фатима Плиева', g: 'f', ph: '+7 928 640-18-90', since: 2026, last: ['2026-11-08', '', who('ahm'), 'Внесла 2 200 из 4 400'], closed: [] },
  ruslan: { n: 'Руслан Галаев', g: 'm', ph: '+7 928 301-77-45', since: 2026, closed: [] },
  hava: { n: 'Хава Аушева', g: 'f', ph: '+7 928 455-02-36', since: 2026, closed: [] },
  islam: { n: 'Ислам Котиев', g: 'm', ph: '+7 938 017-55-20', since: 2025, closed: [{ item: 'Телевизор LG 43″', from: '2025-01', to: '2025-09', n: 8, lates: [] }] },
  zalina: { n: 'Залина Хамхоева', g: 'f', ph: '+7 928 777-10-62', since: 2025, last: ['2026-11-15', '9:40', who('lui'), 'Приняла 4 500 ₽ переводом'],
    closed: [{ item: 'Пылесос LG', from: '2025-04', to: '2025-10', n: 6, lates: [] }] },
  hasan: { n: 'Хасан Яндиев', g: 'm', ph: '+7 928 019-48-73', since: 2026, closed: [] },
  madina: { n: 'Мадина Ахильгова', g: 'f', ph: '+7 938 556-21-04', since: 2026, closed: [] },
  leila: { n: 'Лейла Мальсагова', g: 'f', ph: '+7 928 260-93-15', since: 2026, closed: [] },
  musa: { n: 'Муса Оздоев', g: 'm', ph: '+7 928 148-60-27', since: 2026, closed: [] },
  amina: { n: 'Амина Дзаурова', g: 'f', ph: '+7 928 903-44-81', since: 2026, closed: [] },
  yusup: { n: 'Юсуп Картоев', g: 'm', ph: '+7 938 702-35-16', since: 2026, closed: [] },
  petimat: { n: 'Петимат Гадаборшева', g: 'f', ph: '+7 928 365-81-59', since: 2026, closed: [] },
  // Ждут подписи / взноса.
  adam: { n: 'Адам Газиков', g: 'm', ph: '+7 928 584-12-70', since: 2026, closed: [] },
  maryam: { n: 'Марьям Оздоева', g: 'f', ph: '+7 938 431-66-02', since: 2026, closed: [] },
  // Закрыли все договоры.
  aslan: { n: 'Аслан Мальсагов', g: 'm', ph: '+7 928 410-26-93', since: 2024,
    closed: [{ item: 'Samsung Galaxy A54', from: '2024-01', to: '2024-11', n: 10, lates: [] }, { item: 'Холодильник Indesit', from: '2025-02', to: '2025-08', n: 6, lates: [] }] },
  liana: { n: 'Лиана Медова', g: 'f', ph: '+7 928 112-40-77', since: 2025, closed: [{ item: 'Холодильник Atlant', from: '2025-08', to: '2026-06', n: 10, lates: [] }] },
  hedi: { n: 'Хеди Цороева', g: 'f', ph: '+7 938 245-19-03', since: 2026, closed: [{ item: 'Кофемашина De’Longhi', from: '2026-01', to: '2026-07', n: 6, lates: [] }] },
  zeynab: { n: 'Зейнаб Албакова', g: 'f', ph: '+7 928 630-58-21', since: 2025, closed: [{ item: 'Стиральная машина Bosch', from: '2025-05', to: '2025-11', n: 6, lates: [] }] },
  ilyas: { n: 'Ильяс Аушев', g: 'm', ph: '+7 928 077-31-64', since: 2024, closed: [{ item: 'Ноутбук HP', from: '2024-06', to: '2025-03', n: 9, lates: [3] }] },
  tamerlan: { n: 'Тамерлан Гандалоев', g: 'm', ph: '+7 938 508-22-91', since: 2024, closed: [{ item: 'Телевизор Haier 55″', from: '2024-09', to: '2025-06', n: 9, lates: [] }] },
  ahmed: { n: 'Ахмед Точиев', g: 'm', ph: '+7 928 761-04-38', since: 2025, closed: [{ item: 'iPhone 13', from: '2025-01', to: '2025-12', n: 11, lates: [12, 6] }] },
};
const ini = (k) => PEOPLE[k].n.split(' ').map((w) => w[0]).join('');
const first = (k) => PEOPLE[k].n.split(' ')[0];
const fv = (pk, m, f) => (PEOPLE[pk].g === 'f' ? f : m);
const acc = (w) => (w.endsWith('а') ? w.slice(0, -1) + 'у' : w); // «закроет микроволновку»

// Действующие договоры: [№, покупатель, товар, коротко, обложка, цена, взнос, мес., дата договора, платежи [дата, сумма, как, кто, время]].
const RAW = [
  ['Т-000012', 'zarema', 'iPhone 15, 128 ГБ', 'iPhone', 'm-phone', 84000, 12000, 8, '2026-08-06', [['2026-09-06', 9000, 'наличные', 'ahm'], ['2026-10-20', 3000, 'перевод', 'ibr']]],
  ['Т-000009', 'magomed', 'Холодильник Side-by-Side', 'холодильник', 'm-appl', 129900, 20000, 10, '2026-07-26', [['2026-08-26', 11000, 'наличные', 'ahm'], ['2026-09-28', 11000, 'наличные', 'ahm']]],
  ['Т-000015', 'magomed', 'Стиральная машина Haier', 'стиралка', 'm-appl', 36000, 6000, 6, '2026-09-26', []],
  ['Т-000006', 'hadizhat', 'AirPods Pro 2', 'AirPods', 'm-phone', 24990, 0, 6, '2026-06-01', [['2026-07-01', 4200, 'перевод', 'lui'], ['2026-08-01', 4200, 'перевод', 'lui'], ['2026-09-01', 4200, 'перевод', 'lui'], ['2026-10-01', 4200, 'перевод', 'lui']]],
  ['Т-000017', 'beslan', 'Диван угловой «Верона»', 'диван', 'm-furn', 48000, 12000, 6, '2026-09-05', [['2026-10-09', 6000, 'перевод', 'ibr']]],
  ['Т-000013', 'fatima', 'Пылесос Samsung Jet 75', 'пылесос', 'm-appl', 32900, 6500, 6, '2026-08-05', [['2026-09-05', 4400, 'наличные', 'ahm'], ['2026-10-06', 4400, 'наличные', 'ahm'], ['2026-11-08', 2200, 'наличные', 'ahm']]],
  ['Т-000005', 'ruslan', 'Стиральная машина LG', 'стиралка', 'm-appl', 21000, 3000, 6, '2026-06-15', [['2026-07-15', 3000, 'наличные', 'ahm'], ['2026-08-15', 3000, 'наличные', 'ahm'], ['2026-09-15', 3000, 'наличные', 'ahm'], ['2026-10-15', 3000, 'наличные', 'ahm']]],
  ['Т-000021', 'ruslan', 'Микроволновка Bosch', 'микроволновка', 'm-appl', 14990, 2990, 4, '2026-11-11', []],
  ['Т-000014', 'hava', 'Диван-кровать «Милан»', 'диван', 'm-furn', 46600, 5000, 8, '2026-09-15', [['2026-10-15', 5200, 'перевод', 'lui']]],
  ['Т-000004', 'hava', 'Микроволновка Samsung', 'микроволновка', 'm-appl', 12900, 0, 6, '2026-05-15', ['06', '07', '08', '09', '10'].map((m) => [`2026-${m}-15`, 2200, 'перевод', 'lui'])],
  ['Т-000010', 'islam', 'Холодильник Samsung RS62', 'холодильник', 'm-appl', 144000, 24000, 10, '2026-08-15', [['2026-09-15', 12000, 'наличные', 'ahm'], ['2026-10-15', 12000, 'наличные', 'ahm'], ['2026-11-15', 12000, 'наличные', 'ahm', '10:05']]],
  ['Т-000003', 'zalina', 'Телевизор Samsung 55″', 'телевизор', 'm-appl', 55000, 10000, 10, '2026-02-15',
    ['03', '04', '05', '06', '07', '08', '09', '10'].map((m) => [`2026-${m}-15`, 4500, 'перевод', 'lui']).concat([['2026-11-15', 4500, 'перевод', 'lui', '9:40']])],
  ['Т-000019', 'hasan', 'Samsung Galaxy S24, 256 ГБ', 'Galaxy', 'm-phone', 89990, 10000, 10, '2026-10-16', []],
  ['Т-000008', 'madina', 'Samsung Galaxy S24, 128 ГБ', 'Galaxy', 'm-phone', 79990, 8000, 12, '2026-07-18', [['2026-08-18', 6000, 'перевод', 'ibr'], ['2026-09-23', 6000, 'перевод', 'ibr'], ['2026-10-18', 6000, 'перевод', 'ibr']]],
  ['Т-000002', 'leila', 'Пылесос Dyson V12', 'пылесос', 'm-appl', 59990, 9990, 10, '2026-04-20', ['05', '06', '07', '08', '09', '10'].map((m) => [`2026-${m}-20`, 5000, 'перевод', 'lui'])],
  ['Т-000007', 'musa', 'Телевизор LG 43″', 'телевизор', 'm-appl', 32000, 5000, 9, '2026-05-21', [['2026-06-21', 3000, 'наличные', 'ahm'], ['2026-07-21', 3000, 'наличные', 'ahm'], ['2026-08-24', 3000, 'наличные', 'ahm'], ['2026-09-21', 3000, 'наличные', 'ahm'], ['2026-10-21', 3000, 'наличные', 'ahm']]],
  ['Т-000011', 'amina', 'Шкаф-купе «Лофт», 2,4 м', 'шкаф', 'm-furn', 42000, 6000, 6, '2026-08-22', [['2026-09-22', 6000, 'перевод', 'lui'], ['2026-10-22', 6000, 'перевод', 'lui']]],
  ['Т-000016', 'yusup', 'Ноутбук Lenovo IdeaPad', 'ноутбук', 'm-phone', 64990, 10000, 10, '2026-09-28', [['2026-10-28', 5500, 'перевод', 'ibr']]],
  ['Т-000018', 'petimat', 'Кондиционер Haier', 'кондиционер', 'm-appl', 38000, 8000, 6, '2026-10-03', [['2026-11-03', 5000, 'наличные', 'ahm']]],
];

// Помесячно: (цена − взнос) / мес., вверх до 100 ₽; последний платёж добирает разницу.
const split = (fin, n) => {
  const m = Math.ceil(fin / n / 100) * 100;
  return { m, last: fin - m * (n - 1) };
};

const dotState = (i) => (i.paid === i.amt ? 'paid' : i.due < TODAY ? 'late' : i.due === TODAY ? 'today' : 'ahead');

const calc = ([id, pk, item, short, skin, price, down, n, start, rawPays]) => {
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
    assert.equal(left, 0, `${id}: лишние деньги`);
  }
  const paidTotal = sum(pays, (p) => p.amt);
  const remaining = price - paidTotal; // «осталось заплатить»
  assert.equal(remaining, sum(inst, (i) => i.amt - i.paid), `${id}: остаток ≠ график`);
  const lateInst = inst.filter((i) => i.due < TODAY && i.paid < i.amt);
  const overdue = sum(lateInst, (i) => i.amt - i.paid);
  const overdueDays = lateInst.length ? daysBetween(lateInst[0].due, TODAY) : 0;
  const todayInst = inst.find((i) => i.due === TODAY) || null;
  const todayUnpaid = todayInst ? todayInst.amt - todayInst.paid : 0;
  const todayPaidNow = todayInst ? sum(todayInst.parts.filter((x) => x.d === TODAY), (x) => x.x) : 0;
  // Исправление ошибки макета: следующий платёж — со сроком СЕГОДНЯ или позже (было `>`, и сегодняшний выпадал).
  const next = inst.find((i) => i.due >= TODAY && i.paid < i.amt) || null;
  const nextAfter = inst.find((i) => i.due > TODAY && i.paid < i.amt) || null;
  // Этап «платёж N из M»: самый поздний наступивший и не оплаченный платёж, иначе ближайший неоплаченный.
  const cur = inst.filter((i) => i.due <= TODAY && i.paid < i.amt).at(-1) || inst.find((i) => i.paid < i.amt) || null;
  const onLast = !overdue && !!cur && cur.k === n;
  const passed = inst.filter((i) => i.due < TODAY || (i.due === TODAY && i.paid === i.amt));
  const onTime = passed.filter((i) => i.paid === i.amt && i.paidOn <= i.due).length;
  const lates = inst.filter((i) => i.paidOn && i.paidOn > i.due).map((i) => daysBetween(i.due, i.paidOn));
  const paidCount = inst.filter((i) => i.paid === i.amt).length;
  const regPays = pays.filter((p) => !p.down);
  const end = inst[n - 1].due;
  return { id, pk, item, short, skin, price, down, n, start, fin, m, last, inst, pays, regPays, paidTotal, remaining, overdue, overdueDays, todayInst, todayUnpaid, todayPaidNow, next, nextAfter, cur, onLast, passed, onTime, lates, paidCount, end };
};
const C = RAW.map(calc);

// Человек = сумма по его открытым договорам + история закрытых.
const person = (pk) => {
  const cs = C.filter((c) => c.pk === pk);
  const p = PEOPLE[pk];
  const total = sum(cs, (c) => c.remaining); // «всего должен»; в строке списка — «осталось»
  const priceSum = sum(cs, (c) => c.price);
  const overdue = sum(cs, (c) => c.overdue);
  const days = Math.max(0, ...cs.map((c) => c.overdueDays));
  const todayDue = sum(cs, (c) => c.todayUnpaid);
  const todayPaid = sum(cs, (c) => c.todayPaidNow);
  const todayTime = cs.flatMap((c) => c.pays).find((x) => x.d === TODAY)?.t || null;
  const reg = cs.flatMap((c) => c.regPays).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const lastPayD = reg.length ? reg.at(-1).d : null;
  const lastPay = lastPayD ? { d: lastPayD, amt: sum(reg.filter((x) => x.d === lastPayD), (x) => x.amt), t: reg.at(-1).t } : null;
  const downPay = cs.flatMap((c) => c.pays.filter((x) => x.down)).sort((a, b) => (a.d < b.d ? 1 : -1))[0] || null;
  const nexts = cs.filter((c) => c.nextAfter).map((c) => ({ ...c.nextAfter, n: c.n })).sort((a, b) => (a.due < b.due ? -1 : 1));
  const nextAfter = nexts.length ? { due: nexts[0].due, amt: sum(nexts.filter((x) => x.due === nexts[0].due), (x) => x.amt), last: nexts[0].k === nexts[0].n } : null;
  const closedPays = sum(p.closed, (x) => x.n);
  const closedLates = p.closed.flatMap((x) => x.lates);
  const M = closedPays + sum(cs, (c) => c.passed.length); // вовремя N из M (FINANCE §1.2)
  const N = closedPays - closedLates.length + sum(cs, (c) => c.onTime);
  const allLates = closedLates.concat(cs.flatMap((c) => c.lates));
  const worstLate = allLates.length ? Math.max(...allLates) : 0;
  const recent = cs.flatMap((c) => c.passed).sort((a, b) => (a.due < b.due ? -1 : 1)).slice(-6);
  const recentLate = recent.some((i) => i.paidOn && i.paidOn > i.due);
  const beh = overdue ? 'late' : M === 0 ? 'new' : recentLate ? 'slow' : 'ok';
  const stage = !cs.length ? 'closed' : overdue ? 'late' : cs.some((c) => c.onLast) ? 'last' : 'pay';
  const monthly = sum(cs, (c) => c.m);
  let promise = null;
  if (p.promise) promise = { d: p.promise, by: !!p.promiseBy, broken: p.promise < TODAY && (!lastPay || lastPay.d < p.promise) };
  const sortKey = todayDue ? TODAY : nextAfter ? nextAfter.due : '9999';
  return { pk, ...p, cs, total, priceSum, overdue, days, todayDue, todayPaid, todayTime, lastPay, downPay, nextAfter, M, N, worstLate, allLates, beh, stage, monthly, promise, sortKey };
};
const ALL = Object.keys(PEOPLE).filter((k) => !['adam', 'maryam'].includes(k)).map(person);
const P_ = Object.fromEntries(ALL.map((p) => [p.pk, p]));
const open = ALL.filter((p) => p.cs.length);
const byDate = (a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0);
const SEG = {
  late: open.filter((p) => p.stage === 'late').sort((a, b) => b.days - a.days || b.overdue - a.overdue),
  pay: open.filter((p) => p.stage === 'pay').sort(byDate),
  last: open.filter((p) => p.stage === 'last').sort(byDate),
  closed: ALL.filter((p) => p.stage === 'closed'),
};
// Ждут подписи / взноса — договор оформлен, товар не выдан.
const PENDING = [
  { pk: 'adam', item: 'Samsung Galaxy S24', price: 79990, down: 8000, n: 12, d: '2026-11-13', what: 'down' },
  { pk: 'maryam', item: 'Холодильник Bosch', price: 64990, down: 6000, n: 10, d: '2026-11-14', what: 'sign' },
];
const segCount = { late: SEG.late.length, pay: SEG.pay.length, last: SEG.last.length, wait: PENDING.length, closed: SEG.closed.length };
const allCount = Object.values(segCount).reduce((a, b) => a + b, 0);
assert.equal(open.length, SEG.late.length + SEG.pay.length + SEG.last.length, 'сегменты делят людей без остатка');

const totalOut = sum(open, (p) => p.total); // должны магазину
assert.equal(totalOut, sum(C, (c) => c.remaining));
const totalOverdue = sum(SEG.late, (p) => p.overdue);
const buckets = [
  ['до 2 недель', SEG.late.filter((p) => p.days <= 14)],
  ['до месяца', SEG.late.filter((p) => p.days > 14 && p.days <= 30)],
  ['больше месяца', SEG.late.filter((p) => p.days > 30)],
].map(([l, ps]) => ({ l, ps, s: sum(ps, (p) => p.overdue) }));
assert.equal(sum(buckets, (b) => b.s), totalOverdue, 'раскладка просрочки = просрочено всего');

// Сегодня.
const todayPeople = open.filter((p) => p.cs.some((c) => c.todayInst));
const planToday = sum(C.filter((c) => c.todayInst), (c) => c.todayInst.amt);
const receivedToday = sum(C.flatMap((c) => c.pays).filter((x) => x.d === TODAY), (x) => x.amt); // все деньги за день
const paidOfPlan = sum(C, (c) => c.todayPaidNow);
const waitToday = sum(C, (c) => c.todayUnpaid);
assert.equal(planToday, paidOfPlan + waitToday);
const waitPeople = todayPeople.filter((p) => p.todayDue > 0);
const paidPeople = todayPeople.filter((p) => p.todayDue === 0);
// Исправление: Руслан и Хава платят сегодня — их «следующий» обязан быть сегодняшним.
for (const k of ['ruslan', 'hava']) assert(P_[k].cs.some((c) => c.next && c.next.due === TODAY), `${k}: следующий платёж — сегодня`);
const week = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i + 1)).map((d) => {
  const rows = [];
  for (const c of C) for (const x of c.inst) if (x.due === d && x.paid < x.amt) rows.push({ d, pk: c.pk, c, i: x, amt: x.amt - x.paid });
  return rows;
}).flat();
const weekSum = sum(week, (r) => r.amt);
const weekPeople = new Set(week.map((r) => r.pk)).size;

// Ноябрь (для сверки).
const inNov = (d) => d >= '2026-11-01' && d <= '2026-11-30';
const novInst = C.flatMap((c) => c.inst.map((i) => ({ ...i, pk: c.pk })));
const novPlan = sum(novInst.filter((i) => inNov(i.due)), (i) => i.amt);
const novPaid = sum(novInst.filter((i) => inNov(i.due)), (i) => i.paid);
const novWait = sum(novInst.filter((i) => i.due >= TODAY && i.due <= '2026-11-30'), (i) => i.amt - i.paid);
const novLate = sum(novInst.filter((i) => inNov(i.due) && i.due < TODAY), (i) => i.amt - i.paid);
const schedPast = novInst.filter((i) => i.due >= '2026-11-01' && i.due < TODAY);
const collected = sum(schedPast, (i) => i.paid), collectedOf = sum(schedPast, (i) => i.amt);
assert.equal(novPlan, novPaid + novWait + novLate, 'ноябрь: оплачено + ждём + просрочено = по графику');

// Числа из разбора финансиста (FINANCE.md) — модель обязана с ними совпадать.
assert.equal(receivedToday, 16500); assert.equal(planToday, 26600); assert.equal(waitToday, 10100);
assert.equal(totalOverdue, 43400); assert.equal(SEG.late.length, 5); assert.equal(weekSum, 28000); assert.equal(weekPeople, 5);
assert.deepEqual(buckets.map((b) => b.s), [12400, 16000, 15000]);
assert.equal(collected, 7200); assert.equal(collectedOf, 28600);
assert.equal(P_.beslan.N, 10); assert.equal(P_.beslan.M, 12, 'Беслан: вовремя 10 из 12');

// Решение «давать ли ещё»: одно правило для карточки, заявок и «Скоро закроют».
const verdict = (p) => {
  if (p.overdue) return { cls: 'coral', icon: 'alert', t: 'Сначала закрыть просрочку', why: `просрочено ${rub(p.overdue)} · ${p.days} дн.${p.M ? ` · вовремя ${p.N} из ${p.M}` : ''}` };
  if (!p.M) return { cls: 'mute', icon: 'userPlus', t: 'Пока рано судить', why: 'ещё не было ни одного срока платежа' };
  return { cls: 'sage', icon: 'check', t: 'Можно давать ещё', why: `вовремя ${p.N} из ${p.M}${p.worstLate ? ` · опаздывал${fv(p.pk, '', 'а')} до ${p.worstLate} дн.` : ' · просрочек не было'}` };
};

// Заявки.
const APPS = [
  { pk: 'zarema', t: 'сегодня, 11:05', by: 'ibr', item: 'Пылесос Dyson V12', short: 'пылесос', price: 54990, down: 5000, n: 6, confirm: true },
  { pk: 'aslan', t: 'сегодня, 10:42', by: 'lui', item: 'iPhone 16 Pro, 256 ГБ', short: 'iPhone', price: 139990, down: 20000, n: 12 },
  { pk: 'musa', t: 'вчера, 18:30', by: 'ibr', item: 'Холодильник LG GA-B509', short: 'холодильник', price: 58900, down: 8900, n: 10 },
].map((a) => ({ ...a, ...split(a.price - a.down, a.n), fin: a.price - a.down, p: P_[a.pk], end: addMonths(TODAY, a.n) }));
for (const a of APPS) assert.equal(a.m * (a.n - 1) + a.last, a.fin, `заявка ${a.pk}`);

// =====================================================================
// ОБЩИЕ КУСКИ: строка покупателя со шкалой этапа
// =====================================================================
const peopleCSS = `
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(255,255,255,.08);color:var(--tx)}
.av.coral{background:rgba(242,145,127,.13);color:#f6b0a3}
.av.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.av.amber{background:rgba(232,185,100,.13);color:#efc57a}
.av.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.list{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:2px 0}
.list.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.pr{display:grid;grid-template-columns:38px minmax(0,1fr) auto;column-gap:12px;padding:14px 16px;align-items:start}
.pr+.pr,.pr+.offer+.pr{border-top:1px solid var(--line)}
.list.lt .pr+.pr{border-top-color:rgba(242,145,127,.11)}
.pr .hd{min-width:0;padding-top:1px}
.pr .nm{display:block;font-size:15.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-.01em}
.pr .it{display:block;font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.list.lt .pr .it,.list.lt .ft{color:#c4aaa5}
.pr .rt{text-align:right}
.pr .rt .k{display:block;font-size:11.5px;color:var(--tx2)}
.pr .rt .v{display:block;font-size:16px;font-weight:500;margin-top:1px}
.pr .rt .s{display:block;font-size:11.5px;color:var(--tx3);margin-top:1px}
.list.lt .pr .rt .k,.list.lt .pr .rt .s{color:#b89f9a}
.pr .bd{grid-column:2/4;margin-top:6px;min-width:0}
.stg{display:flex;align-items:center;gap:9px}
.stg+.stg{margin-top:7px}
.dots{display:inline-flex;gap:3px;flex:none}
.dt{width:10px;height:10px;border-radius:50%;display:grid;place-items:center;font-size:8.5px;font-weight:800;line-height:1;font-style:normal;flex:none}
.dt.paid{background:var(--sage)}
.dt.ahead{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.32)}
.dt.today{box-shadow:inset 0 0 0 1.8px var(--brass)}
.dt.today::after{content:"";width:4px;height:4px;border-radius:50%;background:var(--brass)}
.dt.late{background:var(--coral);color:#2a1012}
.dots.lg{gap:6px}
.dots.lg .dt{width:18px;height:18px;font-size:12px}
.dots.lg .dt.today::after{width:6px;height:6px}
.dots.lg .dt.ahead{box-shadow:inset 0 0 0 2px rgba(255,255,255,.30)}
.dots.lg .dt.today{box-shadow:inset 0 0 0 2.2px var(--brass)}
.sl{font-size:12.5px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.sl b{color:var(--tx);font-weight:500}
.list.lt .sl{color:#c4aaa5}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.tags .chip svg{flex:none}
.ft{display:flex;flex-wrap:wrap;gap:2px 12px;margin-top:7px;font-size:12.5px;color:var(--tx2)}
.ft span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.ft .pm{color:var(--amber)} .ft .pm.br{color:var(--coral)}
.legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin:12px 4px 0;font-size:12px;color:var(--tx2)}
.legend span{display:inline-flex;align-items:center;gap:6px}
.sh .meta .coral{color:var(--coral)}
.sub2{margin:-4px 4px 12px;font-size:13px;color:var(--tx2);line-height:1.45}
.sub2 b{color:var(--tx);font-weight:500}
.sub2 b.coral{color:var(--coral)}
.calm{display:flex;align-items:center;gap:10px;padding:13px 16px;border-radius:14px;background:rgba(147,201,165,.07);color:#b9dcc4;font-size:14px;line-height:1.4;box-shadow:inset 0 0 0 1px rgba(147,201,165,.14)}
.calm svg{color:var(--sage);flex:none}
.mini{height:34px;padding:0 12px;border-radius:10px;font-size:13px;font-weight:500;flex:none}
.cnt{color:var(--tx3);font-weight:400}
`;

const dotsHTML = (c, lg = false) => {
  const s = c.inst.map(dotState);
  const label = `оплачено ${s.filter((x) => x === 'paid').length} из ${c.n}${s.includes('late') ? `, просрочено ${s.filter((x) => x === 'late').length}` : ''}${s.includes('today') ? ', один платёж сегодня' : ''}`;
  return `<span class="dots${lg ? ' lg' : ''}" role="img" aria-label="${label}">${s.map((x) => `<i class="dt ${x}">${x === 'late' ? '!' : ''}</i>`).join('')}</span>`;
};
const stageLines = (p) => p.cs.length === 1
  ? `<div class="stg">${dotsHTML(p.cs[0])}<span class="sl">платёж <b>${p.cs[0].cur.k} из ${p.cs[0].n}</b></span></div>`
  : p.cs.map((c) => `<div class="stg">${dotsHTML(c)}<span class="sl">${c.short} · <b>${c.cur.k} из ${c.n}</b></span></div>`).join('');

const behChip = (p) => ({
  ok: `<span class="chip sage">${ic('check', 12, 2.4)}вовремя</span>`,
  slow: `<span class="chip amber">${ic('clock', 12, 2.2)}бывают опоздания</span>`,
  new: `<span class="chip mute">${ic('userPlus', 12, 2)}новый</span>`,
  late: '',
})[p.beh];
const tagsHTML = (p) => {
  const t = [];
  if (p.overdue) t.push(`<span class="chip coral">${ic('alert', 12, 2.2)}просрочено <span class="num">${rub(p.overdue)}</span> · ${p.days} дн.</span>`);
  if (p.todayDue) t.push(`<span class="chip brass">${ic('target', 12, 2)}сегодня <span class="num">${rub(p.todayDue)}</span></span>`);
  if (!p.overdue) t.push(behChip(p));
  return `<div class="tags">${t.join('')}</div>`;
};
const paidWord = (p) => fv(p.pk, 'оплатил', 'оплатила');
const footHTML = (p) => {
  const f = [];
  if (p.lastPay) f.push(`<span>${paidWord(p)} ${p.lastPay.d === TODAY ? `сегодня в ${p.lastPay.t}` : dShort(p.lastPay.d)} · <span class="num">${rub(p.lastPay.amt)}</span></span>`);
  else if (p.downPay) f.push(`<span>взнос ${dShort(p.downPay.d)} · <span class="num">${rub(p.downPay.amt)}</span></span>`);
  if (p.overdue) {
    if (p.promise) f.push(p.promise.broken
      ? `<span class="pm br">${ic('x', 12, 2.4)}${fv(p.pk, 'обещал', 'обещала')} ${dShort(p.promise.d)} — не ${fv(p.pk, 'принёс', 'принесла')}</span>`
      : `<span class="pm">${ic('flag', 12, 2)}${fv(p.pk, 'обещал', 'обещала')} ${p.promise.by ? 'до ' : ''}${dShort(p.promise.d)}</span>`);
  } else if (p.nextAfter) {
    f.push(`<span>${p.todayDue ? 'дальше' : 'следующий'} ${dShort(p.nextAfter.due)} · <span class="num">${rub(p.nextAfter.amt)}</span>${p.nextAfter.last && p.cs.length === 1 ? ' · последний' : ''}</span>`);
  }
  return `<div class="ft">${f.join('')}</div>`;
};
const avCls = (p) => ({ late: 'coral', slow: 'amber', ok: 'sage', new: '' })[p.beh];
const personRow = (p, href = '#', tag = 'a') => `<${tag} class="pr"${tag === 'a' ? ` href="${href}"` : ''}>
    <span class="av ${avCls(p)}">${ini(p.pk)}</span>
    <span class="hd"><span class="nm">${p.n}</span><span class="it">${p.cs.length > 1 ? `${p.cs.length} ${plural(p.cs.length, 'договор', 'договора', 'договоров')}` : p.cs[0].item}</span></span>
    <span class="rt"><span class="k">осталось</span><span class="v num">${rub(p.total)}</span><span class="s num">из ${rub(p.priceSum)}</span></span>
    <span class="bd">${stageLines(p)}${tagsHTML(p)}${footHTML(p)}</span>
  </${tag}>`;
const legend = `<div class="legend" aria-label="Обозначения шкалы"><span><i class="dt paid"></i>оплачен</span><span><i class="dt today"></i>сегодня</span><span><i class="dt late">!</i>просрочен</span><span><i class="dt ahead"></i>впереди</span></div>`;
const personHref = (pk) => (pk === 'beslan' ? '3-person.html' : pk === 'zalina' ? '6-calm.html' : '#');

// =====================================================================
// 1. СЕГОДНЯ — 4 числа (FINANCE §4.1), дальше люди той же строкой, что в «Покупателях»
// =====================================================================
const todayCSS = `
.day{position:relative;border-radius:20px;padding:20px 20px 18px;overflow:hidden;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.20),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.day .rw{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2);gap:10px}
.day .rw b{color:var(--tx);font-weight:500}
.day .big{font-size:56px;line-height:1;font-weight:250;letter-spacing:-.03em;margin:12px 0 20px}
.day .big .cur{font-size:30px;margin-left:6px;color:var(--brass);font-weight:300}
.track{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-bottom:12px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.track i::after{content:"";position:absolute;right:-5px;top:-4px;width:12px;height:12px;border-radius:50%;background:#f0d7a6;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.t3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.t3>a{border-radius:14px;padding:12px 11px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);display:flex;flex-direction:column}
.t3 .k{font-size:12px;color:var(--tx2);line-height:1.25;min-height:30px}
.t3 .v{font-size:17px;font-weight:500;margin-top:6px}
.t3 .v.cr{color:var(--coral)}
.t3 .s{font-size:11.5px;color:var(--tx3);margin-top:4px;line-height:1.35}
.t3 .s b{color:var(--tx2);font-weight:500}
.wk{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;align-items:start;padding:12px 16px}
.wk .tags{margin-top:6px}
.wk+.wk{border-top:1px solid var(--line)}
.wk .dd{font-size:12.5px;color:var(--tx2);line-height:1.15}
.wk .dd b{display:block;color:var(--tx);font-weight:500;font-size:16px}
.wk .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wk .p{font-size:12.5px;color:var(--tx2);margin-top:2px;line-height:1.4}
`;
const wkRow = (r) => {
  const p = P_[r.pk];
  return `<a class="wk" href="${personHref(r.pk)}"><span class="dd">${wd(r.d)}<b>${dt(r.d).getUTCDate()}</b></span><span><div class="n">${p.n}</div><div class="p">платёж ${r.i.k} из ${r.c.n} · <span class="num">${rub(r.amt)}</span></div><div class="tags">${behChip(p)}</div></span></a>`;
};
const today = page('Сегодня', peopleCSS + todayCSS, `
<main class="page">
  <header class="top">
    <div><h1>Сегодня</h1><div class="sub">${WDL[dt(TODAY).getUTCDay()]}, ${dLong(TODAY)}</div></div>
    <a class="monogram" href="#" aria-label="Магазин">ЭН</a>
  </header>

  <section class="day" aria-label="Деньги за день">
    <div class="rw"><span>Пришло сегодня</span><span>заплатили <b>${paidPeople.length} из ${todayPeople.length}</b> человек</span></div>
    <div class="big num">${num(receivedToday)}<span class="cur">₽</span></div>
    <div class="track"><i style="width:${Math.round((paidOfPlan / planToday) * 100)}%"></i></div>
    <div class="rw"><span>из <b class="num">${rub(planToday)}</b> по графику на сегодня</span></div>
  </section>
  <nav class="t3" aria-label="Деньги, которых ждём">
    <a href="#wait"><span class="k">Ждём сегодня</span><span class="v num">${rub(waitToday)}</span><span class="s">${waitPeople.length} чел. · срок сегодня</span></a>
    <a href="#late"><span class="k">Просрочено на сегодня</span><span class="v cr num">${rub(totalOverdue)}</span><span class="s">${SEG.late.length} чел. · больше месяца <b class="num">${rub(buckets[2].s)}</b></span></a>
    <a href="#week"><span class="k">Ближайшие 7 дней</span><span class="v num">${rub(weekSum)}</span><span class="s">${weekPeople} чел. · ${dt(addDays(TODAY, 1)).getUTCDate()}–${dShort(addDays(TODAY, 7))}</span></a>
  </nav>
  ${legend}

  <div class="sh" id="wait"><h2>Ждём сегодня</h2><span class="meta">${waitPeople.length} чел.</span></div>
  <p class="sub2">${ic('bell', 13, 2)} Напоминание в WhatsApp ушло в 9:00 — второй раз не пишите.</p>
  <section class="list">${waitPeople.map((p) => personRow(p, personHref(p.pk))).join('')}</section>

  <div class="sh" id="late"><h2>Просрочили</h2><span class="meta">${SEG.late.length} чел.</span></div>
  <p class="sub2">${buckets.map((b) => `${b.l} <b class="num">${rub(b.s)}</b>`).join(' · ')}</p>
  <section class="list lt">${SEG.late.map((p) => personRow(p, personHref(p.pk))).join('')}</section>

  <div class="sh"><h2>Уже заплатили</h2><span class="meta">${paidPeople.length} чел. · <b class="num">${rub(receivedToday)}</b></span></div>
  <section class="list">${paidPeople.map((p) => personRow(p, personHref(p.pk))).join('')}</section>

  <div class="sh" id="week"><h2>Ближайшие 7 дней</h2><span class="meta">${dt(addDays(TODAY, 1)).getUTCDate()}–${dShort(addDays(TODAY, 7))}</span></div>
  <section class="list">${week.map(wkRow).join('')}</section>
  <p class="sub2" style="margin-top:10px">Дни без платежей не показаны.</p>
</main>
${dock('today')}
`);

// =====================================================================
// 2. ПОКУПАТЕЛИ — сегменты по этапу, строка со шкалой
// =====================================================================
const listCSS = `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2);line-height:1.45}
.sum b{color:var(--tx);font-weight:500}
.sum b.coral{color:var(--coral)}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.segs{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.segs a{height:34px;padding:0 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--tx2);background:var(--s1);white-space:nowrap}
.segs a.on{background:var(--tx);color:#141414}
.segs a .c{color:var(--tx3)}
.segs a .c.cr{color:var(--coral)}
.segs a.on .c{color:#6c665c}
.wrow{display:grid;grid-template-columns:38px minmax(0,1fr) auto;column-gap:12px;align-items:center;padding:13px 16px}
.wrow+.wrow{border-top:1px solid var(--line)}
.wrow .n{font-size:15px;font-weight:500}
.wrow .p{font-size:13px;color:var(--tx2);margin-top:2px;line-height:1.4}
.wrow .dots{margin-top:7px}
.more{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;margin-top:10px;border-radius:14px;color:var(--tx);font-size:14.5px;font-weight:500;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.more small{display:block;color:var(--tx2);font-size:12.5px;font-weight:400;margin-top:2px}
.more svg{color:var(--tx3);flex:none}
`;
const pendingRow = (x) => {
  const p = PEOPLE[x.pk];
  const ghost = { inst: Array.from({ length: x.n }, () => ({ paid: 0, amt: 1, due: '9999' })), n: x.n };
  return `<div class="wrow"><span class="av brass">${ini(x.pk)}</span><span><div class="n">${p.n}</div><div class="p">${x.item} · ${x.what === 'down'
    ? `подписал ${dShort(x.d)}, взнос <span class="num">${rub(x.down)}</span> не внесён — товар не выдавать`
    : `одобрена ${dShort(x.d)}, договор не подписан`}</div>${dotsHTML(ghost)}</span>${x.what === 'down' ? '<button class="btn btn-brass mini">Взнос</button>' : '<button class="btn btn-glass mini">Напомнить</button>'}</div>`;
};
const segNav = (on) => `<nav class="segs" aria-label="Этап">
    <a class="${on === 'all' ? 'on' : ''}" href="2-people.html">Все <span class="c">${allCount}</span></a>
    <a class="${on === 'late' ? 'on' : ''}" href="#">Просрочили <span class="c cr">${segCount.late}</span></a>
    <a class="${on === 'pay' ? 'on' : ''}" href="#">Платят <span class="c">${segCount.pay}</span></a>
    <a class="${on === 'last' ? 'on' : ''}" href="5-closing.html">Последний платёж <span class="c">${segCount.last}</span></a>
    <a class="${on === 'wait' ? 'on' : ''}" href="#">Ждут подписи <span class="c">${segCount.wait}</span></a>
    <a class="${on === 'closed' ? 'on' : ''}" href="5-closing.html">Закрыли <span class="c">${segCount.closed}</span></a>
  </nav>`;
const peopleHead = `<header class="top">
    <div><h1>Покупатели</h1></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">Должны магазину <b class="num">${rub(totalOut)}</b> · просрочено <b class="num coral">${rub(totalOverdue)}</b> у ${SEG.late.length} чел.</p>
  <label class="search">${ic('search', 19)}<span>Имя или телефон</span></label>`;

const people = page('Покупатели', peopleCSS + listCSS, `
<main class="page">
  ${peopleHead}
  ${segNav('all')}
  ${legend}

  <div class="sh"><h2>Ждут подписи <span class="cnt">${PENDING.length}</span></h2><span class="meta">товар ещё не выдан</span></div>
  <section class="list">${PENDING.map(pendingRow).join('')}</section>

  <div class="sh"><h2>Просрочили <span class="cnt">${SEG.late.length}</span></h2><span class="meta">по дням просрочки</span></div>
  <p class="sub2">просрочено <b class="num coral">${rub(totalOverdue)}</b>: ${buckets.map((b) => `${b.l} <b class="num">${rub(b.s)}</b>`).join(' · ')}</p>
  <section class="list lt">${SEG.late.map((p) => personRow(p, personHref(p.pk))).join('')}</section>

  <div class="sh"><h2>Платят <span class="cnt">${SEG.pay.length}</span></h2><span class="meta">по дате платежа</span></div>
  <section class="list">${SEG.pay.map((p) => personRow(p, personHref(p.pk))).join('')}</section>

  <div class="sh"><h2>Последний платёж <span class="cnt">${SEG.last.length}</span></h2><span class="meta">скоро закроют</span></div>
  <section class="list">${SEG.last.map((p) => personRow(p, personHref(p.pk))).join('')}</section>
  <a class="more" href="5-closing.html"><span>${ic('gift', 17, 1.8)} Кому предложить новую покупку<small>${SEG.last.length} закрывают договор · ${SEG.closed.length} закрыли все договоры</small></span>${ic('chevR', 17, 1.8)}</a>
</main>
${dock('users')}
`);

// =====================================================================
// 3 и 6. КАРТОЧКА ПОКУПАТЕЛЯ — путь, «получить сейчас», решение
// =====================================================================
const mi = (s) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;
const pathHTML = (p) => {
  const items = [
    ...p.closed.map((x) => ({ kind: 'closed', item: x.item, a: mi(x.from), b: mi(x.to) + 1, note: `${ymLabel(x.from)} – ${ymLabel(x.to)} · ${x.lates.length ? `вовремя ${x.n - x.lates.length} из ${x.n}` : `${x.n} из ${x.n} вовремя`}`, x })),
    ...p.cs.map((c) => ({ kind: 'open', item: c.item, a: mi(c.start), b: mi(c.end) + 1, note: `${ymLabel(c.start)} – ${ymLabel(c.end)} · идёт, платёж ${c.cur.k} из ${c.n}`, c })),
  ].sort((x, y) => x.a - y.a);
  const y0 = Math.floor(Math.min(...items.map((x) => x.a)) / 12);
  const y1 = Math.floor(Math.max(...items.map((x) => x.b - 1), mi(TODAY)) / 12);
  const R0 = y0 * 12, R1 = (y1 + 1) * 12;
  const pct = (x) => ((x - R0) / (R1 - R0)) * 100;
  const tPos = pct(mi(TODAY) + (dt(TODAY).getUTCDate() - 1) / 30);
  const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
  const lanes = items.map((x) => {
    const l = pct(x.a), w = pct(x.b) - l;
    const bar = x.kind === 'closed'
      ? `<i class="bar done" style="left:${l}%;width:${w}%"></i>`
      : `<i class="bar run" style="left:${l}%;width:${w}%">${x.c.inst.map((i) => `<b class="${dotState(i)}"></b>`).join('')}</i>`;
    const right = l > 50;
    return `<div class="lane"><div class="lt2">${bar}</div><div class="lab" style="${right ? `text-align:right;padding-right:${Math.max(0, 100 - l - w)}%` : `padding-left:${l}%`}"><span class="li">${x.kind === 'closed' ? ic('check', 12, 2.4) : ic('target', 12, 2)}${x.item}</span><span class="ln">${x.note}</span></div></div>`;
  }).join('');
  return `<section class="path" aria-label="Все договоры на одной ленте">
    <div class="yrs">${years.map((y) => `<span style="left:${pct(y * 12)}%">${y}</span>`).join('')}</div>
    <div class="grid">${years.slice(1).map((y) => `<i style="left:${pct(y * 12)}%"></i>`).join('')}<i class="now${tPos > 70 ? ' r' : ''}" style="left:${tPos}%"><em>сегодня</em></i></div>
    ${lanes}
  </section>`;
};
const cardCSS = `
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px;gap:10px}
.crumb{flex:1;font-size:14px;color:var(--tx2)}
.pc{padding:18px;border-radius:18px}
.pc .hd{display:flex;gap:12px;align-items:center}
.pc .hd .av{width:48px;height:48px;font-size:15px}
.pc .n{font-size:21px;font-weight:500;letter-spacing:-.02em}
.pc .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.m-late.pc .p{color:#cfb2ad}
.pc .since{margin-top:14px;font-size:14px;color:var(--tx)}
.pc .since span{color:var(--tx2)}
.m-late.pc .since span{color:#cfb2ad}
.pc .acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
.pc .acts .btn{font-size:14px;gap:6px;height:44px}
.path{position:relative;border-radius:var(--r);padding:12px 14px 26px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.path .yrs{position:relative;height:18px;font-size:11.5px;color:var(--tx3);margin:0 0 4px}
.path .yrs span{position:absolute;top:0;padding-left:4px}
.path .grid{position:absolute;left:14px;right:14px;top:30px;bottom:24px;pointer-events:none}
.path .grid i{position:absolute;top:-14px;bottom:0;width:1px;background:rgba(255,255,255,.06)}
.path .grid i.now{width:1.5px;background:rgba(220,187,130,.55);top:-16px;bottom:-2px}
.path .grid i.now em{position:absolute;bottom:-18px;left:6px;font-style:normal;font-size:11px;color:var(--brass);white-space:nowrap}
.path .grid i.now.r em{left:auto;right:6px}
.lane{position:relative;padding:8px 0 6px}
.lane+.lane{border-top:1px dashed rgba(255,255,255,.05)}
.lt2{position:relative;height:12px}
.bar{position:absolute;top:0;height:12px;border-radius:4px;display:flex;gap:1.5px;overflow:hidden;z-index:1}
.bar.done{background:rgba(147,201,165,.55)}
.bar.run{background:transparent}
.bar.run b{flex:1;height:12px;border-radius:2px}
.bar.run b.paid{background:var(--sage)}
.bar.run b.late{background:var(--coral)}
.bar.run b.today{background:var(--brass)}
.bar.run b.ahead{box-shadow:inset 0 0 0 1.3px rgba(255,255,255,.30)}
.lab{margin-top:6px;line-height:1.3}
.lab .li{display:inline-flex;align-items:center;gap:5px;font-size:13.5px;font-weight:500;background:var(--s1);padding-right:3px}
.lab .li svg{color:var(--sage)}
.lab .ln{display:inline-block;font-size:12px;color:var(--tx2);margin-top:1px;background:var(--s1);padding-right:3px}
.lab .li+.ln{margin-top:1px}
.lab{display:flex;flex-direction:column;white-space:nowrap}
.lab[style*="text-align:right"]{align-items:flex-end}
.box{border-radius:var(--r);padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.box.late{background:linear-gradient(170deg,#211415,#170f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.28)}
.box .lbl{font-size:13px;color:var(--tx2)}
.box.late .lbl{color:#cfb2ad}
.box .big{font-size:44px;font-weight:250;letter-spacing:-.03em;line-height:1;margin-top:6px}
.box .big .cur{font-size:24px;margin-left:4px;color:var(--tx2)}
.comp{margin-top:12px;border-top:1px solid rgba(255,255,255,.07)}
.box.late .comp{border-top-color:rgba(242,145,127,.14)}
.comp div{display:flex;align-items:center;gap:8px;padding:9px 0;font-size:14px;border-bottom:1px solid rgba(255,255,255,.05)}
.box.late .comp div{border-bottom-color:rgba(242,145,127,.10)}
.comp div span:first-of-type{flex:1}
.comp .cr{color:#f6a798} .comp .am{color:var(--amber)} .comp .sg{color:#a6d6b6} .comp .t2{color:var(--tx2)}
.pick{display:flex;gap:6px;margin-top:12px}
.pick a{flex:1;height:46px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:14px;font-weight:500;background:rgba(255,255,255,.06);line-height:1.15}
.pick a small{font-size:11px;color:var(--tx2);font-weight:400}
.pick a.on{background:rgba(220,187,130,.14);color:var(--brass);box-shadow:inset 0 0 0 1px rgba(220,187,130,.4)}
.box .btn.full{width:100%;height:50px;margin-top:12px;font-size:15.5px}
.vd{display:flex;gap:12px;align-items:flex-start}
.vd .ico{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;flex:none}
.vd .ico.coral{background:rgba(242,145,127,.14);color:var(--coral)}
.vd .ico.sage{background:rgba(147,201,165,.14);color:var(--sage)}
.vd .t{font-size:17px;font-weight:500;letter-spacing:-.01em}
.vd .w{font-size:13.5px;color:var(--tx2);margin-top:4px;line-height:1.45}
.vd .w b{color:var(--tx);font-weight:500}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}
.tiles>div{border-radius:12px;padding:10px 11px;background:rgba(255,255,255,.04)}
.tiles .k{font-size:11.5px;color:var(--tx2)}
.tiles .v{font-size:16px;font-weight:500;margin-top:4px}
.tiles .s{font-size:11.5px;color:var(--tx3);margin-top:2px}
.oc{padding:16px;border-radius:var(--r)}
.oc .head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.oc .n{font-size:16px;font-weight:500}
.oc .p{font-size:13px;color:var(--tx2);margin-top:3px}
.m-late.oc .p,.m-late.oc .k,.m-late.oc .s{color:#cfb2ad}
.oc .stg{margin-top:16px}
.oc .sl{font-size:13.5px}
.oc .two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)}
.oc .two .k{font-size:12px;color:var(--tx2)}
.oc .two .v{font-size:17px;font-weight:500;margin-top:3px}
.oc .two .s{font-size:12px;color:var(--tx2);margin-top:2px}
.oc .two>div:last-child{text-align:right}
.oc .nx{margin-top:12px;padding-top:10px;border-top:1px solid rgba(242,145,127,.14);font-size:13px;color:#cfb2ad}
.last{display:flex;gap:12px;align-items:flex-start;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.last .fi{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(255,255,255,.07);color:var(--tx2)}
.last .n{font-size:12.5px;color:var(--tx2)}
.last .p{font-size:14.5px;margin-top:3px;line-height:1.4}
.last .go{font-size:13px;color:var(--brass);margin-top:8px;display:flex;align-items:center;gap:4px}
`;
const PART = 3000; // кнопка «часть»
const contractBox = (c) => `<article class="wcard ${c.overdue ? 'm-late' : c.skin} oc"><a href="#">
    <div class="head"><div><div class="n">${c.item}</div><div class="p">${c.id} · ${ymLabel(c.start)} – ${ymLabel(c.end)}</div></div>${c.overdue ? `<span class="chip coral">${ic('alert', 12, 2.2)}${c.overdueDays} дн.</span>` : ''}</div>
    <div class="stg">${dotsHTML(c, true)}</div>
    <div class="stg"><span class="sl">платёж <b>${c.cur.k} из ${c.n}</b>${c.onLast ? ' · последний' : ''} · оплачено ${c.paidCount} из ${c.n}</span></div>
    <div class="two">
      <div><div class="k">Осталось заплатить</div><div class="v num">${rub(c.remaining)}</div><div class="s num">из ${rub(c.price)}</div></div>
      ${c.overdue
        ? `<div><div class="k">Просрочено</div><div class="v num coral">${rub(c.overdue)}</div><div class="s">платёж ${dShort(c.inst.find((i) => i.due < TODAY && i.paid < i.amt).due)} · ${c.overdueDays} дн.</div></div>`
        : `<div><div class="k">Следующий</div><div class="v num">${rub(c.next.amt)}</div><div class="s">${dLong(c.next.due)}${c.next.k === c.n ? ' · последний' : ''}</div></div>`}
    </div>
    ${c.overdue ? `<div class="nx">следующий ${dLong(c.nextAfter.due)} · <span class="num">${rub(c.nextAfter.amt)}</span></div>` : ''}
  </a></article>`;

const cardScreen = (pk) => {
  const p = P_[pk];
  const v = verdict(p);
  const allContracts = p.closed.length + p.cs.length;
  const lateC = p.cs.find((c) => c.overdue);
  const daysSincePay = p.lastPay ? daysBetween(p.lastPay.d, TODAY) : null;
  const getNow = p.overdue + p.todayDue;
  const nowBlock = p.overdue
    ? `<section class="box late" aria-label="Что получить сейчас">
        <div class="lbl">Получить сейчас</div>
        <div class="big num">${num(getNow)}<span class="cur">₽</span></div>
        <div class="comp">
          <div><span class="cr">${ic('alert', 14, 2.2)} просрочено · платёж ${dShort(lateC.inst.find((i) => i.due < TODAY && i.paid < i.amt).due)} · ${p.days} дн.</span><span class="num cr">${rub(p.overdue)}</span></div>
          ${p.todayDue ? `<div><span>сегодня по графику</span><span class="num">${rub(p.todayDue)}</span></div>` : ''}
          ${p.promise ? `<div><span class="am">${ic('flag', 14, 2)} ${fv(pk, 'обещал', 'обещала')} ${p.promise.by ? 'до ' : ''}${dShort(p.promise.d)}</span><span class="t2">${rel(p.last[0])}, ${p.last[2].split(' ')[0]}</span></div>` : ''}
          <div><span class="t2">${paidWord(p)} ${dShort(p.lastPay.d)} · ${daysSincePay} дн. назад</span><span class="num t2">${rub(p.lastPay.amt)}</span></div>
        </div>
        <div class="pick">
          <a href="#" class="on">${num(p.overdue)}<small>просрочка</small></a>
          <a href="#">${num(PART)}<small>часть</small></a>
          <a href="#">${num(p.overdue + p.nextAfter.amt)}<small>с ${MI[dt(p.nextAfter.due).getUTCMonth()]}</small></a>
        </div>
        <button class="btn btn-brass full">${ic('ruble', 18, 1.9)}Принять ${rub(p.overdue)}</button>
      </section>`
    : `<section class="box" aria-label="Что получить сейчас">
        <div class="lbl">Получить сейчас</div>
        <div class="vd" style="margin-top:8px"><span class="ico sage">${ic('check', 18, 2.2)}</span><div><div class="t">Сейчас ничего не ${fv(pk, 'должен', 'должна')}</div><div class="w">${p.lastPay.d === TODAY ? `Сегодня в ${p.lastPay.t} ${fv(pk, 'оплатил', 'оплатила')} <b class="num">${rub(p.lastPay.amt)}</b>.` : `${paidWord(p)} ${dLong(p.lastPay.d)}.`}</div></div></div>
        <div class="comp">
          ${p.cs.map((c) => `<div><span>следующий · ${dLong(c.next.due)}${c.next.k === c.n ? ' · последний' : ''}</span><span class="num">${rub(c.next.amt)}</span></div>`).join('')}
        </div>
      </section>`;
  const tiles = `<div class="tiles">
      <div><div class="k">Посл. оплата</div><div class="v">${p.lastPay.d === TODAY ? 'сегодня' : dShort(p.lastPay.d)}</div><div class="s num">${rub(p.lastPay.amt)}</div></div>
      <div><div class="k">Вовремя</div><div class="v num">${p.N} из ${p.M}</div><div class="s">все платежи</div></div>
      <div><div class="k">Платит в месяц</div><div class="v num">${rub(p.monthly)}</div><div class="s">${p.cs.length > 1 ? `по ${p.cs.length} договорам` : 'по графику'}</div></div>
    </div>`;
  const closing = p.cs.find((c) => c.onLast);
  const reason = p.overdue
    ? `Просрочено <b class="num">${rub(p.overdue)}</b> · ${p.days} дн. Раньше ${fv(pk, 'платил', 'платила')} хорошо: ${p.closed.length ? `закрыл${fv(pk, '', 'а')} ${p.closed.length} ${plural(p.closed.length, 'договор', 'договора', 'договоров')} без опозданий, ` : ''}${p.allLates.length ? `по текущему договору раз опоздал${fv(pk, '', 'а')} на ${p.worstLate} дн.` : ''} Когда закроет просрочку — можно.`
    : `Вовремя <b>${p.N} из ${p.M}</b>, просрочек не было ни разу.${closing ? ` ${dLong(closing.next.due)} закроет ${acc(closing.short)} — хороший момент предложить новую покупку.` : ''}`;
  return page(p.n, peopleCSS + cardCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="2-people.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="crumb">Покупатели</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="wcard ${p.overdue ? 'm-late' : 'm-phone'} pc">
    <div class="hd"><span class="av ${avCls(p)}">${ini(pk)}</span><div><div class="n">${p.n}</div><div class="p num">${p.ph}</div></div></div>
    <div class="since">Покупает у нас с ${p.since} <span>· ${allContracts} ${plural(allContracts, 'договор', 'договора', 'договоров')}: ${p.closed.length} ${plural(p.closed.length, 'закрыт', 'закрыто', 'закрыто')}, ${p.cs.length} ${plural(p.cs.length, 'идёт', 'идут', 'идут')}</span></div>
    <div class="acts">
      <button class="btn btn-glass">${ic('phone', 16)}Позвонить</button>
      <button class="btn btn-glass">${ic('chat', 16)}WhatsApp</button>
    </div>
  </article>

  <div class="sh"><h2>Путь</h2><span class="meta">все договоры по времени</span></div>
  ${pathHTML(p)}

  <div class="sh"><h2>Сейчас</h2></div>
  ${nowBlock}

  <div class="sh"><h2>Давать ещё?</h2></div>
  <section class="box">
    <div class="vd"><span class="ico ${v.cls}">${ic(v.icon, 18, 2.2)}</span><div><div class="t">${v.t}</div><div class="w">${reason}</div></div></div>
    ${tiles}
    ${!p.overdue && closing ? `<button class="btn btn-brass full">${ic('gift', 18, 1.9)}Предложить новую покупку</button>` : ''}
  </section>
  ${!p.overdue ? `<div class="calm" style="margin-top:10px">${ic('check', 18, 2.2)}<span>Просрочек не было ни разу — напоминать не приходилось.</span></div>` : ''}

  <div class="sh"><h2>${p.cs.length > 1 ? 'Договоры' : 'Договор'}</h2><span class="meta">${p.closed.length ? `закрытые — на ленте выше` : ''}</span></div>
  ${p.cs.map(contractBox).join('')}

  <div class="sh"><h2>Последний контакт</h2></div>
  <a class="last" href="#"><span class="fi">${ic(p.last[2].startsWith('WhatsApp') ? 'chat' : p.last[3].startsWith('Звонок') ? 'phone' : 'ruble', 15, 1.9)}</span><span><div class="n">${rel(p.last[0], p.last[1])} · ${p.last[2]}</div><div class="p">${p.last[3]}</div><div class="go">Все контакты ${ic('chevR', 14, 1.8)}</div></span></a>
</main>
${dock('users')}
`);
};
function rel(d, t) {
  const n = daysBetween(d, TODAY);
  const day = n === 0 ? 'сегодня' : n === 1 ? 'вчера' : dShort(d);
  return t ? `${day} ${t}` : day;
}

// =====================================================================
// 4. ЗАЯВКИ — та же строка человека + «после покупки будет»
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
.app .top2{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--tx3)}
.app .cur2{margin-top:10px;border-radius:14px;background:rgba(255,255,255,.035);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}
.app.risk .cur2{background:rgba(242,145,127,.06);box-shadow:inset 0 0 0 1px rgba(242,145,127,.18)}
.app .cur2 .pr{padding:12px 12px}
.app .cur2 .cap{font-size:12px;color:var(--tx2);padding:10px 12px 0}
.hist{display:grid;grid-template-columns:38px 1fr;gap:12px;align-items:center;padding:12px}
.hist .n{font-size:15.5px;font-weight:500}
.hist .p{font-size:13px;color:var(--tx2);margin-top:2px}
.vline{display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:14px;line-height:1.4}
.vline svg{flex:none;margin-top:2px}
.vline.coral{color:#f6a798} .vline.sage{color:#a6d6b6}
.vline span span{color:var(--tx2)}
.app h3{font-size:17px;font-weight:500;letter-spacing:-.01em;margin-top:16px;line-height:1.25}
.app .how{font-size:13px;color:var(--tx2);margin-top:3px;line-height:1.4}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.terms>div{border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.04)}
.terms .k{font-size:12px;color:var(--tx2)}
.terms .v{font-size:17px;font-weight:500;margin-top:3px}
.terms .v.br{color:var(--brass)}
.terms .s{font-size:12px;color:var(--tx3);margin-top:2px}
.after{margin-top:12px;border-radius:12px;padding:4px 12px;background:rgba(220,187,130,.06);box-shadow:inset 0 0 0 1px rgba(220,187,130,.16)}
.after .cap{font-size:12px;color:var(--brass);padding:8px 0 2px}
.after div.r{display:flex;justify-content:space-between;gap:10px;padding:8px 0}
.after div.r+div.r{border-top:1px solid rgba(220,187,130,.10)}
.after .k{font-size:14px}
.after .s{font-size:12px;color:var(--tx2);margin-top:2px}
.after .v{font-size:16px;font-weight:500;text-align:right}
.after .v.cr{color:var(--coral)}
.acts3{display:grid;grid-template-columns:48px 1fr 1.3fr;gap:8px;margin-top:14px}
.acts3 .btn{padding:0}
.confirm{margin-top:14px;border-radius:14px;padding:14px;background:#211415;box-shadow:inset 0 0 0 1px rgba(242,145,127,.30)}
.confirm .q{font-size:15px;font-weight:500;display:flex;gap:8px;align-items:center}
.confirm .q svg{color:var(--coral)}
.confirm .e{font-size:13.5px;color:#d6bcb6;margin-top:6px;line-height:1.45}
.confirm .e b{color:var(--tx);font-weight:500}
.confirm .bb{display:grid;grid-template-columns:1.25fr 1fr;gap:8px;margin-top:12px}
.confirm .bb .btn{padding:0 10px;font-size:14px}
.btn-warn{background:transparent;color:#f6a798;box-shadow:inset 0 0 0 1px rgba(242,145,127,.45)}
.done{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.drow{display:flex;align-items:center;gap:12px;padding:13px 16px}
.drow+.drow{border-top:1px solid var(--line)}
.drow .sd{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none}
.drow .sd.ok{background:rgba(147,201,165,.13);color:var(--sage)}
.drow .sd.no{background:rgba(255,255,255,.07);color:var(--tx2)}
.drow .l{flex:1;min-width:0}
.drow .n{font-size:15px;font-weight:500}
.drow .p{font-size:13px;color:var(--tx2);margin-top:2px;line-height:1.35}
.drow .r{font-size:13px;color:var(--tx2);text-align:right;flex:none}
`;
const appCard = (a) => {
  const p = a.p;
  const v = verdict(p);
  const nowTotal = p.total, nowMonthly = p.monthly;
  const afterTotal = nowTotal + a.fin, afterMonthly = nowMonthly + a.m;
  const nth = p.closed.length + p.cs.length + 1;
  const cur = p.cs.length
    ? `<div class="cur2"><div class="cap">Сейчас · покупает с ${p.since} · это будет ${nth}-й договор</div>${personRow(p, '', 'div')}</div>`
    : `<div class="cur2"><div class="cap">Сейчас · покупает с ${p.since} · это будет ${nth}-й договор</div><div class="hist"><span class="av sage">${ini(a.pk)}</span><span><div class="n">${p.n}</div><div class="p">закрыл${fv(a.pk, '', 'а')} ${p.closed.length} ${plural(p.closed.length, 'договор', 'договора', 'договоров')} · сейчас ничего не ${fv(a.pk, 'должен', 'должна')}</div></span></div></div>`;
  const vline = `<div class="vline ${v.cls}">${ic(v.icon, 16, 2.2)}<span>${v.t} <span>· ${v.why}</span></span></div>`;
  const curShort = p.cs.map((c) => c.short).join(' + ');
  const after = `<div class="after"><div class="cap">После покупки</div>
      <div class="r"><div><div class="k">Всего будет ${fv(a.pk, 'должен', 'должна')}</div><div class="s">${nowTotal ? `<span class="num">${num(nowTotal)}</span> сейчас + <span class="num">${num(a.fin)}</span> ${a.short}` : `только ${a.short}`}</div></div><div class="v num">${rub(afterTotal)}</div></div>
      <div class="r"><div><div class="k">Будет платить в месяц</div><div class="s">${nowMonthly ? `<span class="num">${num(nowMonthly)}</span> ${curShort} + <span class="num">${num(a.m)}</span> ${a.short}` : `только ${a.short}`}</div></div><div class="v num">${rub(afterMonthly)}</div></div>
      ${p.overdue ? `<div class="r"><div><div class="k">И сначала просрочка</div><div class="s">уже не заплачено в срок</div></div><div class="v cr num">${rub(p.overdue)}</div></div>` : ''}
    </div>`;
  const acts = a.confirm
    ? `<div class="confirm" role="alertdialog" aria-label="Подтверждение">
        <div class="q">${ic('lock', 17, 2)}Одобрить при просрочке ${p.days} дн.?</div>
        <div class="e">${first(a.pk)} не ${fv(a.pk, 'принёс', 'принесла')} <b class="num">${rub(p.overdue)}</b>. После одобрения всего будет ${fv(a.pk, 'должен', 'должна')} <b class="num">${rub(afterTotal)}</b> и платить <b class="num">${rub(afterMonthly)}</b> в месяц.</div>
        <div class="bb"><button class="btn btn-glass">Сначала просрочку</button><button class="btn btn-warn">Да, одобрить</button></div>
      </div>`
    : `<div class="acts3">
        <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
        <button class="btn btn-line">Отклонить</button>
        <button class="btn btn-brass">${ic('check', 18, 2)}Одобрить</button>
      </div>`;
  return `<article class="app${p.overdue ? ' risk' : ''}">
    <div class="top2"><span>${a.t} · оформил${STAFF[a.by][0].endsWith('а') ? 'а' : ''} ${who(a.by)}</span></div>
    ${cur}
    ${vline}
    <h3>${a.item}</h3>
    <div class="how">цена <span class="num">${rub(a.price)}</span> · взнос <span class="num">${rub(a.down)}</span> · ${a.n} мес. · закончит ${inMonthP(a.end)}</div>
    <div class="terms">
      <div><div class="k">Отдаёте в рассрочку</div><div class="v num">${rub(a.fin)}</div><div class="s">цена − взнос</div></div>
      <div><div class="k">В месяц</div><div class="v br num">${rub(a.m)}</div><div class="s">${a.last !== a.m ? `последний — <span class="num">${rub(a.last)}</span>` : `${a.n} одинаковых`}</div></div>
    </div>
    ${after}
    ${acts}
  </article>`;
};
const DECIDED = [
  ['ok', 'Марьям Оздоева', 'Холодильник Bosch · одобрена, ждёт подписи', '14 нояб.', 'lui'],
  ['ok', 'Адам Газиков', 'Samsung Galaxy S24 · взнос не внесён', '13 нояб.', 'ibr'],
  ['no', 'Ахмед Дзейтов', 'Телевизор LG 55″ · сам отказался, не хватило на взнос', '12 нояб.', 'lui'],
  ['ok', 'Руслан Галаев', 'Микроволновка Bosch · договор Т-000021, товар выдан', '11 нояб.', 'ahm'],
];
const applications = page('Заявки', peopleCSS + appsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Заявки</h1><div class="sub">решите, пока человек в магазине</div></div>
  </header>
  <nav class="seg"><a class="on" href="#">Новые <span class="c">${APPS.length}</span></a><a href="#">Решённые</a></nav>
  ${APPS.map(appCard).join('')}
  <div class="sh"><h2>Решены на неделе</h2><span class="meta">${DECIDED.length}</span></div>
  <section class="done">
    ${DECIDED.map(([s, n, p, d, by]) => `<div class="drow"><span class="sd ${s}">${ic(s === 'ok' ? 'check' : 'x', 16, 2)}</span><div class="l"><div class="n">${n}</div><div class="p">${p}</div></div><div class="r">${d}<br>${STAFF[by][0].split(' ')[0]}</div></div>`).join('')}
  </section>
</main>
${dock('inbox')}
`);

// =====================================================================
// 5. СКОРО ЗАКРОЮТ И ЗАКРЫЛИ — кому предложить новую покупку
// =====================================================================
const closingCSS = `
.offer{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;margin:0 16px 14px;padding:10px 12px;border-radius:12px;background:rgba(147,201,165,.07);box-shadow:inset 0 0 0 1px rgba(147,201,165,.14)}
.offer .t{font-size:13.5px;font-weight:500;color:#a6d6b6;display:flex;align-items:center;gap:6px}
.offer .w{font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.4}
.crow{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:12px;align-items:center;padding:13px 16px}
.crow+.crow{border-top:1px solid var(--line)}
.crow .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crow .p{font-size:12.5px;color:var(--tx2);margin-top:2px;line-height:1.4}
.crow .tags{margin-top:6px}
`;
const offerFor = (p) => {
  const c = p.cs.find((x) => x.onLast);
  const left = p.monthly - c.m;
  const v = verdict(p);
  return `<div class="offer"><div><div class="t">${ic(v.icon, 14, 2.4)}${v.t}</div><div class="w">${v.why}. ${c.next.due === TODAY ? 'Сегодня' : dLong(c.next.due)} закроет ${acc(c.short)}${left ? ` — будет платить <span class="num">${rub(left)}</span> в месяц вместо <span class="num">${rub(p.monthly)}</span>` : ' — платежей больше не останется'}.</div></div><button class="btn btn-brass mini">Предложить</button></div>`;
};
const closedRow = (p) => {
  const lastC = [...p.closed].sort((a, b) => (a.to < b.to ? 1 : -1))[0];
  const app = APPS.find((a) => a.pk === p.pk);
  const v = verdict(p);
  return `<div class="crow"><span class="av sage">${ini(p.pk)}</span><span style="min-width:0"><div class="n">${p.n}</div><div class="p">${p.closed.length > 1 ? `${p.closed.length} договора · ` : ''}закрыл${fv(p.pk, '', 'а')} ${ymLabel(lastC.to)} · ${lastC.item}</div><div class="tags">${p.allLates.length ? `<span class="chip amber">${ic('clock', 12, 2.2)}вовремя ${p.N} из ${p.M} · до ${p.worstLate} дн.</span>` : `<span class="chip sage">${ic('check', 12, 2.4)}вовремя ${p.N} из ${p.M}</span>`}</div></span>${app ? `<a class="btn btn-glass mini" href="4-applications.html">Заявка</a>` : v.cls === 'sage' ? '<button class="btn btn-brass mini">Предложить</button>' : ''}</div>`;
};
const closedSorted = [...SEG.closed].sort((a, b) => a.allLates.length - b.allLates.length || (a.closed.at(-1).to < b.closed.at(-1).to ? 1 : -1));
const closing = page('Скоро закроют', peopleCSS + listCSS + closingCSS, `
<main class="page">
  ${peopleHead}
  ${segNav('last')}

  <div class="sh"><h2>Последний платёж <span class="cnt">${SEG.last.length}</span></h2><span class="meta">скоро закроют</span></div>
  <p class="sub2">Человек заканчивает платить — хороший момент предложить новую покупку.</p>
  <section class="list">${SEG.last.map((p) => personRow(p, personHref(p.pk)) + offerFor(p)).join('')}</section>

  <div class="sh"><h2>Закрыли <span class="cnt">${SEG.closed.length}</span></h2><span class="meta">все договоры оплачены</span></div>
  <section class="list">${closedSorted.map(closedRow).join('')}</section>
  <p class="sub2" style="margin-top:12px">«Предложить» отправит в WhatsApp подборку товаров с расчётом платежа. Продавец увидит, кому ушло.</p>
</main>
${dock('users')}
`);

const files = {
  '1-today': today,
  '2-people': people,
  '3-person': cardScreen('beslan'),
  '4-applications': applications,
  '5-closing': closing,
  '6-calm': cardScreen('zalina'),
};
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);

// Запрещённые слова и прошлые ошибки — проверка по готовым HTML.
for (const [k, v] of Object.entries(files)) {
  const text = v.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ');
  for (const w of ['кредит', 'заём', 'займ', 'процент', 'ставк', 'переплат', 'пеня', 'пени', 'долг', 'опаздывает', 'под риском', 'у них'])
    assert(!new RegExp(`(^|[^а-яё])${w}`, 'i').test(text), `${k}: слово «${w}»`);
  assert(!/просрочено\s*0\s/.test(text), `${k}: «просрочено 0»`);
  assert(!/суббота/.test(text), `${k}: 15 ноября — воскресенье`);
}

// =====================================================================
// СВЕРКА ЧИСЕЛ → CHECK.md
// =====================================================================
{
  const L = [];
  const r = (n) => num(n);
  const segName = { late: 'Просрочили', pay: 'Платят', last: 'Последний платёж', closed: 'Закрыли' };
  const behName = { late: 'просрочка', slow: 'бывают опоздания', ok: 'вовремя', new: 'новый' };
  L.push('# Сверка чисел — вариант «Люди · 2 · По этапу» (etap)', '');
  L.push('Файл пишет `ux2/etap-src/build.mjs` из той же модели данных, что и экраны. Сборка падает (`assert`), если: остаток договора ≠ сумме неоплаченного графика; «по графику сегодня» ≠ «пришло по графику» + «ждём сегодня»; раскладка просрочки по срокам ≠ «просрочено всего»; ноябрь: оплачено + ждём + просрочено ≠ по графику; сегменты не делят людей без остатка; у Руслана и Хавы следующий платёж не сегодняшний; у Беслана не «вовремя 10 из 12»; числа «Сегодня» расходятся с FINANCE.md §4.1; на экране есть запрещённое слово («долг», «кредит», «процент», «опаздывает», «под риском», «у них» …), «просрочено 0» или «суббота».', '');
  L.push('Дата: **воскресенье, 15 ноября 2026** — настоящий календарь (16.11 — понедельник). Дни недели в «Ближайших 7 днях» — по настоящему календарю.', '');
  L.push('## Определения (одно место — одно значение)', '');
  L.push('- **Шкала этапа** — по точке на каждый платёж графика (взнос не входит): ● оплачен (зелёный, сплошной), ◉ сегодня (золотое кольцо с точкой), «!» просрочен (красный с восклицательным знаком), ○ впереди (пустое кольцо). Цвет всегда вместе с формой.');
  L.push('- **«платёж N из M»** — номер платежа, на котором человек сейчас: самый поздний наступивший и не оплаченный платёж; если такого нет — ближайший неоплаченный. M — число платежей без взноса.');
  L.push('- **Справа в строке «осталось X из Y»** — всё, что человек ещё не заплатил по открытым договорам (= «Всего должен» в карточке), из суммы цен этих договоров. Одинаково на «Сегодня», «Покупателях», «Заявках».');
  L.push('- **Метка под шкалой** — что с человеком сейчас: «просрочено X · N дн.» (красная), «сегодня X» (золотая), «вовремя» / «бывают опоздания» / «новый».');
  L.push('- **Нижняя строка** — «оплатил(а) [дата] · сумма» (последние деньги без взноса; если платежей не было — «взнос [дата]»), затем у просрочивших обещание («обещал до 20 нояб.»; сорванное — «обещал 12 нояб. — не принёс»), у остальных «следующий [дата] · сумма» (у тех, кто платит сегодня, — «дальше»).');
  L.push('- **Сегменты** делят людей без остатка: Просрочили (есть просрочка) · Последний платёж (просрочки нет, по одному из договоров идёт последний платёж) · Платят (остальные с открытыми договорами) · Ждут подписи · Закрыли (открытых договоров нет).');
  L.push('- **Вовремя N из M** (FINANCE §1.2): M — платежи со сроком раньше сегодня по всем договорам, включая закрытые, плюс сегодняшние, если уже оплачены; N — из них оплаченные полностью не позже срока.');
  L.push('- **Решение «давать ещё»**: есть просрочка → «Сначала закрыть просрочку»; не было ни одного срока → «Пока рано судить»; иначе «Можно давать ещё» с причиной (вовремя N из M, худшее опоздание).', '');
  L.push('## Договоры', '', '| № | Покупатель | Товар | Цена | Взнос | Мес. × платёж | Последний | Принято | Осталось | Просрочено | Дн. | Этап | Шкала |', '|---|---|---|---:|---:|---|---:|---:|---:|---:|---:|---|---|');
  const sym = { paid: '●', today: '◉', late: '!', ahead: '○' };
  for (const c of C) L.push(`| ${c.id} | ${PEOPLE[c.pk].n} | ${c.item} | ${r(c.price)} | ${r(c.down)} | ${c.n} × ${r(c.m)} | ${r(c.last)} | ${r(c.paidTotal)} | ${r(c.remaining)} | ${r(c.overdue)} | ${c.overdueDays || ''} | ${c.cur.k} из ${c.n}${c.onLast ? ' (последний)' : ''} | ${c.inst.map((i) => sym[dotState(i)]).join(' ')} |`);
  L.push(`| | **Итого** | ${C.length} договоров | | | | | | **${r(sum(C, (c) => c.remaining))}** | **${r(sum(C, (c) => c.overdue))}** | | | |`, '');
  L.push('## Люди (строка на «Покупателях», «Сегодня», «Заявках»)', '', '| Человек | Сегмент | Метка | Осталось | из | Просрочено | Дн. | Сегодня | Оплатил | Следующий / обещание | Вовремя |', '|---|---|---|---:|---:|---:|---:|---:|---|---|---|');
  for (const p of [...SEG.late, ...SEG.pay, ...SEG.last]) L.push(`| ${p.n} | ${segName[p.stage]} | ${behName[p.beh]} | ${r(p.total)} | ${r(p.priceSum)} | ${r(p.overdue)} | ${p.days || ''} | ${p.todayDue ? r(p.todayDue) : ''} | ${p.lastPay ? `${dShort(p.lastPay.d)} · ${r(p.lastPay.amt)}` : `взнос ${dShort(p.downPay.d)}`} | ${p.overdue ? (p.promise ? `обещание ${dShort(p.promise.d)}${p.promise.broken ? ' — сорвано' : ''}` : '—') : p.nextAfter ? `${dShort(p.nextAfter.due)} · ${r(p.nextAfter.amt)}` : ''} | ${p.N} из ${p.M} |`);
  L.push('', `- Должны магазину ${r(totalOut)} = сумма «осталось» по ${C.length} договорам ✓ (в макете «Люди» было 645 260; Залина здесь на последнем платеже, её договор начат 15 февраля, а не 15 марта — остаток меньше на 4 500).`);
  L.push(`- Сегменты: все ${allCount} = просрочили ${segCount.late} + платят ${segCount.pay} + последний платёж ${segCount.last} + ждут подписи ${segCount.wait} + закрыли ${segCount.closed} ✓`);
  L.push(`- Просрочено ${r(totalOverdue)} = ${SEG.late.map((p) => `${first(p.pk)} ${r(p.overdue)}`).join(' + ')} ✓; по срокам: ${buckets.map((b) => `${b.l} ${r(b.s)} (${b.ps.map((p) => first(p.pk)).join(', ')})`).join('; ')} = ${r(totalOverdue)} ✓`);
  L.push('- Порядок: «Просрочили» — по дням просрочки, от большей (одинаково на «Сегодня» и «Покупателях»); «Платят» и «Последний платёж» — по дате ближайшего платежа, сегодняшние первыми.');
  L.push(`- Исправлено: Руслан и Хава — метка «сегодня ${r(P_.ruslan.todayDue)}» и «сегодня ${r(P_.hava.todayDue)}», а не «след. 11 дек.» / «след. 15 дек.» (в макете «Люди» условие \`i.due > TODAY\`, здесь \`>=\`).`);
  L.push(`- Исправлено: Мадина и Муса — «бывают опоздания» (Мадина: 18 сент. оплачен 23 сент., на 5 дн.; Муса: 21 авг. оплачен 24 авг., на 3 дн.), а не «опаздывает»; сейчас оба платят вовремя.`);
  L.push(`- Обещания: Хадижат — 16 нояб. (завтра); Беслан — до 20 нояб.; Магомед обещал 12 нояб., денег после этого не было — показано «обещал 12 нояб. — не принёс».`, '');
  L.push('## Сегодня, 15 ноября (4 числа из FINANCE §4.1)', '', '| Человек | Платежи со сроком сегодня | Сумма | Пришло |', '|---|---|---:|---:|');
  for (const p of todayPeople) L.push(`| ${p.n} | ${p.cs.filter((c) => c.todayInst).map((c) => `${c.id} платёж ${c.todayInst.k} из ${c.n}: ${r(c.todayInst.amt)}`).join('; ')} | ${r(sum(p.cs, (c) => (c.todayInst ? c.todayInst.amt : 0)))} | ${r(p.todayPaid)} |`);
  L.push('', `1. Пришло сегодня ${r(receivedToday)} (все деньги за день; взносов и оплат просрочки сегодня не было, поэтому = оплачено по графику ${r(paidOfPlan)}). Под цифрой: «из ${r(planToday)} по графику на сегодня», «заплатили ${paidPeople.length} из ${todayPeople.length}». Полоска считает только сегодняшние платежи по графику: ${r(paidOfPlan)} / ${r(planToday)}.`);
  L.push(`2. Ждём сегодня ${r(waitToday)} · ${waitPeople.length} чел. = ${waitPeople.map((p) => `${first(p.pk)} ${r(p.todayDue)}`).join(' + ')}; ${r(planToday)} = ${r(paidOfPlan)} + ${r(waitToday)} ✓`);
  L.push(`3. Просрочено на сегодня ${r(totalOverdue)} · ${SEG.late.length} чел., больше месяца ${r(buckets[2].s)} (${buckets[2].ps.map((p) => first(p.pk)).join(', ')}) ✓`);
  L.push(`4. Ближайшие 7 дней (16–22 нояб.): ${week.map((w) => `${wd(w.d)} ${dt(w.d).getUTCDate()} — ${first(w.pk)} ${r(w.amt)} (платёж ${w.i.k} из ${w.c.n})`).join('; ')} = ${r(weekSum)}, ${weekPeople} чел. ✓ Дни без платежей не показаны.`);
  L.push(`- Хава — одна строка, две мини-шкалы: ${P_.hava.cs.map((c) => `${c.short} платёж ${c.cur.k} из ${c.n}`).join(', ')}; сегодня ${P_.hava.cs.filter((c) => c.todayInst).map((c) => r(c.todayInst.amt)).join(' + ')} = ${r(P_.hava.todayDue)}; осталось ${P_.hava.cs.map((c) => r(c.remaining)).join(' + ')} = ${r(P_.hava.total)}.`, '');
  L.push('## Беслан (экран 3)', '');
  const B = P_.beslan, BV = B.cs[0];
  L.push(`- Диван: цена ${r(BV.price)} = взнос ${r(BV.down)} + ${BV.n} × ${r(BV.m)} ✓; принято ${r(BV.paidTotal)} = ${BV.pays.map((x) => `${r(x.amt)} (${dShort(x.d)}${x.down ? ', взнос' : ''})`).join(' + ')}; осталось заплатить ${r(BV.remaining)} из ${r(BV.price)} ✓`);
  L.push(`- Шкала ${BV.inst.map((i) => sym[dotState(i)]).join(' ')}: 5 окт. оплачен 9 окт. (на 4 дн. позже), 5 нояб. не оплачен → «платёж ${BV.cur.k} из ${BV.n}», «оплачено ${BV.paidCount} из ${BV.n}». Шкала совпадает с графиком (в макете «Люди» полоска была закрашена неверно).`);
  L.push(`- Получить сейчас ${r(B.overdue + B.todayDue)} = просрочено ${r(B.overdue)} (платёж 5 нояб., ${B.days} дн.) + сегодня ${r(B.todayDue)} ✓. Кнопки: «${r(B.overdue)} · просрочка», «${r(PART)} · часть», «${r(B.overdue + B.nextAfter.amt)} · с декабрём» (= просрочка + следующий ${r(B.nextAfter.amt)} ${dShort(B.nextAfter.due)}). Кнопки «весь долг» больше нет: весь остаток ${r(B.total)}, а 6 000 — просрочка.`);
  L.push(`- Оплатил последний раз ${dShort(B.lastPay.d)} · ${r(B.lastPay.amt)}, ${daysBetween(B.lastPay.d, TODAY)} дн. назад ✓`);
  L.push(`- Вовремя ${B.N} из ${B.M}: закрытые ${B.closed.map((x) => `${x.item} ${x.n} из ${x.n}`).join(', ')} + диван: 5 окт. с опозданием, 5 нояб. не оплачен → 10 из 12 ✓ (в макете было «10 из 11»).`);
  L.push(`- Платит в месяц ${r(B.monthly)}. Плитки «Всего должен» нет: договор один, остаток показан у договора.`);
  L.push(`- Путь: ${B.closed.map((x) => `${x.item} ${ymLabel(x.from)}–${ymLabel(x.to)}`).join('; ')}; ${BV.item} ${ymLabel(BV.start)}–${ymLabel(BV.end)}. Покупает с ${B.since}.`, '');
  L.push('## Залина (экран 6, спокойное состояние)', '');
  const Z = P_.zalina, ZV = Z.cs[0];
  L.push(`- Телевизор: цена ${r(ZV.price)} = взнос ${r(ZV.down)} + ${ZV.n} × ${r(ZV.m)} ✓; оплачено ${ZV.paidCount} из ${ZV.n} (последний — сегодня в 9:40, ${r(4500)}); осталось ${r(ZV.remaining)} = один последний платёж ${dShort(ZV.next.due)} ✓`);
  L.push(`- Вовремя ${Z.N} из ${Z.M} = пылесос LG 6 из 6 + телевизор ${ZV.onTime} из ${ZV.passed.length} (с сегодняшним, он уже оплачен) ✓. Просрочек не было → «Можно давать ещё», кнопка «Предложить новую покупку».`, '');
  L.push('## Скоро закроют и Закрыли (экран 5)', '');
  for (const p of SEG.last) { const c = p.cs.find((x) => x.onLast); L.push(`- ${p.n}: ${c.item} — последний платёж ${dShort(c.next.due)} · ${r(c.next.amt)}; платит в месяц ${r(p.monthly)}, после закрытия ${r(p.monthly - c.m)}; вовремя ${p.N} из ${p.M}.`); }
  for (const p of closedSorted) L.push(`- ${p.n}: закрыто ${p.closed.length} (${p.closed.map((x) => `${x.item}, ${x.n} платежей${x.lates.length ? `, опоздания ${x.lates.join(' и ')} дн.` : ''}`).join('; ')}) → вовремя ${p.N} из ${p.M}${APPS.find((a) => a.pk === p.pk) ? ' · есть новая заявка, вместо «Предложить» — «Заявка»' : ''}.`);
  L.push('');
  L.push('## Заявки (экран 4)', '', '| Человек | Товар | Цена | Взнос | В рассрочку | Мес. | Платёж | Последний | Проверка | Сейчас осталось | Будет должен | В месяц сейчас + новый = всего | Сначала просрочка | Закончит |', '|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|---:|---|');
  for (const a of APPS) L.push(`| ${a.p.n} | ${a.item} | ${r(a.price)} | ${r(a.down)} | ${r(a.fin)} | ${a.n} | ${r(a.m)} | ${r(a.last)} | ${a.n - 1}×${r(a.m)}+${r(a.last)}=${r(a.m * (a.n - 1) + a.last)} ✓ | ${r(a.p.total)} | ${r(a.p.total + a.fin)} | ${r(a.p.monthly)} + ${r(a.m)} = ${r(a.p.monthly + a.m)} | ${a.p.overdue ? r(a.p.overdue) : '—'} | ${inMonthP(a.end)} |`);
  L.push('', '- «После покупки» с раскладкой показан у каждой заявки, не только у Заремы. Кнопка «Сначала долг» заменена на «Сначала просрочку». Муса везде описан одинаково: «бывают опоздания», в решении — «опаздывал до 3 дн.».', '');
  L.push('## Ноябрь (для отчёта месяца; на экранах этого варианта нет)', '');
  L.push(`- Собрали по графику (сроки 1–14 нояб.): ${r(collected)} из ${r(collectedOf)} ✓ (FINANCE §4.4).`);
  L.push(`- По графику в ноябре ${r(novPlan)} = оплачено ${r(novPaid)} + ждём до 30 нояб. ${r(novWait)} + просрочено за ноябрь ${r(novLate)} ✓`, '');
  L.push('## Слова', '', '- «Осталось» (строка списка, договор) / «Всего должен» (заявка) / «Должны магазину» (шапка) / «Просрочено» / «Ждём сегодня» / «Получить сейчас». Слова «долг» нет нигде.', '- Нет слов: кредит, заём, процент, ставка, переплата, пеня. Нет «опаздывает», «под риском», «у них». Проверяется сборкой.');
  writeFileSync(`${OUT}/CHECK.md`, L.join('\n') + '\n');
  console.log('CHECK.md written');
}
