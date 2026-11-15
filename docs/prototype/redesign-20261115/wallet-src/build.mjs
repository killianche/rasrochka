// Build script for the "Ночной сейф" wallet-style redesign.
// Generates 5 standalone HTML screens into /tmp/redesign-out2/wallet/.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = '/tmp/redesign-out2/wallet';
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

// ---------- 1. TODAY ----------
const todayCSS = `
.day{position:relative;border-radius:20px;padding:20px 20px 18px;overflow:hidden;
  background:radial-gradient(120% 95% at 0% 0%,rgba(220,187,130,.20),transparent 52%),linear-gradient(165deg,#1f1e21,#131315 70%);
  box-shadow:0 24px 44px -18px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.09)}
.day .row{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--tx2)}
.day .big{font-size:58px;line-height:1;font-weight:250;letter-spacing:-.03em;margin:14px 0 22px}
.day .big .cur{font-size:30px;margin-left:6px;color:var(--brass);font-weight:300}
.track{position:relative;height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-bottom:12px}
.track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:linear-gradient(90deg,#8d7046,var(--brass))}
.track i::after{content:"";position:absolute;right:-5px;top:-4px;width:12px;height:12px;border-radius:50%;background:#f0d7a6;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.day .row b{color:var(--tx);font-weight:500}

.front{padding:16px 16px 16px}
.front .head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.front .n{font-size:18px;font-weight:500;letter-spacing:-.015em}
.front .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.front .amt{font-size:36px;font-weight:300;letter-spacing:-.025em;line-height:1;margin:22px 0 6px}
.front .amt .cur{font-size:22px;margin-left:4px}
.front .of{font-size:13.5px;color:var(--tx2);margin-bottom:14px}
.front .acts{display:grid;grid-template-columns:1fr 1.25fr;gap:8px;margin-top:18px}
.grip{width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.18);margin:0 auto 12px}

.late{border-radius:var(--r);background:linear-gradient(170deg,#1f1314,#160f10);
  box-shadow:0 16px 32px -18px rgba(0,0,0,.8),inset 0 1px 0 rgba(242,145,127,.22);padding:4px 0}
.lrow{display:flex;align-items:center;gap:12px;padding:12px 16px}
.lrow+.lrow{border-top:1px solid rgba(242,145,127,.10)}
.av{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:rgba(242,145,127,.13);color:#f6b0a3}
.lrow .l{flex:1;min-width:0}
.lrow .n{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow .p{font-size:13px;color:#c4aaa5;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow .r{text-align:right;flex:none}
.lrow .a{font-size:15px;font-weight:500}
.lrow .dd{font-size:12.5px;color:var(--coral);margin-top:3px}

.week{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.wd{border-radius:14px;padding:12px 12px 13px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.wd .dt{font-size:13px;color:var(--tx2)}
.wd .dt b{color:var(--tx);font-weight:500}
.wd .s{font-size:16px;font-weight:500;margin-top:8px}
.wd .c{font-size:12.5px;color:var(--tx3);margin-top:2px}
`;

const lateList = [
  ['ЗЕ', 'Зарема Евлоева', 'iPhone 15, 128 ГБ', 15000, 40],
  ['МБ', 'Магомед Белхароев', 'Холодильник Side-by-Side', 20200, 20],
  ['ХМ', 'Хадижат Мутальева', 'AirPods Pro 2', 3900, 14],
  ['БЦ', 'Беслан Цечоев', 'Диван угловой «Верона»', 6000, 10],
  ['ФП', 'Фатима Плиева', 'Пылесос Samsung Jet 75', 2200, 10],
];

