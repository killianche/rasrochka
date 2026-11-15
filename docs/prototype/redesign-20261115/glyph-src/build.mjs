// «Глиф» — прототип кабинета магазина рассрочки в эстетике Nothing.
// Генерирует пять самодостаточных HTML-экранов (шрифты вшиты) в /tmp/redesign-out4/glyph/.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const OUT = '/tmp/redesign-out4/glyph';
const FD = '/tmp/redesign-tools4/glyph/fonts';
mkdirSync(OUT, { recursive: true });

/* ---------- шрифты ---------- */
const b64 = (f) => readFileSync(`${FD}/${f}`).toString('base64');
const R_LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const R_CYR = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
const R_EXT = 'U+0100-02BA,U+20A0-20AB,U+20AD-20C4';
const face = (fam, file, range, w = '100 900') =>
  `@font-face{font-family:'${fam}';src:url(data:font/woff2;base64,${b64(file)}) format('woff2');font-weight:${w};font-display:block;unicode-range:${range}}`;
const FONTS = [
  // Doto — открытый dot-matrix (OFL), только латиница и цифры; ₽ и кириллица берутся из Inter Tight
  `@font-face{font-family:'Doto';src:url(data:font/woff2;base64,${b64('doto-latin.woff2')}) format('woff2');font-weight:100 900;font-display:block;unicode-range:U+0030-0039,U+002B-002E,U+0025,U+003A,U+00A0}`,
  face('Inter Tight', 'intertight-lat.woff2', R_LAT),
  face('Inter Tight', 'intertight-cyr.woff2', R_CYR),
  face('Inter Tight', 'intertight-latext.woff2', R_EXT),
  face('JetBrains Mono', 'jbm-lat.woff2', R_LAT, '400 800'),
  face('JetBrains Mono', 'jbm-cyr.woff2', R_CYR, '400 800'),
].join('\n');

/* ---------- числа ---------- */
const fmt = (n) => n.toLocaleString('ru-RU').replace(/[\s ]/g, ' ');
// крупная сумма точечным шрифтом: группы разрядов — отдельные ячейки, ₽ — из гротеска
const big = (n, cls = '') =>
  `<span class="big ${cls}" aria-label="${fmt(n)} ₽">${fmt(n).split(' ').map((g) => `<span>${g}</span>`).join('')}<i class="cur">₽</i></span>`;
const bigN = (n, cls = '') => `<span class="big ${cls}">${fmt(n).split(' ').map((g) => `<span>${g}</span>`).join('')}</span>`;
const rub = (n, cls = '') => `<span class="n ${cls}">${fmt(n)} ₽</span>`;

/* ---------- собственная точечная матрица 5×7 для кириллических заголовков ---------- */
const M = {
  'А': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  'В': ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  'Г': ['#####', '#....', '#....', '#....', '#....', '#....', '#....'],
  'Д': ['.####', '.#..#', '.#..#', '.#..#', '.#..#', '#####', '#...#'],
  'Е': ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  'Ё': ['.#.#.', '.....', '#####', '#....', '####.', '#....', '#####'],
  'З': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  'И': ['#...#', '#...#', '#..##', '#.#.#', '##..#', '#...#', '#...#'],
  'К': ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  'Л': ['..###', '.#..#', '.#..#', '.#..#', '.#..#', '.#..#', '#...#'],
  'Н': ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  'О': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'С': ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  'Т': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  'Ф': ['..#..', '.###.', '#.#.#', '#.#.#', '.###.', '..#..', '..#..'],
  'Ы': ['#...#', '#...#', '#...#', '###.#', '#.#.#', '#.#.#', '###.#'],
  'Щ': ['#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#####', '....#'],
  'Я': ['.####', '#...#', '#...#', '.####', '..#.#', '.#..#', '#...#'],
  'Й': ['.#.#.', '..#..', '#...#', '#..##', '#.#.#', '##..#', '#...#'],
  'Ш': ['#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#####'],
};
function dotTitle(text, pitch = 5, cls = 'dt') {
  let x = 0;
  const dots = [];
  for (const ch of text) {
    if (ch === ' ') { x += 3; continue; }
    const g = M[ch];
    if (!g) throw new Error(`нет глифа ${ch}`);
    g.forEach((row, y) => [...row].forEach((c, i) => { if (c === '#') dots.push([x + i, y]); }));
    x += 6;
  }
  const w = (x - 1) * pitch;
  const r = (pitch * 0.42).toFixed(2);
  return `<svg class="${cls}" role="img" aria-label="${text}" width="${w}" height="${7 * pitch}" viewBox="0 0 ${w} ${7 * pitch}">${dots
    .map(([cx, cy]) => `<circle cx="${(cx * pitch + pitch / 2).toFixed(1)}" cy="${(cy * pitch + pitch / 2).toFixed(1)}" r="${r}"/>`)
    .join('')}</svg>`;
}

/* ---------- иконки: тонкая монолиния 1.6 ---------- */
const P = {
  phone: '<path d="M6.2 4h2.6l1.4 3.7-1.8 1.1a10.5 10.5 0 0 0 4.8 4.8l1.1-1.8 3.7 1.4v2.6a1.8 1.8 0 0 1-1.9 1.8A13.5 13.5 0 0 1 4.4 5.9 1.8 1.8 0 0 1 6.2 4z"/>',
  wa: '<path d="M12 4a8 8 0 0 0-6.9 12.1L4 20l4-1.1A8 8 0 1 0 12 4z"/><path d="M9.3 9.2c.3 2.4 2.6 4.8 5.3 5.4l.9-1.3-1.6-.8-.7.7c-.9-.4-1.7-1.2-2.1-2.1l.7-.7-.8-1.6z" stroke-width="1.2"/>',
  search: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20 20"/>',
  filter: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  more: '<circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="m9.5 6 6 6-6 6"/>',
  chart: '<path d="M5 19v-7M10 19V6M15 19v-5M20 19V9"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  inbox: '<path d="M4 13.5 6.6 6h10.8l2.6 7.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/><path d="M4 13.5h4.5l1 2h5l1-2H20"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16.2 14.3a4.6 4.6 0 0 1 4.8 5.2"/>',
  box: '<path d="M4 7.8 12 4l8 3.8v8.4L12 20l-8-3.8z"/><path d="m4 7.8 8 3.9 8-3.9M12 11.7V20"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M14.5 10.5h6v4h-6a2 2 0 0 1 0-4zM6 6l9-2.5 1 2.5"/>',
  calc: '<rect x="5.5" y="3.5" width="13" height="17" rx="2.5"/><path d="M8.5 7.5h7"/><circle cx="9" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="9" cy="16" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="16" r=".9" fill="currentColor" stroke="none"/><circle cx="15" cy="16" r=".9" fill="currentColor" stroke="none"/>',
  tag: '<path d="M4 4.5h7l8.5 8.5-6.5 6.5L4.5 11z"/><circle cx="8.3" cy="8.8" r="1.3"/>',
  idcard: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6 16.3a3 3 0 0 1 6 0M14.5 10h3.5M14.5 13.5h2.5"/>',
  logout: '<path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14M10 8l-4 4 4 4M6 12h10"/>',
  check: '<path d="m5.5 12.5 4 4 9-9.5"/>',
  userplus: '<circle cx="10" cy="8.5" r="3.4"/><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>',
  docplus: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5M12 11v6M9 14h6"/>',
  rub: '<path d="M9 20V4.5h4.6a3.8 3.8 0 0 1 0 7.6H6.5M6.5 15.8h8"/>',
  info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none"/>',
  pin: '<path d="M12 20.5s6-5.6 6-10.5a6 6 0 0 0-12 0c0 4.9 6 10.5 6 10.5z"/><circle cx="12" cy="10" r="2.2"/>',
  bell: '<path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.5 1.5h-13zM10.3 20.5h3.4"/>',
  undo: '<path d="M9 8 5 12l4 4"/><path d="M5 12h9a5 5 0 0 1 0 10h-2"/>',
  sort: '<path d="M7 5v14M4 16l3 3 3-3M13 7h7M13 12h5M13 17h3"/>',
  x: '<path d="m7 7 10 10M17 7 7 17"/>',
  cash: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 14.5h4"/>',
  arrowR: '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>',
};
const ic = (name, size = 22, cls = '') =>
  `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;

/* ---------- глиф-сегменты ----------
   p — оплачен (горит), o — просрочен (красный, пульсирует), d — срок сегодня (контур, дышит), n — впереди (не горит) */
const strip = (segs, cls = '') => `<span class="strip ${cls}" aria-hidden="true">${[...segs].map((s) => `<i class="s s-${s}"></i>`).join('')}</span>`;
// точечная шкала: lit из total
const dotbar = (lit, total, cls = '') =>
  `<span class="dotbar ${cls}" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < lit ? 'on' : ''}"></i>`).join('')}</span>`;

