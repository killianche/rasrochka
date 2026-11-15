// Сборка пяти экранов варианта «Ведомость» (Ledger): самодостаточные HTML 390 px.
import fs from 'fs';
const DIR = '/tmp/redesign-tools5/ledger/';
const OUT = '/tmp/redesign-out5/ledger/';
fs.mkdirSync(OUT, { recursive: true });
const icons = JSON.parse(fs.readFileSync(DIR + 'icons.json', 'utf8'));
const b64 = (f) => fs.readFileSync(DIR + 'fonts/' + f).toString('base64');

// ---------- форматирование ----------
const NB = ' ';
const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/\s/g, NB);
const rub = (n, cls = '') => `<span class="num ${cls}">${fmt(n)}${NB}₽</span>`;
const big = (n, cls = '') => `<span class="num big ${cls}">${fmt(n)}<span class="cur">${NB}₽</span></span>`;
const ic = (n, s = 18, cls = '') => {
  if (!icons[n]) throw new Error('нет иконки ' + n);
  return `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`;
};
const pill = (kind, text, icon) => `<span class="pill pill-${kind}">${icon ? ic(icon, 13) : ''}${text}</span>`;
const P = {
  paid: (t = 'Оплачено') => pill('paid', t, 'check'),
  wait: (t = 'Ждём') => pill('wait', t, 'clock'),
  over: (t = 'Просрочено') => pill('over', t, 'triangle-alert'),
  draft: (t = 'Черновик') => pill('draft', t, 'file-pen'),
  plan: (t = 'По графику') => pill('plan', t, 'calendar-days'),
  neutral: (t, i) => pill('neutral', t, i),
  fresh: (t = 'Новая') => pill('paid', t, 'inbox'),
};