const today = page('Сегодня', todayCSS, `
<main class="page">
  <header class="top">
    <div><h1>Сегодня</h1><div class="sub">суббота, 15 ноября</div></div>
    <a class="monogram" href="5-more.html" aria-label="Магазин">ЭН</a>
  </header>

  <section class="day" aria-label="Деньги за день">
    <div class="row"><span>Пришло сегодня</span><span>16 платежей</span></div>
    <div class="big num">114${NB}303<span class="cur">₽</span></div>
    <div class="track"><i style="width:85%"></i></div>
    <div class="row"><span>план <span class="num">${rub(134503)}</span></span><span>ждём ещё <b class="num">${rub(20200)}</b></span></div>
  </section>

  <div class="sh"><h2>Ждём сегодня</h2><span class="meta">3 человека</span></div>
  <div class="stack">
    <article class="wcard peek m-appl"><div class="band"><div class="l"><div class="n">Руслан Галаев</div><div class="p">Стиральная машина LG</div></div><div class="r"><div class="a num">${rub(3000)}</div><div class="d">5-й из 6</div></div></div></article>
    <article class="wcard peek m-furn"><div class="band"><div class="l"><div class="n">Хава Аушева</div><div class="p">Диван-кровать «Милан»</div></div><div class="r"><div class="a num">${rub(5200)}</div><div class="d">2-й из 8</div></div></div></article>
    <article class="wcard front m-phone" aria-label="Ислам Котиев, ждём 12 000 рублей">
      <div class="grip"></div>
      <div class="head"><div><div class="n">Ислам Котиев</div><div class="p">Холодильник Samsung RS62</div></div><span class="chip brass">3-й из 10</span></div>
      <div class="amt num">12${NB}000<span class="cur">₽</span></div>
      <div class="of">осталось ${rub(96000)} из ${rub(144000)}</div>
      <div class="ticks"><i class="paid"></i><i class="paid"></i><i class="now"></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="acts">
        <button class="btn btn-glass">${ic('chat', 18)}Напомнить</button>
        <button class="btn btn-brass">${ic('ruble', 18, 1.9)}Принять</button>
      </div>
    </article>
  </div>

  <div class="sh"><h2>Просрочки</h2><span class="meta"><b class="num coral">${rub(47300)}</b></span></div>
  <section class="late" aria-label="Просрочки">
    ${lateList.map(([av, n, p, a, d]) => `<a class="lrow" href="4-contract.html"><span class="av">${av}</span><span class="l"><div class="n">${n}</div><div class="p">${p}</div></span><span class="r"><div class="a num">${rub(a)}</div><div class="dd">${d} дн.</div></span></a>`).join('')}
  </section>

  <div class="sh"><h2>На неделе</h2><span class="meta">придёт <b class="num">${rub(61500)}</b></span></div>
  <section class="week">
    ${[['пн', 17, 8400, 2], ['вт', 18, 18600, 4], ['чт', 20, 6000, 1], ['пт', 21, 12300, 3], ['сб', 22, 9200, 2], ['вс', 23, 7000, 1]]
      .map(([w, d, s, c]) => `<div class="wd"><div class="dt">${w}, <b>${d}</b></div><div class="s num">${rub(s)}</div><div class="c">${c} ${c === 1 ? 'платёж' : 'платежа'}</div></div>`).join('')}
  </section>
</main>
${dock('today')}
`);

