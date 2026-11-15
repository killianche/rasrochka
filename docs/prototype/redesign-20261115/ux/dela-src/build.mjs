// Build script for the "Ночной сейф" wallet-style redesign.
// Generates 5 standalone HTML screens into /tmp/redesign-out2/wallet/.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = '/root/projects/rasrochka/docs/prototype/redesign-20261115/ux/dela';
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
    ['cards', 'Договоры', '3-clients.html'],
    ['grid', 'Ещё', '5-more.html'],
  ];
  return `<nav class="dockwrap" aria-label="Разделы"><div class="dock">${items
    .map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(k, 22)}${k === 'inbox' && badge ? `<span class="badge">${badge}</span>` : ''}<span>${l}</span></a>`)
    .join('')}</div><button class="paybtn" aria-label="Принять платёж">${ic('ruble', 22, 1.9)}<span>Принять</span></button></nav>`;
};

const page = (title, css, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b0b0d"><title>${title}</title>
<style>${CSS}${css}</style></head><body>${body}</body></html>`;


// ======================================================================
// Variant A «Список дел» — screens. Style above is the approved «Ночной сейф»;
// numbers come from data.mjs (one source, checked there).
// ======================================================================
import { contracts, drafts, apps, log, late, waitToday, T, week, by, fmt, wd, TODAY, touchedToday } from './data.mjs';

const M = { phone: 'm-phone', furn: 'm-furn', appl: 'm-appl' };
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const pays = (n) => `${n} ${plural(n, 'платёж', 'платежа', 'платежей')}`;
const ppl = (n) => `${n} ${plural(n, 'человек', 'человека', 'человек')}`;
const dn = (n) => `${n} дн.`;
const STAFF = { 'Тимур': 'ТЕ', 'Ибрагим': 'ИХ', 'Мурад': 'МН' };