/* ---------- CSS ---------- */
const CSS = `
${FONTS}
:root{
  --bg:#EEEEEB; --surface:#FFFFFF; --ink:#0D0D0D; --ink-2:#3F3F3C; --muted:#64645F; --line:#E0E0DB; --dot-off:#CFCFC9;
  --night:#0D0D0D; --night-2:#1A1A19; --night-dot:#353533; --night-muted:#A3A39E; --night-line:#2A2A28;
  --signal:#D71921; --signal-glow:#FF3B3B; --signal-soft:#FCEBEB; --signal-line:#F3C3C5;
  --f-dot:'Doto','Inter Tight',sans-serif; --f-text:'Inter Tight',system-ui,sans-serif; --f-mono:'JetBrains Mono','Inter Tight',monospace;
  --r-tile:26px; --pad:16px;
}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg)}
body{width:390px;min-height:844px;margin:0 auto;font-family:var(--f-text);color:var(--ink);font-size:15px;line-height:1.35;
  background:var(--bg) radial-gradient(circle,#00000014 .9px,transparent 1.3px) 0 0/14px 14px;
  padding:0 16px 132px;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums;position:relative;overflow-x:hidden}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.n{white-space:nowrap;font-variant-numeric:tabular-nums}
.big{font-family:var(--f-dot);font-weight:800;white-space:nowrap;display:inline-flex;align-items:baseline;gap:.2em;line-height:1;letter-spacing:0;font-variant-numeric:tabular-nums}
.big .cur{font-family:var(--f-text);font-style:normal;font-weight:600;font-size:.4em;opacity:.62}
.mono{font-family:var(--f-mono);font-size:12px;letter-spacing:.06em;text-transform:uppercase;font-weight:500}
.muted{color:var(--muted)}
.red{color:var(--signal)}
.ic{flex:none;display:block}

/* статус-строка и демо */
.sys{display:flex;justify-content:space-between;align-items:center;height:44px;font-family:var(--f-mono);font-size:13px;font-weight:600}
.sys .demo{font-size:12px;font-weight:500;letter-spacing:.04em;color:var(--muted);display:flex;align-items:center;gap:6px}
.sys .demo b{font-weight:600;color:var(--ink);border:1px solid var(--ink);border-radius:5px;padding:1px 5px}
.batt{display:flex;gap:2px;align-items:center}.batt i{width:3px;height:9px;border-radius:2px;background:var(--ink)}.batt i.off{background:var(--dot-off)}

/* заголовок экрана */
.head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:14px 2px 18px}
.head .t{display:flex;flex-direction:column;gap:10px}
.dt{fill:var(--ink);display:block}
.dt-red{fill:var(--signal)}
.head .sub{font-family:var(--f-mono);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.btn-round{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--surface);border:1px solid var(--line);flex:none}
.btn-pill{height:44px;padding:0 16px;border-radius:22px;display:inline-flex;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--line);font-weight:600;font-size:15px;white-space:nowrap}

/* плитки-виджеты */
.tile{background:var(--surface);border-radius:var(--r-tile);padding:var(--pad);position:relative}
.tile.night{background:var(--night);color:#fff}
.stack{display:flex;flex-direction:column;gap:10px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.lbl{display:flex;align-items:center;gap:8px;font-family:var(--f-mono);font-size:12px;letter-spacing:.07em;text-transform:uppercase;font-weight:500;color:var(--muted)}
.night .lbl{color:var(--night-muted)}
.lbl .sp{flex:1}
.blink{width:8px;height:8px;border-radius:50%;background:var(--signal);flex:none;box-shadow:0 0 0 3px #D7192122;animation:blink 1.4s steps(1,end) infinite}
@keyframes blink{0%{opacity:1}55%{opacity:.18}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}}

/* полоса сегментов (ход выплаты) */
.strip{display:flex;gap:3px;width:100%}
.strip .s{flex:1;height:5px;border-radius:3px;background:var(--dot-off)}
.strip .s-p{background:var(--ink)}
.strip .s-o{background:var(--signal);animation:pulse 1.6s ease-in-out infinite}
.strip .s-d{background:transparent;box-shadow:inset 0 0 0 1.5px var(--ink)}
.strip .s-q{background:repeating-linear-gradient(90deg,var(--dot-off) 0 3px,transparent 3px 6px)}

.dotbar{display:inline-flex;gap:3px;flex-wrap:nowrap}
.dotbar i{width:5px;height:5px;border-radius:50%;background:var(--dot-off)}
.dotbar.red i.on{background:var(--signal)}
.dotbar.ink i.on{background:var(--ink)}

/* кнопки */
.b{height:48px;border-radius:24px;display:inline-flex;align-items:center;justify-content:center;gap:8px;font-weight:600;font-size:16px;padding:0 18px;white-space:nowrap}
.b-ink{background:var(--ink);color:#fff}
.b-line{background:var(--surface);box-shadow:inset 0 0 0 1.5px var(--ink)}
.b-ghost{background:var(--surface);box-shadow:inset 0 0 0 1px var(--line)}
.b-red{background:var(--signal);color:#fff}
.b-full{width:100%}
.ib{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1px var(--line);background:var(--surface);flex:none}

/* нижняя полоса — «задняя панель» */
.dock{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;width:366px;height:74px;border-radius:28px;
  background:rgba(13,13,13,.94);color:#fff;display:grid;grid-template-columns:1fr 1fr 76px 1fr 1fr;align-items:center;padding:0 6px;
  box-shadow:0 10px 30px -12px rgba(0,0,0,.45);z-index:10}
.dock a{display:flex;flex-direction:column;align-items:center;gap:9px;text-decoration:none;color:var(--night-muted);font-size:12.5px;font-weight:500;letter-spacing:.01em;position:relative;padding-top:4px}
.dock a .seg{width:30px;height:5px;border-radius:3px;background:var(--night-dot);position:relative}
.dock a.on{color:#fff;font-weight:600}
.dock a.on .seg{background:#fff;box-shadow:0 0 10px 1px rgba(255,255,255,.55)}
.dock a .seg .nd{position:absolute;right:-12px;top:-3.5px;width:8px;height:8px;border-radius:50%;background:var(--signal-glow);box-shadow:0 0 8px 1px rgba(255,59,59,.8);animation:blink 1.4s steps(1,end) infinite}
.dock a .cnt{position:absolute;top:-14px;right:calc(50% - 30px);font-family:var(--f-mono);font-size:12px;font-weight:600;color:#FF6B6B}
.dock .key{display:flex;flex-direction:column;align-items:center;gap:5px;margin-top:-30px;text-decoration:none;color:#fff;font-size:12.5px;font-weight:600}
.dock .key .dot{width:60px;height:60px;border-radius:50%;background:var(--signal);display:grid;place-items:center;color:#fff;
  box-shadow:0 0 0 5px var(--bg),0 0 22px 2px rgba(215,25,33,.45)}

/* ===== 1. Сегодня ===== */
.hero{padding:18px 16px 16px;overflow:hidden}
.arcbox{position:relative;height:204px;margin:6px 0 0}
.arcbox svg{position:absolute;left:0;top:0}
.arc-off{fill:var(--night-dot)}
.arc-on{fill:#fff}
.arc-tip{fill:#fff;filter:drop-shadow(0 0 5px rgba(255,255,255,.95))}
.arc-tick{fill:#4A4A47}
.arc-center{position:absolute;left:0;right:0;top:66px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
.arc-center .big{font-size:52px;color:#fff;text-shadow:0 0 14px rgba(255,255,255,.35)}
.arc-center .cap{font-family:var(--f-mono);font-size:12px;letter-spacing:.08em;color:var(--night-muted);text-transform:uppercase}
.arc-ends{position:absolute;left:10px;right:0;bottom:0;display:flex;justify-content:space-between;font-family:var(--f-mono);font-size:12px;color:var(--night-muted)}
.hero-foot{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;padding-top:14px;border-top:1px dashed var(--night-line)}
.hero-foot .k{font-family:var(--f-mono);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--night-muted);margin-bottom:4px}
.hero-foot .v{font-size:20px;font-weight:600}
.now{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center}
.now .who{font-weight:600;font-size:17px}
.now .what{font-size:14px;color:var(--muted);margin-top:2px}
.now .amt{font-size:22px;font-weight:600;margin-top:8px}
.od-big{display:flex;align-items:baseline;justify-content:space-between;margin:12px 0 14px}
.od-big .big{font-size:44px;color:var(--signal)}
.od-big .cnt{font-size:14px;color:var(--muted);text-align:right}
.matrix{display:grid;grid-template-columns:repeat(24,8px);gap:5.5px;margin-bottom:12px}
.matrix i{width:8px;height:8px;border-radius:50%}
.matrix .m1{background:var(--signal)}
.matrix .m2{background:transparent;box-shadow:inset 0 0 0 1.6px var(--signal)}
.legend{display:flex;flex-direction:column;gap:6px;font-size:14px}
.legend div{display:flex;align-items:center;gap:8px}
.legend .sw{width:8px;height:8px;border-radius:50%;flex:none}
.legend .sp{flex:1;border-bottom:1px dotted var(--dot-off);transform:translateY(-3px)}
.legend b{font-weight:600}
.queue{margin-top:16px;border-top:1px solid var(--line)}
.queue h3{font-size:17px;font-weight:600;margin:14px 0 4px;display:flex;justify-content:space-between;align-items:center}
.qrow{display:grid;grid-template-columns:1fr auto auto 44px;gap:12px;align-items:center;padding:11px 0;border-bottom:1px solid var(--line)}
.qrow:last-child{border-bottom:0;padding-bottom:0}
.qrow .nm{font-weight:600;font-size:16px}
.qrow .pr{font-size:13px;color:var(--muted);margin-top:1px}
.qrow .days{display:flex;flex-direction:column;align-items:flex-end;gap:5px;font-family:var(--f-mono);font-size:12px;color:var(--signal);font-weight:600}
.qrow .am{font-weight:600;font-size:16px;text-align:right;min-width:68px}
.wk .big{font-size:30px}
.bars{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:14px;align-items:end}
.bars .col{display:flex;flex-direction:column-reverse;align-items:center;gap:4px}
.bars .col i{width:7px;height:7px;border-radius:50%;background:var(--dot-off)}
.bars .col.on i{background:var(--ink)}
.bars .d{font-family:var(--f-mono);font-size:12px;color:var(--muted);text-align:center;margin-top:6px}
.bars .d.on{color:var(--ink);font-weight:600}
.kassa .big{font-size:34px}
.staff{margin-top:12px;display:flex;flex-direction:column;gap:9px}
.staff .r{display:flex;justify-content:space-between;font-size:13px;gap:6px}
.staff .r span:first-child{color:var(--muted)}
.staff .r .n{font-weight:600}
.staff .dotbar{margin-top:5px}
.staff .dotbar i{width:5px;height:5px}

/* ===== 2. Заявки ===== */
.seg-ctl{display:inline-flex;background:var(--surface);border-radius:22px;padding:4px;gap:2px;box-shadow:inset 0 0 0 1px var(--line)}
.seg-ctl span{height:36px;padding:0 16px;border-radius:18px;display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:15px;color:var(--muted);white-space:nowrap}
.seg-ctl span.on{background:var(--ink);color:#fff}
.seg-ctl .c{font-family:var(--f-mono);font-size:12px}
.seg-ctl span.on .c{color:#BDBDB8}
.app{display:flex;flex-direction:column;gap:14px}
.app h2{font-size:21px;font-weight:600;line-height:1.2;letter-spacing:-.01em}
.app .who{font-size:14px;color:var(--muted);margin-top:4px}
.app .who .n{color:var(--ink-2)}
.calc{background:var(--bg);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:12px}
.calc .line{display:flex;align-items:center;justify-content:space-between;gap:10px}
.calc .big{font-size:34px}
.calc .mo{text-align:right}
.calc .mo .v{font-size:20px;font-weight:600;white-space:nowrap}
.calc .mo .k{font-size:13px;color:var(--muted)}
.calc .strip .s{height:7px}
.calc .meta{display:flex;justify-content:space-between;font-family:var(--f-mono);font-size:12px;color:var(--muted);letter-spacing:.04em}
.quote{font-size:22px;font-weight:500;line-height:1.25;letter-spacing:-.01em}
.acts{display:grid;grid-template-columns:44px 44px minmax(0,1fr) minmax(0,1.25fr);gap:6px}
.acts .b{padding:0 10px}
.hint{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--muted);padding:4px 6px}
.hint .blink{animation:none}

/* ===== 3. Клиенты ===== */
.rest{display:flex;flex-direction:column;gap:10px}
.rest .big{font-size:40px;color:#fff;text-shadow:0 0 12px rgba(255,255,255,.3)}
.rest .split{display:flex;gap:3px;margin-top:4px}
.rest .split i{height:8px;border-radius:4px}
.rest .foot{display:flex;justify-content:space-between;font-size:13px;color:var(--night-muted)}
.rest .foot b{color:#fff;font-weight:600}
.rest .foot .rd{color:#FF6B6B}
.search{display:flex;align-items:center;gap:10px;height:50px;border-radius:25px;background:var(--surface);padding:0 6px 0 16px;box-shadow:inset 0 0 0 1px var(--line);color:var(--muted);font-size:15px}
.search .sp{flex:1}
.search .ib{width:38px;height:38px;background:var(--bg);box-shadow:none;color:var(--ink)}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{height:36px;border-radius:18px;padding:0 13px;display:inline-flex;align-items:center;gap:6px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);font-size:14px;font-weight:600;white-space:nowrap}
.chip.on{background:var(--ink);color:#fff;box-shadow:none}
.chip .c{font-family:var(--f-mono);font-size:12px;color:var(--muted)}
.chip.on .c{color:#BDBDB8}
.chip .rd{width:7px;height:7px;border-radius:50%;background:var(--signal)}
.listhead{display:flex;justify-content:space-between;align-items:center;padding:6px 4px 0}
.list{padding:4px 16px}
.cl{padding:14px 0;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:9px}
.cl:last-child{border-bottom:0}
.cl .top{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start}
.cl .nm{font-weight:600;font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cl .pr{font-size:13px;color:var(--muted);margin-top:2px}
.cl .am{font-weight:600;font-size:16px;text-align:right}
.cl .bot{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--muted)}
.cl .bot .r{text-align:right;white-space:nowrap}
.cl.od .bot .r{color:var(--signal);font-weight:600}
.tag{font-family:var(--f-mono);font-size:12px;font-weight:500;letter-spacing:.02em;padding:2px 7px;border-radius:6px;box-shadow:inset 0 0 0 1px var(--line);color:var(--muted);white-space:nowrap;text-transform:none}
.tag.ink{box-shadow:inset 0 0 0 1px var(--ink);color:var(--ink)}
.sect{font-family:var(--f-mono);font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);padding:14px 0 2px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--line)}
.sect.r{color:var(--signal)}
.sect .ln{flex:1}
.showall{margin-top:12px}

/* ===== 4. Договор ===== */
.topbar{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;padding:6px 0 12px}
.topbar .mid{text-align:center;font-family:var(--f-mono);font-size:13px;letter-spacing:.08em;font-weight:600}
.person{display:grid;grid-template-columns:52px 1fr auto;gap:12px;align-items:center}
.ava{width:52px;height:52px;border-radius:50%;background:var(--surface);display:grid;place-items:center;font-weight:600;font-size:17px;box-shadow:inset 0 0 0 1px var(--line);position:relative}
.ava{outline:1.5px dashed var(--signal);outline-offset:3px}
.person .nm{font-size:20px;font-weight:600;letter-spacing:-.01em}
.rate{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:14px;color:var(--ink-2)}
.rate .dotbar i{width:6px;height:6px}
.person .cta{display:flex;gap:8px}
.note{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--muted);margin:12px 0 14px;padding:0 2px}
.note .ic{margin-top:1px}
.glyph{padding:18px 16px 16px}
.glyph .sum{display:flex;align-items:flex-end;justify-content:space-between;margin:10px 0 18px}
.glyph .sum .big{font-size:54px;color:#fff;text-shadow:0 0 14px rgba(255,255,255,.3)}
.glyph .sum .of{font-size:14px;color:var(--night-muted);text-align:right;padding-bottom:6px}
.glyph .sum .of b{display:block;color:#fff;font-weight:600;font-size:16px}
.gseg{display:grid;gap:6px}
.gseg .bar{height:16px;border-radius:8px}
.gseg .bar.p{background:#fff;box-shadow:0 0 12px 1px rgba(255,255,255,.45)}
.gseg .bar.o{background:var(--signal-glow);box-shadow:0 0 14px 2px rgba(255,59,59,.6);animation:pulse 1.6s ease-in-out infinite}
.gseg .bar.nx{background:transparent;box-shadow:inset 0 0 0 1.5px #4A4A47}
.gseg .lab{font-family:var(--f-mono);font-size:12px;color:var(--night-muted);margin-top:8px;display:flex;flex-direction:column;gap:2px}
.gseg .lab b{color:#fff;font-weight:600;font-family:var(--f-text);font-size:14px}
.gseg .lab.o{color:#FF6B6B}
.gseg .lab.o b{color:#FF6B6B}
.glyph .next{display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:14px;border-top:1px dashed var(--night-line);font-size:14px;color:var(--night-muted)}
.glyph .next b{color:#fff;font-weight:600}
.goods{display:flex;align-items:center;gap:12px;padding:12px 16px}
.goods .gi{width:44px;height:44px;border-radius:14px;background:var(--bg);display:grid;place-items:center}
.goods .tx{flex:1}
.goods .tx b{font-weight:600;font-size:16px;display:block}
.goods .tx span{font-size:13px;color:var(--muted)}
.pay{box-shadow:inset 0 0 0 1.5px var(--signal)}
.pay h3{font-size:20px;font-weight:600;margin:10px 0 12px}
.amountf{display:flex;align-items:baseline;gap:8px;padding:10px 0 12px;border-bottom:1.5px dashed var(--dot-off)}
.amountf .big{font-size:50px}
.amountf .caret{width:3px;height:40px;background:var(--signal);border-radius:2px;align-self:center;animation:blink 1.1s steps(1,end) infinite}
.quick{display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin:12px 0}
.qk{border-radius:14px;padding:9px 11px;box-shadow:inset 0 0 0 1px var(--line);display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--muted);white-space:nowrap}
.qk b{color:var(--ink);font-weight:600;font-size:15px}
.qk.on{box-shadow:inset 0 0 0 1.5px var(--ink);background:var(--bg)}
.qk.other{justify-content:center;color:var(--ink);font-weight:600;font-size:14px}
.method{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:14px}
.method span{height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:600;font-size:15px;box-shadow:inset 0 0 0 1px var(--line)}
.method span.on{box-shadow:inset 0 0 0 1.5px var(--ink);background:var(--bg)}
.preview{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--muted);margin:12px 2px 0}
.preview .strip{width:96px;flex:none}
.preview .strip .s{height:6px}
.tabs{display:flex;gap:4px;margin:18px 0 6px;border-bottom:1px solid var(--line)}
.tabs span{padding:10px 12px 12px;font-weight:600;font-size:15px;color:var(--muted);display:flex;align-items:center;gap:6px;white-space:nowrap;position:relative}
.tabs span.on{color:var(--ink)}
.tabs span.on::after{content:'';position:absolute;left:12px;right:12px;bottom:-1px;height:3px;border-radius:2px;background:var(--ink)}
.tabs .c{font-family:var(--f-mono);font-size:12px;color:var(--signal)}
.mark{margin-top:12px}
.mark .q{font-size:16px;margin:10px 0 6px;line-height:1.35}
.mark .by{font-size:13px;color:var(--muted)}
.mark .bb{display:flex;gap:8px;margin-top:14px}
.mark .bb .b{height:44px;font-size:15px}
.tl-h{display:flex;justify-content:space-between;align-items:baseline;margin:22px 4px 10px;gap:10px}
.tl-h h3{font-size:18px;font-weight:600}
.tl-h span{font-size:13px;color:var(--muted);text-align:right}
.tl{padding:6px 16px}
.tli{display:grid;grid-template-columns:8px 1fr auto;gap:14px;align-items:stretch;padding:12px 0;border-bottom:1px solid var(--line)}
.tli:last-child{border-bottom:0}
.tli .v{border-radius:4px;width:8px}
.tli .v.p{background:var(--ink)}
.tli .v.o{background:var(--signal);animation:pulse 1.6s ease-in-out infinite}
.tli .v.nx{box-shadow:inset 0 0 0 1.5px var(--ink)}
.tli .d b{font-weight:600;font-size:16px;display:block}
.tli .d span{font-size:13px;color:var(--muted)}
.tli .d span.r{color:var(--signal);font-weight:600}
.tli .a{font-weight:600;font-size:16px;align-self:center;text-align:right}
.tli .a small{display:block;font-family:var(--f-mono);font-size:12px;font-weight:500;color:var(--muted);margin-top:2px}
.got{padding:4px 16px}
.gi2{display:grid;grid-template-columns:40px 1fr auto 32px;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}
.gi2:last-child{border-bottom:0}
.gi2 .ico{width:40px;height:40px;border-radius:50%;background:var(--bg);display:grid;place-items:center}
.gi2 b{font-weight:600;font-size:15px;display:block}
.gi2 span{font-size:13px;color:var(--muted)}
.gi2 .a,.gi2 .a .n{font-weight:600;font-size:16px;color:var(--ink)}
.gi2 .mm{width:32px;height:32px;display:grid;place-items:center;color:var(--muted)}

/* ===== 5. Ещё ===== */
.store{display:grid;grid-template-columns:52px 1fr auto;gap:12px;align-items:center}
.store .lg{width:52px;height:52px;border-radius:16px;background:var(--ink);color:#fff;display:grid;place-items:center;font-weight:700;font-size:17px;letter-spacing:.02em}
.store b{font-weight:600;font-size:18px;display:block}
.store span{font-size:14px;color:var(--muted)}
.bigact{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ba{border-radius:var(--r-tile);padding:16px;min-height:118px;display:flex;flex-direction:column;justify-content:space-between;gap:12px}
.ba .t{font-size:18px;font-weight:600;line-height:1.2}
.ba .s{font-size:13px;opacity:.7;margin-top:3px}
.ba.wide{grid-column:span 2;min-height:104px;flex-direction:row;align-items:flex-end}
.ba.ink{background:var(--ink);color:#fff}
.ba.red{background:var(--signal);color:#fff}
.ba.white{background:var(--surface)}
.ba .ring{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1.5px currentColor;flex:none}
.grp{margin-top:20px}
.grp .gh{font-family:var(--f-mono);font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:10px;margin:0 4px 10px}
.grp .gh i{flex:1;height:1px;background:repeating-linear-gradient(90deg,var(--dot-off) 0 2px,transparent 2px 6px)}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tl2{background:var(--surface);border-radius:20px;padding:14px;min-height:92px;display:flex;flex-direction:column;justify-content:space-between;gap:10px}
.tl2 .tp{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.tl2 .lb{font-weight:600;font-size:16px;line-height:1.2}
.tl2 .dt2{font-family:var(--f-mono);font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px;white-space:nowrap}
.tl2 .dt2.r{color:var(--signal);font-weight:600}
.logout{margin-top:22px}
.tiles>:last-child:nth-child(odd){grid-column:span 2;min-height:64px;flex-direction:row;align-items:center;justify-content:flex-start;gap:14px}
.tiles>:last-child:nth-child(odd) .tp{order:0}
.tiles>:last-child:nth-child(odd) .lb{flex:1}
.ver{text-align:center;font-family:var(--f-mono);font-size:12px;color:var(--muted);margin-top:14px;letter-spacing:.06em}
`;

