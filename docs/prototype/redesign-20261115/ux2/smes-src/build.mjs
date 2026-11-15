// Build script: вариант UX «Люди · 4 · Смесь» (smes) на дизайне «Ночной сейф».
// Основа — «По сроку» (srok): данные, сверки, «Сегодня», лента «Покупатели», отчёт.
// Из «Доверия» (doverie): карточка покупателя (вердикт, подсказка «сколько можно дать») и заявка.
// Из «По этапу» (etap): раздел «Скоро закроют» с кнопкой «Предложить».
// Числа — из одной модели данных ниже, сверка — в CHECK.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux2/smes';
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
    ['inbox', 'Заявки', '5-application.html'],
    ['users', 'Покупатели', '2-people.html'],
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
// «Бывают опоздания» считаем за последние 6 месяцев (как в doverie): платежи со сроком с этой даты.
const CUT6 = '2026-05-15';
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
const dLong = (s) => `${dt(s).getUTCDate()}\u00a0${MG[mon(s)]}`;
const dShort = (s) => `${dt(s).getUTCDate()}\u00a0${MS[mon(s)]}`;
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
    closed: [{ item: 'Xiaomi Redmi Note 12', span: 'март–сент. 2025', price: 24000, ended: '2025-09-06', n: 6, lates: [5, 12] }] },
  magomed: { n: 'Магомед Белхароев', g: 'm', ph: '+7 928 512-33-08', since: 2026, closed: [] },
  hadizhat: { n: 'Хадижат Мутальева', g: 'f', ph: '+7 938 220-64-11', since: 2026, closed: [],
    promise: { d: '2026-11-16', amt: 4200, on: '2026-11-12', by: 'lui', how: 'в WhatsApp' } },
  beslan: { n: 'Беслан Цечоев', g: 'm', ph: '+7 928 731-40-17', since: 2024,
    promise: { d: '2026-11-20', amt: 6000, on: '2026-11-15', t: '11:20', by: 'ibr', how: 'по телефону', upto: true },
    closed: [
      { item: 'Телевизор Samsung 50″', span: 'март–сент. 2024', price: 45000, ended: '2024-09-12', n: 6, lates: [] },
      { item: 'Микроволновка LG', span: 'янв.–май 2025', price: 14000, ended: '2025-05-10', n: 4, lates: [] },
    ] },
  fatima: { n: 'Фатима Плиева', g: 'f', ph: '+7 928 640-18-90', since: 2026, closed: [],
    promise: { d: '2026-11-14', amt: 2200, on: '2026-11-08', by: 'ahm', how: 'в магазине' } },
  ruslan: { n: 'Руслан Галаев', g: 'm', ph: '+7 928 301-77-45', since: 2026, closed: [] },
  hava: { n: 'Хава Аушева', g: 'f', ph: '+7 928 455-02-36', since: 2026, closed: [] },
  islam: { n: 'Ислам Котиев', g: 'm', ph: '+7 938 017-55-20', since: 2025, closed: [{ item: 'Телевизор LG 43″', span: 'март–нояб. 2025', price: 32000, ended: '2025-11-20', n: 8, lates: [] }] },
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
      { item: 'Samsung Galaxy A54', span: '2024', price: 42000, ended: '2024-12-18', n: 10, lates: [] },
      { item: 'Холодильник Indesit', span: '2025', price: 74990, ended: '2025-10-02', n: 6, lates: [] },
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
  const lateObjs = inst.filter((i) => i.paidOn && i.paidOn > i.due).map((i) => ({ due: i.due, on: i.paidOn, days: daysBetween(i.due, i.paidOn) }));
  const paidCount = inst.filter((i) => i.paid === i.amt).length;
  const left = n - paidCount;
  const lastPay = [...pays].sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0] || null;
  return { id, pk, item, skin, price, down, n, start, fin, m, last, inst, pays, paidTotal, remaining, lateInst, overdue, overdueDays, todayInst, todayLeft, next, after, elapsed, onTime, lates, lateObjs, paidCount, left, lastPay, end: inst[n - 1].due };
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
  // «Скоро закроют» (как в etap, но 1–2 платежа, как в srok): просрочки нет, по одному из договоров осталось не больше 2 платежей.
  const closingC = overdue || M === 0 ? null : [...cs].filter((c) => c.left > 0 && c.left <= 2).sort((a, b) => (a.end < b.end ? -1 : 1))[0] || null;
  const soon = !!closingC;
  // Группа доверия (doverie): по ней вердикт «давать ли ещё» и факт о поведении в строке.
  const lateObjs = cs.flatMap((c) => c.lateObjs);
  const lates6 = lateObjs.filter((l) => l.due >= CUT6);
  const closedLates = p.closed.flatMap((x) => x.lates);
  let grp;
  if (overdue) grp = 'late';
  else if (!cs.length) grp = 'closed';
  else if (M < 3) grp = 'new';
  else if (lates6.length) grp = 'slow';
  else grp = 'ok';
  return { pk, ...p, cs, total, price, overdue, days, todayCs, todayAmt, todayLeft, todayPaid, todayT, nextDue, nextAmt, nextC, M, N, allLates, unpaidElapsed, lastPay, monthly, promise, state, beh, soon, closingC, lateObjs, lates6, closedLates, grp };
};
const activeKeys = [...new Set(C.map((c) => c.pk))];
const P_ = Object.fromEntries(activeKeys.map((k) => [k, person(k)]));
const peopleAll = Object.values(P_);
// Все люди, включая тех, у кого открытых договоров нет (Аслан — для заявки).
const PALL = Object.fromEntries(Object.keys(PEOPLE).map((k) => [k, P_[k] || person(k)]));
for (const [k, p] of Object.entries(PEOPLE)) for (const x of p.closed) assert(x.ended < CUT6 && x.price > 0, `${k}: закрытый договор ${x.item}`);