// ---------- 2. APPLICATIONS ----------
const appsCSS = `
.seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--s1);margin-bottom:6px}
.seg a{flex:1;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--tx2)}
.seg a.on{background:var(--s2);color:var(--tx);box-shadow:0 2px 8px -2px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.07)}
.seg .c{font-size:12.5px;color:var(--brass)}
.app{position:relative;border-radius:var(--r);padding:16px;margin-top:12px;
  background:radial-gradient(100% 70% at 100% 0%,rgba(220,187,130,.08),transparent 55%),linear-gradient(170deg,#1a1b1f,#131417);
  box-shadow:0 18px 34px -20px rgba(0,0,0,.9),inset 0 1px 0 rgba(220,187,130,.22)}
.app .who{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--tx2)}
.app .who b{color:var(--tx);font-weight:500}
.app h3{font-size:20px;font-weight:500;letter-spacing:-.02em;margin-top:12px;line-height:1.2}
.terms{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.terms .price{font-size:28px;font-weight:300;letter-spacing:-.025em;line-height:1}
.terms .price .cur{font-size:18px;margin-left:3px}
.terms .how{font-size:13px;color:var(--tx2);margin-top:6px}
.terms .mo{text-align:right}
.terms .mo .v{font-size:17px;font-weight:500;color:var(--brass)}
.terms .mo .k{font-size:12.5px;color:var(--tx2);margin-top:3px}
.sig{display:flex;align-items:center;gap:8px;margin-top:14px;font-size:13.5px}
.sig i{width:7px;height:7px;border-radius:50%;flex:none}
.acts3{display:grid;grid-template-columns:48px 1fr 1.3fr;gap:8px;margin-top:16px}
.acts3 .btn{padding:0}
.done{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.drow{display:flex;align-items:center;gap:12px;padding:13px 16px}
.drow+.drow{border-top:1px solid var(--line)}
.drow .st{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none}
.drow .st.ok{background:rgba(147,201,165,.13);color:var(--sage)}
.drow .st.no{background:rgba(255,255,255,.07);color:var(--tx2)}
.drow .l{flex:1;min-width:0}
.drow .n{font-size:15px;font-weight:500}
.drow .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.drow .r{font-size:13px;color:var(--tx2);text-align:right;flex:none}
`;

const apps = [
  { who: 'Аслан Мальсагов', t: 'сегодня, 10:42', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, how: '12 мес · взнос ' + rub(20000), mo: 10000, sig: ['var(--sage)', 'Закрыл 2 рассрочки без просрочек'] },
  { who: 'Марина Кузнецова', t: 'сегодня, 09:15', item: 'Диван угловой «Верона», серый велюр', price: 64500, how: '6 мес · без взноса', mo: 10750, sig: ['var(--tx3)', 'Новый покупатель'] },
  { who: 'Тимур Оздоев', t: 'вчера, 18:30', item: 'Холодильник LG GA-B509', price: 58900, how: '10 мес · взнос ' + rub(8900), mo: 5000, sig: ['var(--amber)', 'Платит другой договор, один раз опоздал'] },
];