/* ---------- каркас ---------- */
const sys = () => `<div class="sys"><span>9:41</span><span class="demo"><b>ДЕМО</b>данные выдуманные</span><span class="batt"><i></i><i></i><i></i><i></i><i class="off"></i></span></div>`;
const dock = (active) => {
  const it = (id, label, extra = '') => `<a class="${active === id ? 'on' : ''}" href="#"><span class="seg">${extra}</span>${label}</a>`;
  return `<nav class="dock" aria-label="Разделы">
  ${it('today', 'Сегодня')}
  ${it('apps', 'Заявки', '<i class="nd" aria-label="2 новые"></i>')}
  <a class="key" href="#" aria-label="Принять платёж"><span class="dot">${ic('rub', 28)}</span>Принять</a>
  ${it('clients', 'Клиенты')}
  ${it('more', 'Ещё')}
</nav>`;
};
const page = (title, body, active) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=390, initial-scale=1"><title>${title} — Глиф</title><style>${CSS}</style></head><body>${sys()}${body}${dock(active)}</body></html>`;

/* ---------- 1. Сегодня ---------- */
function arc() {
  const W = 326, cx = W / 2, cy = 172, R = 150, N = 47;
  const lit = Math.round((114303 / 134503) * (N - 1)); // доля пришедших денег
  let s = '';
  for (let i = 0; i < N; i++) {
    const a = Math.PI - (Math.PI * i) / (N - 1);
    const x = cx + R * Math.cos(a), y = cy - R * Math.sin(a);
    const cls = i < lit ? 'arc-on' : i === lit ? 'arc-tip' : 'arc-off';
    const r = i === lit ? 5.6 : 4;
    s += `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>`;
  }
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI - (Math.PI * i) / 24;
    const rr = 132;
    s += `<circle class="arc-tick" cx="${(cx + rr * Math.cos(a)).toFixed(1)}" cy="${(cy - rr * Math.sin(a)).toFixed(1)}" r="${i % 6 === 0 ? 1.8 : 1.1}"/>`;
  }
  return `<svg width="${W}" height="184" viewBox="0 0 ${W} 184" aria-hidden="true">${s}</svg>`;
}
const queue = [
  ['Зарема Е.', 'Apple iPhone 15', 40, 15000],
  ['Магомед Б.', 'Холодильник Side\u2011by\u2011Side', 20, 20200],
  ['Хадижат М.', 'Наушники AirPods', 15, 3900],
  ['Беслан Ц.', 'Из тетради', 10, 6000],
  ['Фатима П.', 'Пылесос Samsung', 10, 2200],
];
const matrix = () => {
  let s = '';
  for (let i = 0; i < 47; i++) s += `<i class="${i < 15 ? 'm1' : 'm2'}"></i>`;
  return `<div class="matrix" role="img" aria-label="47 точек, каждая — 1 000 ₽">${s}</div>`;
};
const today = page('Сегодня', `
<header class="head"><div class="t">${dotTitle('СЕГОДНЯ', 5)}<span class="sub">воскресенье · 15 ноября</span></div>
  <a class="btn-pill" href="#">${ic('chart', 20)}Отчёты</a></header>
<main class="stack">
  <section class="tile night hero" aria-label="Деньги за день">
    <div class="lbl"><span>Деньги за день</span><span class="sp"></span><span>обновлено 9:41</span></div>
    <div class="arcbox">${arc()}
      <div class="arc-center"><span class="cap">Пришло сегодня</span>${big(114303)}</div>
      <div class="arc-ends"><span>0</span><span>134 503</span></div>
    </div>
    <div class="hero-foot">
      <div><div class="k">Ждём ещё</div><div class="v">${rub(20200)}</div></div>
      <div><div class="k">План дня</div><div class="v">${rub(134503)}</div></div>
    </div>
  </section>

  <section class="tile" aria-label="Сделать сейчас">
    <div class="lbl"><span>Ждём сегодня</span><span class="sp"></span><span>срок 15.11</span></div>
    <div class="now" style="margin-top:12px">
      <div><div class="who">Котиев Ислам</div><div class="what">Холодильник Side-by-Side</div><div class="amt">${rub(20200)}</div></div>
      <a class="b b-ink" href="#">${ic('rub', 20)}Принять</a>
    </div>
  </section>

  <section class="tile" aria-label="Просрочки">
    <div class="lbl"><span class="blink"></span><span class="red">Просрочено</span><span class="sp"></span><span>1 точка = 1 000 ₽</span></div>
    <div class="od-big">${big(47300)}<span class="cnt">5 клиентов</span></div>
    ${matrix()}
    <div class="legend">
      <div><span class="sw" style="background:var(--signal)"></span>31–90 дней<span class="sp"></span><b class="n">15 000 ₽</b></div>
      <div><span class="sw" style="box-shadow:inset 0 0 0 1.6px var(--signal)"></span>8–30 дней<span class="sp"></span><b class="n">32 300 ₽</b></div>
    </div>
    <div class="queue">
      <h3>С кого начинать <span class="mono muted">по дням</span></h3>
      ${queue.map(([n, p, d, a]) => `<div class="qrow"><div><div class="nm">${n}</div><div class="pr">${p}</div></div>
        <div class="days">${dotbar(Math.round(d / 5), 8, 'red')}<span>${d} дн.</span></div>
        <div class="am">${rub(a)}</div><a class="ib" href="#" aria-label="Позвонить">${ic('phone', 20)}</a></div>`).join('')}
    </div>
  </section>

  <div class="row2">
    <section class="tile wk" aria-label="Прогноз на неделю">
      <div class="lbl"><span>Придёт</span><span class="sp"></span>${ic('chev', 18)}</div>
      <div style="margin-top:12px">${big(61500)}</div>
      <div class="muted" style="font-size:13px;margin-top:6px">за неделю</div>
      <div class="bars">
        ${[[15, 9, 1], [22, 9, 0], [29, 5, 0], [6, 6, 0]].map(([d, h, on]) => `<div><div class="col ${on ? 'on' : ''}">${'<i></i>'.repeat(h)}</div><div class="d ${on ? 'on' : ''}">${d}</div></div>`).join('')}
      </div>
    </section>
    <section class="tile kassa" aria-label="Касса">
      <div class="lbl"><span>Касса</span><span class="sp"></span>${ic('chev', 18)}</div>
      <div style="margin-top:12px;display:flex;align-items:baseline;gap:8px">${bigN(16)}<span style="font-size:14px;font-weight:600">платежей</span></div>
      <div class="muted" style="font-size:13px;margin-top:6px;display:flex;align-items:center;gap:5px">${ic('undo', 15)}1 сторно</div>
      <div class="staff">
        <div><div class="r"><span>Ибрагим</span><span class="n">130 тыс ₽</span></div>${dotbar(14, 14, 'ink')}</div>
        <div><div class="r"><span>Хадижат</span><span class="n">3 000 ₽</span></div>${dotbar(1, 14, 'ink')}</div>
      </div>
    </section>
  </div>
</main>`, 'today');