const dockA = (active, badge) => {
  const items = [
    ['today', 'Дела', '1-dela.html'],
    ['cards', 'Договоры', '3-dogovory.html'],
    ['grid', 'Ещё', '#'],
  ];
  return `<nav class="dockwrap" aria-label="Разделы"><div class="dock">${items
    .map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(k, 22)}${k === 'today' && badge ? `<span class="badge">${badge}</span>` : ''}<span>${l}</span></a>`)
    .join('')}</div><a class="paybtn" href="5-prinyat.html" aria-label="Принять платёж">${ic('ruble', 22, 1.9)}<span>Принять</span></a></nav>`;
};

const shared = `
.staff{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--tx2);white-space:nowrap}
.staff i{font-style:normal;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:8.5px;font-weight:600;letter-spacing:.02em;background:rgba(255,255,255,.09);color:var(--tx)}
.box{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(255,255,255,.07);color:var(--tx)}
.av.coral{background:rgba(242,145,127,.13);color:#f6b0a3}
.av.brass{background:rgba(220,187,130,.13);color:var(--brass)}
.av.sage{background:rgba(147,201,165,.13);color:var(--sage)}
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px}
.nav .t{font-size:14px;color:var(--tx2);letter-spacing:.02em}
.kv{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:11px 16px}
.kv+.kv{border-top:1px solid var(--line)}
.kv .k{font-size:14px;color:var(--tx2)}
.kv .k small{display:block;font-size:12.5px;color:var(--tx3);margin-top:2px}
.kv .v{font-size:15px;font-weight:500;text-align:right;white-space:nowrap}
.sage{color:var(--sage)}
.amber{color:var(--amber)}
.hint{font-size:12.5px;color:var(--tx3);margin:10px 4px 0;line-height:1.4}
`;

// ---------- 1. ДЕЛА ----------
const delaCSS = shared + `
.top .sub b{color:var(--tx);font-weight:500}
.pday{padding:14px 16px 14px}
.pbar{display:flex;gap:3px;height:6px}
.pbar i{display:block;height:100%;border-radius:3px}
.pnums{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px}
.pn .k{font-size:12.5px;color:var(--tx2);display:flex;align-items:center;gap:6px;white-space:nowrap}
.pn .k i{width:8px;height:8px;border-radius:2px;flex:none}
.pn .v{font-size:17px;font-weight:500;margin-top:5px}
.pn .c{font-size:12px;color:var(--tx3);margin-top:1px}
.crew{display:flex;align-items:center;justify-content:space-between;margin:12px 4px 0;font-size:13px;color:var(--tx2)}
.crew .faces{display:flex;gap:4px}
.task{display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px}
.task+.task{border-top:1px solid var(--line)}
.late .task+.task{border-top-color:rgba(242,145,127,.10)}
.task .l{flex:1;min-width:0}
.task .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.task .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.late .task .p{color:#c4aaa5}
.task .p b{color:var(--tx);font-weight:500}
.task .p .coral{color:var(--coral)}
.task .mk{display:flex;align-items:flex-start;gap:5px;font-size:12px;color:var(--sage);margin-top:5px;line-height:1.35}
.task .mk svg,.task .warn svg{flex:none;margin-top:1px}
.task .warn{display:flex;align-items:flex-start;gap:5px;font-size:12px;color:var(--coral);margin-top:5px;line-height:1.35}
.task .p2{font-size:12.5px;color:var(--tx3);margin-top:2px;white-space:nowrap}
.late .task .p2{color:#a88f8a}
.done .p{white-space:normal;line-height:1.35;margin-top:3px}
.go{flex:none;height:36px;padding:0 13px;border-radius:11px;font-size:13.5px;font-weight:500;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.go.brass{background:linear-gradient(180deg,#e6c890,#c9a466);color:#1b140a;box-shadow:inset 0 1px 0 rgba(255,255,255,.45)}
.go.glass{background:rgba(255,255,255,.08);color:var(--tx)}
.late{border-radius:var(--r);background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.foot{display:flex;align-items:center;gap:8px;padding:11px 14px;border-top:1px solid rgba(242,145,127,.10);font-size:12.5px;color:#c4aaa5}
.done .task{padding:11px 14px}
.done .tick{width:26px;height:26px;border-radius:50%;flex:none;display:grid;place-items:center;background:rgba(147,201,165,.14);color:var(--sage)}
.done .tick.mute{background:rgba(255,255,255,.07);color:var(--tx2)}
.done .n{font-size:14.5px;font-weight:500}
.done .r{text-align:right;flex:none}
.done .r .tm{font-size:13px;color:var(--tx2)}
.done .r .staff{margin-top:4px}
.week{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}
.wd{border-radius:12px;padding:9px 4px 10px;background:var(--s1);text-align:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.wd .dt{font-size:11.5px;color:var(--tx2)}
.wd .dt b{display:block;color:var(--tx);font-weight:500;font-size:15px;margin-top:2px}
.wd .s{font-size:12px;font-weight:500;margin-top:7px}
.wd .s.e{color:var(--tx3);font-weight:400}
`;

const appRow = (a) => {
  const c = by(a.name);
  const risk = c && c.overdue > 0;
  return `<a class="task" href="2-zayavka.html"><span class="av brass">${a.initials}</span><span class="l">
    <div class="n">${a.name}</div>
    <div class="p">заявка · ${a.item}</div>
    ${risk ? `<div class="warn">${ic('alert', 13, 2)}уже просрочил ${rub(c.overdue)} · ${dn(c.lateDays)}</div>`
      : a.isNew ? `<div class="mk" style="color:var(--tx2)">${ic('userPlus', 13, 2)}первый раз у нас, ждёт в магазине</div>`
      : `<div class="mk">${ic('check', 13, 2.2)}закрыл ${a.closed} рассрочки без опозданий</div>`}
  </span><span class="go brass">Решить</span></a>`;
};
const draftRow = (d) => `<a class="task" href="3-dogovory.html"><span class="av">${d.initials}</span><span class="l">
    <div class="n">${d.name}</div><div class="p">договор · ${d.item}</div>
    <div class="mk" style="color:var(--tx2)">${ic('box', 13, 2)}${d.note}, товар пока в магазине</div>
  </span><span class="go glass">Подписать</span></a>`;

const reminded = (name) => log.find((l) => l.name === name && l.kind === 'remind');
const todayRow = (c) => {
  const r = reminded(c.name);
  return `<a class="task" href="3-dogovory.html"><span class="av">${c.initials}</span><span class="l">
    <div class="n">${c.name}</div>
    <div class="p"><b class="num">${rub(c.dueToday)}</b> · ${c.todayLine.idx}-й из ${c.n}</div><div class="p2">осталось <span class="num">${rub(c.remaining)}</span></div>
    ${r ? `<div class="mk">${ic('check', 13, 2.2)}напомнил ${r.who} в ${r.t}</div>` : ''}
  </span>${r ? `<span class="go brass">Принять</span>` : `<span class="go glass">Напомнить</span>`}</a>`;
};
const lateOpen = late.filter((c) => !touchedToday.has(c.name));
const lateDone = late.filter((c) => touchedToday.has(c.name));
const lateRow = (c) => {
  const call = c.lateDays >= 30;
  return `<a class="task" href="4-dogovor.html"><span class="av coral">${c.initials}</span><span class="l">
    <div class="n">${c.name}</div>
    <div class="p"><b class="num coral">${rub(c.overdue)}</b> · ${dn(c.lateDays)}</div><div class="p2">осталось <span class="num">${rub(c.remaining)}</span></div>
    ${call ? `<div class="warn">${ic('alert', 13, 2)}2 напоминания без ответа, лучше позвонить</div>` : ''}
  </span>${call ? `<span class="go glass">Позвонить</span>` : `<span class="go glass">Напомнить</span>`}</a>`;
};
const logText = (l) => {
  const c = by(l.name);
  if (l.kind === 'pay') {
    const part = c.overdue > 0 ? ` · ещё просрочено <span class="num">${rub(c.overdue)}</span>` : '';
    return `${l.name}<div class="p">принят <b class="num" style="color:var(--tx);font-weight:500">${rub(l.amt)}</b> · ${l.how}${part}</div>`;
  }
  if (l.kind === 'remind') return `${l.name}<div class="p">напомнил в WhatsApp${l.note ? ` · «${l.note}»` : ''}</div>`;
  return `${l.name}<div class="p">позвонил · «${l.note}»</div>`;
};
const lateOpenN = 0;
const openN = apps.length + drafts.length + waitToday.length + lateOpen.length;
const bar = [[T.paidSum, 'var(--sage)'], [T.waitSum, 'var(--brass)'], [T.lateSum, 'var(--coral)']];
const barTot = bar.reduce((a, [v]) => a + v, 0);

const dela = page('Дела', delaCSS, `
<main class="page">
  <header class="top">
    <div><h1>Дела</h1><div class="sub">суббота, 15 ноября · <b>${openN} дел</b>, сделано ${log.length}</div></div>
    <a class="monogram" href="#" aria-label="Тимур Евлоев, владелец">ТЕ</a>
  </header>

  <section class="box pday" aria-label="Деньги за день">
    <div class="pbar" aria-hidden="true">${bar.map(([v, c]) => `<i style="flex:${v / barTot};background:${c}"></i>`).join('')}</div>
    <div class="pnums">
      <div class="pn"><div class="k"><i style="background:var(--sage)"></i>Пришло</div><div class="v num">${rub(T.paidSum)}</div><div class="c">${pays(T.paidN)}</div></div>
      <div class="pn"><div class="k"><i style="background:var(--brass)"></i>Ждём сегодня</div><div class="v num">${rub(T.waitSum)}</div><div class="c">${ppl(T.waitN)}</div></div>
      <div class="pn"><div class="k"><i style="background:var(--coral);border-radius:50%"></i>Просрочено</div><div class="v num coral">${rub(T.lateSum)}</div><div class="c">${ppl(T.lateN)}</div></div>
    </div>
  </section>
  <div class="crew"><span>В смене</span><span class="faces">${Object.entries(STAFF).map(([n, i]) => `<span class="staff"><i>${i}</i>${n}</span>`).join('<span style="width:6px"></span>')}</span></div>

  <div class="sh"><h2>Ждут ответа</h2><span class="meta">${apps.length + drafts.length}</span></div>
  <section class="box">${apps.map(appRow).join('')}${drafts.map(draftRow).join('')}</section>

  <div class="sh"><h2>Ждём сегодня</h2><span class="meta"><b class="num">${rub(T.waitSum)}</b></span></div>
  <section class="box">${waitToday.map(todayRow).join('')}</section>

  <div class="sh"><h2>Просрочка</h2><span class="meta">сначала давние</span></div>
  <section class="late">${lateOpen.map(lateRow).join('')}
    <a class="foot" href="3-dogovory.html">${ic('check', 14, 2)}<span>${lateDone.map((c) => c.first).join(', ')} — сегодня уже занимались, ниже</span></a>
  </section>

  <div class="sh"><h2>Сделано сегодня</h2><span class="meta">${log.length}</span></div>
  <section class="box done">
    ${[...log].reverse().map((l) => `<div class="task"><span class="tick${l.kind === 'pay' ? '' : ' mute'}">${ic(l.kind === 'pay' ? 'check' : l.kind === 'call' ? 'phone' : 'chat', 14, 2.2)}</span><span class="l"><div class="n">${logText(l)}</div></span><span class="r"><div class="tm">${l.t}</div><div class="staff"><i>${STAFF[l.who]}</i>${l.who}</div></span></div>`).join('')}
  </section>

  <div class="sh"><h2>Следующие 7 дней</h2><span class="meta">ждём <b class="num">${rub(week.reduce((a, w) => a + w.sum, 0))}</b></span></div>
  <section class="week">
    ${week.map((w) => `<div class="wd"><div class="dt">${wd(w.t)}<b>${new Date(w.t).getUTCDate()}</b></div><div class="s num${w.n ? '' : ' e'}">${w.n ? num(w.sum) : '—'}</div></div>`).join('')}
  </section>
  <p class="hint">Обещания сюда не входят: Магомед обещал в пн, Беслан — до 20-го.</p>
</main>
${dockA('today', openN)}
`);

// ---------- 2. ЗАЯВКА ----------
const zCSS = shared + `
.app{border-radius:18px;padding:18px 18px 16px;position:relative;
  background:radial-gradient(100% 70% at 100% 0%,rgba(220,187,130,.09),transparent 55%),linear-gradient(170deg,#1a1b1f,#131417);
  box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(220,187,130,.22)}
.app .who{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--tx2)}
.app .who b{color:var(--tx);font-weight:500;font-size:16px}
.app h3{font-size:21px;font-weight:500;letter-spacing:-.02em;margin-top:12px}
.app .pr{font-size:14px;color:var(--tx2);margin-top:4px}
.app .lbl{font-size:13px;color:var(--tx2);margin-top:22px}
.app .big{font-size:42px;font-weight:250;letter-spacing:-.03em;line-height:1;margin-top:6px}
.app .big .cur{font-size:24px;margin-left:4px;color:var(--brass)}
.app .of{font-size:13px;color:var(--tx2);margin-top:8px}
.sig{display:flex;gap:10px;align-items:flex-start;padding:12px 16px;font-size:14px;line-height:1.35}
.sig+.sig{border-top:1px solid var(--line)}
.sig .ico{flex:none;margin-top:1px}
.acts3{display:grid;grid-template-columns:48px 1fr 1.4fr;gap:8px;margin-top:18px}
.acts3 .btn{padding:0}
.mini{border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);margin-top:10px}
.mini.risk{background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:inset 0 1px 0 rgba(242,145,127,.25)}
.mini .h{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.mini .h b{font-weight:500;font-size:15px}
.mini .h span{font-size:13px;color:var(--tx2)}
.mini .p{font-size:13px;color:var(--tx2);margin-top:4px}
.mini.risk .p{color:#c4aaa5}
.mini .w{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;color:#f6b0a3;margin-top:10px;line-height:1.4}
.mini .w svg{flex:none;margin-top:2px}
.mini .a2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.mini .a2 .btn{height:40px;font-size:14px;border-radius:12px}
`;
const A = apps[0];
const mg = apps[1], mgC = by(mg.name);
const ah = apps[2];
const zayavka = page('Заявка', zCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="1-dela.html" aria-label="Назад к делам">${ic('back', 20, 1.8)}</a>
    <span class="t">Заявка 1 из ${apps.length}</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="app">
    <div class="who"><b>${A.name}</b><span>${A.from} · ${A.at}</span></div>
    <h3>${A.item}</h3>
    <div class="pr">цена <span class="num">${rub(A.price)}</span> · взнос <span class="num">${rub(A.down)}</span></div>
    <div class="lbl">Если одобрить, будет должен</div>
    <div class="big num">${num(A.fin)}<span class="cur">₽</span></div>
    <div class="of">это деньги магазина у покупателя: цена минус взнос</div>
  </article>

  <div class="sh"><h2>Как будет платить</h2><span class="meta">${A.n} мес.</span></div>
  <section class="box">
    <div class="kv"><span class="k">Взнос сегодня<small>до выдачи телефона</small></span><span class="v num">${rub(A.down)}</span></div>
    <div class="kv"><span class="k">${A.n - 1} платежей по <span class="num">${rub(A.m)}</span><small>15-го числа, с 15 декабря</small></span><span class="v num">${rub(A.m * (A.n - 1))}</span></div>
    <div class="kv"><span class="k">Последний<small>15 ноября 2027, добирает остаток</small></span><span class="v num">${rub(A.last)}</span></div>
    <div class="kv"><span class="k">Всего заплатит</span><span class="v num">${rub(A.down + A.fin)} <span class="sage" style="font-weight:400;font-size:13px">= цене</span></span></div>
  </section>

  <div class="sh"><h2>Как платил раньше</h2></div>
  <section class="box">
    <div class="sig"><span class="ico sage">${ic('check', 17, 2.2)}</span><span>Закрыл ${A.closed} рассрочки без опозданий<br><span class="t2" style="font-size:13px">Samsung A54 в 2024, телевизор LG в 2025</span></span></div>
    <div class="sig"><span class="ico sage">${ic('check', 17, 2.2)}</span><span>Сейчас нам ничего не должен</span></div>
    <div class="sig"><span class="ico t2">${ic('ruble', 17, 1.9)}</span><span>В месяц будет платить <b class="num" style="font-weight:500">${rub(A.m)}</b> — только этот договор</span></div>
  </section>
  <div class="acts3">
    <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
    <button class="btn btn-line">Отклонить</button>
    <button class="btn btn-brass">${ic('check', 18, 2)}Одобрить…</button>
  </div>
  <p class="hint">«Одобрить» откроет договор на проверку: сумму, график и подпись. Без подписи и взноса товар не выдаём.</p>

  <div class="sh"><h2>Ещё заявки</h2><span class="meta">${apps.length - 1}</span></div>
  <article class="mini risk">
    <div class="h"><b>${mg.name}</b><span>${mg.from} · ${mg.at}</span></div>
    <div class="p">${mg.item} · <span class="num">${rub(mg.price)}</span> · без взноса · ${mg.n - 1} × <span class="num">${rub(mg.m)}</span> + <span class="num">${rub(mg.last)}</span></div>
    <div class="w">${ic('alert', 15, 2)}<span>Уже просрочил <b class="num">${rub(mgC.overdue)}</b> на ${dn(mgC.lateDays)} по холодильнику. Осталось <span class="num">${rub(mgC.remaining)}</span>, с новой будет должен <b class="num">${rub(mgC.remaining + mg.fin)}</b> и платить <b class="num">${rub(mgC.m + mg.m)}</b> в месяц.</span></div>
    <div class="a2"><button class="btn btn-glass">Отложить до оплаты</button><button class="btn btn-line">Отклонить</button></div>
  </article>
  <article class="mini">
    <div class="h"><b>${ah.name}</b><span>${ah.from} · ${ah.at}</span></div>
    <div class="p">${ah.item} · <span class="num">${rub(ah.price)}</span> · взнос <span class="num">${rub(ah.down)}</span> · ${ah.n} × <span class="num">${rub(ah.m)}</span></div>
    <div class="p" style="margin-top:8px">Будет должен <b class="num" style="color:var(--tx);font-weight:500">${rub(ah.fin)}</b> · первый раз у нас, паспорт проверен</div>
  </article>
</main>
${dockA('today', openN)}
`);

// ---------- 3. ДОГОВОРЫ ----------
const dCSS = shared + `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2)}
.sum b{color:var(--tx);font-weight:500}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.filters{display:flex;gap:6px;margin-top:12px;overflow:hidden}
.filters a{height:34px;padding:0 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--tx2);background:var(--s1);white-space:nowrap}
.filters a.on{background:var(--tx);color:#141414}
.filters a .c{color:var(--tx3)}
.filters a.on .c{color:#6c665c}
.filters a .c.cr{color:var(--coral)}
.sort{display:flex;justify-content:space-between;margin:14px 4px 0;font-size:13px;color:var(--tx2)}
.risk{border-radius:var(--r);background:linear-gradient(170deg,#1f1314,#160f10);box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22)}
.rhead{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 16px 12px;border-bottom:1px solid rgba(242,145,127,.12)}
.rhead .k{font-size:12.5px;color:#c4aaa5}
.rhead .v{font-size:19px;font-weight:500;margin-top:4px}
.rhead .c{font-size:12px;color:#a88f8a;margin-top:2px}
.row{display:flex;align-items:center;gap:12px;padding:12px 16px}
.row+.row{border-top:1px solid rgba(242,145,127,.10)}
.row .l{flex:1;min-width:0}
.row .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .p{font-size:13px;color:#c4aaa5;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .r{text-align:right;flex:none}
.row .a{font-size:15px;font-weight:500}
.row .dd{font-size:12.5px;color:var(--coral);margin-top:3px}
.box .row+.row{border-top-color:var(--line)}
.box .row .p{color:var(--tx2)}
.colh{display:flex;justify-content:space-between;font-size:12.5px;color:var(--tx3);margin:0 4px 8px}
.more{display:flex;align-items:center;justify-content:center;gap:6px;height:46px;margin-top:12px;border-radius:14px;color:var(--tx2);font-size:14px;font-weight:500;background:rgba(255,255,255,.04)}
`;
const ok = contracts.filter((c) => c.overdue === 0).sort((a, b) => (a.dueToday ? TODAY : a.next.due) - (b.dueToday ? TODAY : b.next.due) || a.name.localeCompare(b.name));
const SHOWN = 8;
const okBand = (c) => {
  const nx = c.dueToday ? `сегодня · ${rub(c.dueToday)}` : c.paidToday.length ? `оплатил сегодня` : `${fmt(c.next.due, true)} · ${rub(c.next.amt - c.next.paid)}`;
  return `<article class="wcard peek ${M[c.cat]}"><a class="band" href="${c.name === 'Хасан Яндиев' ? '6-vse-horosho.html' : '#'}"><div class="l"><div class="n">${c.name}</div><div class="p">${c.item}</div></div><div class="r"><div class="a num">${rub(c.remaining)}</div><div class="d${c.paidToday.length ? ' sage' : ''}">${nx}</div></div></a></article>`;
};
const okLast = ok.slice(0, SHOWN);
const dogovory = page('Договоры', dCSS, `
<main class="page">
  <header class="top">
    <div><h1>Договоры</h1></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">${T.activeN} действуют · осталось у покупателей <b class="num">${rub(T.outstanding)}</b></p>
  <label class="search">${ic('search', 19)}<span>Имя, телефон, товар или номер</span></label>
  <nav class="filters"><a class="on" href="#">Все <span class="c">${T.activeN}</span></a><a href="#">Просрочка <span class="c cr">${T.lateN}</span></a><a href="#">Не подписаны <span class="c">${drafts.length}</span></a></nav>
  <div class="sort"><span>Сначала худшие</span><span>${ic('sliders', 15, 1.8)}</span></div>

  <div class="sh"><h2>Просрочка</h2><span class="meta">${ppl(T.lateN)}</span></div>
  <section class="risk">
    <div class="rhead">
      <div><div class="k">Просрочено</div><div class="v num coral">${rub(T.lateSum)}</div><div class="c">не пришло в срок</div></div>
      <div><div class="k">Под риском</div><div class="v num">${rub(T.atRisk)}</div><div class="c">всё, что осталось по ним</div></div>
    </div>
    ${late.map((c) => `<a class="row" href="${c.name === 'Беслан Цечоев' ? '4-dogovor.html' : '#'}"><span class="av coral">${c.initials}</span><span class="l"><div class="n">${c.name}</div><div class="p">${c.item}</div><div class="p" style="color:#a88f8a">осталось <span class="num">${rub(c.remaining)}</span></div></span><span class="r"><div class="a num coral">${rub(c.overdue)}</div><div class="dd">${dn(c.lateDays)}</div></span></a>`).join('')}
  </section>

  <div class="sh"><h2>Не подписаны</h2><span class="meta">товар в магазине</span></div>
  <section class="box">
    ${drafts.map((d) => `<a class="row" href="#"><span class="av">${d.initials}</span><span class="l"><div class="n">${d.name}</div><div class="p">${d.item} · ${d.note}</div></span><span class="r"><div class="a num">${rub(d.price)}</div><div class="dd" style="color:var(--tx2)">ждёт подписи</div></span></a>`).join('')}
  </section>

  <div class="sh"><h2>Платят по графику</h2><span class="meta">${ok.length}</span></div>
  <div class="colh"><span>по ближайшему платежу</span><span>осталось · следующий</span></div>
  <div class="stack">${okLast.map((c, i) => i === okLast.length - 1 ? okBand(c).replace('wcard peek', 'wcard') : okBand(c)).join('')}</div>
  <a class="more" href="#">Ещё ${ok.length - SHOWN} по графику и закрытые ${ic('chevR', 16, 1.8)}</a>
</main>
${dockA('cards', openN)}
`);

// ---------- 4. ДОГОВОР (просрочка) ----------
const ledgerCSS = shared + `
.pulled{padding:18px 18px 18px;border-radius:18px}
.pulled .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.pulled .n{font-size:19px;font-weight:500;letter-spacing:-.015em}
.pulled .p{font-size:13.5px;margin-top:3px}
.pulled .lbl{font-size:13px;margin-top:22px;margin-bottom:6px}
.pulled .big{font-size:44px;font-weight:250;letter-spacing:-.03em;line-height:1}
.pulled .big .cur{font-size:25px;margin-left:4px}
.pulled .of{font-size:13.5px;margin:8px 0 14px}
.m-late .p,.m-late .lbl,.m-late .of{color:#cfb2ad}
.m-late .big .cur{color:#cfb2ad}
.acts{display:grid;grid-template-columns:1.3fr 1fr;gap:8px;margin-top:16px}
.acts .btn{height:50px}
.said{display:flex;gap:10px;margin-top:14px;padding-top:13px;border-top:1px solid rgba(242,145,127,.14);font-size:13.5px;line-height:1.4;color:#e8d6d2}
.said .staff{color:#cfb2ad}
.said .q{margin-top:3px;color:var(--tx)}
.lg{padding:2px 0}
.ln{display:grid;grid-template-columns:28px 1fr auto;gap:12px;align-items:start;padding:12px 16px}
.ln+.ln{border-top:1px solid var(--line)}
.dot{width:26px;height:26px;border-radius:50%;display:grid;place-items:center}
.dot.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.dot.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.dot.next{box-shadow:inset 0 0 0 1.5px var(--brass)}
.dot.wait{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.18)}
.ln .d{font-size:15px;font-weight:500;padding-top:3px}
.ln .a{font-size:15px;font-weight:500;text-align:right;padding-top:3px}
.ln .s{font-size:12.5px;color:var(--tx2);margin-top:3px}
.ln .s.cr{color:var(--coral)}
.ln .parts{grid-column:2/4;margin-top:-4px}
.ln .part{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12.5px;color:var(--tx2);margin-top:5px;padding:6px 10px;border-radius:10px;background:rgba(255,255,255,.035)}
.ln .part .chip{height:20px;font-size:11.5px;padding:0 7px}
.ln.mut .d,.ln.mut .a{color:var(--tx2);font-weight:400}
.who{display:flex;align-items:center;gap:12px;padding:14px 16px}
.who .l{flex:1}
.who .n{font-size:15px;font-weight:500}
.who .p{font-size:13px;color:var(--tx2);margin-top:2px}
.calm{display:flex;gap:12px;align-items:flex-start;margin-top:14px;padding:14px 16px;border-radius:var(--r);background:linear-gradient(170deg,#142019,#111713);box-shadow:inset 0 1px 0 rgba(147,201,165,.25)}
.calm .ico{width:34px;height:34px;border-radius:50%;flex:none;display:grid;place-items:center;background:rgba(147,201,165,.16);color:var(--sage)}
.calm .t{font-size:16px;font-weight:500}
.calm .p{font-size:13.5px;color:#b5c9bb;margin-top:4px;line-height:1.4}
`;
const partLine = (p) => `<div class="part"><span><span class="num" style="color:var(--tx)">${rub(p.amt)}</span> · ${fmt(p.date, true)} · ${p.how} · ${p.by}</span>${p.late ? `<span class="chip amber">на ${dn(p.late)} позже</span>` : ''}</div>`;
const partsBlock = (arr) => arr.length ? `<div class="parts">${arr.map(partLine).join('')}</div>` : '';
const ledger = (c, { collapseAfterNext = 99 } = {}) => {
  let afterNext = 0, hidden = [];
  const rows = c.sched.map((s) => {
    const label = s.kind === 'down' ? 'взнос' : s.idx === c.n ? `${s.idx}-й, последний` : `${s.idx}-й из ${c.n}`;
    const full = s.paid >= s.amt;
    if (full) {
      const single = s.parts.length === 1 && !s.parts[0].late && s.parts[0].date === s.due;
      const today = s.parts.some((p) => p.date === TODAY);
      return `<div class="ln"><span class="dot ok">${ic('check', 14, 2.2)}</span><div><div class="d">${fmt(s.due)}</div><div class="s">${label}${single ? ` · в срок · ${s.parts[0].how}, ${s.parts[0].by}${today ? ', сегодня' : ''}` : s.parts.length > 1 ? ' · частями' : ''}</div></div><div class="a num">${rub(s.amt)}</div>${single ? '' : partsBlock(s.parts)}</div>`;
    }
    if (s.due < TODAY) {
      return `<div class="ln"><span class="dot bad">${ic('alert', 13, 2)}</span><div><div class="d">${fmt(s.due)}</div><div class="s cr">${label} · ${s.paid ? `не хватает ${rub(s.amt - s.paid)}` : 'не оплачен'} · ${dn(Math.round((TODAY - s.due) / 864e5))}</div></div><div class="a num coral">${rub(s.amt)}</div>${partsBlock(s.parts)}</div>`;
    }
    afterNext++;
    if (afterNext > collapseAfterNext) { hidden.push(s); return ''; }
    const isNext = afterNext === 1;
    return `<div class="ln${isNext ? '' : ' mut'}"><span class="dot ${isNext ? 'next' : 'wait'}"></span><div><div class="d">${fmt(s.due)}</div><div class="s">${label}${isNext ? ' · следующий' : ''}</div></div><div class="a num">${rub(s.amt)}</div></div>`;
  }).join('');
  const tail = hidden.length ? (() => {
    const same = hidden.filter((s) => s.amt === c.m), lastS = hidden[hidden.length - 1];
    const rest = lastS.amt !== c.m ? same.length : same.length - 1;
    return `<div class="ln mut"><span class="dot wait"></span><div><div class="d">до ${fmt(lastS.due)}</div><div class="s">ещё ${rest} по <span class="num">${rub(c.m)}</span>${lastS.amt !== c.m ? ` и последний <span class="num">${rub(lastS.amt)}</span>` : ''}</div></div><div class="a num">${rub(hidden.reduce((a, s) => a + s.amt, 0))}</div></div>`;
  })() : '';
  return rows + tail;
};

const B = by('Беслан Цечоев');
const bRem = log.find((l) => l.name === B.name && l.kind === 'remind');
const bTicks = B.sched.filter((s) => s.kind === 'inst').map((s) => `<i class="${s.paid >= s.amt ? 'paid' : s.due < TODAY ? 'late' : ''}"></i>`).join('');
const dogovor = page(`Договор ${B.id}`, ledgerCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-dogovory.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="t">${B.id}</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="wcard m-late pulled">
    <div class="head"><div><div class="n">${B.name}</div><div class="p">${B.item}</div></div><span class="chip coral">${ic('alert', 13, 2)}${dn(B.lateDays)}</span></div>
    <div class="lbl">Сейчас просрочено</div>
    <div class="big num coral">${num(B.overdue)}<span class="cur">₽</span></div>
    <div class="of">платёж ${fmt(B.sched.find((s) => s.due < TODAY && s.paid < s.amt).due)} · осталось по договору <span class="num">${rub(B.remaining)}</span> из <span class="num">${rub(B.price)}</span></div>
    <div class="ticks">${bTicks}</div>
    <div class="acts">
      <a class="btn btn-brass" href="5-prinyat.html">${ic('ruble', 18, 1.9)}Принять…</a>
      <button class="btn btn-glass">${ic('phone', 18)}Позвонить</button>
    </div>
    <div class="said">${ic('chat', 16)}<div><span class="staff"><i>${STAFF[bRem.who]}</i>напомнил ${bRem.who} сегодня в ${bRem.t}</span><div class="q">«${bRem.note}»</div><div style="font-size:12.5px;color:#a88f8a;margin-top:4px">Второе сообщение не шлём. Если 20-го не заплатит — дело вернётся в список.</div></div></div>
  </article>

  <div class="sh"><h2>График и оплаты</h2><span class="meta">оплачено <b class="num">${rub(B.paidTotal)}</b></span></div>
  <section class="box lg">${ledger(B)}</section>
  <p class="hint">Взнос <span class="num">${rub(B.down)}</span> + ${B.n} × <span class="num">${rub(B.m)}</span> = <span class="num">${rub(B.price)}</span>. Цена не меняется, даже если платёж опоздал.</p>

  <div class="sh"><h2>Покупатель</h2></div>
  <section class="box who">
    <span class="av">${B.initials}</span>
    <div class="l"><div class="n">${B.name}</div><div class="p num">${B.phone}</div><div class="p">3-й договор у нас · 2 закрыты без опозданий</div></div>
    ${ic('chevR', 18, 1.8)}
  </section>
</main>
${dockA('cards', openN)}
`);

// ---------- 5. ПРИНЯТЬ ПЛАТЁЖ (лист) ----------
const PAY = 4000;
const after = B.overdue - PAY;
const sCSS = shared + `
body{padding-bottom:0}
.under{height:96px;padding:26px 20px 0;opacity:.28;filter:blur(1.5px)}
.under h1{font-size:30px;font-weight:500;letter-spacing:-.025em}
.sheet{position:relative;min-height:748px;border-radius:26px 26px 0 0;padding:10px 16px 28px;background:linear-gradient(180deg,#1a1b1f,#121315 40%);box-shadow:0 -20px 40px -10px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.09)}
.grip{width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.18);margin:0 auto 14px}
.shd{display:flex;justify-content:space-between;align-items:center;padding:0 2px 4px}
.shd h2{font-size:21px;font-weight:500;letter-spacing:-.02em}
.step{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--tx2);margin:20px 2px 8px;letter-spacing:.02em}
.step i{font-style:normal;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:600;background:rgba(220,187,130,.16);color:var(--brass)}
.pick{display:flex;align-items:center;gap:12px;padding:11px 14px}
.pick+.pick{border-top:1px solid var(--line)}
.pick .l{flex:1;min-width:0}
.pick .n{font-size:15px;font-weight:500}
.pick .p{font-size:12.5px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pick .rd{width:22px;height:22px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)}
.pick.on{background:rgba(220,187,130,.07)}
.pick.on .rd{box-shadow:inset 0 0 0 6px var(--brass)}
.srch{display:flex;align-items:center;gap:10px;height:42px;padding:0 14px;color:var(--tx3);font-size:14px;border-bottom:1px solid var(--line)}
.amt{display:flex;align-items:baseline;gap:6px;padding:16px 16px 6px}
.amt .v{font-size:44px;font-weight:250;letter-spacing:-.03em;line-height:1}
.amt .cur{font-size:24px;color:var(--brass)}
.amt .caret{width:2px;height:38px;background:var(--brass);align-self:center;margin-left:-2px}
.quick{display:flex;gap:6px;padding:8px 12px 14px;flex-wrap:wrap}
.quick a{height:32px;padding:0 11px;border-radius:999px;display:inline-flex;align-items:center;font-size:13px;font-weight:500;color:var(--tx2);background:rgba(255,255,255,.06);white-space:nowrap}
.quick a.on{background:rgba(220,187,130,.16);color:var(--brass)}
.split{padding:4px 0}
.opt{display:flex;gap:12px;align-items:flex-start;padding:12px 14px}
.opt+.opt{border-top:1px solid var(--line)}
.opt .rd{width:22px;height:22px;border-radius:50%;flex:none;margin-top:1px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)}
.opt.on .rd{box-shadow:inset 0 0 0 6px var(--brass)}
.opt .n{font-size:14.5px;font-weight:500}
.opt .p{font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.4}
.res{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.res .c{border-radius:14px;padding:11px 13px;background:rgba(255,255,255,.04)}
.res .k{font-size:12px;color:var(--tx2)}
.res .v{font-size:15px;font-weight:500;margin-top:4px}
.res .v s{color:var(--tx3);font-weight:400;text-decoration:none;margin-right:4px}
.seg2{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:13px;background:var(--s1)}
.seg2 a{height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:500;color:var(--tx2)}
.seg2 a.on{background:var(--s2);color:var(--tx);box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.by{display:flex;justify-content:space-between;align-items:center;margin:12px 2px 0;font-size:13px;color:var(--tx2)}
.cta{width:100%;height:54px;border-radius:16px;font-size:16px;margin-top:18px}
`;
const picks = [B, ...waitToday];
const prinyat = page('Принять платёж', sCSS, `
<div class="under" aria-hidden="true"><h1>Дела</h1></div>
<section class="sheet" role="dialog" aria-label="Принять платёж">
  <div class="grip"></div>
  <div class="shd"><h2>Принять платёж</h2><button class="iconbtn" aria-label="Закрыть" style="width:36px;height:36px">${ic('x', 18, 1.8)}</button></div>

  <div class="step"><i>1</i>КТО ПЛАТИТ</div>
  <section class="box">
    <div class="srch">${ic('search', 17)}<span>Имя или телефон</span></div>
    ${picks.map((c) => `<div class="pick${c === B ? ' on' : ''}"><span class="av${c.overdue ? ' coral' : ''}" style="width:34px;height:34px;font-size:12px">${c.initials}</span><span class="l"><div class="n">${c.name}</div><div class="p">${c.overdue ? `<span class="coral">просрочено <span class="num">${rub(c.overdue)}</span> · ${dn(c.lateDays)}</span>` : `сегодня <span class="num">${rub(c.dueToday)}</span>`} · ${c.item}</div></span><span class="rd"></span></div>`).join('')}
  </section>

  <div class="step"><i>2</i>СКОЛЬКО</div>
  <section class="box">
    <div class="amt"><span class="v num">${num(PAY)}</span><span class="caret"></span><span class="cur">₽</span></div>
    <div class="quick"><a href="#">${num(B.overdue)} — вся просрочка</a><a href="#">${num(B.overdue + B.next.amt)} — с декабрьским</a><a class="on" href="#">другая сумма</a></div>
  </section>
  <p class="hint">Можно меньше просрочки — это частичная оплата, остаток останется долгом без наценки.</p>

  <div class="step"><i>3</i>КУДА ЗАСЧИТАТЬ</div>
  <section class="box split">
    <div class="opt on"><span class="rd"></span><div><div class="n">В просрочку за ${fmt(B.sched[2].due)}</div><div class="p">сначала закрываем старый долг</div></div></div>
    <div class="opt"><span class="rd"></span><div><div class="n">В платёж ${fmt(B.next.due)}</div><div class="p">просрочка останется ${rub(B.overdue)} — так делать только по договорённости</div></div></div>
  </section>
  <div class="res">
    <div class="c"><div class="k">Просрочено станет</div><div class="v num"><s>${num(B.overdue)} →</s>${rub(after)}</div></div>
    <div class="c"><div class="k">Осталось по договору</div><div class="v num"><s>${num(B.remaining)} →</s>${rub(B.remaining - PAY)}</div></div>
  </div>

  <div class="step"><i>4</i>КАК ЗАПЛАТИЛ</div>
  <nav class="seg2"><a class="on" href="#">Наличные</a><a href="#">Перевод</a></nav>
  <div class="by"><span>Принимает: <span class="staff"><i>ТЕ</i>Тимур</span></span><span>чек Беслану в WhatsApp ${ic('check', 14, 2.2)}</span></div>

  <button class="btn btn-brass cta">${ic('ruble', 19, 1.9)}Принять ${rub(PAY)} наличными</button>
</section>
`);

// ---------- 6. ВСЁ ХОРОШО (спокойная карточка) ----------
const H = by('Хасан Яндиев');
const hPay = H.paidToday[0];
const hTicks = H.sched.filter((s) => s.kind === 'inst').map((s) => `<i class="${s.paid >= s.amt ? 'paid' : ''}"></i>`).join('');
const vse = page(`Договор ${H.id}`, ledgerCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-dogovory.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="t">${H.id}</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <article class="wcard ${M[H.cat]} pulled">
    <div class="head"><div><div class="n">${H.name}</div><div class="p t2">${H.item}</div></div><span class="chip sage">${ic('check', 13, 2.2)}всё вовремя</span></div>
    <div class="lbl t2">Осталось</div>
    <div class="big num">${num(H.remaining)}<span class="cur">₽</span></div>
    <div class="of t2">из <span class="num">${rub(H.price)}</span> · оплачено <span class="num">${rub(H.paidTotal)}</span></div>
    <div class="ticks">${hTicks}</div>
  </article>
  <div class="calm"><span class="ico">${ic('check', 18, 2.2)}</span><div><div class="t">Делать ничего не нужно</div><div class="p">Ноябрьский платёж <span class="num">${rub(hPay.amt)}</span> пришёл сегодня в ${hPay.time} · принял ${hPay.by}. Следующий — ${fmt(H.next.due)}, <span class="num">${rub(H.next.amt)}</span>. Напомним сами за день.</div></div></div>

  <div class="sh"><h2>График и оплаты</h2><span class="meta">оплачено <b class="num">${rub(H.paidTotal)}</b></span></div>
  <section class="box lg">${ledger(H, { collapseAfterNext: 1 })}</section>
</main>
${dockA('cards', openN)}
`);

const files = { '1-dela': dela, '2-zayavka': zayavka, '3-dogovory': dogovory, '4-dogovor': dogovor, '5-prinyat': prinyat, '6-vse-horosho': vse };
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);
