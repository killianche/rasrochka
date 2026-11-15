// Build script: вариант UX «В · Люди» (lyudi) на дизайне «Ночной сейф».
// Всё строится вокруг покупателя. Числа считаются из одной модели данных ниже, сверка — в CHECK.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux/lyudi';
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
    ['grid', 'Ещё', '6-more.html'],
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
// ДАННЫЕ: люди, договоры, платежи. Всё ниже на экранах считается отсюда.
// =====================================================================
const TODAY = '2026-11-15';
const dt = (s) => new Date(s + 'T00:00:00Z');
const daysBetween = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const addMonths = (s, k) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + k, d)).toISOString().slice(0, 10);
};
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const dLong = (s) => `${dt(s).getUTCDate()} ${MG[dt(s).getUTCMonth()]}`;
const dShort = (s) => `${dt(s).getUTCDate()} ${MS[dt(s).getUTCMonth()]}`;
// Бриф: «суббота, 15 ноября 2026». По настоящему календарю 15.11.2026 — воскресенье; дни недели
// сдвинуты на один, чтобы совпадать с брифом и двумя другими вариантами.
const wd = (s) => WD[(dt(s).getUTCDay() + 6) % 7];
const rel = (d, t) => {
  const n = daysBetween(d, TODAY);
  const day = n === 0 ? 'сегодня' : n === 1 ? 'вчера' : dShort(d);
  return t ? `${day} ${t}` : day;
};
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};

// Сотрудники — всегда с ролью, чтобы не путать с покупателями.
const STAFF = {
  tim: ['Тимур Евлоев', 'владелец', 'всё, включая отмену платежей'],
  ibr: ['Ибрагим Тумгоев', 'продавец', 'заявки, договоры, приём денег'],
  lui: ['Луиза Гагиева', 'продавец', 'заявки, договоры, приём денег'],
  ahm: ['Ахмед Барахоев', 'кассир', 'только приём денег'],
};
const who = (k) => `${STAFF[k][0].split(' ')[0]} (${STAFF[k][1]})`;

// Покупатели. last — последний контакт (дата, время, текст). closed — закрытые договоры.
const PEOPLE = {
  zarema: { n: 'Зарема Евлоева', g: 'f', ph: '+7 928 094-17-52', since: 2025, last: ['2026-11-13', '', 'Ибрагим звонил — не ответила'],
    closed: [{ item: 'Xiaomi Redmi Note 12', span: 'март–сент. 2025', n: 6, lates: [5, 12] }] },
  magomed: { n: 'Магомед Белхароев', g: 'm', ph: '+7 928 512-33-08', since: 2026, last: ['2026-11-15', '9:00', 'напоминание в WhatsApp · прочитал'], closed: [] },
  hadizhat: { n: 'Хадижат Мутальева', g: 'f', ph: '+7 938 220-64-11', since: 2026, last: ['2026-11-12', '', 'Луиза писала · обещала 16-го'], closed: [] },
  beslan: { n: 'Беслан Цечоев', g: 'm', ph: '+7 928 731-40-17', since: 2024, last: ['2026-11-15', '11:20', 'Ибрагим звонил · обещал до 20-го'],
    closed: [
      { item: 'Телевизор Samsung 50″', span: 'март–сент. 2024', n: 6, lates: [] },
      { item: 'Микроволновка LG', span: 'янв.–май 2025', n: 4, lates: [] },
    ] },
  fatima: { n: 'Фатима Плиева', g: 'f', ph: '+7 928 640-18-90', since: 2026, last: ['2026-11-08', '', 'внесла 2 200 из 4 400'], closed: [] },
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
const ini = (k) => PEOPLE[k].n.split(' ').map((w) => w[0]).join('');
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
    assert.equal(left, 0, `${id}: переплата`);
  }
  const paidTotal = pays.reduce((s, p) => s + p.amt, 0);
  const remaining = price - paidTotal; // «осталось» = весь непогашенный остаток договора
  assert.equal(remaining, inst.reduce((s, i) => s + i.amt - i.paid, 0), `${id}: остаток ≠ график`);
  const lateInst = inst.filter((i) => i.due < TODAY && i.paid < i.amt);
  const overdue = lateInst.reduce((s, i) => s + i.amt - i.paid, 0);
  const overdueDays = lateInst.length ? daysBetween(lateInst[0].due, TODAY) : 0;
  const todayInst = inst.find((i) => i.due === TODAY) || null;
  const next = inst.find((i) => i.due > TODAY && i.paid < i.amt) || null;
  const lates = inst.filter((i) => i.paidOn && i.paidOn > i.due).map((i) => daysBetween(i.due, i.paidOn));
  const paidCount = inst.filter((i) => i.paid === i.amt).length;
  return { id, pk, item, skin, price, down, n, start, fin, m, last, inst, pays, paidTotal, remaining, overdue, overdueDays, todayInst, next, lates, paidCount };
};
const C = RAW.map(calc);
const byId = Object.fromEntries(C.map((c) => [c.id, c]));

// Человек = сумма по его договорам.
const person = (pk) => {
  const cs = C.filter((c) => c.pk === pk);
  const p = PEOPLE[pk];
  const total = cs.reduce((s, c) => s + c.remaining, 0);
  const overdue = cs.reduce((s, c) => s + c.overdue, 0);
  const days = Math.max(0, ...cs.map((c) => c.overdueDays));
  const lates = cs.flatMap((c) => c.lates);
  const paidCount = cs.reduce((s, c) => s + c.paidCount, 0) + p.closed.reduce((s, x) => s + x.n, 0);
  let st;
  if (overdue) st = { cls: 'coral', icon: 'alert', word: `просрочка ${days} дн.`, key: 'late' };
  else if (lates.length) st = { cls: 'amber', icon: 'clock', word: 'опаздывает', key: 'slow' };
  else if (!paidCount) st = { cls: 'mute', icon: 'userPlus', word: 'новый', key: 'new' };
  else st = { cls: 'sage', icon: 'check', word: 'вовремя', key: 'ok' };
  const next = cs.map((c) => c.next).filter(Boolean).sort((a, b) => (a.due < b.due ? -1 : 1))[0] || null;
  return { pk, ...p, cs, total, overdue, days, lates, st, next, monthly: cs.reduce((s, c) => s + (c.next ? c.next.amt : 0), 0) };
};
const activeKeys = [...new Set(C.map((c) => c.pk))];
const P_ = Object.fromEntries(activeKeys.map((k) => [k, person(k)]));
const peopleAll = Object.values(P_);
const latePeople = peopleAll.filter((p) => p.overdue).sort((a, b) => b.days - a.days || b.overdue - a.overdue);
const calmPeople = peopleAll.filter((p) => !p.overdue).sort((a, b) => {
  const r = { slow: 0, ok: 1, new: 2 };
  return r[a.st.key] - r[b.st.key] || (a.next && b.next ? (a.next.due < b.next.due ? -1 : 1) : 0);
});
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const totalOut = sum(peopleAll, (p) => p.total); // у покупателей
const totalOverdue = sum(latePeople, (p) => p.overdue);
const atRisk = sum(latePeople, (p) => p.total); // весь остаток людей с просрочкой

// Сегодня: платежи по графику на 15 ноября, по людям.
const dueToday = {};
for (const c of C) if (c.todayInst) (dueToday[c.pk] ||= []).push(c);
const todayGroups = Object.entries(dueToday).map(([pk, cs]) => {
  const amt = sum(cs, (c) => c.todayInst.amt);
  const paid = sum(cs, (c) => c.todayInst.parts.filter((x) => x.d === TODAY).reduce((s, x) => s + x.x, 0));
  const t = cs.flatMap((c) => c.pays).find((x) => x.d === TODAY)?.t;
  return { pk, cs, amt, paid, t };
});
const planToday = sum(todayGroups, (g) => g.amt);
const receivedToday = sum(C.flatMap((c) => c.pays).filter((x) => x.d === TODAY), (x) => x.amt);
assert.equal(receivedToday, sum(todayGroups, (g) => g.paid), 'пришло сегодня ≠ оплаченные сегодняшние');
const paidGroups = todayGroups.filter((g) => g.paid === g.amt);
const waitGroups = todayGroups.filter((g) => g.paid < g.amt);
const waitToday = sum(waitGroups, (g) => g.amt - g.paid);
assert.equal(planToday, receivedToday + waitToday);