/* ---------- 2. Заявки ---------- */
const apps = page('Заявки', `
<header class="head"><div class="t">${dotTitle('ЗАЯВКИ', 5)}<span class="sub">с витрины магазина</span></div></header>
<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
  <div class="seg-ctl"><span class="on">Новые <span class="c">2</span></span><span>Все</span></div>
  <span class="mono muted" style="display:flex;align-items:center;gap:8px"><span class="blink"></span>ждут ответа</span>
</div>
<main class="stack">
  <article class="tile app">
    <div class="lbl"><span class="blink"></span><span style="color:var(--ink)">Новая</span><span class="sp"></span><span>13.11 · 09:33</span></div>
    <div><h2>Телевизор LG 55″ 4K Smart TV</h2><div class="who">Покупатель с витрины · <span class="n">+7 (938) 000-01-02</span></div></div>
    <div class="calc">
      <div class="line">${big(54990)}<div class="mo"><div class="v">${rub(4583)}</div><div class="k">в месяц</div></div></div>
      ${strip('nnnnnnnnnnnn')}
      <div class="meta"><span>12 мес · без взноса</span><span>12 × 4 583</span></div>
    </div>
    <div class="acts">
      <a class="ib" href="#" aria-label="Позвонить">${ic('phone', 20)}</a>
      <a class="ib" href="#" aria-label="Написать в WhatsApp">${ic('wa', 20)}</a>
      <a class="b b-line" href="#">Отказать</a>
      <a class="b b-ink" href="#">Одобрить</a>
    </div>
  </article>

  <article class="tile app">
    <div class="lbl"><span class="blink"></span><span style="color:var(--ink)">Новая</span><span class="sp"></span><span>12.11 · 09:33</span></div>
    <div><div class="mono muted" style="margin-bottom:8px">Товар не выбран</div>
      <p class="quote">«Ищу кондиционер до&nbsp;40&nbsp;000&nbsp;₽»</p>
      <div class="who">Покупатель с витрины · <span class="n">+7 (938) 000-01-04</span></div></div>
    <div class="calc">
      ${strip('qqqqqqqqqqqq')}
      <div class="meta"><span>срок обсудим · без взноса</span><span>до 40 000</span></div>
    </div>
    <div class="acts">
      <a class="ib" href="#" aria-label="Позвонить">${ic('phone', 20)}</a>
      <a class="ib" href="#" aria-label="Написать в WhatsApp">${ic('wa', 20)}</a>
      <a class="b b-line" href="#">Отказать</a>
      <a class="b b-ink" href="#">Подобрать</a>
    </div>
  </article>
  <p class="hint"><span class="blink"></span>Новая заявка — мигает точка над «Заявками» внизу</p>
</main>`, 'apps');