// ---------- «Давать ли ещё» (doverie): вердикт словами и подсказка «сколько можно дать» ----------
const lcFirst = (t) => (/^[А-ЯЁ][а-яё]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const short = (s) => {
  const w = s.replace(/,.*$/, '').split(' ');
  const t = /^Стиральная/.test(w[0]) ? w.slice(0, 2).join(' ') : w[0].replace(/-.*/, '');
  return lcFirst(t);
};
const acc = (w) => w.replace(/ая /g, 'ую ').replace(/а$/, 'у'); // «закроет стиральную машину», «микроволновку»
const cap1 = (t) => t[0].toUpperCase() + t.slice(1);
const lateText = (P, ls) => {
  if (!ls.length) return '';
  const o = gx(P.pk, 'опоздал', 'опоздала');
  if (ls.length === 1) return `${o} 1 раз на ${ls[0].days}\u00a0дн. (${MS[mon(ls[0].due)]})`;
  return `${o} ${ls.length} ${plural(ls.length, 'раз', 'раза', 'раз')}, до ${Math.max(...ls.map((l) => l.days))} дн.`;
};
const closedText = (P) => {
  const k = P.closed.length;
  return k ? `${gx(P.pk, 'закрыл', 'закрыла')} ${k} ${plural(k, 'договор', 'договора', 'договоров')}` : '';
};
const ontime = (P) => `${P.N} из ${P.M} ${plural(P.M, 'платежа', 'платежей', 'платежей')} вовремя`;
// Подсказка «сколько можно дать» — не правило, решает хозяин:
// без взноса — до цены самой крупной покупки, закрытой без опозданий (если сейчас платит вовремя); со взносом — вдвое больше.
// Нет такой покупки или бывают опоздания — только со взносом, до цены самой крупной его покупки. Новым — только со взносом.
const limits = (P) => {
  const best = [...P.closed].filter((x) => !x.lates.length).sort((a, b) => b.price - a.price)[0] || null;
  const base = [...P.closed, ...P.cs].sort((a, b) => b.price - a.price)[0];
  if (P.grp === 'new') return { kind: 'new' };
  const reliable = P.grp === 'ok' || P.grp === 'closed';
  if (reliable && best) return { kind: 'full', no: best.price, with: best.price * 2, basis: best };
  return { kind: 'with', no: null, with: base.price, basis: base, why: best ? 'бывают опоздания' : `${gx(P.pk, 'ещё не закрыл', 'ещё не закрыла')} ни одного договора` };
};
const verdict = (P) => {
  const L = limits(P);
  if (P.grp === 'late') {
    const hist = P.closed.length ? ` Раньше ${closedText(P)}${P.closedLates.length ? `, ${gx(P.pk, 'опаздывал', 'опаздывала')} до ${Math.max(...P.closedLates)}\u00a0дн.` : ' без опозданий.'}` : '';
    return { tone: 'stop', icon: 'alert', title: `Сначала закрыть просрочку ${rub(P.overdue)}`,
      why: `Просрочено ${P.days} дн., последняя оплата ${dShort(P.lastPay.d)} — ${rub(P.lastPay.amt)}.${hist} Всего ${ontime(P)}.`, L };
  }
  if (P.grp === 'new') return { tone: 'warn', icon: 'userPlus', title: 'Истории мало — только со взносом',
    why: P.M ? `${P.M} ${plural(P.M, 'платёж', 'платежа', 'платежей')} по графику, ${P.lateObjs.length ? lateText(P, P.lateObjs) : 'все вовремя'}.` : 'Сроков платежей ещё не было.', L };
  if (P.grp === 'slow') return { tone: 'warn', icon: 'clock', title: 'Можно, со взносом',
    why: `${cap1(ontime(P))}: ${lateText(P, P.lates6)}. Сейчас просрочки нет.`, L };
  if (L.kind === 'full') return { tone: 'ok', icon: 'check', title: 'Можно давать ещё',
    why: `${cap1(closedText(P))}, ${ontime(P)}. Сейчас просрочки нет.`, L };
  return { tone: 'ok', icon: 'check', title: 'Можно давать ещё, со взносом',
    why: `${cap1(ontime(P))}. ${P.closed.length ? `${cap1(closedText(P))}, были опоздания.` : `Договоров ${gx(P.pk, 'ещё не закрывал', 'ещё не закрывала')}.`}`, L };
};
const V = Object.fromEntries(Object.values(PALL).filter((P) => P.cs.length || P.closed.length).map((P) => [P.pk, verdict(P)]));
// Факт о поведении в строке (doverie): без ярлыков, только что было.
const factLine = (P) => {
  if (P.grp === 'slow') return lateText(P, P.lates6);
  if (P.grp === 'new') return P.M ? `${P.M} ${plural(P.M, 'платёж', 'платежа', 'платежей')} · ${P.lateObjs.length ? lateText(P, P.lateObjs) : 'вовремя'}` : 'платежей ещё не было';
  return `вовремя ${P.N} из ${P.M}`;
};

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
const soonPeople = peopleAll.filter((p) => p.soon).sort((a, b) => (a.closingC.end < b.closingC.end ? -1 : 1));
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

// ---------- Заявки (экран из doverie) ----------
// Главная заявка — Муса. ИЗМЕНЕНИЕ против srok: вместо холодильника LG за 58 900 он просит стиральную машину
// за 31 900 (как в doverie) — покупка в пределах подсказки «сколько можно дать». Записано в CHECK.md.
const APPS = [
  { pk: 'musa', gen: 'Мусы', t: 'вчера, 18:30', by: 'lui', item: 'Стиральная машина Samsung, 7 кг', price: 31900, down: 6900, n: 10 },
  { pk: 'zarema', t: 'сегодня, 11:05', by: 'ibr', item: 'Пылесос Dyson V15', price: 54990, down: 5000, n: 6 },
  { pk: 'aslan', t: 'сегодня, 10:42', by: 'lui', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12 },
].map((a) => {
  const fin = a.price - a.down;
  const { m, last } = split(fin, a.n);
  assert.equal(m * (a.n - 1) + last, fin, `заявка ${a.pk}: график ≠ в рассрочку`);
  const p = PALL[a.pk];
  const cur = p.cs.map((c) => ({ item: c.item, m: c.m, left: c.left, end: c.end, rem: c.remaining }));
  const after = { total: p.total + fin, monthly: p.monthly + m };
  assert.equal(after.total, sum(cur, (x) => x.rem) + fin);
  assert.equal(after.monthly, sum(cur, (x) => x.m) + m);
  const L = V[a.pk].L;
  const fits = p.grp === 'late' ? false : L.kind === 'new' ? null : a.down ? a.price <= L.with : L.no != null && a.price <= L.no;
  return { ...a, fin, m, last, p, cur, after, fits, end: addMonths(TODAY, a.n) };
});
assert.equal(APPS[0].fits, true, 'главная заявка — в пределах подсказки');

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
.prow .last .dot{width:3px;height:3px;border-radius:50%;background:var(--tx3);flex:none}
.prow .last{gap:4px 8px}
.prow .fact{color:var(--tx2)}
.prow .fact.slow{color:#e3bd7c}
.prow .tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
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
const HREF = { beslan: '3-person.html', islam: '4-person-calm.html' };
const AVC = { late: 'coral', slow: 'amber', ok: 'sage', new: '', closed: 'brass' };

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
    if (P.todayCs.length === 1) { const c = P.todayCs[0]; return `${cn} · платёж ${c.todayInst.k} из ${c.n} · ${short(c.item)}`; }
    if (P.todayCs.length > 1) return `${cn} · ${P.todayCs.length} платежа · ${P.todayCs.map((c) => short(c.item)).join(', ')}`;
    return `${cn} · ${P.cs.map((c) => short(c.item)).join(', ')}`;
  }
  const c = P.cs[0];
  let s;
  if (c.overdue) {
    const ks = c.lateInst.map((i) => i.k);
    s = ks.length > 1 ? `платежи ${ks[0]}–${ks[ks.length - 1]} из ${c.n}` : `платёж ${ks[0]} из ${c.n}`;
  } else if (c.todayInst) s = `платёж ${c.todayInst.k} из ${c.n}`;
  else s = `платёж ${c.next.k} из ${c.n}`;
  return `${s} · ${short(c.item)}`;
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
  const avc = AVC[P.grp];
  const tags = [];
  if (P.promise) tags.push(promiseTag(P));
  if (P.soon) tags.push(`<span class="tag brass">скоро закроет ${acc(short(P.closingC.item))}</span>`);
  if (APPS.some((a) => a.pk === P.pk)) tags.push(`<span class="tag brass">${ic('inbox', 12, 2.2)}заявка ждёт</span>`);
  const paidShare = pct(P.price - P.total, P.price);
  return `<a class="prow" href="${HREF[P.pk] || '#'}">
    <span class="av ${avc}">${ini(P.n)}</span>
    <span class="bd">
    <span class="r1"><span class="n">${P.n}</span><span class="a num ${m.cls}">${amtHTML(m.a)}</span></span>
    <span class="r2"><span class="p">${stageOf(P)}</span><span class="k ${m.cls}">${m.icon ? ic(m.icon, 12, 2.2) : ''}${m.short || m.k}</span></span>
    <span class="rest"><span>осталось <b class="num">${num(P.total)}</b> из <span class="num">${num(P.price)}</span></span><i class="bar" aria-label="оплачено ${paidShare}%"><b style="width:${paidShare}%"></b></i></span>
    <span class="last"><span>${lastText(P)}</span>${(lastText(P) + factLine(P)).length > 38 ? '</span><span class="last">' : '<i class="dot"></i>'}<span class="fact ${P.grp}">${factLine(P)}</span></span>
    ${tags.length ? `<span class="tags">${tags.join('')}</span>` : ''}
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
.wrow .p.fct.slow{color:#e3bd7c}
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
  return `<a class="wrow" href="${HREF[r.pk] || '#'}"><span><div class="n">${P.n}</div><div class="p">платёж ${r.i.k} из ${r.c.n} · ${short(r.c.item)}</div><div class="p fct ${P.grp}">${factLine(P)}</div></span><span><div class="a num">${amtHTML(r.a)}</div><div class="k">${firstPay ? 'первый платёж' : 'следующий'}</div></span></a>`;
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
// «ДАВАТЬ ЛИ ЕЩЁ» — общие блоки карточки и заявки (из doverie)
// =====================================================================
const latesText = (pk, lates) => (lates.length ? `${lates.length === 1 ? `1 раз на ${lates[0]} дн.` : `${lates.length} ${plural(lates.length, 'раз', 'раза', 'раз')}, до ${Math.max(...lates)} дн.`}` : '');
const trustCSS = `
.cap{font-size:11.5px;color:var(--tx3);letter-spacing:.01em;white-space:nowrap}
.verdict{position:relative;border-radius:20px;padding:16px 18px;overflow:hidden;margin-top:16px}
.verdict.ok{background:radial-gradient(120% 90% at 0% 0%,rgba(147,201,165,.16),transparent 55%),linear-gradient(165deg,#18211b,#111512);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(147,201,165,.28)}
.verdict.warn{background:radial-gradient(120% 90% at 0% 0%,rgba(232,185,100,.16),transparent 55%),linear-gradient(165deg,#221d14,#15130e);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(232,185,100,.28)}
.verdict.stop{background:radial-gradient(120% 90% at 0% 0%,rgba(242,145,127,.18),transparent 55%),linear-gradient(165deg,#2e1718,#190e0f);box-shadow:0 20px 40px -20px rgba(0,0,0,.85),inset 0 1px 0 rgba(242,145,127,.32)}
.verdict .vk{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;letter-spacing:.02em}
.verdict.ok .vk{color:var(--sage)} .verdict.warn .vk{color:var(--amber)} .verdict.stop .vk{color:var(--coral)}
.verdict h2{font-size:22px;font-weight:500;letter-spacing:-.02em;margin-top:8px;line-height:1.22}
.verdict .why{font-size:14px;color:#d8d2c7;margin-top:8px;line-height:1.45}
.facts{display:grid;grid-template-columns:1fr .9fr 1.18fr;gap:7px;margin-top:14px}
.facts.f4{grid-template-columns:1fr 1fr}
.fact{background:rgba(0,0,0,.25);border-radius:12px;padding:9px 10px;min-width:0}
.fact .v{font-size:15px;font-weight:500;margin-top:3px;white-space:nowrap}
.fact .v.cr{color:#f7a99a} .fact .v.am{color:var(--amber)} .fact .v.sg{color:#bfe0c9}
.fact .cap{white-space:normal;display:block}
.fact .s{font-size:11.5px;color:var(--tx2);margin-top:2px;line-height:1.3}
.give{margin-top:10px;border-radius:16px;background:var(--s1);padding:14px 16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.give .gh2{font-size:13px;color:var(--tx2);display:flex;justify-content:space-between;gap:8px}
.give .gh2 b{color:var(--tx);font-weight:500}
.give .gh2 .tagline{font-size:12px;color:var(--brass);background:rgba(220,187,130,.10);border-radius:999px;padding:1px 8px;white-space:nowrap}
.give .cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:10px}
.give .v{font-size:17px;font-weight:500;margin-top:3px}
.give .v.no{color:var(--tx2);font-size:15px;font-weight:400}
.give .s{font-size:12px;color:var(--tx2);margin-top:3px;line-height:1.35}
.give .gnow{font-size:13.5px;color:#f0b3a7;margin-top:8px;line-height:1.4}
.give .gnow.ok{color:#b9dcc4}
.give .gnow svg{vertical-align:-2px}
.give .rule{font-size:11.5px;color:var(--tx3);margin-top:12px;padding-top:10px;border-top:1px solid var(--line);line-height:1.45}
`;
// Плитки решения: посл. оплата, вовремя, платит в месяц; «Всего должен» — только если договоров больше одного (FINANCE §3).
const factTiles = (P) => {
  const fx = [];
  if (P.lastPay) fx.push(`<div class="fact"><span class="cap">${P.lastPay.down && P.M === 0 ? 'Взнос' : 'Посл. оплата'}</span><div class="v">${relDay(P.lastPay.d)}</div><div class="s"><span class="num">${rub(P.lastPay.amt)}</span>${P.lastPay.d !== TODAY ? ` · ${daysBetween(P.lastPay.d, TODAY)}\u00a0дн.\u00a0назад` : P.todayT ? ` · в\u00a0${P.todayT}` : ''}</div></div>`);
  fx.push(`<div class="fact"><span class="cap">Вовремя</span><div class="v num ${P.N === P.M ? 'sg' : 'am'}">${P.N} из ${P.M}</div><div class="s">платежей, за всё время</div></div>`);
  fx.push(`<div class="fact"><span class="cap">Платит в месяц</span><div class="v num">${P.monthly ? rub(P.monthly) : 'ничего'}</div><div class="s">${P.cs.length ? `по ${P.cs.length} ${plural(P.cs.length, 'договору', 'договорам', 'договорам')}` : 'договоров нет'}</div></div>`);
  if (P.cs.length > 1) fx.push(`<div class="fact total"><span class="cap">Всего ${gx(P.pk, 'должен', 'должна')}</span><div class="v num">${rub(P.total)}</div><div class="s">из <span class="num">${num(P.price)}</span> · ${P.cs.length} договора</div></div>`);
  return `<div class="facts${fx.length === 4 ? ' f4' : ''}">${fx.join('')}</div>`;
};
const verdictBlock = (P) => {
  const v = V[P.pk];
  return `<section class="verdict ${v.tone}" aria-label="Давать ли ещё товар">
    <div class="vk">${ic(v.icon, 14, 2.2)}Давать ли ещё товар</div>
    <h2>${v.title}</h2><p class="why">${v.why}</p>
    ${factTiles(P)}
  </section>`;
};
const giveBlock = (P, app) => {
  const L = V[P.pk].L;
  const head = `<div class="gh2"><span>Сколько можно дать</span><span class="tagline">подсказка, решаете вы</span></div>`;
  const rule = `<div class="rule">Как считаем: без взноса — до цены самой крупной покупки, которую человек закрыл без опозданий; со взносом — вдвое больше. Нет такой покупки или бывают опоздания — только со взносом, до цены самой крупной его покупки. Новым — только со взносом.</div>`;
  if (L.kind === 'new') return `<section class="give">${head}<div class="cols"><div><span class="cap">Без взноса</span><div class="v no">не советуем</div><div class="s">истории мало</div></div><div><span class="cap">Со взносом</span><div class="v no">на ваше усмотрение</div><div class="s">пока ${P.M} ${plural(P.M, 'платёж', 'платежа', 'платежей')}</div></div></div>${rule}</section>`;
  const noCol = L.no != null
    ? `<div><span class="cap">Без взноса</span><div class="v num">до ${rub(L.no)}</div><div class="s">как ${lcFirst(L.basis.item)}, ${gx(P.pk, 'закрыл', 'закрыла')} без опозданий</div></div>`
    : `<div><span class="cap">Без взноса</span><div class="v no">не советуем</div><div class="s">${L.why}</div></div>`;
  const withCol = `<div><span class="cap">Со взносом</span><div class="v num">до ${rub(L.with)}</div><div class="s">${L.no != null ? 'вдвое больше' : `как ${lcFirst(L.basis.item)}`}</div></div>`;
  const now = P.overdue ? `<div class="gnow">Сейчас — ничего нового, пока не закроет просрочку ${rub(P.overdue)}. Когда закроет:</div>` : '';
  const fit = app ? `<div class="gnow ${app.fits ? 'ok' : ''}">${app.fits ? `${ic('check', 13, 2.2)} Эта покупка — ${rub(app.price)} со взносом: в пределах подсказки.` : `Эта покупка — ${rub(app.price)}: больше подсказки.`}</div>` : '';
  return `<section class="give">${head}${now}<div class="cols">${noCol}${withCol}</div>${fit}${rule}</section>`;
};

// =====================================================================
// 5. ЗАЯВКА — главный экран doverie: вердикт, «после покупки», одобрение через подтверждение
// =====================================================================
const appCSS = `
.tabs{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--s1);margin:0 0 6px}
.tabs a{flex:1;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--tx2)}
.tabs a.on{background:var(--s2);color:var(--tx);box-shadow:0 2px 8px -2px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07)}
.tabs a b{font-size:12.5px;color:var(--brass);font-weight:500}
.ahd{display:flex;gap:12px;align-items:center;margin-top:16px}
.ahd .av{width:48px;height:48px;font-size:15px}
.ahd .l{flex:1;min-width:0}
.ahd .n{font-size:21px;font-weight:500;letter-spacing:-.02em}
.ahd .p{font-size:13px;color:var(--tx2);margin-top:3px;line-height:1.4}
.prod{margin-top:10px;border-radius:18px;padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.prod .nm{font-size:17px;font-weight:500;margin-top:4px}
.prod .kv{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:12px}
.prod .kv .v{font-size:15px;font-weight:500;margin-top:3px}
.prod .eq{display:flex;justify-content:space-between;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13.5px;color:var(--tx2)}
.prod .eq b{color:var(--tx);font-weight:500;white-space:nowrap}
.after{margin-top:10px;border-radius:18px;padding:16px;background:linear-gradient(165deg,#1f1e21,#141416);box-shadow:0 18px 36px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(220,187,130,.22)}
.after .hd{font-size:13px;color:var(--brass);font-weight:500}
.after .big2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}
.after .v{font-size:26px;font-weight:300;letter-spacing:-.02em;margin-top:3px}
.after .v .cur{font-size:16px;color:var(--brass);margin-left:3px}
.after .rows{margin-top:12px;border-top:1px solid var(--line)}
.after .rows div{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:8px 0;border-bottom:1px solid var(--line)}
.after .rows div span:first-child{color:var(--tx2);min-width:0}
.after .rows div b{font-weight:500;white-space:nowrap}
.after .rows div.tot span:first-child{color:var(--coral)}
.after .rows div.sec{padding:12px 0 4px;border-bottom:0;font-size:11.5px;letter-spacing:.02em}
.after .rows div.sec span{color:var(--tx3)}
.after .foot{font-size:12.5px;color:var(--tx2);margin-top:10px;line-height:1.45}
.confirm{margin-top:12px;border-radius:18px;padding:16px;background:rgba(220,187,130,.07);box-shadow:inset 0 0 0 1px rgba(220,187,130,.35)}
.confirm .t{font-size:16px;font-weight:500;line-height:1.3;display:flex;gap:8px;align-items:center}
.confirm .t svg{color:var(--brass)}
.confirm ul{list-style:none;margin-top:10px}
.confirm li{display:flex;gap:8px;font-size:13.5px;color:#d8d2c7;line-height:1.4;padding:4px 0}
.confirm li svg{flex:none;color:var(--brass);margin-top:2px}
.confirm .acts{display:grid;grid-template-columns:1fr 1.5fr;gap:8px;margin-top:12px}
.mini{border-radius:var(--r);background:var(--s1);padding:14px 16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.mini+.mini{margin-top:8px}
.mini .hdr{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.mini .n{font-size:15.5px;font-weight:500}
.mini .t2{font-size:12.5px;color:var(--tx3);white-space:nowrap}
.mini .it{font-size:13px;color:var(--tx2);margin-top:3px;line-height:1.4}
.mini .vd{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:14px;font-weight:500}
.mini .vd.stop{color:var(--coral)} .mini .vd.ok{color:var(--sage)} .mini .vd.warn{color:var(--amber)}
.mini .why{font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.4}
.mini .af{margin-top:10px;padding-top:10px;border-top:1px solid var(--line);font-size:13px;line-height:1.5;color:var(--tx2)}
.mini .af b{color:var(--tx);font-weight:500}
.mini .af .coral{color:var(--coral)}
`;
const afterBlock = (a) => {
  const p = a.p;
  const g = (m, f) => gx(p.pk, m, f);
  const curRows = a.cur.map((x) => `<div><span>${short(x.item)} · ещё ${x.left} ${plural(x.left, 'платёж', 'платежа', 'платежей')}, до ${dShort(x.end)}</span><b class="num">${rub(x.m)}</b></div>`).join('');
  const lastCurEnd = a.cur.map((x) => x.end).sort().at(-1);
  const foot = a.cur.length
    ? `Сейчас платит ${rub(p.monthly)} в месяц. С ${MG[mon(addMonths(lastCurEnd, 1))]} — только новый платёж ${rub(a.m)}. Закончит платить ${dYear(a.end)}.`
    : `Других платежей сейчас нет. Закончит платить ${dYear(a.end)}.`;
  return `<section class="after" aria-label="После покупки">
    <div class="hd">После покупки</div>
    <div class="big2"><div><span class="cap">будет ${g('должен', 'должна')} всего</span><div class="v num">${num(a.after.total)}<span class="cur">₽</span></div></div>
    <div><span class="cap">будет платить в месяц</span><div class="v num">${num(a.after.monthly)}<span class="cur">₽</span></div></div></div>
    <div class="rows">
      <div class="sec"><span>Из чего «всего»</span></div>
      ${a.cur.map((x) => `<div><span>${x.item} · осталось заплатить</span><b class="num">${rub(x.rem)}</b></div>`).join('')}
      <div><span>${a.cur.length ? '+ ' : ''}новый · в рассрочку</span><b class="num">${rub(a.fin)}</b></div>
      <div class="sec"><span>Из чего «в месяц»</span></div>
      ${curRows}
      <div><span>${a.cur.length ? '+ ' : ''}новый · ${a.n} ${plural(a.n, 'платёж', 'платежа', 'платежей')} с ${dShort(addMonths(TODAY, 1))}</span><b class="num">${rub(a.m)}</b></div>
      ${p.overdue ? `<div class="tot"><span>и сначала просрочка</span><b class="num coral">${rub(p.overdue)}</b></div>` : ''}
    </div>
    <div class="foot">${foot}</div>
  </section>`;
};
const miniApp = (a) => {
  const v = V[a.pk];
  const g = (m, f) => gx(a.pk, m, f);
  const comp = [...a.cur.map((x) => `${num(x.m)} ${short(x.item)}`), `${num(a.m)} новый`].join(' + ');
  return `<article class="mini"><div class="hdr"><div class="n">${a.p.n}</div><span class="t2">${a.t}</span></div>
    <div class="it">${a.item} · цена <span class="num">${rub(a.price)}</span> · взнос <span class="num">${rub(a.down)}</span> · ${a.n} мес.</div>
    <div class="vd ${v.tone}">${ic(v.icon, 15, 2.2)}${v.title}</div><div class="why">${v.why}</div>
    <div class="af">После покупки будет ${g('должен', 'должна')} <b class="num">${rub(a.after.total)}</b>, в месяц <b class="num">${rub(a.after.monthly)}</b>${a.cur.length ? ` = ${comp}` : ' — других платежей нет'}${a.p.overdue ? `. <span class="coral">И сначала просрочка <span class="num">${rub(a.p.overdue)}</span>.</span>` : '.'}</div>
  </article>`;
};
const A = APPS[0];
const pa = A.p;
const application = page('Заявка', baseCSS + trustCSS + appCSS, `
<main class="page">
  <header class="top" style="padding-bottom:12px"><div><h1>Заявки</h1><div class="sub">решение — по истории человека</div></div></header>
  <nav class="tabs"><a class="on" href="#">Новые <b>${APPS.length}</b></a><a href="#">Решённые</a></nav>

  <section class="ahd"><span class="av ${AVC[pa.grp]}">${ini(pa.n)}</span><div class="l"><div class="n">${pa.n}</div><div class="p">покупает с ${pa.since} г. · заявку ${STAFF[A.by][2] === 'f' ? 'оформила' : 'оформил'} ${who(A.by)}, ${A.t}</div></div></section>
  ${verdictBlock(pa)}
  ${giveBlock(pa, A)}

  <section class="prod" aria-label="Что покупает">
    <span class="cap">Хочет купить</span>
    <div class="nm">${A.item}</div>
    <div class="kv"><div><span class="cap">Цена</span><div class="v num">${rub(A.price)}</div></div><div><span class="cap">Взнос</span><div class="v num">${rub(A.down)}</div></div><div><span class="cap">Срок</span><div class="v">${A.n} мес.</div></div></div>
    <div class="eq"><span>Отдаёте в рассрочку</span><b class="num">${rub(A.fin)} = ${A.n} × ${num(A.m)}</b></div>
  </section>

  ${afterBlock(A)}

  <section class="confirm" role="alertdialog" aria-label="Подтвердите одобрение">
    <div class="t">${ic('lock', 17, 2)}Одобрить заявку ${A.gen}?</div>
    <ul>
      <li>${ic('check', 15, 2.2)}<span>Товар выдать после взноса <span class="num">${rub(A.down)}</span>.</span></li>
      <li>${ic('check', 15, 2.2)}<span>Будет ${gx(pa.pk, 'должен', 'должна')} <span class="num">${rub(A.after.total)}</span> и платить <span class="num">${rub(A.after.monthly)}</span> в месяц, с ${MG[mon(addMonths(A.cur.map((x) => x.end).sort().at(-1), 1))]} — <span class="num">${rub(A.m)}</span>.</span></li>
      <li>${ic('check', 15, 2.2)}<span>Договор подпишет в телефоне, ${who(A.by)} увидит одобрение сразу.</span></li>
    </ul>
    <div class="acts"><button class="btn btn-line">Назад</button><button class="btn btn-brass">${ic('check', 18, 2)}Да, одобрить</button></div>
  </section>

  <div class="sh"><h2>Другие заявки</h2><span class="meta">${APPS.length - 1}</span></div>
  ${APPS.slice(1).map(miniApp).join('')}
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
const offerCSS = `
.offer{display:flex;gap:12px;padding:13px 16px 14px;align-items:flex-start}
.offer+.offer{border-top:1px solid var(--line)}
.offer .bd{flex:1;min-width:0;display:block}
.offer .r1{display:flex;justify-content:space-between;align-items:center;gap:10px}
.offer .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.offer .p{display:block;font-size:13px;color:var(--tx2);margin-top:2px}
.offer .vd{display:flex;align-items:flex-start;gap:6px;margin-top:8px;font-size:13px;font-weight:500}
.offer .vd svg{flex:none;margin-top:3px}
.offer .vd.ok{color:#a6d6b6} .offer .vd.warn{color:#efc57a}
.offer .chg{display:block;margin-top:5px;font-size:13px;color:var(--tx2);line-height:1.4}
.offer .chg b{color:var(--tx);font-weight:500}
.btn.mini{height:34px;padding:0 12px;border-radius:10px;font-size:13px;flex:none;gap:5px}
`;
const pendRow = (x) => {
  const p = PEOPLE[x.pk];
  const days = daysBetween(x.on, TODAY);
  const sub = x.need === 'down'
    ? `${x.short} · ${gx(x.pk, 'подписал', 'подписала')} ${dShort(x.on)}</div><div class="w">взнос не внесён — товар не выдавать`
    : `${x.short} · одобрено ${dShort(x.on)}</div><div class="w">не ${gx(x.pk, 'подписал', 'подписала')} договор · ждёт ${days} дн.`;
  const [s1, s2] = sub.split('</div><div class="w">');
  return `<a class="prow" href="#"><span class="av brass">${ini(p.n)}</span><span class="bd">
    <span class="r1"><span class="n">${p.n}</span>${x.need === 'down' ? `<span class="a num">${amtHTML(x.down)}</span>` : ''}</span>
    <span class="r2"><span class="p">${s1}</span>${x.need === 'down' ? '<span class="k amber">взнос</span>' : ''}</span>
    <span class="last"><span class="st amber">${ic('alert', 12, 2.2)}${s2}</span></span></span></a>`;
};
// «Скоро закроют» (etap): причина, кнопка «Предложить», как изменится платёж в месяц. Не строка ленты — карточка предложения.
const offerRow = (P) => {
  const c = P.closingC;
  const v = V[P.pk];
  const rest = P.monthly - c.m;
  const from = MS[mon(addMonths(c.end, 1))];
  const app = APPS.find((a) => a.pk === P.pk);
  const change = rest
    ? `с ${from} в месяц <b class="num">${rub(rest)}</b> вместо <span class="num">${rub(P.monthly)}</span>`
    : `с ${from} платежей не останется, сейчас <span class="num">${rub(P.monthly)}</span> в месяц`;
  return `<div class="offer">
    <span class="av ${AVC[P.grp]}">${ini(P.n)}</span>
    <span class="bd">
      <span class="r1"><span class="n">${P.n}</span>${app ? `<a class="btn btn-glass mini" href="5-application.html">${ic('inbox', 15, 1.9)}Заявка</a>` : `<button class="btn btn-brass mini">Предложить</button>`}</span>
      <span class="p">${cap1(short(c.item))} · ещё ${c.left} ${plural(c.left, 'платёж', 'платежа', 'платежей')}, последний ${relDay(c.end)}</span>
      <span class="vd ${v.tone}">${ic(v.icon, 13, 2.4)}${v.title} · ${factLine(P)}</span>
      <span class="chg">${change}</span>
    </span>
  </div>`;
};
const people = page('Покупатели', baseCSS + listCSS + offerCSS, `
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

  <div class="sh" id="soon"><h2>Скоро закроют</h2><span class="meta">${soonPeople.length} чел.</span></div>
  <p class="sub2">1–2 платежа до конца договора, просрочки нет — хороший момент предложить новую покупку. Эти люди есть и в ленте выше.</p>
  <section class="list">${soonPeople.map(offerRow).join('')}</section>
  <p class="sub2" style="margin-top:10px">«Предложить» отправит в WhatsApp подборку товаров с расчётом платежа. Продавец увидит, кому ушло.</p>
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
  islam: [
    ['2026-11-15', '10:05', 'ruble', who('ahm'), 'Принёс платёж сам, принял 12 000 ₽ наличными'],
    ['2026-11-15', '9:00', 'chat', 'WhatsApp, само', '«Сегодня платёж 12 000 ₽» · прочитал'],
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
      ${P.todayPaid ? `<div class="sub" style="margin-top:10px;display:flex;gap:6px;align-items:center">${ic('check', 14, 2.4)}<span>Сегодня ${gx(pk, 'оплатил', 'оплатила')} <span class="num">${rub(P.todayPaid)}</span> в ${P.todayT} — в срок</span></div>` : ''}
      <button class="btn btn-glass wide">${ic('ruble', 19, 1.9)}Принять оплату заранее</button>
    </section>`;
  }
  const contacts = CONTACTS[pk] || [];
  return page(P.n, baseCSS + cardCSS + trustCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="2-people.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="crumb">Покупатели</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <section class="who"><span class="av ${AVC[P.grp]}">${ini(P.n)}</span><div><div class="n">${P.n}</div><div class="p"><span class="num">${P.ph}</span> · покупает с ${P.since} г.</div></div></section>
  <div class="callbar"><button class="btn btn-glass">${ic('phone', 17)}Позвонить</button><button class="btn btn-glass">${ic('chat', 17)}WhatsApp</button></div>

  ${verdictBlock(P)}
  ${block}
  ${giveBlock(P)}

  <div class="sh"><h2>Договоры и график</h2><span class="meta">${P.cs.length} ${plural(P.cs.length, 'открыт', 'открыто', 'открыто')}${P.closed.length ? ` · ${P.closed.length} закрыто` : ''}</span></div>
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
const personCalm = cardScreen('islam');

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

const files = { '1-today': today, '2-people': people, '3-person': personLate, '4-person-calm': personCalm, '5-application': application, '6-report': report };

// =====================================================================
// ПРОВЕРКИ (srok + doverie). Сборка падает, HTML не пишется.
// =====================================================================
const sp = (t) => t.replace(/\s+/g, ' ');
const visible = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<title>[\s\S]*?<\/title>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
const BAD = ['кредит', 'заём', 'займ', 'процент', 'ставк', 'переплат', 'пен[яиеюь]', 'долг', 'под риском', 'у них', 'опаздывает', 'на руках'];
const NUMRE = /^\d{1,3}(?:[   ]\d{3})+(?:\s*₽)?$|^\d+\s*₽$/;
// Мини-разбор HTML в дерево — чтобы проверить, что у каждой суммы есть подпись рядом (в родителе или его родителе).
const VOID = new Set(['br', 'img', 'meta', 'input', 'link', 'hr']);
const tree = (html) => {
  const body = html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<!doctype[^>]*>/i, '').replace(/<head>[\s\S]*?<\/head>/, '');
  const root = { tag: 'root', kids: [], up: null };
  let cur = root;
  for (const m of body.matchAll(/<\/?([a-z0-9]+)[^>]*>|([^<]+)/gi)) {
    if (m[2] !== undefined) { if (m[2].trim()) cur.kids.push({ text: m[2].replace(/&[a-z]+;/g, ' ').trim(), up: cur }); continue; }
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') { while (cur.up && cur.tag !== tag) cur = cur.up; if (cur.up) cur = cur.up; continue; }
    const node = { tag, cls: (m[0].match(/class="([^"]*)"/) || [])[1] || '', kids: [], up: cur };
    cur.kids.push(node);
    if (!VOID.has(tag) && !m[0].endsWith('/>')) cur = node;
  }
  return root;
};
const textOf = (n) => (n.text !== undefined ? n.text : n.kids.map(textOf).join(' '));
const walk = (n, f) => { f(n); for (const k of n.kids || []) walk(k, f); };
const hasLabel = (n) => {
  let a = n.up;
  for (let lvl = 0; lvl < 3 && a; lvl++, a = a.up) { // сам элемент суммы, его родитель и родитель родителя
    const t = textOf(a).replace(/\d[\d   ]*/g, ' ').replace(/₽/g, ' ');
    if (/[а-яё]{3,}/i.test(t)) return true;
  }
  return false;
};
let bareCount = 0;
for (const [k, v] of Object.entries(files)) {
  const text = visible(v);
  for (const w of BAD) assert(!new RegExp(`(^|[^а-яё])${w}`, 'i').test(text), `${k}: слово «${w}»`);
  assert(!/undefined|NaN|null|\[object/.test(text), `${k}: undefined/NaN в тексте`);
  assert(!/просрочено\s*·?\s*0(\D|$)/.test(text), `${k}: «просрочено 0»`);
  if (k !== '6-report') assert(!text.includes('%'), `${k}: знак % — только в отчёте`);
  // Строка покупателя: у суммы справа есть подпись под ней (srok).
  const rows = v.match(/<a class="prow"[\s\S]*?<\/a>/g) || [];
  for (const r of rows.filter((x) => x.includes(`class="a num`))) assert(/<span class="k[^"]*">(?:<svg[\s\S]*?<\/svg>)?[^<]{3,}<\/span>/.test(r), `${k}: строка без подписи суммы`);
  // Любая сумма на экране: рядом (родитель или его родитель) есть слово.
  walk(tree(v), (n) => {
    if (n.text === undefined || !NUMRE.test(n.text)) return;
    bareCount++;
    assert(hasLabel(n), `${k}: сумма без подписи «${n.text}» в «${textOf(n.up.up || n.up).slice(0, 80)}»`);
  });
  // «Должны магазину» — одно число везде.
  for (const m of text.matchAll(/Должны магазину\s+([\d  ]+)/g)) assert.equal(Number(m[1].replace(/\D/g, '')), totalOut, `${k}: «Должны магазину» ≠ ${totalOut}`);
}
assert(bareCount > 100, 'проверка сумм ничего не нашла');
assert(visible(people).includes('Должны магазину') && visible(report).includes('Должны магазину'), '«Должны магазину» на «Покупателях» и в отчёте');
// Лента «Покупатели»: каждый человек с открытыми договорами — ровно одна строка.
{
  const t = people.split('<div class="sh" id="soon">')[0];
  for (const P of peopleAll) {
    const k = (t.match(new RegExp(`<span class="n">${P.n}</span>`, 'g')) || []).length;
    assert.equal(k, 1, `Покупатели: ${P.n} в ленте ${k} раз`);
  }
  for (const P of soonPeople) assert(peopleAll.includes(P), `скоро закроют: ${P.n} не из ленты`);
}
// Одно и то же число про одного человека — одинаково на всех экранах (doverie).
for (const P of lateAll) {
  assert(visible(today).includes(sp(num(P.overdue))), `Сегодня: нет просрочки ${P.n}`);
  assert(visible(people).includes(sp(num(P.overdue))), `Покупатели: нет просрочки ${P.n}`);
}
assert(visible(personLate).includes(`${P_.beslan.N} из ${P_.beslan.M}`), 'Беслан: вовремя 10 из 12');
assert(visible(personLate).includes(sp(`Принять ${rub(P_.beslan.overdue)}`)), 'Беслан: кнопка «Принять 6 000 ₽»');
assert(visible(personLate).includes('подсказка, решаете вы') && visible(personCalm).includes('подсказка, решаете вы'), 'подсказка помечена');
// «Всего должен» плиткой — только если договоров больше одного (FINANCE §3).
for (const [pk, html] of [['beslan', personLate], ['islam', personCalm]]) assert.equal(html.includes('class="fact total"'), P_[pk].cs.length > 1, `${pk}: плитка «Всего должен»`);
assert(V.beslan.title.startsWith('Сначала закрыть просрочку') && V.islam.title === 'Можно давать ещё', 'вердикты карточек');
for (const a of APPS) assert(visible(application).includes(sp(num(a.after.total))) && visible(application).includes(sp(num(a.after.monthly))), `заявка ${a.pk}: «будет должен X, в месяц Y»`);
assert(/и сначала просрочка/i.test(visible(application)) && visible(application).includes(`Да, одобрить`), 'заявка: просрочка и подтверждение');
// Слова поведения — факт, без ярлыков «платит вовремя» / «бывают опоздания» в строках.
assert(!/платит вовремя/.test(visible(people)) && !/платит вовремя/.test(visible(today)), 'ярлык вместо факта');
assert(visible(people).includes('вовремя 6 из 6') && visible(people).includes('опоздала 1 раз на 5 дн. (сент.)'), 'факты Лейлы и Мадины');
assert(visible(people).includes('Предложить') && visible(people).includes('вместо'), '«Скоро закроют»: кнопка и платёж в месяц');

for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length, '· сумм проверено:', bareCount);

// =====================================================================
// СВЕРКА ЧИСЕЛ → CHECK.md
// =====================================================================
{
  const L = [];
  const r = (n) => num(n);
  const nm = (pk) => PEOPLE[pk].n;
  L.push('# Сверка чисел — вариант «Люди · 4 · Смесь» (smes)', '');
  L.push('Файл пишет `ux2/smes-src/build.mjs` из той же модели данных, что и экраны (данные варианта srok). Сборка падает (`assert`) и не пишет HTML, если: остаток договора ≠ сумме неоплаченного графика; человек стоит в ленте «Покупатели» не ровно один раз; суммы разделов не сходятся с итогом; сводки расходятся с FINANCE.md §4 (16 500 / 10 100 / 43 400 / 28 000, 7 200 из 28 600, 26 690, 59 600, 21 400 + 22 000); «Должны магазину» на любом экране ≠ одному числу; у суммы на экране нет подписи (разбор каждого HTML: у числа с ₽ или тысячами в своём блоке должно быть слово); у суммы в строке покупателя нет подписи под ней; в тексте есть запрещённое слово («долг», «кредит», «заём», «процент», «ставка», «переплата», «пеня», «под риском», «у них», «на руках», «опаздывает»), «просрочено 0», `undefined`/`NaN`, знак % вне отчёта; просрочка человека на «Сегодня» и «Покупателях» разная; у Беслана не «10 из 12» или нет кнопки «Принять 6 000 ₽»; плитка «Всего должен» есть при одном договоре; у заявки нет «будет должен X, в месяц Y»; в строках ярлык («платит вовремя») вместо факта.', '');
  L.push(`Дата: **${WDL[dt(TODAY).getUTCDay()]}, ${dYear(TODAY)}** — настоящий календарь (16.11 — ${WDL[dt(TOMORROW).getUTCDay()]}).`, '');
  L.push('Правила: «осталось заплатить» = цена − всё принятое (со взносом) = сумма неоплаченных строк графика. Помесячно = (цена − взнос) / мес., вверх до 100 ₽; последний добирает разницу. «Следующий платёж» — ближайший неоплаченный со сроком **сегодня или позже**. «Вовремя N из M» — M: платежи со сроком в прошлом (и сегодняшние, если оплачены), включая закрытые договоры; N: оплаченные полностью не позже срока.', '');
  L.push('Изменения данных:', '', '- Как в srok: договор Мусы Оздоева (Т-000007) начат 21 марта, а не 21 мая — у него 2 платежа до конца, он «скоро закроет». Поэтому «Должны магазину» = 639 260 (в макете «Люди» было 645 260); ноябрьские суммы FINANCE.md §4.4 от этого не меняются.', '- Новое в smes: Муса в заявке просит **стиральную машину Samsung, 7 кг за 31 900 (взнос 6 900, 10 мес.)**, как в doverie, а не холодильник LG за 58 900, как в srok. Так покупка укладывается в подсказку «со взносом — до 32 000» (цена его самой крупной покупки), и главный экран заявки показывает обычный случай. На «Должны магазину» заявка не влияет.', '- Новое в smes: у закрытых договоров появились цена и дата закрытия (из doverie) — они нужны подсказке «сколько можно дать»: Беслан — телевизор 45 000 и микроволновка 14 000, Ислам — телевизор LG 43″ 32 000, Аслан — Galaxy A54 42 000 и холодильник Indesit 74 990, Зарема — Redmi Note 12 24 000. Все закрыты раньше 15 мая 2026, поэтому в «бывают опоздания за 6 мес.» не входят.', '- Спокойная карточка — Ислам Котиев (как в doverie), а не Лейла (как в srok): у Ислама есть закрытый договор без опозданий, поэтому вердикт «Можно давать ещё» без оговорок.', '');

  L.push('## Договоры', '', '| № | Покупатель | Товар | Цена | Взнос | Мес. × платёж | Последний | Принято | Осталось | Просрочено | Дней | Следующий |', '|---|---|---|---:|---:|---|---:|---:|---:|---:|---:|---|');
  for (const c of C) L.push(`| ${c.id} | ${nm(c.pk)} | ${c.item} | ${r(c.price)} | ${r(c.down)} | ${c.n} × ${r(c.m)} | ${r(c.last)} | ${r(c.paidTotal)} | ${r(c.remaining)} | ${r(c.overdue)} | ${c.overdueDays || ''} | ${c.next ? `${dShort(c.next.due)} · ${r(c.next.amt - c.next.paid)} (${c.next.k} из ${c.n})` : '—'} |`);
  L.push(`| | **Итого** | ${C.length} договоров | | | | | | **${r(sum(C, (c) => c.remaining))}** | **${r(sum(C, (c) => c.overdue))}** | | |`, '');

  L.push('## Лента «Покупатели»: каждая строка', '', '| Раздел | Человек | Справа крупно | Подпись под суммой | Этап | Осталось из | Последняя оплата | Факт о поведении | Обещание / метка |', '|---|---|---:|---|---|---|---|---|---|');
  const sect = (P) => (P.state === 'late' ? 'Просрочено' : P.state === 'promised' ? 'Обещали' : `По дате: ${relDay(dateKey(P))}`);
  for (const P of [...latePlain, ...promised, ...dated]) {
    const m = mainOf(P);
    const tag = P.promise ? `${P.promise.broken ? 'сорвано' : 'обещание'} ${dShort(P.promise.d)}` : '—';
    L.push(`| ${sect(P)} | ${P.n} | ${r(m.a)} | ${m.k} | ${stageOf(P).split(' · ')[0]} | ${r(P.total)} из ${r(P.price)} | ${lastText(P)} | ${factLine(P)} | ${tag}${P.soon ? `, скоро закроет ${acc(short(P.closingC.item))}` : ''} |`);
  }
  L.push('');
  L.push(`- Всего людей с открытыми договорами: ${peopleAll.length} = просрочено без обещаний ${latePlain.length} + обещали ${promised.length} + по дате платежа ${dated.length} ✓ (каждый ровно в одном разделе).`);
  L.push(`- Должны магазину ${r(totalOut)} = сумма «осталось» ${C.length} договоров ✓.`);
  L.push(`- Просрочено ${r(totalOverdue)} у ${lateAll.length} чел. = раздел «Просрочено» ${r(latePlainSum)} (${latePlain.map((p) => `${p.n.split(' ')[0]} ${r(p.overdue)}`).join(' + ')}) + «Обещали» ${r(promisedSum)} (${promised.map((p) => `${p.n.split(' ')[0]} ${r(p.overdue)}`).join(' + ')}) ✓.`);
  L.push(`- Обещания: ${promised.map((p) => `${p.n} — ${dShort(p.promise.d)}, ${r(p.promise.amt)}${p.promise.broken ? ' — срок прошёл, денег нет → «не принесла/принёс», красным' : ''}`).join('; ')}.`);
  L.push(`- Порядок «По дате платежа»: ${dateGroups.map((g) => `${relDay(g.d)} (${g.ps.map((p) => p.n.split(' ')[0]).join(', ')})`).join(' → ')}.`);
  L.push(`- ИСПРАВЛЕНО: Руслан и Хава стоят в «Сегодня», а не «след. 11 дек.» / «след. 15 дек.»: Руслан ${r(P_.ruslan.todayLeft)} (Т-000005, платёж ${byIdTodayK('ruslan')}), Хава ${r(P_.hava.todayLeft)} (${P_.hava.todayCs.map((c) => `${c.id} ${r(c.todayInst.amt)}`).join(' + ')}).`);
  L.push(`- ИСПРАВЛЕНО: Мадина и Муса — «бывают опоздания», а не «опаздывает» (просрочки нет; Мадина 1 раз на ${P_.madina.allLates[0]} дн., Муса 1 раз на ${P_.musa.allLates[0]} дн.).`);
  L.push(`- Скоро закроют (раздел из etap; правило: просрочки нет, по одному из договоров осталось 1–2 платежа): ${soonPeople.map((p) => `${p.n} — ${short(p.closingC.item)}, ещё ${p.closingC.left} (последний ${dShort(p.closingC.end)}); в месяц ${r(p.monthly)} → ${r(p.monthly - p.closingC.m)} с ${MS[mon(addMonths(p.closingC.end, 1))]}; ${V[p.pk].title}`).join('; ')}. Это не строки ленты, а карточки предложения: каждый из них стоит в ленте по своей дате ровно один раз (проверяется). У Мусы вместо «Предложить» — «Заявка» (его заявка уже ждёт).`);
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

  L.push('## Карточка Беслана (3-person) и Ислама (4-person-calm)', '');
  const B = P_.beslan, BV = B.cs[0];
  L.push(`- Беслан, получить сейчас ${r(B.overdue + B.todayLeft)} = просрочено ${r(B.overdue)} (платёж ${dShort(BV.lateInst[0].due)}, ${BV.lateInst[0].k} из ${BV.n}, ${BV.overdueDays} дн.) + сегодня ${r(B.todayLeft)} ✓. Кнопка «Принять ${r(B.overdue)}».`);
  L.push(`- ИСПРАВЛЕНО: вместо «6 000 · весь долг» — сумма «Получить сейчас» на кнопке и варианты «${r(Math.round(B.overdue / 2 / 100) * 100)} часть», «${r(B.overdue + BV.after.amt)} с декабрём» (просрочка + платёж ${dShort(BV.after.due)}). Если принесёт часть: просрочено ${r(B.overdue - 3000)}, всего должен ${r(B.total - 3000)} ✓.`);
  L.push(`- Последняя оплата ${dShort(B.lastPay.d)} · ${r(B.lastPay.amt)}, ${daysBetween(B.lastPay.d, TODAY)} дн. назад ✓.`);
  L.push(`- ИСПРАВЛЕНО: вовремя ${B.N} из ${B.M} (было «10 из 11»): закрытые ${B.closed.map((x) => `${x.item} ${x.n}`).join(' + ')} = ${sum(B.closed, (x) => x.n)} в срок; диван — 5 окт. оплачен 9 окт. (опоздание 4 дн.), 5 нояб. не оплачен → ${sum(B.closed, (x) => x.n)} + 0 из ${sum(B.closed, (x) => x.n)} + 2 ✓.`);
  L.push(`- Платит в месяц ${r(B.monthly)}; всего должен ${r(B.total)} из ${r(B.price)} = цена ${r(BV.price)} − принято ${r(BV.paidTotal)} (${BV.pays.map((x) => `${r(x.amt)} ${dShort(x.d)}${x.down ? ' взнос' : ''}`).join(' + ')}) ✓. Полоска договора: оплачено ${BV.paidCount} из ${BV.n} (5 окт.), красный — 5 нояб., остальное серое; совпадает с графиком ✓.`);
  L.push(`- Обещание: «до ${dShort(B.promise.d)} · ${r(B.promise.amt)}», сказал Ибрагиму (продавец) сегодня в 11:20 — из журнала контактов поднято в первый блок.`);
  const IS = P_.islam, IV = IS.cs[0];
  L.push(`- Вердикт Беслана: «${V.beslan.title}» — ${V.beslan.why} Подсказка: без взноса не советуем (бывают опоздания), со взносом до ${r(V.beslan.L.with)} (цена дивана, самой крупной покупки); пока есть просрочка — ничего нового.`);
  L.push(`- Плитки решения: посл. оплата, вовремя, платит в месяц. «Всего должен» не показана: договор один, ${r(B.total)} стоит у договора как «осталось заплатить» (FINANCE §3, проверяется сборкой).`);
  L.push(`- Ислам (спокойное состояние): просрочки нет, сегодня ${r(IS.todayPaid)} оплачено в ${IS.todayT} → «Сейчас ничего не должен», следующий ${dShort(IS.nextDue)} (${wd(IS.nextDue)}) · ${r(IS.nextAmt)}, платёж ${IV.next.k} из ${IV.n}. Вовремя ${IS.N} из ${IS.M} = закрытый телевизор 8 из 8 + холодильник 3 из 3 ✓. Вердикт «${V.islam.title}»: ${V.islam.why} Подсказка: без взноса до ${r(V.islam.L.no)} (телевизор LG 43″ закрыт без опозданий), со взносом до ${r(V.islam.L.with)}. Осталось заплатить ${r(IS.total)} из ${r(IS.price)} = цена ${r(IV.price)} − принято ${r(IV.paidTotal)} ✓.`, '');

  L.push('## Заявки (экран из doverie)', '', '| Человек | Товар | Цена | Взнос | В рассрочку | Мес. | Платёж | Последний | Проверка | Сейчас должен | Будет должен | В месяц сейчас + новый | Закончит | Вердикт | В подсказке |', '|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|---|---|---|');
  for (const a of APPS) L.push(`| ${nm(a.pk)} | ${a.item} | ${r(a.price)} | ${r(a.down)} | ${r(a.fin)} | ${a.n} | ${r(a.m)} | ${r(a.last)} | ${a.n - 1}×${r(a.m)}+${r(a.last)}=${r(a.m * (a.n - 1) + a.last)} ✓ | ${r(a.p.total)} | ${r(a.after.total)} | ${r(a.p.monthly)} + ${r(a.m)} = ${r(a.after.monthly)} | ${dShort(a.end)} ${dt(a.end).getUTCFullYear()} | ${V[a.pk].title} | ${a.fits === true ? 'да' : a.fits === false ? 'нет' : '—'} |`);
  L.push('', `- Муса (главная): вовремя ${P_.musa.N} из ${P_.musa.M}, ${lateText(P_.musa, P_.musa.lates6)} → «${V.musa.title}». Подсказка со взносом до ${r(V.musa.L.with)} (телевизор), покупка ${r(APPS[0].price)} — в пределах ✓. После покупки ${r(APPS[0].after.total)} = телевизор ${r(P_.musa.total)} + новый ${r(APPS[0].fin)}; в месяц ${r(APPS[0].after.monthly)} = ${r(P_.musa.monthly)} + ${r(APPS[0].m)}; телевизор кончается ${dShort(P_.musa.cs[0].end)}, поэтому с января — ${r(APPS[0].m)}. Одобрение — через подтверждение.`);
  L.push(`- Зарема: «и сначала просрочка ${r(P_.zarema.overdue)}» отдельно от «в месяц ${r(APPS[1].after.monthly)}». Вовремя ${P_.zarema.N} из ${P_.zarema.M} (закрытый Redmi 4 из 6 + iPhone 1 из 3).`);
  L.push(`- Аслан: ничего не должен, закрыл 2 договора, 16 платежей вовремя → будет должен только новый ${r(APPS[2].fin)}, в месяц ${r(APPS[2].m)}.`, '');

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