// Ближайшие 7 дней (16–22 ноября), по людям.
const week = Array.from({ length: 7 }, (_, i) => {
  const d = new Date(dt(TODAY).getTime() + (i + 1) * 864e5).toISOString().slice(0, 10);
  const rows = {};
  for (const c of C) for (const x of c.inst) if (x.due === d && x.paid < x.amt) rows[c.pk] = (rows[c.pk] || 0) + x.amt - x.paid;
  return { d, rows: Object.entries(rows) };
});
const weekSum = sum(week.flatMap((w) => w.rows), (r) => r[1]);
const weekPeople = new Set(week.flatMap((w) => w.rows.map((r) => r[0]))).size;

// Ноябрь.
const inNov = (d) => d >= '2026-11-01' && d <= '2026-11-30';
const novPays = C.flatMap((c) => c.pays.map((p) => ({ ...p, id: c.id, pk: c.pk }))).filter((p) => inNov(p.d));
const novIn = sum(novPays, (p) => p.amt);
const novWait = sum(C.flatMap((c) => c.inst).filter((i) => i.due >= TODAY && i.due <= '2026-11-30'), (i) => i.amt - i.paid);
const novPlan = sum(C.flatMap((c) => c.inst).filter((i) => inNov(i.due)), (i) => i.amt);

// Заявки: открываются сразу с человеком.
const APPS = [
  { pk: 'zarema', t: 'сегодня, 11:05', item: 'Пылесос Dyson V12', price: 54990, down: 5000, n: 6, confirm: true },
  { pk: 'aslan', t: 'сегодня, 10:42', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, down: 20000, n: 12 },
  { pk: 'musa', t: 'вчера, 18:30', item: 'Холодильник LG GA-B509', price: 58900, down: 8900, n: 10 },
].map((a) => ({ ...a, ...split(a.price - a.down, a.n), fin: a.price - a.down, now: P_[a.pk] || null }));
for (const a of APPS) assert.equal(a.m * (a.n - 1) + a.last, a.fin, `заявка ${a.pk}`);

// =====================================================================
// ОБЩИЕ КУСКИ ВАРИАНТА «ЛЮДИ»
// =====================================================================
const peopleCSS = `
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(255,255,255,.08);color:var(--tx)}
.av.coral{background:rgba(242,145,127,.13);color:#f6b0a3}
.av.sage{background:rgba(147,201,165,.13);color:#a6d6b6}
.av.amber{background:rgba(232,185,100,.13);color:#efc57a}
.av.brass{background:rgba(220,187,130,.14);color:var(--brass)}
.st{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:500;white-space:nowrap}
.st.coral{color:var(--coral)} .st.sage{color:var(--sage)} .st.amber{color:var(--amber)} .st.mute{color:var(--tx2)}
.list{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:2px 0}
.list.lt{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.row{display:flex;align-items:center;gap:12px;padding:12px 16px}
.row+.row{border-top:1px solid var(--line)}
.list.lt .row+.row{border-top-color:rgba(242,145,127,.10)}
.row .l{flex:1;min-width:0}
.row .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.list.lt .row .p{color:#c4aaa5;white-space:normal;line-height:1.35}
.row .r{text-align:right;flex:none}
.row .a{font-size:15px;font-weight:500}
.row .r .st{margin-top:3px}
.ok-dot{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(147,201,165,.13);color:var(--sage)}
.calm{display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:14px;background:rgba(147,201,165,.07);color:#b9dcc4;font-size:13.5px;box-shadow:inset 0 0 0 1px rgba(147,201,165,.12)}
.calm svg{color:var(--sage);flex:none}
.sub2{margin:-4px 4px 12px;font-size:13px;color:var(--tx2);line-height:1.4}
.sub2 b{color:var(--tx);font-weight:500}
`;
const stHTML = (st, size = 13) => `<span class="st ${st.cls}">${ic(st.icon, size, 2)}${st.word}</span>`;

// =====================================================================
// 1. СЕГОДНЯ — платежи по людям
// =====================================================================
const todayCSS = `
.day{position:relative;border-radius:20px;padding:20px 20px 18px;overflow:hidden;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.20),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.day .rw{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.day .big{font-size:56px;line-height:1;font-weight:250;letter-spacing:-.03em;margin:14px 0 22px}
.day .big .cur{font-size:30px;margin-left:6px;color:var(--brass);font-weight:300}
.track{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-bottom:12px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.track i::after{content:"";position:absolute;right:-5px;top:-4px;width:12px;height:12px;border-radius:50%;background:#f0d7a6;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.day .rw b{color:var(--tx);font-weight:500}
.front{padding:16px}
.front .head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.front .n{font-size:18px;font-weight:500;letter-spacing:-.015em}
.front .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.front .amt{font-size:36px;font-weight:300;letter-spacing:-.025em;line-height:1;margin:18px 0 12px}
.front .amt .cur{font-size:22px;margin-left:4px}
.parts{border-top:1px solid var(--line)}
.parts div{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;padding:9px 0;border-bottom:1px solid var(--line)}
.parts span:first-child{flex:1;color:var(--tx);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.parts span.k{flex:none;font-size:12.5px}
.parts span.num{flex:none;width:64px;text-align:right}
.front .of{font-size:13px;color:var(--tx2);margin-top:10px;display:flex;justify-content:space-between;gap:8px}
.front .acts{display:grid;grid-template-columns:1fr 1.25fr;gap:8px;margin-top:16px}
.grip{width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.18);margin:0 auto 12px}
.week .row{padding:10px 16px}
.week .dd{width:46px;flex:none;font-size:13px;color:var(--tx2)}
.week .dd b{color:var(--tx);font-weight:500;font-size:15px}
.week .row.empty .l{color:var(--tx3)}
`;

const front = (g) => {
  const p = P_[g.pk];
  return `<article class="wcard front m-furn" aria-label="${p.n}, ждём ${g.amt} рублей">
      <div class="grip"></div>
      <div class="head"><div><div class="n">${p.n}</div><div class="p">${stHTML(p.st)}</div></div><span class="chip brass">${g.cs.length} ${plural(g.cs.length, 'договор', 'договора', 'договоров')}</span></div>
      <div class="amt num">${num(g.amt)}<span class="cur">₽</span></div>
      <div class="parts">${g.cs.map((c) => `<div><span>${c.item}</span><span class="t2 k">${c.todayInst.k}-й из ${c.n}</span><span class="num">${rub(c.todayInst.amt)}</span></div>`).join('')}</div>
      <div class="of"><span>всего должна по ${g.cs.length} договорам</span><span class="num">${rub(p.total)}</span></div>
      <div class="acts">
        <button class="btn btn-glass">${ic('phone', 18)}Позвонить</button>
        <button class="btn btn-brass">${ic('ruble', 18, 1.9)}Принять ${num(g.amt)}</button>
      </div>
    </article>`;
};
const peekToday = (g) => {
  const p = P_[g.pk];
  const c = g.cs[0];
  return `<article class="wcard peek m-appl"><a class="band" href="4-person.html"><div class="l"><div class="n">${p.n}</div><div class="p">${c.item}</div></div><div class="r"><div class="a num">${rub(g.amt)}</div><div class="d">${c.todayInst.k}-й из ${c.n}</div></div></a></article>`;
};

const hava = waitGroups.find((g) => g.cs.length > 1);
const otherWait = waitGroups.filter((g) => g !== hava);