/* ---------- 3. Клиенты ---------- */
const overdue = [
  ['Евлоева Зарема', 'Apple iPhone 15', 45000, 'ppoonnn', 'был 6 сент.', 'просрочка 15 000 ₽ · 40 дн.'],
  ['Белхароев Магомед', 'Холодильник Side-by-Side', 120950, 'onnnnn', 'ещё не платил', 'просрочка 20 200 ₽ · 20 дн.'],
  ['Мутальева Хадижат', 'Наушники Apple AirPods', 23174, 'onnnnn', 'ещё не платил', 'просрочка 3 900 ₽ · 15 дн.'],
  ['Цечоев Беслан', 'Товары · из тетради', 12000, 'ppon', 'был 15 нояб.', 'просрочка 6 000 ₽ · 10 дн.'],
  ['Плиева Фатима', 'Пылесос Samsung', 13094, 'onnnnn', 'ещё не платил', 'просрочка 2 200 ₽ · 10 дн.'],
];
const regular = [
  ['Котиев Ислам', 'Холодильник Side-by-Side', 120950, 'dnnnnn', 'ещё не платил', 'сегодня 20 200 ₽', 'today'],
  ['Хамхоева Залина', 'Наушники Apple AirPods', 19274, 'pnnnn', 'был 15 нояб.', 'след. 16 дек.'],
  ['Галаев Руслан', 'Стиральная машина LG', 22054, 'pnnn', 'был 15 нояб.', 'след. 15 февр.'],
  ['Котиев Ислам', 'Пылесос Dyson V12', 44130, 'pnnnnn', 'был 15 нояб.', 'след. 15 дек.'],
  ['Яндиев Хасан', 'Samsung Galaxy S24 8/256', 75590, 'nnnnnnnnnnnn', 'ещё не платил', 'след. 15 дек.'],
  ['Мальсагова Лейла', 'Пылесос Dyson V12', 55430, 'nnnnnnnnn', 'ещё не платил', 'след. 15 дек.'],
];
const waiting = [
  ['Аушева Хава', 'Холодильник Side-by-Side', 132949, 'ждёт подтверждения'],
  ['Ахильгова Мадина', 'Samsung Galaxy S24', 83089, 'ждёт подтверждения'],
  ['Евлоева Зарема', 'Xiaomi Redmi Note 13', 23177, 'ждёт подтверждения'],
];
const clRow = ([n, p, a, segs, l, r, flag], od) => `<div class="cl ${od ? 'od' : ''}">
  <div class="top"><div><div class="nm">${n}${p.includes('тетради') ? '<span class="tag">из тетради</span>' : ''}</div><div class="pr">${p.replace(' · из тетради', '')}</div></div><div class="am">${rub(a)}</div></div>
  ${strip(segs)}
  <div class="bot"><span>${l}</span><span class="r" ${flag === 'today' ? 'style="color:var(--ink);font-weight:600"' : ''}>${r}</span></div></div>`;
