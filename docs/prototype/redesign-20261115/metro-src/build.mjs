// Generator for the "Кольцевая" (metro map) redesign of the store cabinet.
// Writes five self-contained HTML screens into /tmp/redesign-out3/metro/.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = '/tmp/redesign-out3/metro';
mkdirSync(OUT, { recursive: true });

/* ---------- formatting ---------- */
const rub = (n) => `${n.toLocaleString('ru-RU').replace(/\s/g, ' ')} ₽`;
const money = (n, cls = '') => `<span class="num ${cls}">${n.toLocaleString('ru-RU').replace(/\s/g, ' ')}<span class="rub"> ₽</span></span>`;

/* ---------- line palette (Moscow metro line colours; red is reserved for "closed") ---------- */
const L = {
  green: { c: '#0A7F43', t: '#fff' },
  blue: { c: '#0252A2', t: '#fff' },
  sky: { c: '#22A6E0', t: '#121314' },
  brown: { c: '#8D5B2D', t: '#fff' },
  orange: { c: '#F07E24', t: '#121314' },
  purple: { c: '#943E90', t: '#fff' },
  yellow: { c: '#FFD702', t: '#121314' },
  lime: { c: '#9BC53D', t: '#121314' },
  teal: { c: '#6FB7B7', t: '#121314' },
  pink: { c: '#DE64A1', t: '#121314' },
  grey: { c: '#9A9FAD', t: '#121314' },
};
const bullet = (line, label, size = 30) =>
  `<span class="bullet" style="--b:${L[line].c};--bt:${L[line].t};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.44)}px">${label}</span>`;

/* ---------- icons (authored, 24 grid, 2px stroke) ---------- */
const I = {
  phone: '<path d="M6.6 3.5h2.6l1.6 4.3-2 1.3a11.5 11.5 0 0 0 6.1 6.1l1.3-2 4.3 1.6v2.6a2 2 0 0 1-2.1 2A16 16 0 0 1 4.6 5.6a2 2 0 0 1 2-2.1z"/>',
  chat: '<path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.4-4.2a8.5 8.5 0 1 1 15.6-4.7z"/><path d="M9 9.5c0 2.8 2.7 5.5 5.5 5.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<path d="M4 7.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2h10"/><path d="M15.5 14h1.5"/>',
  userPlus: '<circle cx="9.5" cy="8" r="3.8"/><path d="M3 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/>',
  docPlus: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M12 11v6M9 14h6"/>',
  exit: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9.5 16.5L5 12l4.5-4.5"/><path d="M5 12h10"/>',
  chev: '<path d="M9.5 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  sort: '<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M13 6h8M13 11h6M13 16h4"/>',
};
const icon = (name, size = 22, extra = '') =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${I[name]}</svg>`;

/* closed-station marker: red disc with a white bar (no entry) */
const closedMark = (size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--closed)"/><rect x="5.5" y="9.6" width="13" height="4.8" rx="1" fill="#fff"/></svg>`;
const interchangeMark = (size = 22, inner = 'var(--ink)') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#fff" stroke="var(--ink)" stroke-width="4.5"/><circle cx="12" cy="12" r="3" fill="${inner}"/></svg>`;

/* ---------- shared CSS ---------- */
const CSS = `
:root{
  --paper:#F4F1E9; --surface:#FFFFFF; --ink:#121314; --ink-2:#3A3934; --muted:#5E5A51;
  --rule:#DDD7CA; --rule-soft:#ECE7DC; --closed:#CC2A22; --closed-ink:#A61F18; --closed-bg:#FBEAE6;
  --board:#17191C; --board-rule:#2B2E33; --amber:#FFB619; --board-dim:#B9B4A8;
  --ring:#8D5B2D;
  --font:'Golos Text',system-ui,-apple-system,'Segoe UI',sans-serif;
  --r:14px; --r-btn:12px;
  --shadow:0 1px 2px rgba(18,19,20,.06),0 8px 20px -10px rgba(18,19,20,.18);
}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--paper)}
body{width:390px;margin:0 auto;font-family:var(--font);color:var(--ink);background:var(--paper);font-size:15px;line-height:1.4;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
::selection{background:var(--amber);color:var(--ink)}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
:focus-visible{outline:3px solid var(--amber);outline-offset:2px;border-radius:6px}
.num{font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-.01em}
.rub{font-weight:600}
.muted{color:var(--muted)}
.ic{flex:none;display:block}

/* Unimark signage band */
.band{position:relative;background:var(--ink);color:#fff;padding:26px 16px 18px}
.band::before{content:"";position:absolute;left:0;right:0;top:9px;height:2px;background:#fff}
.band-row{display:flex;align-items:center;gap:12px}
.band h1{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.band .sub{color:#C4C0B6;font-size:14px;margin-top:5px}
.band .grow{flex:1;min-width:0}

.bullet{display:inline-grid;place-items:center;border-radius:50%;background:var(--b);color:var(--bt);font-weight:800;letter-spacing:-.02em;flex:none;font-variant-numeric:tabular-nums}

.wrap{padding:0 16px}
.sec{margin-top:28px}
.sec-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.sec-head h2{font-size:19px;font-weight:800;letter-spacing:-.015em;line-height:1.2}
.sec-head .end{margin-left:auto}

.surface{background:var(--surface);border-radius:var(--r);box-shadow:var(--shadow)}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:52px;padding:0 18px;border-radius:var(--r-btn);font-weight:700;font-size:16px;white-space:nowrap;transition:transform .15s cubic-bezier(.2,.8,.2,1),background .15s}
.btn:active{transform:scale(.98)}
.btn-primary{background:var(--ink);color:#fff}
.btn-primary:hover{background:#2A2B2D}
.btn-outline{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 2px var(--ink)}
.btn-quiet{background:var(--rule-soft);color:var(--ink)}
.btn-sm{height:44px;font-size:15px;padding:0 14px}
.icon-btn{width:52px;height:52px;border-radius:var(--r-btn);display:grid;place-items:center;background:var(--surface);box-shadow:inset 0 0 0 2px var(--ink);flex:none}
.icon-btn.sm{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--rule)}
.row{display:flex;align-items:center;gap:10px}

/* bottom navigation as a metro line */
nav.metro{position:sticky;bottom:0;margin-top:32px;background:var(--surface);box-shadow:0 -1px 0 var(--rule),0 -10px 24px -18px rgba(18,19,20,.35);padding:12px 6px 20px;z-index:5}
.metro .inner{position:relative}
.metro .track{position:absolute;left:12.5%;right:12.5%;top:8px;height:6px;background:var(--ink);border-radius:3px}
.metro ul{list-style:none;display:grid;grid-template-columns:repeat(4,1fr);position:relative}
.metro a{display:flex;flex-direction:column;align-items:center;gap:7px;color:var(--ink-2);font-size:13px;font-weight:600;min-height:52px}
.metro .st{width:18px;height:18px;border-radius:50%;background:#fff;border:4px solid var(--ink);margin-top:2px}
.metro .on .st{width:28px;height:28px;border-width:6px;margin-top:-3px;box-shadow:0 0 0 3px #fff}
.metro .on{color:var(--ink);font-weight:800}
.metro .on .lbl{margin-top:-5px}
.metro .lbl{display:flex;align-items:center;gap:5px}
.metro .cnt{display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:var(--amber);color:var(--ink);font-size:12px;font-weight:800}
`;