const today = page('Сегодня', peopleCSS + todayCSS, `
<main class="page">
  <header class="top">
    <div><h1>Сегодня</h1><div class="sub">суббота, 15 ноября</div></div>
    <a class="monogram" href="6-more.html" aria-label="Магазин">ЭН</a>
  </header>

  <section class="day" aria-label="Деньги за день">
    <div class="rw"><span>Пришло сегодня</span><span>${paidGroups.length} из ${todayGroups.length} человек</span></div>
    <div class="big num">${num(receivedToday)}<span class="cur">₽</span></div>
    <div class="track"><i style="width:${Math.round((receivedToday / planToday) * 100)}%"></i></div>
    <div class="rw"><span>по графику <span class="num">${rub(planToday)}</span></span><span>ждём ещё <b class="num">${rub(waitToday)}</b></span></div>
  </section>

  <div class="sh"><h2>Ждём сегодня</h2><span class="meta">${waitGroups.length} человека · <b class="num">${rub(waitToday)}</b></span></div>
  <p class="sub2">${ic('bell', 13, 2)} Напоминание в WhatsApp ушло всем в 9:00 — второй раз не пишите.</p>
  <div class="stack">
    ${otherWait.map(peekToday).join('')}
    ${front(hava)}
  </div>

  <div class="sh"><h2>Уже заплатили</h2><span class="meta">${paidGroups.length} человека · <b class="num">${rub(receivedToday)}</b></span></div>
  <section class="list">
    ${paidGroups.map((g) => { const p = P_[g.pk]; const c = g.cs[0]; return `<a class="row" href="4-person.html"><span class="ok-dot">${ic('check', 15, 2.2)}</span><span class="l"><div class="n">${p.n}</div><div class="p">${c.item}</div></span><span class="r"><div class="a num">${rub(g.paid)}</div><div class="st sage">в ${g.t}</div></span></a>`; }).join('')}
  </section>

  <div class="sh"><h2>Просрочки</h2><span class="meta">${latePeople.length} человек · <b class="num coral">${rub(totalOverdue)}</b></span></div>
  <section class="list lt" aria-label="Просрочки">
    ${latePeople.map((p) => `<a class="row" href="4-person.html"><span class="av coral">${ini(p.pk)}</span><span class="l"><div class="n">${p.n}</div><div class="p">${p.cs.length > 1 ? `${p.cs.length} договора · ` : ''}${rel(p.last[0], p.last[1])}: ${p.last[2]}</div></span><span class="r"><div class="a num">${rub(p.overdue)}</div>${stHTML({ ...p.st, word: `${p.days} дн.` }, 12)}</span></a>`).join('')}
  </section>

  <div class="sh"><h2>Ближайшие 7 дней</h2><span class="meta">${weekPeople} человек · <b class="num">${rub(weekSum)}</b></span></div>
  <section class="list week">
    ${week.map((w) => w.rows.length
      ? w.rows.map(([pk, a]) => `<a class="row" href="4-person.html"><span class="dd">${wd(w.d)}, <b>${dt(w.d).getUTCDate()}</b></span><span class="l"><div class="n">${PEOPLE[pk].n}</div></span><span class="r"><div class="a num">${rub(a)}</div></span></a>`).join('')
      : `<div class="row empty"><span class="dd">${wd(w.d)}, <b>${dt(w.d).getUTCDate()}</b></span><span class="l">—</span></div>`).join('')}
  </section>
</main>
${dock('today')}
`);