const clients = page('Клиенты', `
<header class="head"><div class="t">${dotTitle('КЛИЕНТЫ', 5)}<span class="sub">22 рассрочки · 19 клиентов</span></div>
  <a class="b b-ink" href="#" style="height:44px;padding:0 16px">${ic('plus', 20)}Новая</a></header>
<main class="stack">
  <section class="tile night rest" aria-label="Остаток">
    <div class="lbl"><span>Остаток по всем клиентам</span></div>
    ${big(1284600)}
    <div class="split" aria-hidden="true"><i style="flex:1237.3;background:#fff;box-shadow:0 0 8px rgba(255,255,255,.4)"></i><i style="flex:47.3;min-width:14px;background:var(--signal-glow);box-shadow:0 0 8px rgba(255,59,59,.7)"></i></div>
    <div class="foot"><span>по графику <b class="n">1 237 300 ₽</b></span><span class="rd">в просрочке <b class="n" style="color:#FF6B6B">47 300 ₽</b></span></div>
  </section>
  <div class="seg-ctl" style="align-self:flex-start"><span class="on">Рассрочки <span class="c">22</span></span><span>Все клиенты</span></div>
  <div class="search">${ic('search', 20)}<span class="sp">№, ФИО, телефон, паспорт</span><span class="ib" aria-label="Фильтры">${ic('filter', 20)}</span></div>
  <div class="chips"><span class="chip on">Все <span class="c">22</span></span><span class="chip"><span class="rd"></span>Просрочка <span class="c">5</span></span><span class="chip">Ждут <span class="c">3</span></span></div>
  <div class="listhead"><span class="mono muted" style="display:flex;align-items:center;gap:6px">${ic('sort', 16)}Сначала должники</span><span class="mono muted">Остаток</span></div>
  <section class="tile list">
    <div class="sect r"><span class="blink"></span>Просрочка · 5<span class="ln"></span>47 300 ₽</div>
    ${overdue.map((r) => clRow(r, true)).join('')}
    <div class="sect">По графику</div>
    ${regular.map((r) => clRow(r, false)).join('')}
    <div class="sect">Ждут подтверждения · 3</div>
    ${waiting.map(([n, p, a, s]) => `<div class="cl"><div class="top"><div><div class="nm">${n}</div><div class="pr">${p}</div></div><div class="am">${rub(a)}</div></div><div class="bot"><span style="display:flex;align-items:center;gap:6px"><span class="tag">${s}</span></span><span class="r">не начата</span></div></div>`).join('')}
  </section>
  <a class="b b-ghost b-full showall" href="#">Показать все · 22</a>
</main>`, 'clients');