// ---------- стили ----------
const CSS = `
@font-face{font-family:Inter;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${b64('inter-cyrillic-wght-normal.woff2')}) format('woff2');unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:Inter;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${b64('inter-latin-ext-wght-normal.woff2')}) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Inter;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${b64('inter-latin-wght-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
:root{
  /* палитра */
  --blue-25:#F5F9FD;--blue-50:#EBF3FA;--blue-100:#D5E6F3;--blue-200:#A8CBE6;--blue-300:#74AAD5;--blue-500:#1570A8;--blue-600:#115E8F;--blue-700:#0D4B73;
  --slate-0:#FFFFFF;--slate-25:#F7F9FC;--slate-50:#F1F4F8;--slate-100:#E4E9F0;--slate-150:#DCE2EA;--slate-300:#AEB9C7;--slate-500:#66768A;--slate-600:#4D5D71;--slate-800:#22344A;--slate-900:#0E1C2C;
  --red-50:#FDF0EF;--red-100:#F8D9D6;--red-500:#D2453B;--red-600:#B5342B;--red-800:#7E241E;
  --amber-50:#FDF5E4;--amber-700:#8A5A06;
  /* смысловые */
  --bg:var(--slate-25);--surface:var(--slate-0);--surface-2:var(--slate-50);
  --line:var(--slate-100);--line-strong:var(--slate-150);
  --fg:var(--slate-900);--fg-2:var(--slate-600);--fg-3:var(--slate-500);--fg-4:var(--slate-300);
  --accent:var(--blue-500);--accent-strong:var(--blue-600);--accent-soft:var(--blue-50);--accent-line:var(--blue-100);
  --chart-1:var(--blue-500);--chart-2:var(--blue-200);--chart-grid:var(--slate-100);
  --over:var(--red-600);--over-2:var(--red-800);--over-soft:var(--red-50);--over-line:var(--red-100);--over-bar:var(--red-500);
  --wait:var(--amber-700);--wait-soft:var(--amber-50);
  --r-card:12px;--r-ctl:8px;--pad:16px;
}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-text-size-adjust:100%}
body{width:390px;background:var(--bg);color:var(--fg);font:400 15px/1.45 Inter,system-ui,sans-serif;font-feature-settings:'cv11','ss03';-webkit-font-smoothing:antialiased;padding-bottom:88px;position:relative;min-height:844px}
body.sheet-page{padding-bottom:0}
::selection{background:var(--blue-100);color:var(--fg)}
.num{font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-0.01em}
.big{font-size:30px;line-height:36px;font-weight:600;letter-spacing:-0.025em}
.big .cur{font-size:20px;font-weight:500;color:var(--fg-3);letter-spacing:0}
.big.over{color:var(--over)} .big.over .cur{color:var(--red-500)}
.ic{flex:none;display:block}
.demo{display:flex;justify-content:space-between;align-items:center;height:30px;padding:0 var(--pad);font-size:12px;color:var(--fg-3);border-bottom:1px solid var(--line);background:var(--surface)}
.demo b{font-weight:600;color:var(--fg-2)} .demo a{color:var(--accent);text-decoration:none;font-weight:500}
.top{display:flex;justify-content:space-between;align-items:flex-end;padding:20px var(--pad) 14px}
h1{font-size:26px;line-height:32px;font-weight:650;letter-spacing:-0.025em}
.sub{font-size:13px;color:var(--fg-3);margin-top:2px}
.wrap{padding:0 var(--pad);display:flex;flex-direction:column;gap:12px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card)}
.card-b{padding:16px}
.label{font-size:13px;line-height:18px;font-weight:500;color:var(--fg-3)}
.row{display:flex;align-items:center;gap:10px}
.between{display:flex;justify-content:space-between;align-items:center;gap:10px}
.hr{height:1px;background:var(--line);margin:0}
.muted{color:var(--fg-3)} .m2{color:var(--fg-2)}
.s13{font-size:13px;line-height:18px} .s12{font-size:12px;line-height:16px}
.w5{font-weight:500} .w6{font-weight:600}
.link{color:var(--accent);font-weight:500;font-size:13px;display:inline-flex;align-items:center;gap:2px;text-decoration:none;white-space:nowrap}
.delta{display:inline-flex;align-items:center;gap:3px;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.delta.up{color:var(--accent-strong)}
.pill{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;font-size:12px;line-height:1;font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums}
.pill-paid{background:var(--accent-soft);color:var(--blue-700)}
.pill-plan{background:var(--surface-2);color:var(--fg-2)}
.pill-wait{background:var(--wait-soft);color:var(--wait)}
.pill-over{background:var(--over-soft);color:var(--over)}
.pill-draft,.pill-neutral{background:var(--surface-2);color:var(--fg-2)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:40px;padding:0 14px;border-radius:var(--r-ctl);font:500 14px/1 Inter,sans-serif;border:1px solid var(--line-strong);background:var(--surface);color:var(--fg);white-space:nowrap;text-decoration:none}
.btn-sm{height:34px;padding:0 12px;font-size:13px}
.btn-primary{background:var(--accent);border-color:var(--accent);color:#fff;box-shadow:0 1px 2px rgba(13,75,115,.25)}
.btn-ghost{border-color:transparent;background:transparent;color:var(--fg-2)}
.btn-icon{width:40px;padding:0;color:var(--accent)}
.btn-block{width:100%}
.btn .ic{color:currentColor}
.sec-h{display:flex;justify-content:space-between;align-items:center;padding:14px 16px 10px}
.sec-h h2{font-size:15px;line-height:20px;font-weight:600;letter-spacing:-0.01em}
.th{display:flex;justify-content:space-between;padding:8px 16px;font-size:12px;line-height:16px;font-weight:500;color:var(--fg-3);background:var(--slate-25);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.tr{display:flex;align-items:center;gap:12px;padding:11px 16px;border-top:1px solid var(--line)}
.tr:first-child{border-top:0}
.th + .tr{border-top:0}
.tr .main{flex:1;min-width:0}
.tr .name{font-size:15px;line-height:20px;font-weight:500}
.tr .meta{font-size:13px;line-height:18px;color:var(--fg-3)}
.tr .end{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.tr .amt{font-size:15px;line-height:20px;font-weight:500}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.kv{display:grid;border-top:1px solid var(--line)}
.kv.c3{grid-template-columns:repeat(3,1fr)} .kv.c2{grid-template-columns:1fr 1fr} .kv.c4{grid-template-columns:repeat(2,1fr)}
.kv > div{padding:12px 16px;border-left:1px solid var(--line)}
.kv > div:first-child,.kv.c4 > div:nth-child(3){border-left:0}
.kv.c4 > div:nth-child(n+3){border-top:1px solid var(--line)}
.kv .v{font-size:16px;line-height:22px;font-weight:600;margin-top:2px}
.kv .v small{font-size:13px;font-weight:500;color:var(--fg-3)}
.dot{width:8px;height:8px;border-radius:2px;flex:none}
.tabs{position:absolute;left:0;bottom:0;width:390px;height:72px;background:rgba(255,255,255,.96);border-top:1px solid var(--line);display:grid;grid-template-columns:repeat(4,1fr);padding:8px 8px 0}
.tab{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;line-height:16px;font-weight:500;color:var(--fg-3);position:relative}
.tab.on{color:var(--accent)}
.tab .ib{position:relative;height:24px;display:flex;align-items:center}
.badge{position:absolute;top:-4px;left:14px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--accent);color:#fff;font-size:12px;line-height:18px;font-weight:600;text-align:center;font-variant-numeric:tabular-nums;border:0}
.chart text{font-family:Inter,sans-serif;font-size:12px;fill:var(--fg-3);font-variant-numeric:tabular-nums}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;line-height:16px;color:var(--fg-3)}
.legend span{display:inline-flex;align-items:center;gap:6px}
.ln{width:14px;height:0;border-top:2px solid var(--chart-1)}
.ln.dash{border-top:2px dashed var(--chart-2)}
.ln.dot2{border-top:1px dashed var(--fg-4)}
.bar{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--surface-2);gap:2px}
.bar > i{display:block;height:100%}
.ib-btn{width:36px;height:36px;border-radius:8px;border:1px solid var(--line-strong);display:flex;align-items:center;justify-content:center;color:var(--accent);background:var(--surface);flex:none}
.seg{display:flex;padding:3px;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;gap:2px}
.seg > span{flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:5px;height:32px;padding:0 6px;border-radius:7px;font-size:13px;font-weight:500;color:var(--fg-2);white-space:nowrap}
.seg > span.on{background:var(--surface);color:var(--fg);box-shadow:0 1px 2px rgba(14,28,44,.08),0 0 0 1px var(--line)}
.seg .n{font-variant-numeric:tabular-nums;color:var(--fg-3);font-weight:500}
.seg .n.over{color:var(--over)}
.avatar{width:40px;height:40px;border-radius:10px;background:var(--accent-soft);color:var(--blue-700);font-weight:600;font-size:14px;display:flex;align-items:center;justify-content:center;flex:none}
`;