// =====================================================================
// 2. ЗАЯВКИ — сразу с человеком и его долгом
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
.app .hd .t{font-size:12.5px;color:var(--tx3);align-self:flex-start;white-space:nowrap}
.ctx{margin-top:14px;border-radius:12px;padding:11px 13px;font-size:13.5px;line-height:1.4}
.ctx .k{display:flex;align-items:center;gap:7px;font-weight:500;font-size:14.5px}
.ctx .k .num{margin-left:auto}
.ctx .v{margin-top:4px;color:var(--tx2)}
.ctx.coral{background:rgba(242,145,127,.10);box-shadow:inset 0 0 0 1px rgba(242,145,127,.22)} .ctx.coral .k{color:#f6a798}
.ctx.sage{background:rgba(147,201,165,.08);box-shadow:inset 0 0 0 1px rgba(147,201,165,.14)} .ctx.sage .k{color:#a6d6b6}
.ctx.amber{background:rgba(232,185,100,.08);box-shadow:inset 0 0 0 1px rgba(232,185,100,.16)} .ctx.amber .k{color:#efc57a}
.ctx.mute{background:rgba(255,255,255,.04)} .ctx.mute .k{color:var(--tx)}
.app h3{font-size:17px;font-weight:500;letter-spacing:-.01em;margin-top:16px;line-height:1.25}
.app .how{font-size:13px;color:var(--tx2);margin-top:3px}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.terms>div{border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.04)}
.terms .k{font-size:12px;color:var(--tx2)}
.terms .v{font-size:17px;font-weight:500;margin-top:3px}
.terms .v.br{color:var(--brass)}
.terms .s{font-size:12px;color:var(--tx3);margin-top:2px}
.acts3{display:grid;grid-template-columns:48px 1fr 1.3fr;gap:8px;margin-top:14px}
.acts3 .btn{padding:0}
.confirm{margin-top:14px;border-radius:14px;padding:14px;background:#211415;box-shadow:inset 0 0 0 1px rgba(242,145,127,.30)}
.confirm .q{font-size:15px;font-weight:500;display:flex;gap:8px;align-items:center}
.confirm .q svg{color:var(--coral)}
.confirm .e{font-size:13.5px;color:#d6bcb6;margin-top:6px;line-height:1.45}
.confirm .e b{color:var(--tx);font-weight:500}
.confirm .bb{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.btn-warn{background:transparent;color:#f6a798;box-shadow:inset 0 0 0 1px rgba(242,145,127,.45)}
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

const appCard = (a) => {
  const p = PEOPLE[a.pk];
  const now = a.now;
  const closedN = p.closed.length;
  const closedPays = p.closed.reduce((s, x) => s + x.n, 0);
  const closedLates = p.closed.flatMap((x) => x.lates);
  const he = p.g === 'f' ? 'а' : '';
  let ctx;
  if (now && now.overdue) {
    ctx = `<div class="ctx coral"><div class="k">${ic('alert', 16, 2)}Сейчас долж${p.g === 'f' ? 'на' : 'ен'}<span class="num">${rub(now.total)}</span></div>
      <div class="v">просрочено <b class="coral num">${rub(now.overdue)}</b> · ${now.days} дн. · ${now.cs[0].item}</div>
      <div class="v">${rel(p.last[0])} звонили — не ответила</div>
      ${closedN ? `<div class="v">Прошлый договор закрыл${he}, но опаздывал${he} до ${Math.max(...closedLates)} дн.</div>` : ''}</div>`;
  } else if (now) {
    const lt = now.lates;
    ctx = `<div class="ctx amber"><div class="k">${ic('clock', 16, 2)}Сейчас долж${p.g === 'f' ? 'на' : 'ен'}<span class="num">${rub(now.total)}</span></div>
      <div class="v">${now.cs[0].item}, просрочки нет. Опоздал${he} ${lt.length} раз на ${Math.max(...lt)} дн.</div></div>`;
  } else if (closedN) {
    ctx = `<div class="ctx sage"><div class="k">${ic('check', 16, 2)}Долгов нет</div>
      <div class="v">Закрыл${he} ${closedN} договора, ${closedPays} платежей — ${closedLates.length ? `опозданий ${closedLates.length}` : 'все вовремя'}</div></div>`;
  } else {
    ctx = `<div class="ctx mute"><div class="k">${ic('userPlus', 16, 2)}Новый покупатель</div></div>`;
  }
  const afterTotal = (now ? now.total : 0) + a.fin;
  const afterMonthly = (now ? now.monthly : 0) + a.m;
  const terms = `<div class="terms">
      <div><div class="k">Отдаёте в рассрочку</div><div class="v num">${rub(a.fin)}</div><div class="s">цена − взнос</div></div>
      <div><div class="k">В месяц</div><div class="v br num">${rub(a.m)}</div><div class="s">${a.last !== a.m ? `последний — <span class="num">${rub(a.last)}</span>` : `${a.n} одинаковых`}</div></div>
    </div>`;
  const acts = a.confirm
    ? `<div class="confirm" role="alertdialog" aria-label="Подтверждение">
        <div class="q">${ic('lock', 17, 2)}Одобрить при просрочке ${now.days} дн.?</div>
        <div class="e">${first(a.pk)} уже долж${p.g === 'f' ? 'на' : 'ен'} <b class="num">${rub(now.total)}</b>, из них не заплачено в срок <b class="num">${rub(now.overdue)}</b>. После одобрения будет долж${p.g === 'f' ? 'на' : 'ен'} <b class="num">${rub(afterTotal)}</b> и платить <b class="num">${rub(afterMonthly)}</b> в месяц.</div>
        <div class="bb"><button class="btn btn-glass">Сначала долг</button><button class="btn btn-warn">Да, одобрить</button></div>
      </div>`
    : `<div class="acts3">
        <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
        <button class="btn btn-line">Отклонить</button>
        <button class="btn btn-brass">${ic('check', 18, 2)}Одобрить</button>
      </div>`;
  return `<article class="app${now && now.overdue ? ' risk' : ''}">
    <div class="hd"><span class="av ${now && now.overdue ? 'coral' : now ? 'amber' : 'sage'}">${ini(a.pk)}</span><div class="l"><div class="n">${p.n}</div><div class="p">${closedN + (now ? now.cs.length : 0) + 1}-й договор · с ${p.since} г.</div></div><span class="t">${a.t}</span></div>
    ${ctx}
    <h3>${a.item}</h3>
    <div class="how">цена <span class="num">${rub(a.price)}</span> · взнос <span class="num">${rub(a.down)}</span> · ${a.n} мес.</div>
    ${terms}
    ${acts}
  </article>`;
};

const DECIDED = [
  ['ok', 'maryam', 'Холодильник · ждёт подписи', '14 нояб.'],
  ['ok', 'adam', 'Galaxy S24 · нет взноса', '13 нояб.'],
  ['no', null, 'Телевизор LG 55″ · отказ', '12 нояб.', 'Ахмед Дзейтов'],
  ['ok', 'ruslan', 'Микроволновка Bosch', '11 нояб.'],
];

const applications = page('Заявки', peopleCSS + appsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Заявки</h1><div class="sub">каждая — сразу с историей человека</div></div>
  </header>
  <nav class="seg"><a class="on" href="#">Новые <span class="c">${APPS.length}</span></a><a href="#">Решённые</a></nav>
  ${APPS.map(appCard).join('')}

  <div class="sh"><h2>Решены на неделе</h2><span class="meta">${DECIDED.length}</span></div>
  <section class="done">
    ${DECIDED.map(([s, pk, p, d, nm]) => `<div class="drow"><span class="sd ${s}">${ic(s === 'ok' ? 'check' : 'x', 16, 2)}</span><div class="l"><div class="n">${pk ? PEOPLE[pk].n : nm}</div><div class="p">${p}</div></div><div class="r">${d}</div></div>`).join('')}
  </section>
</main>
${dock('inbox')}
`);

// =====================================================================
// 3. ПОКУПАТЕЛИ — одна строка = человек
// =====================================================================
const listCSS = `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2)}
.sum b{color:var(--tx);font-weight:500}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.filters{display:flex;gap:6px;margin-top:12px;overflow:hidden}
.filters a{height:34px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:500;color:var(--tx2);background:var(--s1);white-space:nowrap}
.filters a.on{background:var(--tx);color:#141414}
.filters a .c{color:var(--tx3)}
.filters a.on .c{color:#6c665c}
.filters a .c.cr{color:var(--coral)}
.act .row .p{white-space:normal}
.mini{height:34px;padding:0 12px;border-radius:10px;font-size:13px;font-weight:500;flex:none}
.more{display:flex;align-items:center;justify-content:center;gap:6px;height:46px;margin-top:12px;border-radius:14px;color:var(--tx2);font-size:14px;font-weight:500;background:rgba(255,255,255,.04)}
`;
const personRow = (p, late) => {
  const what = `${p.cs.length} ${plural(p.cs.length, 'договор', 'договора', 'договоров')}`;
  const extra = late ? ` · просрочено ${rub(p.overdue)}` : p.next ? ` · след. ${dShort(p.next.due)}` : '';
  return `<a class="row" href="4-person.html"><span class="av ${p.st.cls === 'mute' ? '' : p.st.cls}">${ini(p.pk)}</span><span class="l"><div class="n">${p.n}</div><div class="p">${what}${extra}</div></span><span class="r"><div class="a num">${rub(p.total)}</div>${stHTML(late ? { ...p.st, word: `${p.days} дн.` } : p.st, 12)}</span></a>`;
};
const cnt = (k) => peopleAll.filter((p) => p.st.key === k).length;
const calmSum = sum(calmPeople, (p) => p.total);
const neverLate = calmPeople.filter((p) => p.st.key === 'ok').length;

const people = page('Покупатели', peopleCSS + listCSS, `
<main class="page">
  <header class="top">
    <div><h1>Покупатели</h1></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">${peopleAll.length} человек · ${C.length} договоров · у них <b class="num">${rub(totalOut)}</b></p>
  <label class="search">${ic('search', 19)}<span>Имя или телефон</span></label>
  <nav class="filters"><a class="on" href="#">Все</a><a href="#">Просрочка <span class="c cr">${latePeople.length}</span></a><a href="#">Опаздывают <span class="c">${cnt('slow')}</span></a><a href="#">Вовремя <span class="c">${cnt('ok')}</span></a></nav>

  <div class="sh"><h2>Нужно ваше действие</h2><span class="meta">2</span></div>
  <section class="list act">
    <div class="row"><span class="av brass">${ini('adam')}</span><span class="l"><div class="n">${PEOPLE.adam.n}</div><div class="p">Samsung Galaxy S24 · подписал 13 нояб., взнос <span class="num">${rub(8000)}</span> не внесён — товар не выдавать</div></span><button class="btn btn-brass mini">Взнос</button></div>
    <div class="row"><span class="av brass">${ini('maryam')}</span><span class="l"><div class="n">${PEOPLE.maryam.n}</div><div class="p">Холодильник Bosch · не подписала с 14 нояб.</div></span><button class="btn btn-glass mini">Напомнить</button></div>
  </section>

  <div class="sh"><h2>С просрочкой</h2><span class="meta">просрочено <b class="num coral">${rub(totalOverdue)}</b></span></div>
  <p class="sub2">Всего эти ${latePeople.length} человек должны <b class="num">${rub(atRisk)}</b> — эти деньги под риском.</p>
  <section class="list lt">
    ${latePeople.map((p) => personRow(p, true)).join('')}
  </section>

  <div class="sh"><h2>Без просрочки</h2><span class="meta">${calmPeople.length} · должны <b class="num">${rub(calmSum)}</b></span></div>
  <div class="calm">${ic('check', 18, 2.2)}<span>${neverLate} из ${calmPeople.length} ни разу не опоздали</span></div>
  <section class="list" style="margin-top:10px">
    ${calmPeople.map((p) => personRow(p, false)).join('')}
  </section>
  <a class="more" href="#">Закрыли все договоры — 7 человек ${ic('chevR', 16, 1.8)}</a>
</main>
${dock('users')}
`);

// =====================================================================
// 4. КАРТОЧКА ПОКУПАТЕЛЯ — Беслан
// =====================================================================
const B = P_.beslan;
const BV = B.cs[0];
const bClosedPays = B.closed.reduce((s, x) => s + x.n, 0);
const bAllPays = bClosedPays + B.cs.reduce((s, c) => s + c.paidCount, 0);
const bLates = B.closed.flatMap((x) => x.lates).concat(B.lates);
const CONTACTS = [
  ['2026-11-15', '11:20', 'phone', who('ibr'), 'Звонок: «Задержали зарплату, принесу до 20-го»'],
  ['2026-11-12', '9:00', 'chat', 'WhatsApp, само', `Напоминание: ${rub(BV.overdue)} за 5 ноября не пришли · прочитал`],
  ['2026-11-05', '9:00', 'chat', 'WhatsApp, само', `«Сегодня платёж ${rub(BV.m)}» · прочитал`],
  ['2026-10-09', '16:40', 'ruble', who('ibr'), `Принял ${rub(6000)} переводом`],
];
const personCSS = `
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px;gap:10px}
.crumb{flex:1;font-size:14px;color:var(--tx2)}
.pc{padding:18px;border-radius:18px}
.pc .hd{display:flex;gap:12px;align-items:center}
.pc .hd .av{width:48px;height:48px;font-size:15px}
.pc .n{font-size:21px;font-weight:500;letter-spacing:-.02em}
.pc .p{font-size:13.5px;color:#cfb2ad;margin-top:3px}
.pc .lbl{font-size:12.5px;color:#cfb2ad;margin-top:22px}
.pc .big{font-size:46px;font-weight:250;letter-spacing:-.03em;line-height:1;margin-top:6px}
.pc .big .cur{font-size:26px;margin-left:4px;color:#cfb2ad}
.pc .of{font-size:14px;margin-top:10px;display:flex;align-items:center;gap:6px;color:#f6a798}
.pc .acts{display:grid;grid-template-columns:1.1fr 1.05fr 1fr;gap:8px;margin-top:18px}
.pc .acts .btn{padding:0 6px;font-size:14px;gap:6px}
.rel{border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.rel .say{font-size:15px;line-height:1.45}
.rel .say b{font-weight:500}
.rel .say .cr{color:var(--coral)}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}
.stats>div{border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.04)}
.stats .v{font-size:18px;font-weight:500}
.stats .k{font-size:12px;color:var(--tx2);margin-top:2px}
.oc{display:block}
.oc .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.oc .n{font-size:16px;font-weight:500}
.oc .p{font-size:13px;color:#cfb2ad;margin-top:3px}
.oc .mid{display:flex;justify-content:space-between;align-items:flex-end;margin:18px 0 12px}
.oc .lbl{font-size:12.5px;color:#cfb2ad;margin-bottom:4px}
.oc .v1{font-size:26px;font-weight:300;letter-spacing:-.02em}
.oc .v2{font-size:16px;font-weight:500;text-align:right}
.feed .row{align-items:flex-start}
.feed .fi{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(255,255,255,.07);color:var(--tx2);margin-top:1px}
.feed .row .p{white-space:normal;color:var(--tx);font-size:14px;margin-top:3px;line-height:1.4}
.feed .row .n{font-size:12.5px;color:var(--tx2);font-weight:400}
.addc{display:flex;align-items:center;justify-content:center;gap:8px;height:46px;border-radius:14px;margin-top:10px;color:var(--tx2);font-size:14px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
`;
const personScreen = page(B.n, peopleCSS + personCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-people.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="crumb">Покупатели</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="wcard m-late pc">
    <div class="hd"><span class="av coral">${ini('beslan')}</span><div><div class="n">${B.n}</div><div class="p num">${B.ph} · с ${B.since} года</div></div></div>
    <div class="lbl">Всего должен</div>
    <div class="big num">${num(B.total)}<span class="cur">₽</span></div>
    <div class="of">${ic('alert', 15, 2)}<span>просрочено <b class="num">${rub(B.overdue)}</b> · ${B.days} дн.</span></div>
    <div class="acts">
      <button class="btn btn-glass">${ic('phone', 16)}Позвонить</button>
      <button class="btn btn-glass">${ic('chat', 16)}WhatsApp</button>
      <button class="btn btn-brass">${ic('ruble', 16, 1.9)}Принять</button>
    </div>
  </article>

  <div class="sh"><h2>Как платит</h2></div>
  <section class="rel">
    <p class="say">Закрыл <b>${B.closed.length} договора</b> — все ${bClosedPays} платежей вовремя. По дивану один раз опоздал на <b>${Math.max(...B.lates)} дня</b>, сейчас <b class="cr">просрочка ${B.days} дней</b>.</p>
    <div class="stats">
      <div><div class="v num">${B.closed.length + B.cs.length}</div><div class="k">договора всего</div></div>
      <div><div class="v num">${bAllPays - bLates.length} из ${bAllPays}</div><div class="k">платежей вовремя</div></div>
      <div><div class="v num">${B.next ? dShort(B.next.due) : '—'}</div><div class="k">следующий</div></div>
    </div>
  </section>

  <div class="sh"><h2>Договоры</h2><span class="meta">1 открыт · ${B.closed.length} закрыто</span></div>
  <article class="wcard m-late oc"><a href="5-contract.html">
    <div class="head"><div><div class="n">${BV.item}</div><div class="p">${BV.id} · с ${dLong(BV.start)}</div></div><span class="chip coral">${ic('alert', 13, 2)}${BV.overdueDays} дн.</span></div>
    <div class="mid">
      <div><div class="lbl">Осталось</div><div class="v1 num">${rub(BV.remaining)}</div></div>
      <div><div class="lbl" style="text-align:right">Просрочено</div><div class="v2 num coral">${rub(BV.overdue)}</div></div>
    </div>
    <div class="ticks">${BV.inst.map((i) => `<i class="${i.paid === i.amt ? 'paid' : i.due < TODAY ? 'late' : ''}"></i>`).join('')}</div>
  </a></article>
  <section class="list" style="margin-top:10px">
    ${B.closed.map((x) => `<div class="row"><span class="ok-dot">${ic('check', 15, 2.2)}</span><span class="l"><div class="n">${x.item}</div><div class="p">${x.span} · ${x.n} из ${x.n} вовремя</div></span><span class="r"><span class="st sage">закрыт</span></span></div>`).join('')}
  </section>

  <div class="sh"><h2>Контакты</h2><span class="meta">кто и когда писал</span></div>
  <section class="list feed">
    ${CONTACTS.map(([d, t, icon, by, text]) => `<div class="row"><span class="fi">${ic(icon, 15, 1.9)}</span><span class="l"><div class="n">${rel(d, t)} · ${by}</div><div class="p">${text}</div></span></div>`).join('')}
  </section>
  <button class="addc" style="width:100%">${ic('pen', 17)}Записать разговор</button>
</main>
${dock('users')}
`);

// =====================================================================
// 5. ДОГОВОР — часть человека
// =====================================================================
const PART = 3000; // Беслан принёс часть
const lateI = BV.inst.find((i) => i.due < TODAY && i.paid < i.amt);
const contractCSS = `
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px;gap:10px}
.crumb{flex:1;font-size:14px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crumb b{color:var(--tx);font-weight:500}
.crumb i{font-style:normal;color:var(--tx3);margin:0 5px}
.pulled{padding:18px;border-radius:18px}
.pulled .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.pulled .n{font-size:18px;font-weight:500;letter-spacing:-.015em}
.pulled .p{font-size:13px;color:#cfb2ad;margin-top:3px}
.pulled .lbl{font-size:12.5px;color:#cfb2ad;margin-top:22px;margin-bottom:6px}
.pulled .big{font-size:46px;font-weight:250;letter-spacing:-.03em;line-height:1;color:#f9b3a5}
.pulled .big .cur{font-size:26px;margin-left:4px;color:#cfb2ad}
.pulled .of{font-size:13px;color:#cfb2ad;margin-top:6px}
.pulled .two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0 14px;padding-top:14px;border-top:1px solid rgba(242,145,127,.16)}
.pulled .two .k{font-size:12.5px;color:#cfb2ad}
.pulled .two .v{font-size:17px;font-weight:500;margin-top:3px}
.pulled .two .s{font-size:12.5px;color:#cfb2ad;margin-top:2px}
.pay{margin-top:16px;border-radius:var(--r);padding:16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.pay .k{font-size:13px;color:var(--tx2)}
.field{display:flex;align-items:baseline;gap:6px;margin-top:8px;padding:10px 14px;border-radius:14px;background:#0f1012;box-shadow:inset 0 0 0 1.5px var(--brass)}
.field .v{font-size:32px;font-weight:300;letter-spacing:-.02em}
.field .caret{width:2px;height:28px;background:var(--brass);align-self:center;margin-left:-2px}
.field .cur{font-size:20px}
.pick{display:flex;gap:6px;margin-top:10px}
.pick a{flex:1;height:44px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:13.5px;font-weight:500;background:rgba(255,255,255,.06);line-height:1.15}
.pick a small{font-size:11px;color:var(--tx2);font-weight:400}
.pick a.on{background:rgba(220,187,130,.14);color:var(--brass);box-shadow:inset 0 0 0 1px rgba(220,187,130,.4)}
.hint{display:flex;gap:8px;margin-top:12px;font-size:13.5px;color:#efc57a;line-height:1.4}
.hint svg{flex:none;margin-top:1px}
.pay .btn{width:100%;height:52px;margin-top:14px;font-size:16px}
.pay .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.pay .row2 .btn{height:46px;margin-top:0;font-size:14.5px}
.tl{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:4px 0}
.srow{display:grid;grid-template-columns:28px 1fr auto;gap:12px;align-items:center;padding:11px 16px}
.srow+.srow{border-top:1px solid var(--line)}
.dot{width:26px;height:26px;border-radius:50%;display:grid;place-items:center}
.dot.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.dot.slow{background:rgba(232,185,100,.14);color:var(--amber)}
.dot.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.dot.next{box-shadow:inset 0 0 0 1.5px var(--brass)}
.dot.wait{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.18)}
.srow .d{font-size:15px;font-weight:500}
.srow .s{font-size:12.5px;color:var(--tx2);margin-top:2px}
.srow .s.cr{color:var(--coral)} .srow .s.am{color:var(--amber)}
.srow .a{font-size:15px;font-weight:500;text-align:right}
.srow.mut .d,.srow.mut .a{color:var(--tx2);font-weight:400}
.tot{display:flex;justify-content:space-between;padding:12px 16px 10px;border-top:1px solid rgba(255,255,255,.12);font-size:13.5px;color:var(--tx2)}
.tot b{color:var(--tx);font-weight:500}
.last{display:flex;gap:12px;align-items:flex-start;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.last .l{flex:1}
.last .n{font-size:12.5px;color:var(--tx2)}
.last .p{font-size:14.5px;margin-top:3px;line-height:1.4}
.last .go{font-size:13px;color:var(--brass);margin-top:8px;display:flex;align-items:center;gap:4px}
.fi{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(255,255,255,.07);color:var(--tx2)}
`;
const tlRows = [];
const dp = BV.pays.find((x) => x.down);
tlRows.push(`<div class="srow"><span class="dot ok">${ic('check', 14, 2.2)}</span><div><div class="d">${dLong(dp.d)}</div><div class="s">взнос · ${dp.how}, ${who(dp.by)}</div></div><div class="a num">${rub(dp.amt)}</div></div>`);
for (const i of BV.inst) {
  if (i.paid === i.amt) {
    const pt = i.parts[i.parts.length - 1];
    const late = daysBetween(i.due, i.paidOn);
    tlRows.push(`<div class="srow"><span class="dot ${late > 0 ? 'slow' : 'ok'}">${ic(late > 0 ? 'clock' : 'check', 14, 2.2)}</span><div><div class="d">${dLong(i.due)}</div><div class="s ${late > 0 ? 'am' : ''}">${late > 0 ? `оплачен ${dShort(i.paidOn)}, на ${late} дня позже` : 'оплачен в срок'} · ${pt.how}, ${who(pt.by)}</div></div><div class="a num">${rub(i.amt)}</div></div>`);
  } else if (i.due < TODAY) {
    tlRows.push(`<div class="srow"><span class="dot bad">${ic('alert', 13, 2)}</span><div><div class="d">${dLong(i.due)}</div><div class="s cr">не оплачен · ${daysBetween(i.due, TODAY)} дней</div></div><div class="a num coral">${rub(i.amt - i.paid)}</div></div>`);
  } else {
    const isNext = i === BV.next;
    tlRows.push(`<div class="srow ${isNext ? '' : 'mut'}"><span class="dot ${isNext ? 'next' : 'wait'}"></span><div><div class="d">${dLong(i.due)}</div>${isNext ? '<div class="s">следующий</div>' : i.k === BV.n ? '<div class="s">последний</div>' : ''}</div><div class="a num">${rub(i.amt)}</div></div>`);
  }
}
const contract = page(`Договор ${BV.id}`, peopleCSS + contractCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="4-person.html" aria-label="Назад к покупателю">${ic('back', 20, 1.8)}</a>
    <span class="crumb"><b>${first('beslan')}</b><i>›</i>Диван «Верона»</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="wcard m-late pulled">
    <div class="head"><div><div class="n">${BV.item}</div><div class="p">${BV.id} · взял ${dLong(BV.start)}</div></div><span class="chip coral">${ic('alert', 13, 2)}${BV.overdueDays} дн.</span></div>
    <div class="lbl">Просрочено</div>
    <div class="big num">${num(BV.overdue)}<span class="cur">₽</span></div>
    <div class="of">платёж ${dLong(lateI.due)} не пришёл</div>
    <div class="two">
      <div><div class="k">Осталось</div><div class="v num">${rub(BV.remaining)}</div><div class="s num">из ${rub(BV.price)}</div></div>
      <div><div class="k">Следующий</div><div class="v num">${rub(BV.next.amt)}</div><div class="s">${dLong(BV.next.due)}</div></div>
    </div>
    <div class="ticks">${BV.inst.map((i) => `<i class="${i.paid === i.amt ? 'paid' : i.due < TODAY ? 'late' : ''}"></i>`).join('')}</div>
  </article>

  <section class="pay" aria-label="Принять оплату">
    <div class="k">Сколько принёс ${first('beslan')}</div>
    <div class="field"><span class="v num">${num(PART)}</span><span class="caret"></span><span class="cur">₽</span></div>
    <div class="pick">
      <a href="#" class="on">${num(PART)}<small>часть</small></a>
      <a href="#">${num(BV.overdue)}<small>весь долг</small></a>
      <a href="#">${num(BV.overdue + BV.next.amt)}<small>и декабрь</small></a>
    </div>
    <div class="hint">${ic('clock', 16, 2)}<span>Часть: за ${dLong(lateI.due)} останется <span class="num">${rub(BV.overdue - PART)}</span>, просрочка не закроется. Всего будет должен <span class="num">${rub(BV.remaining - PART)}</span>.</span></div>
    <button class="btn btn-brass">${ic('ruble', 19, 1.9)}Принять ${rub(PART)}</button>
    <div class="row2">
      <button class="btn btn-glass">${ic('chat', 17)}WhatsApp</button>
      <button class="btn btn-glass">${ic('phone', 17)}Позвонить</button>
    </div>
  </section>

  <div class="sh"><h2>Платежи и график</h2><span class="meta">оплачено <b class="num">${rub(BV.paidTotal)}</b></span></div>
  <section class="tl">
    ${tlRows.join('')}
    <div class="tot"><span>взнос ${num(BV.down)} + ${BV.n} × ${num(BV.m)}</span><b class="num">${rub(BV.price)}</b></div>
  </section>

  <div class="sh"><h2>Последний разговор</h2></div>
  <a class="last" href="4-person.html"><span class="fi">${ic('phone', 15, 1.9)}</span><span class="l"><div class="n">${rel(CONTACTS[0][0], CONTACTS[0][1])} · ${CONTACTS[0][3]}</div><div class="p">${CONTACTS[0][4]}</div><div class="go">Все контакты ${first('beslan')}а ${ic('chevR', 14, 1.8)}</div></span></a>
</main>
${dock('users')}
`);

// =====================================================================
// 6. ЕЩЁ — без дублей, сотрудники с ролями
// =====================================================================
const moreCSS = `
.member{position:relative;border-radius:18px;padding:20px;display:flex;flex-direction:column;overflow:hidden;color:#20180c;min-height:150px;
  background:radial-gradient(120% 90% at 100% 0%,rgba(255,250,235,.55),transparent 50%),linear-gradient(150deg,#ecd3a4 0%,#cfae74 45%,#a98552 100%);
  box-shadow:0 30px 50px -24px rgba(0,0,0,.95),0 10px 30px -18px rgba(220,187,130,.35),inset 0 1px 0 rgba(255,255,255,.6)}
.member .shop{font-size:22px;font-weight:500;letter-spacing:-.02em}
.member .role{font-size:14px;color:#4a3a20;margin-top:4px}
.member .bot{margin-top:auto;padding-top:24px;display:flex;justify-content:space-between;align-items:flex-end;font-size:13px;color:#5a4626}
.member .chipm{width:40px;height:30px;border-radius:7px;background:linear-gradient(135deg,#f3e2bf,#bf9c62);box-shadow:inset 0 0 0 1px rgba(70,50,20,.25)}
.month{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.month>div{border-radius:14px;padding:12px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.month .k{font-size:12.5px;color:var(--tx2)}
.month .v{font-size:16px;font-weight:500;margin-top:6px}
.month .v.sg{color:var(--sage)} .month .v.br{color:var(--brass)} .month .v.cr{color:var(--coral)}
.month .s{font-size:11.5px;color:var(--tx3);margin-top:3px;line-height:1.3}
.quick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:20px}
.q{display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--r);background:var(--s1);font-size:14px;font-weight:500;line-height:1.25;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.q .ib{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);color:var(--tx);flex:none}
.q.main .ib{background:linear-gradient(170deg,#e9cc95,#c39f63);color:#1b140a;box-shadow:0 8px 16px -8px rgba(220,187,130,.6),inset 0 1px 0 rgba(255,255,255,.5)}
.group{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.grow{display:flex;align-items:center;gap:14px;padding:13px 14px 13px 16px}
.grow+.grow{border-top:1px solid var(--line)}
.grow .gi{color:var(--brass);flex:none;display:grid}
.grow .l{flex:1;min-width:0}
.grow .n{font-size:15px;font-weight:500}
.grow .p{font-size:13px;color:var(--tx2);margin-top:2px}
.grow .ch{color:var(--tx3);display:grid}
.grow .av{width:36px;height:36px;font-size:12.5px}
.ver{text-align:center;color:var(--tx3);font-size:12.5px;margin-top:22px}
`;
const grow = (icon, n, p, extra = '') => `<a class="grow" href="#"><span class="gi">${ic(icon, 21)}</span><span class="l"><div class="n">${n}</div>${p ? `<div class="p">${p}</div>` : ''}</span>${extra}<span class="ch">${ic('chevR', 17, 1.8)}</span></a>`;
const staffRow = (k) => {
  const [n, role, can] = STAFF[k];
  return `<a class="grow" href="#"><span class="av ${k === 'tim' ? 'brass' : ''}">${n.split(' ').map((w) => w[0]).join('')}</span><span class="l"><div class="n">${n}${k === 'tim' ? ' <span class="t2" style="font-weight:400">· вы</span>' : ''}</div><div class="p">${role} · ${can}</div></span><span class="ch">${ic('chevR', 17, 1.8)}</span></a>`;
};

const more = page('Ещё', peopleCSS + moreCSS, `
<main class="page">
  <header class="top"><div><h1>Ещё</h1></div></header>
  <section class="member" aria-label="Магазин">
    <div class="shop">Электроника Назрань</div>
    <div class="role">Тимур Евлоев · владелец</div>
    <div class="bot"><span>Назрань, пр. Базоркина</span><span class="chipm" aria-hidden="true"></span></div>
  </section>

  <div class="sh"><h2>Ноябрь</h2><span class="meta">с 1 по 30 ноября</span></div>
  <section class="month">
    <div><div class="k">Пришло</div><div class="v sg num">${rub(novIn)}</div><div class="s">1–15 ноября, со взносами</div></div>
    <div><div class="k">Ждём ещё</div><div class="v br num">${rub(novWait)}</div><div class="s">по графику 15–30 ноября</div></div>
    <div><div class="k">Просрочено</div><div class="v cr num">${rub(totalOverdue)}</div><div class="s">${latePeople.length} человек, за все месяцы</div></div>
  </section>

  <nav class="quick">
    <a class="q main" href="#"><span class="ib">${ic('filePlus', 20)}</span>Новая рассрочка</a>
    <a class="q" href="#"><span class="ib">${ic('calc', 20)}</span>Посчитать платёж</a>
  </nav>

  <div class="sh"><h2>Сотрудники</h2><span class="meta">${Object.keys(STAFF).length} человека</span></div>
  <section class="group">
    ${Object.keys(STAFF).map(staffRow).join('')}
  </section>

  <div class="sh"><h2>Магазин</h2></div>
  <section class="group">
    ${grow('chart', 'Отчёты', 'деньги по месяцам, выгрузка в Excel')}
    ${grow('box', 'Товары', '148 позиций в витрине')}
    ${grow('sliders', 'Варианты рассрочки', 'от 4 до 12 месяцев, взнос от 0')}
    ${grow('chat', 'WhatsApp и витрина', 'напоминания уходят в 9:00')}
  </section>

  <div class="sh"><h2>Настройки</h2></div>
  <section class="group">
    ${grow('pen', 'Магазин и реквизиты', '')}
    ${grow('shield', 'Вход и безопасность', '')}
  </section>
  <p class="ver">Рассрочка · Назрань</p>
</main>
${dock('grid')}
`);

const files = { '1-today': today, '2-applications': applications, '3-people': people, '4-person': personScreen, '5-contract': contract, '6-more': more };
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);

// =====================================================================
// СВЕРКА ЧИСЕЛ → CHECK.md (пишется тем же скриптом, что и экраны)
// =====================================================================
{
  const L = [];
  const r = (n) => num(n);
  L.push('# Сверка чисел — вариант «В · Люди» (lyudi)', '', 'Файл пишет `ux/lyudi-src/build.mjs` из той же модели данных, что и экраны. Сборка падает (`assert`), если остаток договора ≠ сумме неоплаченного графика, если «пришло сегодня» ≠ оплаченным сегодняшним платежам или если график заявки ≠ сумме в рассрочку.', '');
  L.push('Дата: «суббота, 15 ноября 2026» по брифу. По настоящему календарю 15.11.2026 — воскресенье; дни недели на экранах сдвинуты под бриф (пн 17, ср 19 …), как в двух других вариантах.', '');
  L.push('Правила: «осталось» = цена − всё принятое (вместе со взносом) = сумма неоплаченных строк графика. Помесячно = (цена − взнос) / мес., вверх до 100 ₽; последний платёж добирает разницу. Цена не растёт.', '');
  L.push('## Договоры', '', '| № | Покупатель | Товар | Цена | Взнос | Мес. × платёж | Последний | Принято | Осталось | Просрочено | Дней |', '|---|---|---|---:|---:|---|---:|---:|---:|---:|---:|');
  for (const c of C) L.push(`| ${c.id} | ${PEOPLE[c.pk].n} | ${c.item} | ${r(c.price)} | ${r(c.down)} | ${c.n} × ${r(c.m)} | ${r(c.last)} | ${r(c.paidTotal)} | ${r(c.remaining)} | ${r(c.overdue)} | ${c.overdueDays || ''} |`);
  L.push(`| | **Итого** | ${C.length} договоров | | | | | | **${r(sum(C, (c) => c.remaining))}** | **${r(sum(C, (c) => c.overdue))}** | |`, '');
  L.push('## Люди (экран «Покупатели»)', '', '| Человек | Договоров | Всего должен | Просрочено | Как платит |', '|---|---:|---:|---:|---|');
  for (const p of [...latePeople, ...calmPeople]) L.push(`| ${p.n} | ${p.cs.length} | ${r(p.total)} | ${r(p.overdue)} | ${p.st.word} |`);
  L.push('', `- У покупателей: ${r(totalOut)} = сумма «Осталось» всех ${C.length} договоров (${r(sum(C, (c) => c.remaining))}) ✓`);
  L.push(`- С просрочкой: ${latePeople.length} человек, просрочено ${r(totalOverdue)}; весь их остаток (под риском) ${r(atRisk)}. Без просрочки: ${calmPeople.length} человек, должны ${r(sum(calmPeople, (p) => p.total))}. ${r(atRisk)} + ${r(sum(calmPeople, (p) => p.total))} = ${r(atRisk + sum(calmPeople, (p) => p.total))} ✓`);
  L.push(`- Фильтры: все ${peopleAll.length} = просрочка ${latePeople.length} + опаздывают ${peopleAll.filter((p) => p.st.key === 'slow').length} + вовремя ${peopleAll.filter((p) => p.st.key === 'ok').length} + новый ${peopleAll.filter((p) => p.st.key === 'new').length}.`);
  L.push('- Порядок просрочек одинаковый на «Сегодня» и «Покупатели»: по дням просрочки, от большей.', '');
  L.push('## Сегодня, 15 ноября', '', '| Человек | Платежи по графику | Сумма | Пришло |', '|---|---|---:|---:|');
  for (const g of todayGroups) L.push(`| ${PEOPLE[g.pk].n} | ${g.cs.map((c) => `${c.id} ${c.todayInst.k}-й из ${c.n}: ${r(c.todayInst.amt)}`).join('; ')} | ${r(g.amt)} | ${r(g.paid)} |`);
  L.push('', `- По графику ${r(planToday)} = пришло ${r(receivedToday)} + ждём ещё ${r(waitToday)} ✓`);
  L.push(`- Хава — одна строка на 2 договора: ${hava.cs.map((c) => r(c.todayInst.amt)).join(' + ')} = ${r(hava.amt)}; всего должна ${hava.cs.map((c) => r(c.remaining)).join(' + ')} = ${r(P_.hava.total)}.`);
  for (const g of todayGroups) for (const c of g.cs) {
    const after = c.inst.filter((i) => i.due > TODAY).length;
    L.push(`- ${PEOPLE[g.pk].n}, ${c.item}: ${c.todayInst.k}-й из ${c.n}; после сегодняшнего остаётся ${after} ${plural(after, 'платёж', 'платежа', 'платежей')}; «осталось» ${r(c.remaining)}${g.paid ? ' (сегодняшний уже принят)' : ` = ${r(c.todayInst.amt)} сегодня + ${r(c.remaining - c.todayInst.amt)} потом`} ✓`);
  }
  L.push(`- Просрочки: ${latePeople.map((p) => `${p.n.split(' ')[0]} ${r(p.overdue)}`).join(' + ')} = ${r(totalOverdue)} ✓`);
  L.push(`- Ближайшие 7 дней (16–22 ноября): ${week.map((w) => `${dt(w.d).getUTCDate()}: ${w.rows.length ? w.rows.map(([pk, a]) => `${PEOPLE[pk].n.split(' ')[0]} ${r(a)}`).join(', ') : '—'}`).join('; ')} → ${r(weekSum)}, ${weekPeople} человек ✓`, '');
  L.push('## Заявки', '', '| Человек | Товар | Цена | Взнос | В рассрочку | Мес. | Платёж | Последний | Проверка | Сейчас должен | Будет должен | В месяц всего |', '|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|');
  for (const a of APPS) {
    const nowT = a.now ? a.now.total : 0;
    L.push(`| ${PEOPLE[a.pk].n} | ${a.item} | ${r(a.price)} | ${r(a.down)} | ${r(a.fin)} | ${a.n} | ${r(a.m)} | ${r(a.last)} | ${a.n - 1}×${r(a.m)}+${r(a.last)}=${r(a.m * (a.n - 1) + a.last)} ✓ | ${r(nowT)} | ${r(nowT + a.fin)} | ${r((a.now ? a.now.monthly : 0) + a.m)} |`);
  }
  L.push('', '- Зарема: долг 60 000, просрочено 15 000 (платёж 6 октября: 9 000 − 3 000 частично = 6 000; 6 ноября: 9 000), 40 дней — с 6 октября. Одобрить можно только через окно подтверждения.', '- Решённые: Руслан — Микроволновка Bosch (договор Т-000021 от 11 нояб. есть в его карточке), Адам и Марьям — в «Нужно ваше действие» на экране «Покупатели».', '');
  L.push('## Беслан и его договор Т-000017', '');
  L.push(`- Цена ${r(BV.price)} = взнос ${r(BV.down)} + ${BV.n} × ${r(BV.m)} ✓`);
  L.push(`- Принято ${r(BV.paidTotal)} = ${BV.pays.map((x) => `${r(x.amt)} (${dShort(x.d)})`).join(' + ')} ✓; осталось ${r(BV.remaining)} = ${r(BV.price)} − ${r(BV.paidTotal)} ✓`);
  L.push(`- Просрочено ${r(BV.overdue)} — платёж 5 ноября, ${BV.overdueDays} дней ✓. Следующий ${dLong(BV.next.due)} — ${r(BV.next.amt)}.`);
  L.push(`- Опоздание: платёж 5 октября оплачен 9 октября — на 4 дня ✓.`);
  L.push(`- Частичная оплата ${r(PART)}: просрочка станет ${r(BV.overdue - PART)}, всего должен ${r(BV.remaining - PART)} ✓.`);
  L.push(`- Как платит: закрыто ${B.closed.length} договора (${B.closed.map((x) => `${x.item} — ${x.n}`).join(', ')} платежей, все вовремя); всего платежей ${bAllPays}, вовремя ${bAllPays - bLates.length} ✓.`, '');
  L.push('## Ноябрь (экран «Ещё»)', '');
  L.push(`- Пришло с 1 по 15 ноября: ${novPays.map((x) => `${PEOPLE[x.pk].n.split(' ')[0]} ${r(x.amt)}${x.down ? ' (взнос)' : ''}`).join(' + ')} = ${r(novIn)} ✓`);
  L.push(`- Ждём ещё (неоплаченные платежи с 15 по 30 ноября, без просроченных): ${r(novWait)}; включает сегодняшние ${r(waitToday)} ✓`);
  L.push(`- Просрочено ${r(totalOverdue)} — то же число, что на «Сегодня» и «Покупатели» ✓`);
  L.push(`- По графику в ноябре всего ${r(novPlan)} — реалистичный месячный сбор для ${C.length} договоров на ${r(totalOut)}.`, '');
  L.push('## Слова', '', '- «Осталось» — только весь непогашенный остаток договора (карточка договора, карточка человека). «Всего должен» — сумма «осталось» по всем договорам человека. «Ждём сегодня / ждём ещё» — отдельные слова для денег по графику. «Просрочено» — неоплаченные платежи, срок которых прошёл.', '- Нет слов: кредит, заём, процент, ставка, переплата, пеня.');
  writeFileSync(`${OUT}/CHECK.md`, L.join('\n') + '\n');
  // Запрещённые слова — проверка по готовым HTML.
  for (const [k, v] of Object.entries(files)) {
    const text = v.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ');
    for (const w of ['кредит', 'заём', 'займ', 'процент', 'ставк', 'переплат', 'пен']) assert(!new RegExp(`(^|[^а-яё])${w}`, 'i').test(text), `${k}: слово «${w}»`);
  }
  console.log('CHECK.md written');
}