/* ---------- 4. Договор ---------- */
const contract = page('Договор Т-000017', `
<div class="topbar"><a class="btn-round" href="#" aria-label="Назад">${ic('back', 22)}</a><div class="mid">Т-000017</div><a class="btn-round" href="#" aria-label="Ещё">${ic('more', 22)}</a></div>
<div class="person">
  <div class="ava">ЦБ</div>
  <div><div class="nm">Цечоев Беслан</div><div class="rate">${dotbar(1, 5, 'red')}Платит тяжело</div></div>
  <div class="cta"><a class="ib" href="#" aria-label="Позвонить">${ic('phone', 20)}</a><a class="ib" href="#" aria-label="WhatsApp">${ic('wa', 20)}</a></div>
</div>
<p class="note">${ic('info', 16)}Перенесена из тетради — в историю и рейтинг не идёт</p>
<main class="stack">
  <section class="tile night glyph" aria-label="Ход выплаты">
    <div class="lbl"><span>Осталось</span><span class="sp"></span><span>4 сегмента = график</span></div>
    <div class="sum">${big(12000)}<div class="of">из<b class="n">22 000 ₽</b></div></div>
    <div class="gseg" style="grid-template-columns:4fr 6fr 6fr 6fr">
      <div><div class="bar p"></div><div class="lab"><span>ВЗНОС</span><b class="n">4 000</b></div></div>
      <div><div class="bar p"></div><div class="lab"><span>ОКТ</span><b class="n">6 000</b></div></div>
      <div><div class="bar o"></div><div class="lab o"><span>НОЯБ</span><b class="n">6 000</b></div></div>
      <div><div class="bar nx"></div><div class="lab"><span>ДЕК</span><b class="n">6 000</b></div></div>
    </div>
    <div class="next"><span>Следующий · 5 декабря · 3-й из 3</span><b class="n">6 000 ₽</b></div>
  </section>

  <section class="tile pay" aria-label="Принять платёж">
    <div class="lbl"><span class="blink"></span><span class="red">Просрочено 10 дней · с 5 ноября</span></div>
    <h3>Принять платёж</h3>
    <div class="amountf">${big(6000)}<span class="caret"></span></div>
    <div class="quick">
      <span class="qk on"><b class="n">6 000 ₽</b>за ноябрь</span>
      <span class="qk"><b class="n">12 000 ₽</b>всё сразу</span>
      <span class="qk other">Другая</span>
    </div>
    <div class="method"><span class="on">${ic('cash', 20)}Наличные</span><span>${ic('card', 20)}Перевод</span></div>
    <a class="b b-red b-full" href="#" style="height:54px;border-radius:27px;font-size:17px">${ic('rub', 20)}Принять 6 000 ₽</a>
    <div class="preview">${strip('pppn')}<span>Загорится сегмент ноября</span></div>
    <a class="b b-line b-full" href="#" style="margin-top:12px">${ic('wa', 20)}Напомнить в WhatsApp</a>
  </section>

  <a class="tile goods" href="#" style="text-decoration:none;color:inherit"><span class="gi">${ic('box', 22)}</span><span class="tx"><b>Товары</b><span>Действует · взял 6 сентября</span></span>${ic('chev', 20)}</a>
</main>

<nav class="tabs"><span class="on">Платежи <span class="c">1</span></span><span>Товар и условия</span><span>Клиент</span></nav>

<section class="mark">
  <div class="lbl"><span>Отметка просрочки</span><span class="sp"></span><span class="tag ink">Трудности</span></div>
  <p class="q">«Задержали зарплату, обещал до 20-го»</p>
  <p class="by">Ибрагим Мальсагов · 15 ноября 2026</p>
  <div class="bb"><a class="b b-ghost" href="#">Изменить отметку</a><a class="b b-ghost" href="#">Снять</a></div>
</section>

<div class="tl-h"><h3>График</h3><span>взнос 4 000 ₽ + 3 × 6 000 ₽</span></div>
<section class="tile tl">
  <div class="tli"><span class="v p"></span><div class="d"><b>Взнос</b><span>при оформлении, 6 сентября</span></div><div class="a">${rub(4000)}<small>оплачен</small></div></div>
  <div class="tli"><span class="v p"></span><div class="d"><b>6 октября</b><span>с опозданием 40 дн.</span></div><div class="a">${rub(6000)}<small>оплачен</small></div></div>
  <div class="tli"><span class="v o"></span><div class="d"><b class="red">5 ноября</b><span class="r">просрочка 10 дн.</span></div><div class="a red">${rub(6000)}<small class="red">не оплачен</small></div></div>
  <div class="tli"><span class="v nx"></span><div class="d"><b>5 декабря</b><span>ждём оплату · 3-й из 3</span></div><div class="a">${rub(6000)}<small>впереди</small></div></div>
</section>

<div class="tl-h"><h3>Принятые деньги</h3><span>2 платежа</span></div>
<section class="tile got">
  <div class="gi2"><span class="ico">${ic('card', 20)}</span><div><b>15 ноября</b><span>Перевод по номеру или на карту · Ибрагим М.</span></div><span class="a">${rub(6000)}</span><a class="mm" href="#" aria-label="Сторно и другое">${ic('more', 20)}</a></div>
  <div class="gi2"><span class="ico">${ic('cash', 20)}</span><div><b>Первый взнос</b><span>Наличные · Ибрагим М.</span></div><span class="a">${rub(4000)}</span><a class="mm" href="#" aria-label="Сторно и другое">${ic('more', 20)}</a></div>
</section>`, 'clients');