const demo = `<div class="demo"><span><b>Демо</b> · данные выдуманные</span><a href="#">Все части демо</a></div>`;
const tabs = (on) => {
  const t = [['today', 'calendar-days', 'Сегодня'], ['apps', 'inbox', 'Заявки'], ['clients', 'users', 'Клиенты'], ['more', 'menu', 'Ещё']];
  return `<nav class="tabs">${t.map(([k, i, l]) => `<div class="tab ${k === on ? 'on' : ''}"><div class="ib">${ic(i, 22)}${k === 'apps' ? '<span class="badge">2</span>' : ''}</div>${l}</div>`).join('')}</nav>`;
};
const page = (title, body, extra = '') => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=390,initial-scale=1"><title>${title} — Ведомость</title><style>${CSS}${extra}</style></head><body>${body}</body></html>`;

// ---------- графики ----------
// Поступления за день нарастающим итогом (часы 9–18), сравнение с прошлым воскресеньем и план.
function inflowChart() {
  const W = 326, PW = 274, H = 150, top = 10, bot = 22, plotH = H - top - bot, max = 150000;
  const x = (h) => ((h - 9) / 9) * PW;
  const y = (v) => top + plotH - (v / max) * plotH;
  const today = [[9, 0], [10, 8500], [11, 21300], [12, 38900], [13, 52400], [14, 71800], [15, 89600], [16, 104100], [16 + 40 / 60, 114303]];
  const prev = [[9, 0], [10, 6000], [11, 15200], [12, 29800], [13, 41000], [14, 55300], [15, 70400], [16, 84900], [17, 92600], [18, 101700]];
  const path = (pts) => pts.map(([h, v], i) => `${i ? 'L' : 'M'}${x(h).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const area = path(today) + ` L${x(today.at(-1)[0]).toFixed(1)} ${y(0)} L0 ${y(0)} Z`;
  const grid = [0, 50000, 100000, 150000].map((v) => `<line x1="0" x2="${PW}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)" stroke-width="1"/><text x="${W}" y="${y(v) + 4}" text-anchor="end">${v ? v / 1000 + NB + 'тыс' : '0'}</text>`).join('');
  const xs = [9, 12, 15, 18].map((h) => `<text x="${x(h)}" y="${H - 4}" text-anchor="${h === 9 ? 'start' : h === 18 ? 'end' : 'middle'}">${String(h).padStart(2, '0')}:00</text>`).join('');
  const [lx, lv] = today.at(-1);
  return `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Поступления за день">
  <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1570A8" stop-opacity=".14"/><stop offset="1" stop-color="#1570A8" stop-opacity="0"/></linearGradient></defs>
  ${grid}
  <line x1="0" x2="${PW}" y1="${y(134503)}" y2="${y(134503)}" stroke="var(--fg-4)" stroke-dasharray="2 3" stroke-width="1"/>
  <path d="${path(prev)}" fill="none" stroke="var(--chart-2)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <path d="${area}" fill="url(#ga)"/>
  <path d="${path(today)}" fill="none" stroke="var(--chart-1)" stroke-width="2" stroke-linejoin="round"/>
  <line x1="${x(lx)}" x2="${x(lx)}" y1="${y(lv)}" y2="${y(0)}" stroke="var(--blue-200)" stroke-width="1"/>
  <circle cx="${x(lx)}" cy="${y(lv)}" r="4" fill="#fff" stroke="var(--chart-1)" stroke-width="2"/>
  ${xs}</svg>`;
}
// Прогноз по неделям (столбики с подписями).
function forecastChart() {
  const W = 326, H = 136, top = 20, bot = 24, plotH = H - top - bot, max = 21000;
  const d = [['15 нояб.', 20200, true], ['22 нояб.', 20200], ['29 нояб.', 9800], ['6 дек.', 11300]];
  const cw = W / 4, bw = 44;
  const y = (v) => top + plotH - (v / max) * plotH;
  const grid = [0, 10000, 20000].map((v) => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)"/>`).join('');
  const bars = d.map(([l, v, cur], i) => {
    const cx = cw * i + cw / 2;
    return `<rect x="${cx - bw / 2}" y="${y(v)}" width="${bw}" height="${y(0) - y(v)}" rx="3" fill="${cur ? 'var(--chart-1)' : 'var(--blue-100)'}"/>
    <text x="${cx}" y="${y(v) - 6}" text-anchor="middle" style="fill:var(--fg-2);font-weight:500">${fmt(v)}</text>
    <text x="${cx}" y="${H - 5}" text-anchor="middle" ${cur ? 'style="fill:var(--fg);font-weight:500"' : ''}>${l}</text>`;
  }).join('');
  return `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Прогноз по неделям">${grid}${bars}</svg>`;
}

// ================= 1. Сегодня =================
const overdueRows = [
  ['Зарема Е.', 'Apple iPhone 15 128 ГБ', 15000, 40],
  ['Магомед Б.', 'Холодильник Side-by-side', 20200, 20],
  ['Хадижат М.', 'Наушники Apple AirPods Pro', 3900, 15],
  ['Беслан Ц.', 'Товары из тетради', 6000, 10],
  ['Фатима П.', 'Пылесос Samsung', 2200, 10],
];
const s1 = page('Сегодня', `${demo}
<header class="top"><div><h1>Сегодня</h1><div class="sub">вс, 15 ноября · данные на 16:40</div></div>
<a class="btn btn-sm" href="#">${ic('chart-column', 16)}Отчёты</a></header>
<main class="wrap">
<section class="card">
  <div class="card-b" style="padding-bottom:12px">
    <div class="between"><span class="label">Пришло сегодня</span><span class="delta up">${ic('arrow-up', 14)}+24${NB}243${NB}₽</span></div>
    <div style="margin-top:4px">${big(114303)}</div>
    <div class="s13 muted" style="margin-top:2px">вс, 8 нояб. к 16:40 — <span class="num">90${NB}060${NB}₽</span></div>
    <div style="margin-top:14px">${inflowChart()}</div>
    <div class="legend" style="margin-top:8px"><span><i class="ln"></i>Сегодня</span><span><i class="ln dash"></i>вс, 8 нояб.</span><span><i class="ln dot2"></i>План</span></div>
  </div>
  <div class="kv c3">
    <div><div class="label">План</div><div class="v">${rub(134503)}</div></div>
    <div><div class="label">Ждём</div><div class="v">${rub(20200)}</div></div>
    <div><div class="label">Платежей</div><div class="v num">16</div></div>
  </div>
</section>

<section class="card">
  <div class="sec-h"><h2>Ждём сегодня</h2><span class="s13 muted">1 платёж</span></div>
  <div class="tr" style="border-top:1px solid var(--line)"><div class="main"><div class="name">Котиев Ислам</div><div class="meta">Холодильник Side-by-side</div></div>
  <div class="end"><span class="amt">${rub(20200)}</span>${P.wait('срок сегодня'.replace(/ /g, NB))}</div></div>
  <div style="padding:0 16px 16px"><a class="btn btn-primary btn-block" href="#">${ic('wallet', 18)}Принять платёж</a></div>
</section>

<section class="card">
  <div class="card-b">
    <div class="between"><span class="label">Просрочка</span><a class="link" href="#">5 клиентов${ic('chevron-right', 16)}</a></div>
    <div style="margin-top:4px">${big(47300, 'over')}</div>
    <div class="bar" style="margin-top:14px"><i style="width:68.3%;background:var(--over-bar)"></i><i style="width:31.7%;background:var(--over-2)"></i></div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">
      <div class="between s13"><span class="row" style="gap:8px"><i class="dot" style="background:var(--over-bar)"></i><span class="m2">8–30 дн.</span><span class="muted">4 клиента</span></span>${rub(32300, 'w5')}</div>
      <div class="between s13"><span class="row" style="gap:8px"><i class="dot" style="background:var(--over-2)"></i><span class="m2">31–90 дн.</span><span class="muted">1 клиент</span></span>${rub(15000, 'w5')}</div>
    </div>
  </div>
  <div class="th"><span>С кого начинать</span><span class="row" style="gap:4px">${ic('arrow-down-wide-narrow', 14)}дни просрочки</span></div>
  ${overdueRows.map(([n, p, a, d]) => `<div class="tr"><div class="main"><div class="name">${n}</div><div class="meta">${p}</div></div>
  <div class="end"><span class="amt">${rub(a)}</span>${P.over(d + NB + 'дн.')}</div><a class="ib-btn" href="#" aria-label="Позвонить">${ic('phone', 18)}</a></div>`).join('')}
</section>

<div class="grid2">
  <section class="card card-b">
    <div class="between"><span class="label">Новые заявки</span>${ic('chevron-right', 16, 'muted')}</div>
    <div class="num" style="font-size:24px;line-height:30px;font-weight:600;margin-top:4px">2</div>
    <div class="s13 muted" style="margin-top:2px">1 с товаром, 1 без</div>
  </section>
  <section class="card card-b">
    <div class="between"><span class="label">Остаток</span>${ic('chevron-right', 16, 'muted')}</div>
    <div class="num" style="font-size:20px;line-height:30px;font-weight:600;margin-top:4px">${fmt(1284600)}${NB}<span style="font-size:15px;color:var(--fg-3);font-weight:500">₽</span></div>
    <div class="s13 muted" style="margin-top:2px">22 рассрочки</div>
  </section>
</div>

<section class="card">
  <div class="card-b">
    <div class="between"><span class="label">Придёт по графику</span><span class="s13 muted">4 недели</span></div>
    <div style="margin-top:4px">${big(61500)}</div>
    <div style="margin-top:14px">${forecastChart()}</div>
  </div>
</section>

<section class="card">
  <div class="card-b" style="padding-bottom:12px">
    <div class="between"><span class="label">Касса сегодня</span><a class="link" href="#">Открыть${ic('chevron-right', 16)}</a></div>
    <div class="row" style="margin-top:4px;gap:10px;align-items:baseline"><span class="num big">16</span><span class="m2">платежей</span>${P.neutral('1 сторно', 'undo-2')}</div>
  </div>
  <div class="th"><span>Сотрудник</span><span>Принял</span></div>
  ${[['Ибрагим', 130000, 97.7], ['Хадижат', 3000, 2.3]].map(([n, a, w]) => `<div class="tr" style="display:block"><div class="between"><span class="name">${n}</span><span class="amt">${rub(a)}</span></div>
  <div class="bar" style="margin-top:8px;height:6px"><i style="width:${Math.max(w, 1.5)}%;background:var(--chart-1);border-radius:3px"></i></div></div>`).join('')}
</section>
</main>${tabs('today')}`);

// ================= 2. Заявки =================
const sched12 = (() => {
  const W = 326, H = 44, n = 12, g = 4, bw = (W - g * (n - 1)) / n;
  return `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${Array.from({ length: n }, (_, i) => `<rect x="${(bw + g) * i}" y="0" width="${bw}" height="20" rx="3" fill="${i === n - 1 ? 'var(--blue-200)' : 'var(--blue-100)'}"/>`).join('')}
  <text x="0" y="${H - 4}">дек.</text><text x="${(bw + g) * 5.5 + bw / 2}" y="${H - 4}" text-anchor="middle">май</text><text x="${W}" y="${H - 4}" text-anchor="end">нояб. 2027</text></svg>`;
})();
const contactRow = (extra) => `<div class="row" style="gap:8px"><a class="btn btn-icon" href="#" aria-label="Позвонить">${ic('phone', 18)}</a><a class="btn btn-icon" href="#" aria-label="WhatsApp">${ic('message-circle', 18)}</a><a class="btn" style="flex:1" href="#">${ic('check', 16)}Связались</a><a class="btn btn-icon" style="color:var(--fg-2)" href="#" aria-label="Ещё">${ic('ellipsis', 18)}</a></div>${extra || ''}`;
const s2 = page('Заявки', `${demo}
<header class="top"><div><h1>Заявки</h1><div class="sub">с витрины магазина</div></div></header>
<main class="wrap">
<div class="seg"><span class="on">Новые <span class="n">2</span></span><span>Все <span class="n">14</span></span></div>

<section class="card">
  <div class="card-b" style="padding-bottom:14px">
    <div class="between" style="align-items:flex-start"><div><div class="w6" style="font-size:16px;line-height:22px">Телевизор LG 55″ 4K Smart TV</div>
    <div class="s13 muted" style="margin-top:2px">Покупатель с витрины<br><span class="num">+7 (938) 000-01-02</span></div></div>${P.fresh()}</div>
  </div>
  <div class="kv c4">
    <div><div class="label">Цена</div><div class="v">${rub(54990)}</div></div>
    <div><div class="label">Платёж</div><div class="v">${rub(4583)}<small> /мес</small></div></div>
    <div><div class="label">Срок</div><div class="v num">12<small> мес.</small></div></div>
    <div><div class="label">Взнос</div><div class="v">без взноса</div></div>
  </div>
  <div class="card-b" style="border-top:1px solid var(--line);padding-top:12px">
    <div class="between"><span class="label">График</span><span class="s13 m2 num">11 × 4${NB}583${NB}₽ + 4${NB}577${NB}₽</span></div>
    <div style="margin-top:8px">${sched12}</div>
  </div>
  <div class="card-b" style="border-top:1px solid var(--line);display:flex;flex-direction:column;gap:10px">
    <div class="between s13"><span class="muted">13 ноября, 09:33</span><span class="muted">2 дня ждёт ответа</span></div>
    <div class="grid2" style="gap:8px"><a class="btn" href="#">${ic('x', 16)}Отказать</a><a class="btn btn-primary" href="#">${ic('check', 16)}Одобрить</a></div>
    ${contactRow()}
  </div>
</section>

<section class="card">
  <div class="card-b" style="padding-bottom:14px">
    <div class="between" style="align-items:flex-start"><div><div class="w6" style="font-size:16px;line-height:22px">Заявка без товара</div>
    <div class="s13 muted" style="margin-top:2px">Покупатель с витрины<br><span class="num">+7 (938) 000-01-04</span></div></div>${P.fresh()}</div>
    <div style="margin-top:12px;padding:10px 12px;background:var(--surface-2);border-radius:8px;font-size:15px;line-height:21px">«Ищу кондиционер до 40${NB}000${NB}₽»</div>
  </div>
  <div class="kv c3">
    <div><div class="label">Бюджет</div><div class="v">${rub(40000)}</div></div>
    <div><div class="label">Срок</div><div class="v" style="font-size:15px">обсудим</div></div>
    <div><div class="label">Взнос</div><div class="v" style="font-size:15px">нет</div></div>
  </div>
  <div class="card-b" style="border-top:1px solid var(--line);display:flex;flex-direction:column;gap:10px">
    <div class="between s13"><span class="muted">12 ноября, 09:33</span><span class="muted">3 дня ждёт ответа</span></div>
    <div class="grid2" style="gap:8px"><a class="btn" href="#">${ic('x', 16)}Отказать</a><a class="btn btn-primary" href="#">${ic('package', 16)}Подобрать товар</a></div>
    ${contactRow()}
  </div>
</section>
</main>${tabs('apps')}`);

// ================= 3. Клиенты =================
const G = [
  ['Просрочка', 'over', [
    ['Евлоева Зарема', 'Apple iPhone 15 128 ГБ', 45000, P.over('15 000 ₽ · 40 дн.'.replace(/ /g, NB))],
    ['Белхароев Магомед', 'Холодильник Side-by-side', 120950, P.over('20 200 ₽ · 20 дн.'.replace(/ /g, NB))],
    ['Мутальева Хадижат', 'Наушники Apple AirPods Pro', 23174, P.over('3 900 ₽ · 15 дн.'.replace(/ /g, NB))],
    ['Цечоев Беслан', 'Товары из тетради', 12000, P.over('6 000 ₽ · 10 дн.'.replace(/ /g, NB))],
    ['Плиева Фатима', 'Пылесос Samsung', 13094, P.over('2 200 ₽ · 10 дн.'.replace(/ /g, NB))],
  ]],
  ['Срок сегодня', 'wait', [
    ['Котиев Ислам', 'Холодильник Side-by-side', 120950, P.wait('20 200 ₽ сегодня'.replace(/ /g, NB))],
  ]],
  ['По графику', 'plan', [
    ['Галаев Руслан', 'Стиральная машина LG 7 кг', 22054, 'след. 15 февр.'],
    ['Хамхоева Залина', 'Наушники Apple AirPods Pro', 19274, 'след. 16 дек.'],
    ['Котиев Ислам', 'Пылесос Dyson V12', 44130, 'след. 15 дек.'],
    ['Мержоев Тимур', 'Телевизор Samsung 50″', 31450, 'след. 12 дек.'],
    ['Яндиев Хасан', 'Samsung Galaxy S24', 75590, 'след. 15 дек.'],
    ['Яндиев Хасан', 'Стиральная машина LG 8 кг', 22190, 'след. 15 дек.'],
    ['Галаев Руслан', 'Микроволновая печь Samsung', 10070, 'след. 15 дек.'],
    ['Мальсагова Лейла', 'Пылесос Dyson V12', 55430, 'след. 15 дек.'],
    ['Дзейтов Ахмед', 'Xiaomi Redmi Note 13', 22166, 'след. 15 дек.'],
    ['ГІазиков Адам', 'Samsung Galaxy S24', 75590, 'след. 15 дек.'],
  ]],
  ['Ждут подтверждения', 'wait', [
    ['Аушева Хава', 'Холодильник Side-by-side', 132949, P.wait('Подтвердить')],
    ['Ахильгова Мадина', 'Samsung Galaxy S24', 83089, P.wait('Подтвердить')],
    ['Евлоева Зарема', 'Xiaomi Redmi Note 13', 23177, P.wait('Подтвердить')],
  ]],
  ['Черновики и закрытые', 'draft', [
    ['Котиев Ислам', 'Apple iPhone 13 128 ГБ', 63959, P.draft()],
    ['Евлоева Зарема', 'Холодильник Side-by-side', 132949, P.neutral('Отменён', 'circle-x')],
    ['Оздоева Марьям', 'Samsung Galaxy S24', 83089, P.neutral('Товар возвращён', 'undo-2')],
  ]],
];
const groupSum = (rows) => rows.reduce((s, r) => s + r[2], 0);
const s3 = page('Клиенты', `${demo}
<header style="padding:16px var(--pad) 0">
  <div class="between" style="align-items:flex-start"><div class="row" style="gap:20px;align-items:flex-end">
    <div style="white-space:nowrap;font-size:20px;line-height:28px;font-weight:650;letter-spacing:-0.02em;padding-bottom:10px;border-bottom:2px solid var(--accent)">Рассрочки <span class="num" style="color:var(--fg-3);font-weight:500;font-size:15px">22</span></div>
    <div style="white-space:nowrap;font-size:16px;line-height:28px;font-weight:500;color:var(--fg-3);padding-bottom:12px">Все клиенты</div></div>
  <a class="btn btn-primary btn-sm" href="#">${ic('plus', 16)}Новая</a></div>
</header>
<div class="hr"></div>
<main class="wrap" style="padding-top:14px">
<div class="row" style="gap:8px">
  <div class="row" style="flex:1;height:40px;padding:0 12px;gap:8px;background:var(--surface);border:1px solid var(--line-strong);border-radius:8px;color:var(--fg-3)">${ic('search', 17)}<span class="s13" style="font-size:14px">№, ФИО, телефон, паспорт</span></div>
  <a class="btn btn-icon" style="color:var(--fg-2)" href="#" aria-label="Фильтры">${ic('sliders-horizontal', 18)}</a>
</div>
<div class="seg"><span class="on">Все <span class="n">22</span></span><span>Просрочка <span class="n over">5</span></span><span>Ждут <span class="n">3</span></span><span>Закрытые <span class="n">3</span></span></div>

<section class="card">
  <div class="kv c3" style="border-top:0">
    <div><div class="label">Остаток</div><div class="v" style="font-size:15px">${rub(1284600)}</div></div>
    <div><div class="label">Просрочено</div><div class="v" style="font-size:15px;color:var(--over)">${rub(47300)}</div></div>
    <div><div class="label">Сегодня</div><div class="v" style="font-size:15px">${rub(20200)}</div></div>
  </div>
</section>

<section class="card" style="overflow:hidden">
  <div class="th" style="border-top:0"><span>Клиент · товар</span><span>Остаток</span></div>
  ${G.map(([title, kind, rows]) => `
  <div class="between" style="padding:10px 16px 6px;border-top:1px solid var(--line)"><span class="row" style="gap:8px"><i class="dot" style="background:${{ over: 'var(--over-bar)', wait: '#D99A2B', plan: 'var(--accent)', draft: 'var(--fg-4)' }[kind]}"></i><span class="s13 w6">${title}</span><span class="s13 muted num">${rows.length}</span></span><span class="s13 muted">${rub(groupSum(rows))}</span></div>
  ${rows.map(([n, p, a, st]) => `<div class="tr" style="border-top:0;padding-top:9px;padding-bottom:9px;${kind === 'draft' ? 'opacity:.92' : ''}"><div class="main"><div class="name">${n}</div><div class="meta">${p}</div></div>
  <div class="end"><span class="amt" ${kind === 'draft' ? 'style="color:var(--fg-3)"' : ''}>${rub(a)}</span>${st.startsWith('<') ? st : `<span class="s13 muted">${st.replace(/ /g, NB)}</span>`}</div></div>`).join('<div class="hr" style="margin-left:16px"></div>')}`).join('')}
</section>
</main>${tabs('clients')}`);

// ================= 4. Договор =================
const schedule = [
  ['Взнос', '6 сент.', 4000, P.paid()],
  ['1', '6 окт.', 6000, P.paid('Оплачено · +40 дн.'.replace(/ /g, NB))],
  ['2', '5 нояб.', 6000, P.over('10 дн.'.replace(/ /g, NB))],
  ['3', '5 дек.', 6000, P.wait()],
];
const s4 = page('Договор Т-000017', `${demo}
<header class="between" style="padding:12px var(--pad)">
  <a class="btn btn-icon" style="color:var(--fg)" href="#" aria-label="Назад">${ic('arrow-left', 18)}</a>
  <div style="text-align:center"><div class="s12 muted">Договор</div><div class="num w6" style="font-size:15px">Т-000017</div></div>
  <a class="btn btn-icon" style="color:var(--fg)" href="#" aria-label="Ещё">${ic('ellipsis', 18)}</a>
</header>
<main class="wrap">
<section class="card card-b">
  <div class="row" style="gap:12px;align-items:flex-start">
    <div class="avatar" style="width:44px;height:44px">ЦБ</div>
    <div style="flex:1"><div class="w6" style="font-size:18px;line-height:24px;letter-spacing:-0.01em">Цечоев Беслан</div>
      <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${pill('over', 'Платит тяжело · В', 'triangle-alert')}${P.neutral('Из тетради', 'file-text')}</div></div>
  </div>
  <div class="row s13 muted" style="gap:6px;margin-top:12px;align-items:flex-start">${ic('info', 15)}<span>Перенесена из тетради — в историю и рейтинг не идёт</span></div>
  <div class="grid2" style="gap:8px;margin-top:14px"><a class="btn" href="#">${ic('phone', 16)}Позвонить</a><a class="btn" href="#">${ic('message-circle', 16)}WhatsApp</a></div>
</section>

<section class="card" style="border-color:var(--over-line);overflow:hidden">
  <div class="card-b" style="padding-bottom:12px;background:var(--over-soft);border-bottom:1px solid var(--over-line);margin-bottom:16px">
    <div class="between"><span class="label" style="color:var(--over)">Ноябрь не оплачен · 10 дн.</span><span class="s13" style="color:var(--over)">с 5 нояб.</span></div>
    <div style="margin-top:4px">${big(6000, 'over')}</div>
  </div>
  <div style="padding:0 16px 16px;display:flex;flex-direction:column;gap:8px">
    <a class="btn btn-primary btn-block" href="#">${ic('wallet', 18)}Принять платёж</a>
    <a class="btn btn-block" href="#">${ic('message-circle', 16)}Напомнить в WhatsApp</a>
  </div>
</section>

<section class="card">
  <div class="card-b">
    <div class="between"><span class="label">Осталось</span><span class="s13 muted">из ${rub(22000)}</span></div>
    <div style="margin-top:4px">${big(12000)}</div>
    <div class="bar" style="margin-top:14px;height:10px;gap:2px;background:transparent">
      <i style="width:18.2%;background:var(--chart-1);border-radius:3px"></i><i style="width:27.3%;background:var(--chart-1);border-radius:3px"></i><i style="width:27.3%;background:var(--over-bar);border-radius:3px"></i><i style="width:27.2%;background:var(--slate-100);border-radius:3px"></i></div>
    <div style="display:grid;grid-template-columns:18.2% 27.3% 27.3% 27.2%;margin-top:6px" class="s12 muted"><span>взнос</span><span>окт.</span><span style="color:var(--over)">нояб.</span><span>дек.</span></div>
  </div>
  <div class="kv c3">
    <div><div class="label">Оплачено</div><div class="v" style="font-size:15px">${rub(10000)}</div></div>
    <div><div class="label">Просрочено</div><div class="v" style="font-size:15px;color:var(--over)">${rub(6000)}</div></div>
    <div><div class="label">5 дек. · 3/3</div><div class="v" style="font-size:15px">${rub(6000)}</div></div>
  </div>
  <div class="tr" style="border-top:1px solid var(--line)"><div class="ib-btn" style="color:var(--fg-2);background:var(--surface-2);border-color:var(--line)">${ic('package', 18)}</div><div class="main"><div class="row" style="gap:8px"><span class="name">Товары</span>${P.paid('Действует')}</div><div class="meta" style="margin-top:2px">Взял 6 сентября<br>Взнос ${rub(4000)} + 3${NB}×${NB}${rub(6000)}</div></div></div>
</section>

<div class="seg"><span class="on">Платежи <span class="n over">1</span></span><span>Товар и условия</span><span>Клиент</span></div>

<section class="card">
  <div class="sec-h"><h2>Отметка просрочки</h2>${P.wait('Трудности')}</div>
  <div style="padding:0 16px 14px">
    <div style="font-size:15px;line-height:21px">«Задержали зарплату, обещал до 20-го»</div>
    <div class="s13 muted" style="margin-top:4px">Ибрагим Мальсагов · 15 ноября 2026</div>
    <div class="grid2" style="gap:8px;margin-top:12px"><a class="btn" href="#">${ic('flag', 16)}Отметить</a><a class="btn btn-ghost" href="#">Снять отметку</a></div>
  </div>
</section>

<section class="card" style="overflow:hidden">
  <div class="sec-h"><h2>График платежей</h2><span class="s13 muted">4 платежа</span></div>
  <div class="th"><span style="width:52px">№</span><span style="flex:1">Дата</span><span style="width:84px;text-align:right">Сумма</span></div>
  ${schedule.map(([n, d, a, st], i) => `<div class="tr" style="${i === 3 ? 'background:var(--blue-25)' : ''}"><span class="s13 muted num" style="width:40px">${n}</span><div class="main"><div class="name num" style="${i === 2 ? 'color:var(--over)' : ''}">${d}</div><div style="margin-top:4px">${st}</div></div><span class="amt" style="${i === 2 ? 'color:var(--over);font-weight:600' : ''}">${rub(a)}</span></div>`).join('')}
</section>

<section class="card">
  <div class="sec-h"><h2>Принятые деньги</h2><span class="s13 muted">${rub(10000)}</span></div>
  <div class="th"><span>Дата · способ · кто принял</span><span>Сумма</span></div>
  <div class="tr"><div class="main"><div class="name">15 ноября</div><div class="meta">Перевод по номеру или на карту · Ибрагим&nbsp;М.</div></div>
    <div class="end"><span class="amt">${rub(6000)}</span><a class="link" style="color:var(--fg-2);font-weight:500" href="#">${ic('rotate-ccw', 14)}Сторно</a></div></div>
  <div class="tr"><div class="main"><div class="name">6 сентября</div><div class="meta">Первый взнос · наличные · Ибрагим&nbsp;М.</div></div>
    <div class="end"><span class="amt">${rub(4000)}</span><a class="link" style="color:var(--fg-2);font-weight:500" href="#">${ic('rotate-ccw', 14)}Сторно</a></div></div>
</section>

<section class="card card-b">
  <div class="between"><h2 style="font-size:15px;font-weight:600">Напоминание в WhatsApp</h2><span class="s13 muted">не отправляли</span></div>
  <div style="margin-top:10px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--slate-25);font-size:14px;line-height:20px;color:var(--fg-2)">Беслан, добрый день! Платёж за ноябрь — ${rub(6000)}, срок был 5 ноября. Электроника Назрань.</div>
  <a class="btn btn-block" style="margin-top:10px" href="#">${ic('send', 16)}Отправить напоминание</a>
</section>
</main>${tabs('clients')}`);

// ================= 5. Ещё =================
const item = (icon, label, right = '', last = false) => `<div class="tr" style="padding:0 16px;height:52px;${last ? '' : ''}"><span style="color:var(--fg-2)">${ic(icon, 20)}</span><span class="main" style="font-size:15px;font-weight:500">${label}</span>${right}<span class="muted">${ic('chevron-right', 16)}</span></div>`;
const grp = (title, items) => `<div class="s13 w6 muted" style="padding:16px 4px 8px">${title}</div><section class="card">${items.join('')}</section>`;
const s5 = page('Ещё', `${demo}
<div style="height:64px;background:rgba(14,28,44,.32)"></div>
<div style="background:var(--bg);border-radius:16px 16px 0 0;margin-top:-16px;position:relative;padding-bottom:28px;min-height:calc(100vh - 78px)">
  <div style="display:flex;justify-content:center;padding-top:8px"><i style="width:36px;height:4px;border-radius:2px;background:var(--slate-150);display:block"></i></div>
  <div class="between" style="padding:10px var(--pad) 12px"><h1 style="font-size:22px;line-height:28px">Все разделы</h1><a class="btn btn-icon" style="color:var(--fg-2)" href="#" aria-label="Закрыть">${ic('x', 18)}</a></div>
  <main class="wrap" style="gap:0">
  <section class="card">
    <div class="tr" style="padding:14px 16px"><div class="avatar">ЭН</div><div class="main"><div class="name w6">Электроника Назрань</div><div class="meta">Владелец · Назрань</div></div><span class="muted">${ic('chevron-right', 16)}</span></div>
    <div class="kv c2"><div><div class="label">Рассрочек</div><div class="v num">22</div></div><div><div class="label">Остаток</div><div class="v">${rub(1284600)}</div></div></div>
  </section>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px">
    ${[['wallet', 'Принять платёж', true], ['file-plus', 'Новая рассрочка'], ['user-plus', 'Новый клиент']].map(([i, l, p]) => `<a href="#" style="display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:12px;border-radius:10px;text-decoration:none;${p ? 'background:var(--accent);color:#fff;box-shadow:0 1px 2px rgba(13,75,115,.25)' : 'background:var(--surface);border:1px solid var(--line);color:var(--fg)'}">${ic(i, 20)}<span style="font-size:13px;line-height:17px;font-weight:600">${l}</span></a>`).join('')}
  </div>
  ${grp('Главное', [item('calendar-days', 'Сегодня'), item('inbox', 'Заявки', P.fresh('2 новых')), item('users', 'Клиенты', '<span class="s13 muted num">22</span>'), item('package', 'Товары')])}
  ${grp('Деньги', [item('wallet', 'Касса', '<span class="s13 muted num">16 сегодня</span>'), item('calculator', 'Калькулятор'), item('chart-column', 'Отчёты')])}
  ${grp('Настройки', [item('tag', 'Варианты рассрочки'), item('contact', 'Сотрудники', '<span class="s13 muted num">2</span>')])}
  ${grp('Магазин', [item('message-circle', 'WhatsApp и город')])}
  <section class="card" style="margin-top:20px"><div class="tr" style="padding:0 16px;height:52px"><span style="color:var(--fg-2)">${ic('log-out', 20)}</span><span class="main" style="font-size:15px;font-weight:500;color:var(--fg-2)">Выйти</span></div></section>
  </main>
</div>`);
document_write();
function document_write() {
  for (const [f, h] of [['1-today', s1], ['2-applications', s2], ['3-clients', s3], ['4-contract', s4], ['5-more', s5]]) {
    fs.writeFileSync(OUT + f + '.html', h.replace('<body>', f === '5-more' ? '<body class="sheet-page">' : '<body>'));
  }
  console.log('ok');
}