const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400..900&family=Doto:wght@800..900&display=swap" rel="stylesheet">`;

const page = (title, css, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title} · Кольцевая</title>${FONTS}
<style>${CSS}${css}</style></head>
<body>${body}</body></html>`;

const nav = (active) => {
  const items = [
    ['today', 'Сегодня', '1-today.html'],
    ['apps', 'Заявки', '2-applications.html', 3],
    ['clients', 'Клиенты', '3-clients.html'],
    ['more', 'Ещё', '5-more.html'],
  ];
  return `<nav class="metro" aria-label="Разделы"><div class="inner"><div class="track"></div><ul>${items
    .map(
      ([k, label, href, cnt]) =>
        `<li class="${k === active ? 'on' : ''}"><a href="${href}" ${k === active ? 'aria-current="page"' : ''}><span class="st"></span><span class="lbl">${label}${cnt ? `<span class="cnt" aria-label="${cnt} новых">${cnt}</span>` : ''}</span></a></li>`
    )
    .join('')}</ul></div></nav>`;
};

/* =====================================================================
   1. СЕГОДНЯ
   ===================================================================== */
function today() {
  const arrivals = [
    ['Хава А.', 'green', '09:14', 18000],
    ['Адам Г.', 'blue', '10:02', 30000],
    ['Руслан Г.', 'orange', '11:20', 6000],
    ['Зарема Е.', 'purple', '12:47', 25103],
    ['Магомед Б.', 'sky', '13:05', 20200],
    ['Залина Х.', 'pink', '13:45', 15000],
    ['Ислам К.', 'brown', null, 20200],
  ];
  const y = 104, x0 = 22, step = 47.5;
  const xs = arrivals.map((_, i) => x0 + i * step);
  const lastPaid = xs[5];
  let svg = `<svg class="dayline" viewBox="0 0 358 146" width="358" height="146" role="img" aria-label="Линия дня: оплатили 6 из 7, ждём Ислама К.">`;
  svg += `<rect x="4" y="${y - 10}" width="6" height="20" rx="1.5" fill="var(--ink)"/>`;
  svg += `<line x1="7" y1="${y}" x2="${lastPaid}" y2="${y}" stroke="var(--ink)" stroke-width="8"/>`;
  svg += `<line x1="${lastPaid}" y1="${y}" x2="346" y2="${y}" stroke="var(--ink)" stroke-width="8" stroke-dasharray="7 6"/>`;
  svg += `<rect x="346" y="${y - 10}" width="6" height="20" rx="1.5" fill="var(--ink)"/>`;
  arrivals.forEach(([name, line, time], i) => {
    const x = xs[i];
    const next = !time;
    if (next) {
      svg += `<circle cx="${x}" cy="${y}" r="12" fill="#fff" stroke="var(--ink)" stroke-width="5"/><circle cx="${x}" cy="${y}" r="4.5" fill="${L[line].c}"/>`;
    } else {
      svg += `<circle cx="${x}" cy="${y}" r="8.5" fill="${L[line].c}" stroke="#fff" stroke-width="3"/>`;
    }
    const lx = x + 3, ly = y - 19;
    svg += `<text x="${lx}" y="${ly}" transform="rotate(-45 ${lx} ${ly})" font-size="13.5" font-weight="${next ? 800 : 600}" fill="var(--ink)">${name}</text>`;
    svg += `<text x="${x}" y="${y + 31}" text-anchor="middle" font-size="12" font-weight="${next ? 800 : 500}" fill="${next ? 'var(--ink)' : 'var(--muted)'}" style="font-variant-numeric:tabular-nums">${next ? 'ждём' : time}</text>`;
  });
  svg += `</svg>`;

  const overdue = [
    ['blue', '09', 'Ахмед Дзейтов', 'iPhone 15, 128 ГБ', 40, 15000],
    ['purple', '21', 'Мадина Ахильгова', 'Холодильник Haier', 20, 20200],
    ['pink', '33', 'Хадижат Мутальева', 'AirPods Pro 2', 15, 3900],
    ['green', '17', 'Беслан Цечоев', 'Холодильник LG', 10, 6000],
    ['lime', '28', 'Фатима Плиева', 'Пылесос Samsung', 10, 2200],
  ];
  const ovRows = overdue
    .map(
      ([line, no, name, item, days, amt]) => `
      <li class="ov"><a href="4-contract.html" class="ov-main">${bullet(line, no, 30)}
        <span class="ov-txt"><span class="ov-name">${name}</span><span class="ov-item">${item}</span></span>
        <span class="ov-amt">${money(amt)}<span class="ov-days">${days}&nbsp;дн.</span></span></a>
        <button class="icon-btn sm" aria-label="Позвонить: ${name}">${icon('phone', 20)}</button></li>`
    )
    .join('');

  const board = [
    ['сб', '22 нояб', 4, 18400],
    ['сб', '29 нояб', 2, 9600],
    ['сб', '6 дек', 5, 21300],
    ['сб', '13 дек', 3, 12200],
  ];
  const plural = (n) => (n === 1 ? 'платёж' : n < 5 ? 'платежа' : 'платежей');
  const boardRows = board
    .map(
      ([d, date, n, amt]) =>
        `<li><span class="bd-date"><b>${date}</b></span><span class="bd-n">${n} ${plural(n)}</span><span class="bd-amt">${money(amt)}</span></li>`
    )
    .join('');

  const css = `
  .clock{margin-left:auto;text-align:right}
  .clock .digits{display:inline-block;background:#000;border-radius:6px;padding:4px 9px 2px;font-family:'Doto',var(--font);font-weight:900;font-size:27px;line-height:1;color:#FF3B2F;letter-spacing:.02em;font-variant-numeric:tabular-nums;box-shadow:inset 0 0 0 1px #2E2E2E}
  .clock .digits i{font-family:var(--font);font-style:normal;font-weight:800;font-size:22px;position:relative;top:-3px;margin:0 1px}
  .clock .cap{display:block;font-size:12px;color:#C4C0B6;margin-top:5px;line-height:1.2}
  .hero{padding:22px 16px 0}
  .hero .lbl{font-size:15px;font-weight:600;color:var(--muted)}
  .hero .big{font-size:46px;font-weight:800;letter-spacing:-.03em;line-height:1.05;margin-top:4px}
  .hero .big .rub{font-size:30px;font-weight:700;letter-spacing:0}
  .hero .meta{display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;font-size:15px;color:var(--ink-2)}
  .hero .meta b{font-weight:800;color:var(--ink)}
  .dayline{display:block;margin:6px 0 0;overflow:visible}
  .next{margin-top:14px;padding:16px}
  .next .cap{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:var(--ink-2)}
  .next .who{display:flex;align-items:flex-start;gap:12px;margin-top:12px}
  .next .who .t{flex:1;min-width:0}
  .next .name{font-size:21px;font-weight:800;letter-spacing:-.015em;line-height:1.2}
  .next .item{font-size:14px;color:var(--muted);margin-top:2px}
  .next .amt{font-size:23px;font-weight:800;line-height:1.2}
  .next .amt .rub{font-size:17px}
  .next .acts{display:flex;gap:8px;margin-top:16px}
  .next .acts .btn{flex:1}
  .ov-sum{font-size:19px;font-weight:800;color:var(--closed-ink)}
  .ov-sub{font-size:14px;color:var(--muted);margin:-4px 0 12px;display:flex;gap:6px;flex-wrap:wrap}
  .ov-sub b{color:var(--ink);font-weight:700}
  .ovl{list-style:none}
  .ov{display:flex;align-items:center;gap:8px;padding:12px 12px 12px 14px;border-top:1px solid var(--rule-soft)}
  .ov:first-child{border-top:0}
  .ov-main{display:flex;align-items:center;gap:12px;flex:1;min-width:0}
  .ov-txt{flex:1;min-width:0;display:flex;flex-direction:column}
  .ov-name{font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ov-item{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ov-amt{display:flex;flex-direction:column;align-items:flex-end;font-size:16px;font-weight:800}
  .ov-amt .rub{font-weight:600}
  .ov-days{font-size:13px;font-weight:700;color:var(--closed-ink);margin-top:1px}
  .ov-foot{display:flex;gap:8px;padding:12px 14px 14px;border-top:1px solid var(--rule-soft)}
  .ov-foot .btn{flex:1}
  .board{background:var(--board);color:#fff;border-radius:var(--r);padding:16px 16px 6px;box-shadow:var(--shadow)}
  .board .bh{display:flex;align-items:baseline;justify-content:space-between;padding-bottom:12px;border-bottom:2px solid var(--amber)}
  .board .bh h2{font-size:19px;font-weight:800;letter-spacing:-.015em}
  .board .bh .num{font-size:21px;font-weight:800;color:var(--amber)}
  .board .cols{display:grid;grid-template-columns:1fr auto auto;gap:12px;font-size:12px;color:var(--board-dim);padding:10px 0 2px;letter-spacing:.04em}
  .board ul{list-style:none}
  .board li{display:grid;grid-template-columns:1fr auto 104px;gap:12px;align-items:baseline;padding:11px 0;border-top:1px solid var(--board-rule)}
  .board li:first-child{border-top:0}
  .bd-date b{color:var(--amber);font-weight:800;font-size:17px}
  .bd-n{color:var(--board-dim);font-size:14px}
  .bd-amt{text-align:right;font-weight:700;font-size:17px}
  .cash{display:flex;align-items:center;gap:12px;padding:14px 16px;margin-top:12px}
  .cash .t{flex:1}
  .cash b{display:block;font-size:16px;font-weight:700}
  .cash span.s{font-size:14px;color:var(--muted)}
  `;

  const body = `
  <header class="band"><div class="band-row">
    <div class="grow"><h1>Сегодня</h1><div class="sub">суббота, 15&nbsp;ноября</div></div>
    <div class="clock" aria-label="С последней оплаты прошло 47 минут"><span class="digits">00<i>:</i>47</span><span class="cap">с последней оплаты</span></div>
  </div></header>

  <section class="hero" aria-label="Деньги за сегодня">
    <div class="lbl">Пришло сегодня</div>
    <div class="big">${money(114303)}</div>
    <div class="meta"><span>ждём ещё <b class="num">20&nbsp;200&nbsp;₽</b></span><span>план <span class="num">134&nbsp;503&nbsp;₽</span></span></div>
    ${svg}

    <div class="surface next">
      <div class="cap">${interchangeMark(18, L.brown.c)}Следующая станция</div>
      <div class="who">${bullet('brown', '05', 34)}
        <div class="t"><div class="name">Ислам Котиев</div><div class="item">Холодильник Haier, платёж 3&nbsp;из&nbsp;10</div></div>
        <div class="amt">${money(20200)}</div></div>
      <div class="acts"><a class="btn btn-primary" href="#">${icon('wallet', 20)}Принять платёж</a>
        <button class="icon-btn" aria-label="Напомнить в WhatsApp">${icon('chat')}</button>
        <button class="icon-btn" aria-label="Позвонить">${icon('phone')}</button></div>
    </div>
  </section>

  <section class="wrap sec" aria-label="Просрочка">
    <div class="sec-head">${closedMark(24)}<h2>Закрытые станции</h2><span class="end ov-sum">${money(47300)}</span></div>
    <div class="ov-sub"><span>5 человек не заплатили в срок:</span><span><b class="num">32&nbsp;300&nbsp;₽</b> до&nbsp;30&nbsp;дней,</span><span><b class="num">15&nbsp;000&nbsp;₽</b> дольше</span></div>
    <div class="surface"><ul class="ovl">${ovRows}</ul>
      <div class="ov-foot"><button class="btn btn-quiet btn-sm">${icon('chat', 20)}Напомнить всем пятерым</button></div></div>
  </section>

  <section class="wrap sec" aria-label="Ближайшие платежи">
    <div class="board">
      <div class="bh"><h2>Табло: придёт</h2>${money(61500)}</div>
      
      <ul>${boardRows}</ul>
    </div>
    <a class="surface cash" href="#">${icon('wallet', 24)}<span class="t"><b>Касса за сегодня</b><span class="s">6 оплат, 1 возврат</span></span><span class="num" style="font-weight:700">${rub(114303)}</span>${icon('chev', 20)}</a>
  </section>
  ${nav('today')}`;
  return page('Сегодня', css, body);
}

/* =====================================================================
   2. ЗАЯВКИ
   ===================================================================== */
function dashedLine(line, n, first, last, unknown = false) {
  const w = 326, y = 16, xA = 8, xB = unknown ? 230 : 318;
  const count = unknown ? 4 : n;
  const st = (xB - xA) / (count - 1);
  let s = `<svg class="proj" viewBox="0 0 ${w} 54" width="${w}" height="54" aria-hidden="true">`;
  s += `<line x1="${xA}" y1="${y}" x2="${xB}" y2="${y}" stroke="${L[line].c}" stroke-width="9"/><line x1="${xA}" y1="${y}" x2="${xB}" y2="${y}" stroke="#fff" stroke-width="3.5"/>`;
  if (unknown) {
    s += `<line x1="${xB}" y1="${y}" x2="318" y2="${y}" stroke="${L[line].c}" stroke-width="5" stroke-dasharray="3 6" stroke-linecap="round" opacity=".6"/>`;
  }
  for (let i = 0; i < count; i++) {
    const x = xA + i * st;
    s += `<circle cx="${x}" cy="${y}" r="6.5" fill="#fff" stroke="${L[line].c}" stroke-width="3.5"/>`;
  }
  s += `<text x="${xA - 2}" y="${y + 30}" font-size="12.5" fill="var(--muted)" font-weight="500">${first}</text>`;
  s += `<text x="${unknown ? 318 : xB + 2}" y="${y + 30}" text-anchor="end" font-size="12.5" fill="var(--muted)" font-weight="500">${last}</text>`;
  return s + `</svg>`;
}

function applications() {
  const cards = [
    {
      line: 'sky', item: 'Телевизор LG 55″ OLED', price: 84990, terms: `12 платежей по&nbsp;<b class="num">7&nbsp;083&nbsp;₽</b>, без взноса`,
      who: 'Мадина Евлоева', phone: '+7&nbsp;938&nbsp;000&#8209;01&#8209;02', src: 'с витрины, сегодня в&nbsp;09:33',
      proj: dashedLine('sky', 12, '15 дек', '15 нояб 2027'), primary: 'Одобрить',
    },
    {
      line: 'yellow', item: 'iPhone 16 Pro, 256 ГБ', price: 139990, terms: `взнос <b class="num">40&nbsp;000&nbsp;₽</b> + 10 по&nbsp;<b class="num">9&nbsp;999&nbsp;₽</b>`,
      who: 'Хава Аушева', phone: '+7&nbsp;928&nbsp;000&#8209;14&#8209;77', src: 'в магазине, вчера в&nbsp;18:10',
      proj: dashedLine('yellow', 11, 'взнос', '15 сент 2027'), primary: 'Одобрить',
    },
    {
      line: 'teal', item: 'Кондиционер до 40&nbsp;000&nbsp;₽', price: null, terms: 'срок обсудим, без взноса',
      quote: '«Нужен до лета, комната 20&nbsp;метров»',
      who: 'Ахмед Дзейтов', phone: '+7&nbsp;938&nbsp;000&#8209;01&#8209;04', src: 'с витрины, 12 нояб в&nbsp;09:33',
      proj: dashedLine('teal', 4, 'первый платёж', 'срок не выбран', true), primary: 'Рассчитать',
    },
  ];
  const html = cards
    .map(
      (c) => `
    <article class="surface app">
      <div class="app-top"><h3>${c.item}</h3>${c.price ? `<span class="app-price">${money(c.price)}</span>` : ''}</div>
      <p class="app-terms">${c.terms}</p>
      ${c.proj}
      ${c.quote ? `<p class="app-quote">${c.quote}</p>` : ''}
      <div class="app-who"><div class="t"><b>${c.who}</b><span class="num">${c.phone}</span><span class="muted">${c.src}</span></div><button class="icon-btn sm" aria-label="Позвонить">${icon('phone', 20)}</button><button class="icon-btn sm" aria-label="WhatsApp">${icon('chat', 20)}</button></div>
      <div class="app-acts"><a class="btn btn-primary" href="#">${c.primary === 'Одобрить' ? icon('check', 20) : ''}${c.primary}</a><button class="btn btn-outline">Отклонить</button></div>
    </article>`
    )
    .join('');

  const css = `
  .tabs{display:flex;gap:8px;padding:18px 16px 0}
  .tab{height:40px;padding:0 13px;border-radius:20px;display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:14px;white-space:nowrap;background:var(--surface);box-shadow:inset 0 0 0 1.5px var(--rule);color:var(--ink-2)}
  .tab.on{background:var(--ink);color:#fff;box-shadow:none}
  .tab .c{font-variant-numeric:tabular-nums;opacity:.75;font-weight:600}
  .legend{display:flex;gap:12px;align-items:center;margin:16px 16px 0;font-size:14px;color:var(--ink-2);line-height:1.35}
  .legend svg{flex:none}
  .apps{display:flex;flex-direction:column;gap:14px;padding:16px 16px 0}
  .app{padding:16px}
  .app-top{display:flex;align-items:baseline;gap:12px;justify-content:space-between}
  .app-top h3{font-size:19px;font-weight:800;letter-spacing:-.015em;line-height:1.2;text-wrap:balance}
  .app-price{font-size:19px;font-weight:800}
  .app-price .rub{font-size:15px}
  .app-terms{font-size:15px;color:var(--ink-2);margin:4px 0 12px}
  .app-terms b{color:var(--ink);font-weight:800}
  .proj{display:block}
  .app-quote{font-size:15px;color:var(--ink);margin-top:4px;font-style:italic}
  .app-who{display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:12px;border-top:1px solid var(--rule-soft)}
  .app-who .t{flex:1;min-width:0;display:flex;flex-wrap:wrap;column-gap:10px;row-gap:1px;font-size:14px}
  .app-who b{font-size:16px;font-weight:700;width:100%}
  .app-acts{display:flex;gap:8px;margin-top:14px;align-items:center}
  .app-acts .btn{flex:1;height:48px;padding:0 12px;font-size:15px}
  .done{margin:28px 16px 0}
  .done h2{font-size:17px;font-weight:800;margin-bottom:10px}
  .done li{list-style:none;display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--rule-soft)}
  .done li:first-child{border-top:0}
  .done .t{flex:1;min-width:0}
  .done .t b{display:block;font-size:15px;font-weight:700}
  .done .t span{font-size:13px;color:var(--muted)}
  .done .rej b{color:var(--muted);text-decoration:line-through;text-decoration-thickness:1.5px}
  .done .st{font-size:13px;font-weight:700;white-space:nowrap}
  `;
  const legendSvg = `<svg width="54" height="14" viewBox="0 0 54 14" aria-hidden="true"><line x1="2" y1="7" x2="52" y2="7" stroke="var(--ink)" stroke-width="7"/><line x1="2" y1="7" x2="52" y2="7" stroke="#fff" stroke-width="2.5"/><circle cx="7" cy="7" r="4.5" fill="#fff" stroke="var(--ink)" stroke-width="2.5"/><circle cx="47" cy="7" r="4.5" fill="#fff" stroke="var(--ink)" stroke-width="2.5"/></svg>`;
  const body = `
  <header class="band"><div class="band-row"><div class="grow"><h1>Заявки</h1><div class="sub">проектируемые линии</div></div></div></header>
  <div class="tabs" role="tablist"><button class="tab on" role="tab" aria-selected="true">Новые <span class="c">3</span></button><button class="tab" role="tab">Одобрены <span class="c">12</span></button><button class="tab" role="tab">Отклонены <span class="c">4</span></button></div>
  <p class="legend">${legendSvg}<span>Полая линия ещё не&nbsp;открыта. Одобрите, и&nbsp;появится договор.</span></p>
  <div class="apps">${html}</div>
  <section class="done"><h2>Решено за неделю</h2>
    <ul class="surface">
      <li>${bullet('purple', '23', 30)}<span class="t"><b>Диван «Честер», угловой</b><span>Лейла Мальсагова, договор 23</span></span><span class="st" style="color:#0A7F43">открыта</span></li>
      <li class="rej"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="none" stroke="var(--muted)" stroke-width="2.5" stroke-dasharray="4 3"/></svg><span class="t"><b>Стиральная машина Bosch</b><span>Руслан Галаев, нет поручителя</span></span><span class="st muted">отклонена</span></li>
    </ul></section>
  ${nav('apps')}`;
  return page('Заявки', css, body);
}

/* =====================================================================
   3. КЛИЕНТЫ
   ===================================================================== */
function strip(line, states, w = 286) {
  // states: p paid, c closed, n next, f future
  const y = 9, xA = 6, xB = w - 8;
  const n = states.length;
  const step = (xB - xA) / (n - 1);
  const col = L[line].c;
  const lastDone = states.reduce((a, s, i) => (s === 'p' ? i : a), -1);
  const done = states.every((s) => s === 'p');
  let s = `<svg class="strip" viewBox="0 0 ${w} 18" width="${w}" height="18" aria-hidden="true">`;
  s += `<line x1="${xA}" y1="${y}" x2="${xB}" y2="${y}" stroke="${col}" stroke-width="4" opacity=".3"/>`;
  if (lastDone >= 0) s += `<line x1="${xA}" y1="${y}" x2="${xA + lastDone * step}" y2="${y}" stroke="${col}" stroke-width="4"/>`;
  states.forEach((st, i) => {
    const x = xA + i * step;
    if (st === 'p') s += `<circle cx="${x}" cy="${y}" r="4.5" fill="${col}"/>`;
    if (st === 'f') s += `<circle cx="${x}" cy="${y}" r="3.8" fill="#fff" stroke="${col}" stroke-width="2"/>`;
    if (st === 'n') s += `<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="var(--ink)" stroke-width="3"/>`;
    if (st === 'c') s += `<circle cx="${x}" cy="${y}" r="7.5" fill="var(--closed)"/><rect x="${x - 4.5}" y="${y - 1.6}" width="9" height="3.2" rx=".6" fill="#fff"/>`;
  });
  if (done) s += `<rect x="${xB + 2}" y="${y - 7}" width="4" height="14" rx="1" fill="${col}"/>`;
  return s + `</svg>`;
}
const S = (str) => str.split('');

function clients() {
  const rows = [
    ['green', '17', 'Беслан Цечоев', 'Холодильник LG GA-B509', 12000, 'closed', '10 дн. просрочки', S('ppcn')],
    ['blue', '09', 'Ахмед Дзейтов', 'iPhone 15, 128 ГБ', 63959, 'closed', '40 дн. просрочки', S('pppcffffff')],
    ['purple', '21', 'Мадина Ахильгова', 'Холодильник Haier Side-by-Side', 83089, 'closed', '20 дн. просрочки', S('ppcffffff')],
    ['pink', '33', 'Хадижат Мутальева', 'AirPods Pro 2', 7800, 'closed', '15 дн. просрочки', S('pppcf')],
    ['lime', '28', 'Фатима Плиева', 'Пылесос Samsung Jet 75', 4400, 'closed', '10 дн. просрочки', S('ppppcf')],
    ['brown', '05', 'Ислам Котиев', 'Холодильник Haier, 3-й из 10', 141400, 'today', 'сегодня 20&nbsp;200&nbsp;₽', S('ppnfffffff')],
    ['orange', '14', 'Лейла Мальсагова', 'Диван «Честер», угловой', 55430, 'ok', 'след. 15 дек', S('pnffffff')],
    ['sky', '11', 'Адам Гагиев', 'iPhone 16 Pro, 256 ГБ', 89990, 'ok', 'след. 18 дек', S('ppppnfffff')],
    ['teal', '02', 'Зарема Евлоева', 'Стиральная машина LG', 22054, 'ok', 'след. 15 февр', S('pppppnff')],
    ['yellow', '08', 'Марьям Оздоева', 'Шкаф-купе «Мадрид»', 0, 'done', 'выплачено 2 нояб', S('pppppp')],
  ];
  const list = rows
    .map(
      ([line, no, name, item, rest, kind, note, st]) => `
    <li><a href="4-contract.html" class="cl">
      ${bullet(line, no, 34)}
      <span class="cl-t"><span class="cl-name">${name}</span><span class="cl-item">${item}</span></span>
      <span class="cl-r">${kind === 'done' ? `<span class="cl-amt muted">0&nbsp;₽</span>` : `<span class="cl-amt">${money(rest)}</span>`}<span class="cl-note ${kind}">${note}</span></span>
      <span class="cl-strip">${strip(line, st)}</span>
    </a></li>`
    )
    .join('');
  const css = `
  .totals{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--rule);margin:0;border-bottom:1px solid var(--rule)}
  .totals div{background:var(--paper);padding:14px 16px}
  .totals div > span{display:block;font-size:13px;color:var(--muted);font-weight:600}
  .totals b{font-size:21px;font-weight:800;letter-spacing:-.02em}
  .totals .red b{color:var(--closed-ink)}
  .find{display:flex;gap:8px;padding:16px 16px 0}
  .search{flex:1;white-space:nowrap;overflow:hidden;display:flex;align-items:center;gap:10px;height:48px;padding:0 14px;border-radius:var(--r-btn);background:var(--surface);box-shadow:inset 0 0 0 1.5px var(--rule);color:var(--muted);font-size:15px}
  .find .btn{height:48px}
  .chips{display:flex;gap:8px;padding:12px 16px 0;overflow-x:auto;scrollbar-width:none}
  .chip{flex:none;height:38px;padding:0 14px;border-radius:19px;display:inline-flex;align-items:center;gap:7px;font-weight:700;font-size:14px;background:var(--surface);box-shadow:inset 0 0 0 1.5px var(--rule);color:var(--ink-2)}
  .chip.on{background:var(--ink);color:#fff;box-shadow:none}
  .chip .c{font-variant-numeric:tabular-nums;font-weight:600;opacity:.8}
  .chip svg{margin-left:-3px}
  .lhead{display:flex;justify-content:space-between;align-items:center;padding:18px 16px 8px;font-size:13px;color:var(--muted);font-weight:600}
  .lhead .sortb{display:inline-flex;align-items:center;gap:6px;color:var(--ink);font-weight:700;font-size:14px}
  .cls{list-style:none;margin:0 16px}
  .cls li{border-top:1px solid var(--rule-soft)}
  .cls li:first-child{border-top:0}
  .cl{display:grid;grid-template-columns:34px 1fr auto;column-gap:12px;row-gap:8px;align-items:center;padding:14px 14px 12px}
  .cl-t{min-width:0;display:flex;flex-direction:column}
  .cl-name{font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cl-item{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cl-r{display:flex;flex-direction:column;align-items:flex-end}
  .cl-amt{font-size:16px;font-weight:800}
  .cl-amt .rub{font-weight:600}
  .cl-note{font-size:13px;color:var(--muted);white-space:nowrap}
  .cl-note.closed{color:var(--closed-ink);font-weight:700}
  .cl-note.today{color:var(--ink);font-weight:700}
  .cl-note.done{color:#0A7F43;font-weight:700}
  .cl-strip{grid-column:2 / 4}
  .strip{display:block;width:100%;height:18px}
  .showall{display:flex;justify-content:center;margin:14px 16px 0}
  `;
  const body = `
  <header class="band"><div class="band-row"><div class="grow"><h1>Клиенты</h1><div class="sub">22 линии в работе</div></div></div></header>
  <div class="totals"><div><span>Осталось получить</span><b>${money(1284600)}</b></div><div class="red"><span>Просрочено</span><b>${money(47300)}</b></div></div>
  <div class="find"><label class="search">${icon('search', 20)}<span>Имя, телефон или №</span></label><a class="btn btn-primary" href="#">${icon('plus', 20)}Новая</a></div>
  <div class="chips"><span class="chip on">Все <span class="c">22</span></span><span class="chip">${closedMark(18)}Просрочка <span class="c">5</span></span><span class="chip">Платят тяжело <span class="c">2</span></span><span class="chip">Выплачены <span class="c">3</span></span></div>
  <div class="lhead"><span>Сначала закрытые станции</span><button class="sortb">${icon('sort', 18)}Порядок</button></div>
  <ul class="cls surface">${list}</ul>
  <div class="showall"><button class="btn btn-outline btn-sm">Показать все 22</button></div>
  ${nav('clients')}`;
  return page('Клиенты', css, body);
}

/* =====================================================================
   4. КАРТОЧКА ДОГОВОРА
   ===================================================================== */
function contract() {
  const G = L.green.c;
  const stops = [
    { kind: 'p', title: 'Взнос, 6 сентября', amt: 4000, note: 'наличными в день покупки' },
    { kind: 'p', title: '6 октября', amt: 6000, note: 'оплачен 15 ноября,<br>опоздание 40&nbsp;дн.', warn: true },
    { kind: 'c', title: '5 ноября', amt: 6000, note: 'не оплачен, 10 дней', act: true },
    { kind: 'n', title: '5 декабря', amt: 6000, note: 'следующий платёж, 3&#8209;й из 3' },
    { kind: 'end', title: 'Конечная', note: 'договор выплачен полностью' },
  ];
  const mark = (k) => {
    if (k === 'p') return `<svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="10.5" fill="${G}" stroke="#fff" stroke-width="3"/><path d="M8.5 13.2l3 3 6-6.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    if (k === 'c') return closedMark(28);
    if (k === 'n') return `<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="11" fill="#fff" stroke="var(--ink)" stroke-width="5"/><circle cx="15" cy="15" r="4" fill="${G}"/></svg>`;
    return `<svg width="34" height="12" viewBox="0 0 34 12"><rect x="0" y="0" width="34" height="12" rx="2" fill="${G}"/></svg>`;
  };
  const stopsHtml = stops
    .map(
      (s) => `
    <li class="stop ${s.kind}"><span class="mk">${mark(s.kind)}</span>
      <div class="sx"><b class="${s.kind === 'c' ? 'red' : ''}">${s.title}</b><span class="${s.kind === 'c' ? 'red' : s.warn ? 'warn' : ''}">${s.note}</span>
      ${s.act ? `<a class="btn btn-primary btn-sm stop-btn" href="#">${icon('wallet', 18)}Принять 6&nbsp;000&nbsp;₽</a>` : ''}</div>
      ${s.amt ? `<span class="sa ${s.kind === 'p' ? 'paid' : ''}">${money(s.amt)}</span>` : ''}</li>`
    )
    .join('');

  const css = `
  .band .hdr{display:flex;align-items:center;gap:10px}
  .band .icon-btn.dk{background:transparent;box-shadow:inset 0 0 0 1.5px #4A4A47;color:#fff;width:44px;height:44px;border-radius:50%}
  .band .ttl{flex:1;min-width:0}
  .band .ttl h1{font-size:22px}
  .band .ttl .sub{margin-top:2px}
  .person{padding:20px 16px 0;display:flex;align-items:flex-start;gap:12px}
  .person .t{flex:1;min-width:0}
  .person h2{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1.15}
  .tag{display:inline-flex;align-items:center;gap:6px;margin-top:8px;height:28px;padding:0 10px;border-radius:14px;background:var(--closed-bg);color:var(--closed-ink);font-size:13px;font-weight:700}
  .tag i{width:8px;height:8px;border-radius:50%;background:var(--closed)}
  .person .acts{display:flex;gap:8px}
  .alert{margin:18px 16px 0;padding:16px;background:var(--surface);border-radius:var(--r);box-shadow:var(--shadow);position:relative;overflow:hidden}
  .alert::before{content:"";position:absolute;inset:0 0 auto 0;height:6px;background:var(--closed)}
  .alert .top{display:flex;gap:12px;align-items:center;margin-top:4px}
  .alert .ttl{font-size:18px;font-weight:800;color:var(--closed-ink)}
  .alert .mid{display:flex;align-items:baseline;justify-content:space-between;margin-top:8px}
  .alert .what{font-size:15px;color:var(--ink-2)}
  .alert .amt{font-size:28px;font-weight:800;color:var(--closed-ink);letter-spacing:-.02em}
  .alert .amt .rub{font-size:20px}
  .alert .btns{display:flex;flex-direction:column;gap:8px;margin-top:14px}
  .alert .btns .btn{width:100%}
  .rest{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:24px 16px 0}
  .rest .lbl{font-size:15px;color:var(--muted);font-weight:600;width:100%}
  .rest .big{font-size:38px;font-weight:800;letter-spacing:-.03em;line-height:1.1}
  .rest .big .rub{font-size:26px}
  .rest .of{font-size:16px;color:var(--ink-2)}
  .goods{display:flex;gap:12px;align-items:center;margin:14px 16px 0;padding:14px 16px}
  .goods .t{flex:1}
  .goods b{display:block;font-size:16px;font-weight:700}
  .goods span{font-size:14px;color:var(--muted)}
  .stops{list-style:none;margin:14px 16px 0;padding:6px 0}
  .stop{position:relative;display:grid;grid-template-columns:52px 1fr auto;column-gap:8px;padding:14px 16px 14px 0}
  .stop::before{content:"";position:absolute;left:22px;width:8px;top:0;bottom:0;background:${G}}
  .stop:first-child::before{top:26px}
  .stop.end::before{bottom:calc(100% - 26px)}
  .stop.n::before, .stop.end::before{background:repeating-linear-gradient(${G} 0 9px,transparent 9px 14px)}
  .stop.c::before{background:linear-gradient(${G} 0 26px,${G} 26px)}
  .mk{position:absolute;left:26px;top:26px;transform:translate(-50%,-50%);display:block;line-height:0}
  .sx{grid-column:2;display:flex;flex-direction:column;min-width:0}
  .sx b{font-size:17px;font-weight:800;line-height:24px}
  .sx span{font-size:14px;color:var(--muted)}
  .sx .red{color:var(--closed-ink)}
  .sx span.red{font-weight:700}
  .sx .warn{color:#8A5A00}
  .stop.end .sx b{color:var(--muted)}
  .stop-btn{margin-top:10px;align-self:flex-start}
  .sa{grid-column:3;font-size:17px;font-weight:800;line-height:24px}
  .sa .rub{font-weight:600}
  .sa.paid{color:var(--muted);font-weight:700}
  .note{margin:28px 16px 0}
  .note .box{padding:16px}
  .note q{display:block;font-size:16px;line-height:1.45;quotes:"«" "»"}
  .note .by{font-size:13px;color:var(--muted);margin-top:8px;display:flex;align-items:center;justify-content:space-between}
  .note .by button{display:inline-flex;align-items:center;gap:6px;color:var(--ink);font-weight:700;font-size:14px;min-height:36px}
  .hist{margin:28px 16px 0}
  .hist li{list-style:none;display:flex;align-items:center;gap:12px;padding:14px 16px;border-top:1px solid var(--rule-soft)}
  .hist li:first-child{border-top:0}
  .hist .t{flex:1;min-width:0}
  .hist .t b{display:block;font-size:16px;font-weight:700}
  .hist .t span{font-size:13px;color:var(--muted)}
  .hist .num{font-weight:800;font-size:16px}
  .links{margin:14px 16px 0}
  .links a{display:flex;align-items:center;gap:12px;padding:16px;border-top:1px solid var(--rule-soft);font-weight:700;font-size:16px}
  .links a:first-child{border-top:0}
  .links a span{flex:1}
  .links a small{display:block;font-weight:500;color:var(--muted);font-size:14px}
  `;
  const body = `
  <header class="band"><div class="hdr">
    <a class="icon-btn dk" href="3-clients.html" aria-label="Назад к клиентам">${icon('back', 22)}</a>
    ${bullet('green', '17', 40)}
    <div class="ttl"><h1>Линия 17</h1><div class="sub">договор от 6 сентября</div></div>
    <button class="icon-btn dk" aria-label="Ещё действия">${icon('more', 22)}</button>
  </div></header>

  <div class="person"><div class="t"><h2>Беслан Цечоев</h2><span class="tag"><i></i>платит тяжело</span></div>
    <div class="acts"><button class="icon-btn sm" aria-label="Позвонить">${icon('phone', 20)}</button><button class="icon-btn sm" aria-label="WhatsApp">${icon('chat', 20)}</button></div></div>

  <section class="alert" aria-label="Просрочка">
    <div class="top">${closedMark(30)}<b class="ttl">Станция закрыта 10&nbsp;дней</b></div><div class="mid"><span class="what">платёж за 5&nbsp;ноября</span><span class="amt">${money(6000)}</span></div>
    <div class="btns"><a class="btn btn-primary" href="#">${icon('wallet', 20)}Принять платёж</a><button class="btn btn-outline">${icon('chat', 20)}Напомнить в WhatsApp</button></div>
  </section>

  <div class="rest"><span class="lbl">Осталось выплатить</span><span class="big">${money(12000)}</span><span class="of">из <span class="num">22&nbsp;000&nbsp;₽</span></span></div>
  <a class="surface goods" href="#"><svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="10" fill="var(--rule-soft)"/><rect x="13" y="8" width="14" height="24" rx="2.5" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M13 17h14M16 12v2.5M16 20v4" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/></svg><span class="t"><b>Холодильник LG GA-B509</b><span>взнос 4&nbsp;000&nbsp;₽ и 3 платежа по&nbsp;6&nbsp;000&nbsp;₽</span></span>${icon('chev', 20)}</a>

  <div class="sec wrap" style="margin-top:28px"><div class="sec-head"><h2>Линия платежей</h2><span class="end muted" style="font-size:14px">2 из 4 оплачены</span></div></div>
  <ol class="stops surface" style="margin-top:0">${stopsHtml}</ol>

  <section class="note"><div class="sec-head"><h2>Почему задержка</h2></div>
    <div class="surface box"><q>Задержали зарплату, обещал заплатить до 20&#8209;го</q>
      <div class="by"><span>Ибрагим Мальсагов, 15 ноября</span><button>${icon('edit', 16)}Изменить</button></div></div></section>

  <section class="hist"><div class="sec-head"><h2>Принятые деньги</h2></div>
    <ul class="surface">
      <li>${icon('wallet', 22)}<span class="t"><b>15 ноября</b><span>перевод на карту, принял Ибрагим М.</span></span><span class="num">${rub(6000)}</span></li>
      <li>${icon('wallet', 22)}<span class="t"><b>6 сентября, взнос</b><span>наличные, принял Ибрагим М.</span></span><span class="num">${rub(4000)}</span></li>
    </ul></section>

  <div class="surface links"><a href="#"><span>Клиент <small>паспорт, адрес, поручитель</small></span>${icon('chev', 20)}</a><a href="#"><span>Условия <small>график, наценка</small></span>${icon('chev', 20)}</a></div>
  ${nav('clients')}`;
  return page('Договор 17', css, body);
}

/* =====================================================================
   5. ЕЩЁ — схема магазина
   ===================================================================== */
function more() {
  const cx = 179, cy = 104, r = 58;
  const d = r * Math.SQRT1_2;
  const W = 358, H = 486;
  const O = L.orange.c, Gr = L.green.c, B = L.blue.c, P = L.purple.c;
  const st = (x, y, color) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${color}" stroke-width="4"/>`;
  const term = (x, y, color, vertical = true) =>
    vertical ? `<rect x="${x - 11}" y="${y - 4}" width="22" height="8" rx="2" fill="${color}"/>` : `<rect x="${x - 4}" y="${y - 11}" width="8" height="22" rx="2" fill="${color}"/>`;
  const lbl = (x, y, text, anchor = 'start', sub = '') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="16" font-weight="700" fill="var(--ink)">${text}</text>` +
    (sub ? `<text x="${x}" y="${y + 18}" text-anchor="${anchor}" font-size="13" font-weight="500" fill="var(--muted)">${sub}</text>` : '');
  const lineTag = (x, y, text, color, txt, anchor = 'start') => {
    const w = text.length * 7.6 + 18;
    const rx = anchor === 'start' ? x : x - w;
    return `<rect x="${rx}" y="${y - 12}" width="${w}" height="24" rx="12" fill="${color}"/><text x="${rx + w / 2}" y="${y + 4.5}" text-anchor="middle" font-size="13" font-weight="800" fill="${txt}">${text}</text>`;
  };
  // geometry
  const swA = [cx - d, cy + d], swB = [34, cy + d + (cx - d - 34)];
  const seA = [cx + d, cy + d], seB = [W - 34, cy + d + (cx - d - 34)];
  const colTop = swB[1];
  let s = `<svg class="map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Схема разделов магазина">`;
  // West: Люди
  s += `<path d="M${cx - r} ${cy} H 24" stroke="${B}" stroke-width="9" fill="none"/>` + term(24, cy, B, false) + st(64, cy, B);
  s += lbl(18, cy - 22, 'Сотрудники');
  // East: Настройки
  s += `<path d="M${cx + r} ${cy} H ${W - 24}" stroke="${P}" stroke-width="9" fill="none"/>` + term(W - 24, cy, P, false) + st(W - 64, cy, P);
  s += lbl(W - 18, cy - 22, 'Настройки', 'end');
  // SW: Деньги
  const y1 = colTop + 44, y2 = y1 + 70, y3 = y2 + 70;
  s += `<path d="M${swA[0]} ${swA[1]} L ${swB[0]} ${swB[1]} V ${y3}" stroke="${O}" stroke-width="9" fill="none" stroke-linejoin="round"/>`;
  s += st(34, y1, O) + st(34, y2, O) + term(34, y3, O);
  s += lbl(54, y1 + 6, 'Касса', 'start', '6 оплат сегодня') + lbl(54, y2 + 6, 'Калькулятор', 'start', 'расчёт рассрочки') + lbl(54, y3 + 6, 'Отчёты', 'start', 'за месяц и год');
  // SE: Товары
  s += `<path d="M${seA[0]} ${seA[1]} L ${seB[0]} ${seB[1]} V ${y3}" stroke="${Gr}" stroke-width="9" fill="none" stroke-linejoin="round"/>`;
  s += st(W - 34, y1, Gr) + st(W - 34, y2, Gr) + term(W - 34, y3, Gr);
  s += lbl(W - 54, y1 + 6, 'Товары', 'end', '148 позиций') + lbl(W - 54, y2 + 6, 'Варианты', 'end', 'рассрочки') + lbl(W - 54, y3 + 6, 'WhatsApp', 'end', 'и город');
  // line tags at the bends
  s += lineTag(swB[0] + 16, swB[1] - 4, 'Деньги', O, 'var(--ink)');
  s += lineTag(seB[0] - 16, seB[1] - 4, 'Магазин', Gr, '#fff', 'end');
  s += lineTag(30, cy + 26, 'Люди', B, '#fff');
  s += lineTag(W - 30, cy + 26, 'Система', P, '#fff', 'end');
  // ring
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--paper)" stroke="var(--ring)" stroke-width="12"/>`;
  [[cx - r, cy], [cx + r, cy], swA, seA].forEach(([x, y]) => (s += `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="var(--ink)" stroke-width="4"/>`));
  s += `<text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">Электроника</text>`;
  s += `<text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">Назрань</text>`;
  s += `<text x="${cx}" y="${cy - r - 18}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--muted)">Вы владелец</text>`;
  s += `</svg>`;

  const css = `
  .qa{padding:20px 16px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
  .qa .btn{height:56px;padding:0 10px;font-size:15px;gap:7px}
  .qa .wide{grid-column:1 / 3;font-size:17px;height:60px}
  .maphead{display:flex;align-items:baseline;justify-content:space-between;margin:30px 16px 0}
  .maphead h2{font-size:19px;font-weight:800;letter-spacing:-.015em}
  .maphead span{font-size:13px;color:var(--muted)}
  .map{display:block;margin:0 auto}
  .exit{display:flex;align-items:center;gap:12px;margin:8px 16px 0;padding:14px 16px;font-weight:700;font-size:16px}
  .exit .sign{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--ink);color:#fff}
  .exit > span:not(.sign){flex:1}
  .exit small{display:block;font-weight:500;color:var(--muted);font-size:13px}
  .who{display:flex;gap:12px;align-items:center}
  `;
  const body = `
  <header class="band"><div class="band-row"><div class="grow"><h1>Ещё</h1><div class="sub">схема магазина</div></div>
    <div class="who"><span class="bullet" style="--b:var(--ring);--bt:#fff;width:40px;height:40px;font-size:15px">ИМ</span></div></div></header>
  <div class="qa">
    <a class="btn btn-primary wide" href="#">${icon('docPlus', 22)}Новая рассрочка</a>
    <a class="btn btn-outline" href="#">${icon('wallet', 20)}Принять платёж</a>
    <a class="btn btn-outline" href="#">${icon('userPlus', 20)}Новый клиент</a>
  </div>
  <div class="maphead"><h2>Все разделы</h2><span>нажмите на станцию</span></div>
  ${s}
  <a class="surface exit" href="#"><span class="sign">${icon('exit', 20)}</span><span>Выход в город<small>выйти из кабинета</small></span>${icon('chev', 20)}</a>
  ${nav('more')}`;
  return page('Ещё', css, body);
}

const files = {
  '1-today.html': today(),
  '2-applications.html': applications(),
  '3-clients.html': clients(),
  '4-contract.html': contract(),
  '5-more.html': more(),
};
for (const [f, html] of Object.entries(files)) writeFileSync(`${OUT}/${f}`, html);
console.log('built', Object.keys(files).join(', '));