/* ---------- 5. Ещё ---------- */
const tile = (icon, label, detail = '', red = false) =>
  `<a class="tl2" href="#" style="text-decoration:none;color:inherit"><span class="tp">${ic(icon, 24)}<span class="dt2 ${red ? 'r' : ''}">${detail}</span></span><span class="lb">${label}</span></a>`;
const more = page('Ещё', `
<header class="head"><div class="t">${dotTitle('ЕЩЁ', 5)}<span class="sub">все разделы</span></div></header>
<main>
  <section class="tile store"><span class="lg">ЭН</span><div><b>Электроника Назрань</b><span>Владелец</span></div>${ic('chev', 20)}</section>
  <div class="bigact" style="margin-top:10px">
    <a class="ba ink wide" href="#" style="text-decoration:none"><div style="flex:1"><div class="t">Новая рассрочка</div><div class="s">товар, клиент, график</div></div><span class="ring">${ic('docplus', 22)}</span></a>
    <a class="ba red" href="#" style="text-decoration:none"><span class="ring">${ic('rub', 22)}</span><div><div class="t">Принять платёж</div><div class="s">наличные или перевод</div></div></a>
    <a class="ba white" href="#" style="text-decoration:none;color:inherit"><span class="ring">${ic('userplus', 22)}</span><div><div class="t">Новый клиент</div><div class="s" style="opacity:1;color:var(--muted)">по паспорту</div></div></a>
  </div>
  <div class="grp"><div class="gh">Главное<i></i></div><div class="tiles">
    ${tile('cal', 'Сегодня', '15.11')}${tile('inbox', 'Заявки', '<span class="blink"></span>2 новые', true)}${tile('users', 'Клиенты', '22')}${tile('box', 'Товары')}
  </div></div>
  <div class="grp"><div class="gh">Деньги<i></i></div><div class="tiles">
    ${tile('wallet', 'Касса', '16 платежей')}${tile('calc', 'Калькулятор')}${tile('chart', 'Отчёты')}
  </div></div>
  <div class="grp"><div class="gh">Настройки<i></i></div><div class="tiles">
    ${tile('tag', 'Варианты рассрочки')}${tile('idcard', 'Сотрудники')}
  </div></div>
  <div class="grp"><div class="gh">Магазин<i></i></div><div class="tiles">
    ${tile('pin', 'WhatsApp и город')}
  </div></div>
  <a class="b b-ghost b-full logout" href="#">${ic('logout', 20)}Выйти</a>
  <p class="ver">Глиф · демо-кабинет</p>
</main>`, 'more');

const files = { '1-today': today, '2-applications': apps, '3-clients': clients, '4-contract': contract, '5-more': more };
for (const [n, html] of Object.entries(files)) writeFileSync(`${OUT}/${n}.html`, html);

/* обзор */
writeFileSync('/tmp/redesign-tools4/glyph/overview.html', `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>${FONTS}
body{margin:0;background:#EEEEEB radial-gradient(circle,#00000018 1px,transparent 1.5px) 0 0/16px 16px;font-family:'Inter Tight',sans-serif;color:#0D0D0D}
.wrap{padding:56px 48px 64px}
.top{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:44px}
.top .dt{fill:#0D0D0D;display:block}
.top p{font-size:26px;margin:18px 0 0;color:#3F3F3C;max-width:1500px;line-height:1.35}
.top .m{font-family:'JetBrains Mono',monospace;font-size:20px;letter-spacing:.08em;text-transform:uppercase;color:#64645F;text-align:right;line-height:1.6}
.top .m b{color:#D71921}
.row{display:flex;gap:40px;align-items:flex-start}
figure{margin:0;width:720px}
figcaption{font-family:'JetBrains Mono',monospace;font-size:20px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:14px;color:#3F3F3C;display:flex;gap:12px;align-items:center}
figcaption i{width:34px;height:8px;border-radius:4px;background:#0D0D0D;display:inline-block}
img{width:720px;display:block;border-radius:36px;box-shadow:0 20px 50px -24px rgba(0,0,0,.35)}
</style></head><body><div class="wrap"><div class="top"><div>${dotTitle('ГЛИФ', 14)}<p>Кабинет магазина рассрочки в эстетике Nothing. Свет — это деньги: горит — пришло, не горит — ждём, красное мигает — просрочка.</p></div>
<div class="m">Doto · Inter Tight · JetBrains Mono<br>монохром + <b>один красный</b></div></div>
<div class="row">${['1-today|Сегодня', '2-applications|Заявки', '3-clients|Клиенты', '4-contract|Договор', '5-more|Ещё'].map((s) => { const [f, t] = s.split('|'); return `<figure><figcaption><i></i>${t}</figcaption><img src="file://${OUT}/${f}.png"></figure>`; }).join('')}</div></div></body></html>`);
console.log('built');