const applications = page('Заявки', appsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Заявки</h1><div class="sub">с витрины и из WhatsApp</div></div>
  </header>
  <nav class="seg"><a class="on" href="#">Новые <span class="c">3</span></a><a href="#">Решённые</a></nav>
  ${apps.map((a) => `
  <article class="app">
    <div class="who"><b>${a.who}</b><span>${a.t}</span></div>
    <h3>${a.item}</h3>
    <div class="terms">
      <div><div class="price num">${num(a.price)}<span class="cur">₽</span></div><div class="how">${a.how}</div></div>
      <div class="mo"><div class="v num">${rub(a.mo)}</div><div class="k">в месяц</div></div>
    </div>
    <div class="sig"><i style="background:${a.sig[0]}"></i><span class="t2">${a.sig[1]}</span></div>
    <div class="acts3">
      <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
      <button class="btn btn-line">Отклонить</button>
      <button class="btn btn-brass">${ic('check', 18, 2)}Одобрить</button>
    </div>
  </article>`).join('')}

  <div class="sh"><h2>Решены на неделе</h2><span class="meta">4</span></div>
  <section class="done">
    <div class="drow"><span class="st ok">${ic('check', 16, 2)}</span><div class="l"><div class="n">Зарема Евлоева</div><div class="p">Пылесос Dyson V12</div></div><div class="r">13 нояб.</div></div>
    <div class="drow"><span class="st no">${ic('x', 16, 2)}</span><div class="l"><div class="n">Ахмед Дзейтов</div><div class="p">Телевизор LG 55″ · отказ</div></div><div class="r">12 нояб.</div></div>
    <div class="drow"><span class="st ok">${ic('check', 16, 2)}</span><div class="l"><div class="n">Руслан Галаев</div><div class="p">Микроволновка Bosch</div></div><div class="r">11 нояб.</div></div>
    <div class="drow"><span class="st ok">${ic('check', 16, 2)}</span><div class="l"><div class="n">Ольга Савченко</div><div class="p">Шкаф-купе «Лофт»</div></div><div class="r">10 нояб.</div></div>
  </section>
</main>
${dock('inbox')}
`);

// ---------- 3. CLIENTS / CONTRACTS ----------
const clientsCSS = `
.sum{margin:-4px 4px 16px;font-size:14px;color:var(--tx2)}
.sum b{color:var(--tx);font-weight:500}
.search{display:flex;align-items:center;gap:10px;height:46px;border-radius:14px;padding:0 14px;background:var(--s1);color:var(--tx3);font-size:15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.filters{display:flex;gap:6px;margin-top:12px;overflow:hidden}
.filters a{height:34px;padding:0 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--tx2);background:var(--s1);white-space:nowrap}
.filters a.on{background:var(--tx);color:#141414}
.filters a .c{color:var(--tx3)}
.filters a.on .c{color:#6c665c}
.filters a .c.cr{color:var(--coral)}
.full .head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.full .n{font-size:18px;font-weight:500;letter-spacing:-.015em}
.full .p{font-size:13.5px;color:var(--tx2);margin-top:3px}
.full .mid{display:flex;justify-content:space-between;align-items:flex-end;margin:22px 0 14px}
.full .lbl{font-size:12.5px;color:var(--tx2);margin-bottom:5px}
.full .big{font-size:30px;font-weight:300;letter-spacing:-.025em;line-height:1}
.full .big .cur{font-size:19px;margin-left:3px}
.full .nx{text-align:right}
.full .nx .v{font-size:16px;font-weight:500}
.m-late .full .p{color:#cfb2ad}
.more{display:flex;align-items:center;justify-content:center;gap:6px;height:46px;margin-top:12px;border-radius:14px;color:var(--tx2);font-size:14px;font-weight:500;background:rgba(255,255,255,.04)}
.pend{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.prow{display:flex;align-items:center;gap:12px;padding:13px 16px}
.prow+.prow{border-top:1px solid var(--line)}
.prow .l{flex:1;min-width:0}
.prow .n{font-size:15px;font-weight:500}
.prow .p{font-size:13px;color:var(--tx2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.prow .a{font-size:15px;font-weight:500}
`;

const band = (m, n, p, a, d, cls = '') => `<article class="wcard peek ${m}"><a class="band" href="4-contract.html"><div class="l"><div class="n">${n}</div><div class="p">${p}</div></div><div class="r"><div class="a num ${cls}">${a}</div><div class="d">${d}</div></div></a></article>`;

const clients = page('Договоры', clientsCSS, `
<main class="page">
  <header class="top">
    <div><h1>Договоры</h1></div>
    <a class="iconbtn" href="#" aria-label="Новая рассрочка">${ic('plus', 22, 1.8)}</a>
  </header>
  <p class="sum">22 договора · у покупателей <b class="num">${rub(1284600)}</b></p>
  <label class="search">${ic('search', 19)}<span>Имя, телефон или номер договора</span></label>
  <nav class="filters"><a class="on" href="#">Все <span class="c">22</span></a><a href="#">Просрочка <span class="c cr">5</span></a><a href="#">Тяжело <span class="c">3</span></a></nav>

  <div class="sh"><h2>Просрочка</h2><span class="meta">долг <b class="num coral">${rub(47300)}</b></span></div>
  <div class="stack">
    ${band('m-late', 'Фатима Плиева', 'Пылесос Samsung Jet 75', rub(2200), '10 дн.', 'coral')}
    ${band('m-late', 'Беслан Цечоев', 'Диван угловой «Верона»', rub(6000), '10 дн.', 'coral')}
    ${band('m-late', 'Хадижат Мутальева', 'AirPods Pro 2', rub(3900), '14 дн.', 'coral')}
    ${band('m-late', 'Магомед Белхароев', 'Холодильник Side-by-Side', rub(20200), '20 дн.', 'coral')}
    <article class="wcard m-late full">
      <a href="4-contract.html">
      <div class="head"><div><div class="n">Зарема Евлоева</div><div class="p">iPhone 15, 128 ГБ</div></div><span class="chip coral">${ic('alert', 13, 2)}40 дн.</span></div>
      <div class="mid">
        <div><div class="lbl">Просрочено</div><div class="big num coral">15${NB}000<span class="cur">₽</span></div></div>
        <div class="nx"><div class="lbl">Осталось всего</div><div class="v num">${rub(63959)}</div></div>
      </div>
      <div class="ticks"><i class="paid"></i><i class="late"></i><i class="late"></i><i></i><i></i><i></i><i></i><i></i></div>
      </a>
    </article>
  </div>

  <div class="sh"><h2>В графике</h2><span class="meta">14 · остаток</span></div>
  <div class="stack">
    ${band('m-phone', 'Хасан Яндиев', 'Samsung Galaxy S24, 256 ГБ', rub(75590), 'след. 15 дек.')}
    ${band('m-appl', 'Лейла Мальсагова', 'Пылесос Dyson V12', rub(55430), 'след. 15 дек.')}
    ${band('m-appl', 'Руслан Галаев', 'Стиральная машина LG', rub(22054), 'сегодня')}
    ${band('m-phone', 'Мадина Ахильгова', 'Samsung Galaxy S24', rub(83089), 'след. 18 нояб.')}
    ${band('m-furn', 'Ольга Савченко', 'Шкаф-купе «Лофт», 2,4 м', rub(36800), 'след. 20 нояб.')}
    ${band('m-phone', 'Залина Хамхоева', 'AirPods Pro 2', rub(19274), 'след. 16 дек.')}
    ${band('m-furn', 'Хава Аушева', 'Диван-кровать «Милан»', rub(41300), 'сегодня')}
    <article class="wcard m-appl full">
      <a href="4-contract.html">
      <div class="head"><div><div class="n">Ислам Котиев</div><div class="p">Холодильник Samsung RS62</div></div><span class="chip brass">платит сегодня</span></div>
      <div class="mid">
        <div><div class="lbl">Осталось</div><div class="big num">96${NB}000<span class="cur">₽</span></div></div>
        <div class="nx"><div class="lbl">Сегодня</div><div class="v num">${rub(12000)}</div></div>
      </div>
      <div class="ticks"><i class="paid"></i><i class="paid"></i><i class="now"></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      </a>
    </article>
  </div>
  <a class="more" href="#">Ещё 6 и закрытые ${ic('chevR', 16, 1.8)}</a>

  <div class="sh"><h2>Ждут подтверждения</h2><span class="meta">3</span></div>
  <section class="pend">
    <div class="prow"><div class="l"><div class="n">Марьям Оздоева</div><div class="p">Холодильник Bosch · ждёт подписи</div></div><div class="a num">${rub(132949)}</div></div>
    <div class="prow"><div class="l"><div class="n">Адам Газиков</div><div class="p">Samsung Galaxy S24 · нет взноса</div></div><div class="a num">${rub(83089)}</div></div>
    <div class="prow"><div class="l"><div class="n">Лидия Петрова</div><div class="p">Xiaomi Redmi Note 13 · ждёт подписи</div></div><div class="a num">${rub(23177)}</div></div>
  </section>
</main>
${dock('cards')}
`);

// ---------- 4. CONTRACT ----------
const contractCSS = `
.nav{display:flex;align-items:center;justify-content:space-between;padding:18px 0 14px}
.nav .t{font-size:14px;color:var(--tx2);letter-spacing:.04em}
.edges{position:relative;height:22px}
.edges i{position:absolute;left:0;right:0;height:22px;border-radius:14px 14px 0 0}
.edges i:nth-child(1){top:0;margin:0 26px;background:#1e2533;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.edges i:nth-child(2){top:10px;margin:0 13px;background:#262230;box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.pulled{display:flex;flex-direction:column;padding:18px 18px 16px;border-radius:18px;
  box-shadow:0 -8px 20px -8px rgba(0,0,0,.8),0 34px 50px -22px rgba(0,0,0,.95),inset 0 1px 0 rgba(242,145,127,.40)}
.pulled .head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.pulled .n{font-size:19px;font-weight:500;letter-spacing:-.015em}
.pulled .p{font-size:13.5px;color:#cfb2ad;margin-top:3px}
.pulled .lbl{font-size:12.5px;margin-top:26px;margin-bottom:6px}
.pulled .big{font-size:46px;font-weight:250;letter-spacing:-.03em;line-height:1}
.pulled .big .cur{font-size:26px;margin-left:4px;color:#cfb2ad}
.pulled .of{font-size:13px;color:#cfb2ad;margin:6px 0 14px}
.pulled .foot{display:flex;justify-content:space-between;align-items:center;margin-top:16px;font-size:11.5px;letter-spacing:.12em;color:#b8958f}
.cta{margin-top:20px}
.cta .btn{width:100%;height:54px;font-size:16px;border-radius:16px}
.cta .row{display:grid;grid-template-columns:1fr 54px;gap:8px;margin-top:8px}
.cta .row .btn{height:50px;font-size:15px}
.note{margin-top:18px;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.note .q{font-size:15px;margin-top:10px;line-height:1.45}
.note .by{font-size:13px;color:var(--tx2);margin-top:6px}
.sched{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);padding:4px 0}
.srow{display:grid;grid-template-columns:28px 1fr auto;gap:12px;align-items:center;padding:11px 16px}
.srow+.srow{border-top:1px solid var(--line)}
.dot{width:26px;height:26px;border-radius:50%;display:grid;place-items:center}
.dot.ok{background:rgba(147,201,165,.14);color:var(--sage)}
.dot.bad{background:rgba(242,145,127,.15);color:var(--coral)}
.dot.next{box-shadow:inset 0 0 0 1.5px var(--brass)}
.dot.wait{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.18)}
.srow .d{font-size:15px;font-weight:500}
.srow .s{font-size:12.5px;color:var(--tx2);margin-top:2px}
.srow .s.cr{color:var(--coral)}
.srow .a{font-size:15px;font-weight:500;text-align:right}
.srow.mut .d,.srow.mut .a{color:var(--tx2);font-weight:400}
.hist .srow{grid-template-columns:1fr auto}
.who{display:flex;align-items:center;gap:12px;border-radius:var(--r);padding:14px 16px;background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.who .av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:600;font-size:14px;background:rgba(220,187,130,.13);color:var(--brass)}
.who .l{flex:1}
.who .n{font-size:15px;font-weight:500}
.who .p{font-size:13px;color:var(--tx2);margin-top:2px}
`;

const contract = page('Договор Т-000017', contractCSS, `
<main class="page">
  <div class="nav">
    <a class="iconbtn" href="3-clients.html" aria-label="Назад">${ic('back', 20, 1.8)}</a>
    <span class="t">Т-000017</span>
    <button class="iconbtn" aria-label="Ещё действия">${ic('more', 20)}</button>
  </div>
  <div class="edges" aria-hidden="true"><i></i><i></i></div>
  <article class="wcard m-late pulled">
    <div class="head"><div><div class="n">Беслан Цечоев</div><div class="p">Диван угловой «Верона»</div></div><span class="chip coral">${ic('alert', 13, 2)}10 дн.</span></div>
    <div class="lbl">Осталось</div>
    <div class="big num">30${NB}000<span class="cur">₽</span></div>
    <div class="of">из ${rub(48000)} · следующий 5 декабря</div>
    <div class="ticks"><i class="paid"></i><i class="paid"></i><i class="late"></i><i></i><i></i><i></i><i></i></div>
    <div class="foot"><span>ВЗЯЛ 6 СЕНТЯБРЯ</span><span>Т-000017</span></div>
  </article>

  <div class="cta">
    <button class="btn btn-brass">${ic('ruble', 19, 1.9)}Принять ${rub(6000)}</button>
    <div class="row">
      <button class="btn btn-glass">${ic('chat', 18)}Напомнить в WhatsApp</button>
      <button class="btn btn-glass" aria-label="Позвонить">${ic('phone', 19)}</button>
    </div>
  </div>

  <section class="note">
    <span class="chip amber">Платит тяжело</span>
    <p class="q">«Задержали зарплату, обещал до 20-го»</p>
    <p class="by">Ибрагим Мальсагов, сегодня в 11:20</p>
  </section>

  <div class="sh"><h2>График</h2><span class="meta">взнос + 6 × ${rub(6000)}</span></div>
  <section class="sched">
    <div class="srow"><span class="dot ok">${ic('check', 14, 2.2)}</span><div><div class="d">6 сентября</div><div class="s">взнос, наличными</div></div><div class="a num">${rub(12000)}</div></div>
    <div class="srow"><span class="dot ok">${ic('check', 14, 2.2)}</span><div><div class="d">5 октября</div><div class="s">оплачен 9 октября</div></div><div class="a num">${rub(6000)}</div></div>
    <div class="srow"><span class="dot bad">${ic('alert', 13, 2)}</span><div><div class="d">5 ноября</div><div class="s cr">не оплачен, 10 дней</div></div><div class="a num coral">${rub(6000)}</div></div>
    <div class="srow"><span class="dot next"></span><div><div class="d">5 декабря</div><div class="s">следующий</div></div><div class="a num">${rub(6000)}</div></div>
    <div class="srow mut"><span class="dot wait"></span><div><div class="d">5 января</div></div><div class="a num">${rub(6000)}</div></div>
    <div class="srow mut"><span class="dot wait"></span><div><div class="d">5 февраля</div></div><div class="a num">${rub(6000)}</div></div>
    <div class="srow mut"><span class="dot wait"></span><div><div class="d">5 марта</div></div><div class="a num">${rub(6000)}</div></div>
  </section>

  <div class="sh"><h2>Принятые деньги</h2><span class="meta"><b class="num">${rub(18000)}</b></span></div>
  <section class="sched hist">
    <div class="srow"><div><div class="d">9 октября</div><div class="s">перевод на карту · Ибрагим М.</div></div><div class="a num">${rub(6000)}</div></div>
    <div class="srow"><div><div class="d">6 сентября</div><div class="s">наличные · Ислам К.</div></div><div class="a num">${rub(12000)}</div></div>
  </section>

  <div class="sh"><h2>Покупатель</h2></div>
  <section class="who">
    <span class="av">БЦ</span>
    <div class="l"><div class="n">Беслан Цечоев</div><div class="p num">+7 928 731-40-17 · 3-й договор</div></div>
    ${ic('chevR', 18, 1.8)}
  </section>
</main>
${dock('cards')}
`);

// ---------- 5. MORE ----------
const moreCSS = `
.member{position:relative;aspect-ratio:1.586/1;border-radius:18px;padding:20px;display:flex;flex-direction:column;overflow:hidden;color:#20180c;
  background:radial-gradient(120% 90% at 100% 0%,rgba(255,250,235,.55),transparent 50%),linear-gradient(150deg,#ecd3a4 0%,#cfae74 45%,#a98552 100%);
  box-shadow:0 30px 50px -24px rgba(0,0,0,.95),0 10px 30px -18px rgba(220,187,130,.35),inset 0 1px 0 rgba(255,255,255,.6)}
.member .shop{font-size:22px;font-weight:500;letter-spacing:-.02em}
.member .role{font-size:14px;color:#4a3a20;margin-top:4px}
.member .bot{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end}
.member .k{font-size:12px;color:#5a4626}
.member .v{font-size:20px;font-weight:500;letter-spacing:-.01em;margin-top:3px}
.member .chipm{width:40px;height:30px;border-radius:7px;background:linear-gradient(135deg,#f3e2bf,#bf9c62);box-shadow:inset 0 0 0 1px rgba(70,50,20,.25)}
.quick{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:20px}
.q{display:flex;flex-direction:column;align-items:center;gap:9px;padding:14px 6px 12px;border-radius:var(--r);background:var(--s1);font-size:13px;font-weight:500;text-align:center;line-height:1.25;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.q .ib{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);color:var(--tx)}
.q.main .ib{background:linear-gradient(170deg,#e9cc95,#c39f63);color:#1b140a;box-shadow:0 8px 16px -8px rgba(220,187,130,.6),inset 0 1px 0 rgba(255,255,255,.5)}
.group{border-radius:var(--r);background:var(--s1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.grow{display:flex;align-items:center;gap:14px;padding:13px 14px 13px 16px}
.grow+.grow{border-top:1px solid var(--line)}
.grow .gi{color:var(--brass);flex:none;display:grid}
.grow .l{flex:1;min-width:0}
.grow .n{font-size:15px;font-weight:500}
.grow .p{font-size:13px;color:var(--tx2);margin-top:2px}
.grow .ch{color:var(--tx3);display:grid}
.grow .badge{min-width:22px;height:22px;border-radius:11px;padding:0 7px;display:grid;place-items:center;background:var(--brass);color:#1b140a;font-size:12px;font-weight:600}
.ver{text-align:center;color:var(--tx3);font-size:12.5px;margin-top:22px}
`;

const grow = (icon, n, p, extra = '') => `<a class="grow" href="#"><span class="gi">${ic(icon, 21)}</span><span class="l"><div class="n">${n}</div>${p ? `<div class="p">${p}</div>` : ''}</span>${extra}<span class="ch">${ic('chevR', 17, 1.8)}</span></a>`;

const more = page('Ещё', moreCSS, `
<main class="page">
  <header class="top"><div><h1>Ещё</h1></div></header>
  <section class="member" aria-label="Магазин">
    <div class="shop">Электроника Назрань</div>
    <div class="role">Тимур Евлоев · владелец</div>
    <div class="bot">
      <div><div class="k">У покупателей</div><div class="v num">${rub(1284600)}</div></div>
      <span class="chipm" aria-hidden="true"></span>
    </div>
  </section>

  <nav class="quick">
    <a class="q main" href="#"><span class="ib">${ic('filePlus', 21)}</span>Новая рассрочка</a>
    <a class="q" href="#"><span class="ib">${ic('ruble', 21, 1.9)}</span>Принять платёж</a>
    <a class="q" href="#"><span class="ib">${ic('userPlus', 21)}</span>Новый клиент</a>
  </nav>

  <div class="sh"><h2>Деньги</h2></div>
  <section class="group">
    ${grow('wallet', 'Касса', `сегодня 16 платежей · <span class="num">${rub(114303)}</span>`)}
    ${grow('calc', 'Калькулятор', 'посчитать платёж для покупателя')}
    ${grow('chart', 'Отчёты', `ноябрь: собрано <span class="num">${rub(1912400)}</span>`)}
  </section>

  <div class="sh"><h2>Магазин</h2></div>
  <section class="group">
    ${grow('box', 'Товары', '148 позиций в витрине')}
    ${grow('percent', 'Варианты рассрочки', '3, 6, 10 и 12 месяцев')}
    ${grow('users', 'Сотрудники', '4 человека')}
    ${grow('chat', 'WhatsApp и витрина', 'заявки приходят сюда')}
  </section>

  <div class="sh"><h2>Настройки</h2></div>
  <section class="group">
    ${grow('sliders', 'Магазин и реквизиты', '')}
    ${grow('shield', 'Вход и безопасность', '')}
  </section>
  <p class="ver">Рассрочка · Назрань</p>
</main>
${dock('grid')}
`);

const files = { '1-today': today, '2-applications': applications, '3-clients': clients, '4-contract': contract, '5-more': more };
for (const [k, v] of Object.entries(files)) writeFileSync(`${OUT}/${k}.html`, v);
console.log('built', Object.keys(files).length);
