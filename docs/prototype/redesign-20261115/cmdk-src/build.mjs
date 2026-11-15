// Сборка прототипа «Префикс»: 5 статичных экранов 390 px, шрифты вшиты base64.
import fs from 'node:fs';
const T = '/tmp/redesign-tools4/cmdk';
const OUT = '/tmp/redesign-out4/cmdk';

const fontCss = fs.readFileSync(`${T}/fonts-local.css`, 'utf8').replace(/url\(fonts\/(f\d+\.woff2)\)/g, (_, f) =>
  `url(data:font/woff2;base64,${fs.readFileSync(`${T}/fonts/${f}`).toString('base64')})`);
const css = fs.readFileSync(`${T}/style.css`, 'utf8');

// ——— иконки (линейные, 24-сетка, один штрих) ———
const P = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  filter: '<path d="M3 6h18M7 12h10M10 18h4"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  userplus: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 12v6M9 15h6"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  users: '<circle cx="9" cy="7" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/><path d="M21 11h-4a2 2 0 0 0 0 4h4z"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>',
  tag: '<path d="M12 2H2v10l9.3 9.3a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7" cy="7" r="1.2"/>',
  badge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M15 10h3M15 14h3M6 17a3 3 0 0 1 6 0"/>',
  store: '<path d="M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  note: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// ——— статус-кружок в духе Linear: заливка = доля выплаты ———
const TONE = { pay: 'var(--brand)', late: 'var(--neg)', gray: 'var(--faint)', warn: 'var(--warn)' };
function ring(kind, pct = 0, size = 16) {
  const s = size, c = s / 2, R = s / 2 - 1.25, r = R - 2.4;
  const sv = (inner) => `<svg class="ring" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="width:${s}px;height:${s}px" aria-hidden="true">${inner}</svg>`;
  if (kind === 'wait') return sv(`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${TONE.gray}" stroke-width="1.5" stroke-dasharray="2.2 2.2"/>`);
  if (kind === 'draft') return sv(`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${TONE.gray}" stroke-width="1.5" stroke-dasharray="0.6 2.6" stroke-linecap="round"/>`);
  if (kind === 'cancel') return sv(`<circle cx="${c}" cy="${c}" r="${R + .5}" fill="${TONE.gray}"/><path d="M${c - 2.6} ${c - 2.6}l5.2 5.2M${c + 2.6} ${c - 2.6}l-5.2 5.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`);
  if (kind === 'return') return sv(`<circle cx="${c}" cy="${c}" r="${R + .5}" fill="${TONE.gray}"/><path d="M${c + 2.8} ${c + 2.4}v-1.4a2 2 0 0 0-2-2H${c - 2.6}m1.8-1.9-1.9 1.9 1.9 1.9" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (kind === 'done') return sv(`<circle cx="${c}" cy="${c}" r="${R + .5}" fill="${TONE.pay}"/><path d="M${c - 3} ${c}l2 2 4-4.2" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  const col = TONE[kind] || TONE.pay;
  let pie = '';
  if (pct >= 1) pie = `<circle cx="${c}" cy="${c}" r="${r}" fill="${col}"/>`;
  else if (pct > 0) {
    const a = pct * 2 * Math.PI, x = c + r * Math.sin(a), y = c - r * Math.cos(a);
    pie = `<path d="M${c} ${c}L${c} ${c - r}A${r} ${r} 0 ${pct > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z" fill="${col}"/>`;
  }
  return sv(`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${col}" stroke-width="1.5"/>${pie}`);
}

const rub = (s) => `<span class="nw">${s}&nbsp;<span class="rub">₽</span></span>`;

// ——— каркас ———
const SCOPES = [['/', 'Сегодня'], ['/', 'Заявки', 2], ['@', 'Клиенты'], ['⌘', 'Ещё']];
function dock(active, q, opts = {}) {
  const sc = SCOPES.map(([px, name, n], i) =>
    `<a class="scope${i === active ? ' on' : ''}"><span class="px">${px}</span>${name}${n ? `<span class="cnt">${n}</span>` : ''}</a>`).join('');
  return `<nav class="dock">
  <div class="scopes">${sc}</div>
  <div class="cmd">
    <div class="field${opts.focus ? ' focus' : ''}"><div class="q">${q}</div>${opts.focus ? '<kbd>esc</kbd>' : '<kbd>⌘K</kbd>'}</div>
    <button class="pay"><span class="r">₽</span>Принять</button>
  </div>
</nav>`;
}
const sys = `<div class="sys"><span class="tnum">9:41</span><span class="r"><svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1" fill="#121B25"/><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="#121B25"/><rect x="10" y="3" width="3" height="9" rx="1" fill="#121B25"/><rect x="15" y="0" width="3" height="12" rx="1" fill="#121B25"/></svg><span class="bat"><i></i></span></span></div>`;
function path(crumbs, side = '', lead = '<span class="org">ЭН</span>') {
  return `<header class="path">${lead}<div class="crumbs">${crumbs}</div>${side}</header>`;
}
function page(name, title, extraCss, body) {
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=390,initial-scale=1">
<title>${title} — «Префикс»</title><style>${fontCss}\n${css}\n${extraCss}</style></head><body>${sys}${body}</body></html>`;
  fs.writeFileSync(`${OUT}/${name}.html`, html);
}

// ════════════ 1. Сегодня ════════════
const late = [
  ['Евлоева Зарема', 'Apple iPhone 13', 40, '15 000', .35],
  ['Белхароев Магомед', 'Холодильник', 20, '20 200', .1],
  ['Мутальева Хадижат', 'Наушники AirPods', 15, '3 900', .15],
  ['Цечоев Беслан', 'Товары · из тетради', 10, '6 000', .45],
  ['Плиева Фатима', 'Пылесос Samsung', 10, '2 200', .2],
];
page('1-today', 'Сегодня', `
.hero{position:relative;padding:22px 16px 20px;overflow:hidden}
.glow{position:absolute;left:-40px;top:-30px;width:420px;height:230px;pointer-events:none;
  background:radial-gradient(42% 46% at 32% 52%,rgba(56,182,240,.26),transparent 70%),radial-gradient(38% 40% at 60% 46%,rgba(21,112,168,.18),transparent 72%);filter:blur(8px)}
.hero>*:not(.glow){position:relative}
.hl{display:flex;align-items:center;gap:8px;font-size:15px;color:var(--ink-2)}
.hl .live{display:inline-flex;align-items:center;gap:5px;font:500 12px/1 var(--fig);color:var(--pos);margin-left:auto}
.hl .live i{width:6px;height:6px;border-radius:50%;background:var(--pos);box-shadow:0 0 0 3px var(--pos-soft)}
.big{font:600 56px/1 var(--sans);letter-spacing:-.035em;font-variant-numeric:tabular-nums;margin:8px 0 18px;white-space:nowrap;color:var(--ink)}
.big .rub{font-size:32px;font-weight:500;color:var(--muted);letter-spacing:0;margin-left:4px}
.plan{height:8px;border-radius:4px;background:var(--surface);border:1px solid var(--brand-line);overflow:hidden;position:relative}
.plan i{position:absolute;left:0;top:0;bottom:0;width:85%;background:var(--brand);border-radius:3px 0 0 3px}
.plan b{position:absolute;left:85%;top:0;bottom:0;right:0;background:repeating-linear-gradient(-45deg,var(--brand-soft) 0 3px,transparent 3px 6px)}
.planrow{display:flex;justify-content:space-between;margin-top:9px;font:400 13px/1.3 var(--fig);color:var(--muted)}
.planrow b{font-weight:500;color:var(--ink)}
.grp{display:flex;align-items:center;gap:8px;height:34px;padding:0 14px;background:var(--sunken);border-top:1px solid var(--line);font:500 12.5px/1 var(--fig);color:var(--ink-2)}
.panel>.grp:first-child{border-top:0}
.grp .sp{flex:1}
.grp .neg{color:var(--neg-ink)}
.bk{padding:10px 14px 12px;border-top:1px solid var(--line)}
.bkbar{display:flex;gap:2px;height:6px}
.bkbar i{border-radius:2px}
.bkl{display:flex;justify-content:space-between;margin-top:7px;font:400 12.5px/1.2 var(--fig);color:var(--muted)}
.bkl span b{color:var(--ink);font-weight:500}
.bkl .sw{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:0}
.btn.sm{height:34px;padding:0 12px;font-size:13.5px;border-radius:8px}
.row .s .days{margin-right:6px}
.cmds{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:10px}
.grid{display:grid;grid-template-columns:1fr 1fr}
.cell{padding:14px 14px 13px;border-top:1px solid var(--line);min-width:0}
.cell:nth-child(-n+2){border-top:0}
.cell:nth-child(odd){border-right:1px solid var(--line)}
.cell.w{grid-column:1/-1;border-right:0}
.cell .l{font-size:13px;color:var(--muted)}
.cell .v{font:600 22px/1.15 var(--sans);letter-spacing:-.02em;font-variant-numeric:tabular-nums;margin-top:4px;white-space:nowrap}
.cell .v .rub{font-size:16px;color:var(--muted);font-weight:500}
.cell .h{font:400 12.5px/1.3 var(--fig);color:var(--muted);margin-top:3px}
.wk{display:flex;align-items:flex-end;gap:6px;height:38px;margin-top:12px}
.wk div{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px}
.wk i{display:block;width:100%;border-radius:3px;background:var(--brand-soft);border:1px solid var(--brand-line)}
.wk i.on{background:var(--brand);border-color:var(--brand)}
.wkl{display:flex;gap:6px;margin-top:5px}
.wkl span{flex:1;text-align:center;font:400 12px/1 var(--fig);color:var(--muted)}
.wkl span.on{color:var(--ink);font-weight:500}
.kas{display:grid;grid-template-columns:auto 1fr auto;gap:8px 12px;align-items:center;margin-top:12px;font-size:13.5px}
.kas .bar{height:6px;border-radius:3px;background:var(--sunken)}
.kas .bar i{display:block;height:100%;border-radius:3px;background:var(--brand)}
.kas .n{font:500 13px/1 var(--fig);text-align:right;white-space:nowrap}
.cell .top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
`, `
${path('<b>Электроника Назрань</b><span class="sep">/</span><span class="cur">Сегодня</span>', '<span class="side">вс, 15 ноя</span>')}
<section class="hero">
  <div class="glow"></div>
  <p class="hl">Пришло сегодня <span class="live"><i></i>16 платежей</span></p>
  <div class="big">114&#8239;303<span class="rub">₽</span></div>
  <div class="plan" role="img" aria-label="85 процентов плана"><i></i><b></b></div>
  <div class="planrow"><span>из <b>134 503 ₽</b></span><span>ждём ещё <b>20 200 ₽</b></span></div>
</section>

<div class="wrap">
  <section class="sec" style="margin-top:6px">
    <div class="sh"><h2>Сейчас</h2><span class="c">8</span><span class="sp"></span><span class="keys"><kbd>J</kbd><kbd>K</kbd></span></div>
    <div class="panel">
      <div class="grp">Ждём сегодня<span class="sp"></span>${rub('20 200')}</div>
      <div class="row">${ring('pay', .1)}<div class="main"><div class="t">Котиев Ислам</div><div class="s">Холодильник</div></div>
        <div class="amt"><div class="a">20 200 ₽</div><div class="m">срок сегодня</div></div>
        <button class="btn pri sm">Принять</button></div>

      <div class="grp"><span class="neg">Просрочка</span> · 5<span class="sp"></span><span class="neg">${rub('47 300')}</span></div>
      <div class="bk"><div class="bkbar"><i style="flex:323;background:#E58C84"></i><i style="flex:150;background:var(--neg-ink)"></i></div>
        <div class="bkl"><span><i class="sw" style="background:#E58C84"></i>8–30 дн. <b>32 300 ₽</b></span><span><i class="sw" style="background:var(--neg-ink)"></i>31–90 дн. <b>15 000 ₽</b></span></div></div>
      ${late.map(([n, p, d, a, pct]) => `<div class="row">${ring('late', pct)}<div class="main"><div class="t">${n}</div><div class="s"><span class="days">${d} дн.</span>${p}</div></div>
        <div class="amt"><div class="a">${a} ₽</div></div><button class="icobtn bd" aria-label="Позвонить">${ic('phone')}</button></div>`).join('')}

      <div class="grp">Заявки · 2<span class="sp"></span>новые</div>
      <div class="row">${ring('wait')}<div class="main"><div class="t">Телевизор LG 55″ 4K</div><div class="s">54 990 ₽ → 4 583 ₽/мес · 12 мес</div></div>${ic('chev')}</div>
      <div class="row">${ring('wait')}<div class="main"><div class="t">«Ищу кондиционер до 40 000 ₽»</div><div class="s">без товара · срок обсудим</div></div>${ic('chev')}</div>
    </div>
    <div class="cmds">
      <div class="cmdrow"><span class="px">${ic('send', 's14')}</span><span class="sp">Напомнить всем просрочкам</span><span class="n">5</span><kbd>Н</kbd></div>
    </div>
  </section>

  <section class="sec">
    <div class="sh"><h2>Деньги</h2><span class="sp"></span><span class="rt" style="color:var(--brand-ink);font-family:var(--sans);font-size:13.5px">Отчёты</span><kbd>⌘7</kbd></div>
    <div class="panel grid">
      <div class="cell"><div class="l">Придёт за неделю</div><div class="v">61&#8239;500 <span class="rub">₽</span></div>
        <div class="wk"><div><i class="on" style="height:36px"></i></div><div><i style="height:36px"></i></div><div><i style="height:19px"></i></div><div><i style="height:22px"></i></div></div>
        <div class="wkl"><span class="on">15</span><span>22</span><span>29</span><span>6</span></div></div>
      <div class="cell"><div class="l">Остаток у клиентов</div><div class="v">1&#8239;284&#8239;600 <span class="rub">₽</span></div><div class="h">22 рассрочки</div></div>
      <div class="cell w"><div class="top"><div class="l">Касса</div><div class="h" style="margin:0">16 платежей · 1 сторно</div></div>
        <div class="kas"><span>Ибрагим</span><div class="bar"><i style="width:100%"></i></div><span class="n">130 тыс ₽</span>
        <span>Хадижат</span><div class="bar"><i style="width:3%"></i></div><span class="n">3 000 ₽</span></div></div>
    </div>
  </section>
</div>
${dock(0, '<span class="caret"></span><span class="ghost">принять платёж Котиев…</span>')}
`);

// ════════════ 2. Заявки ════════════
page('2-applications', 'Заявки', `
.head{padding:18px 16px 0;display:flex;align-items:center;gap:10px}
.head h1{font:600 24px/1.2 var(--sans);letter-spacing:-.02em}
.views{display:flex;gap:4px;padding:14px 16px 0}
.view{height:30px;padding:0 10px;border-radius:7px;display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--muted);border:1px solid transparent}
.view.on{background:var(--surface);border-color:var(--line);box-shadow:var(--sh-1);color:var(--ink)}
.view .c{font:500 12px/1 var(--fig);color:var(--muted)}
.legend{display:flex;gap:14px;padding:12px 16px 4px;font-size:12.5px;color:var(--muted);white-space:nowrap}
.legend span{display:inline-flex;gap:5px;align-items:center}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-l);margin:12px 16px 0;box-shadow:var(--sh-1)}
.ch{display:flex;align-items:center;gap:8px;padding:12px 14px 0;font:400 12.5px/1 var(--fig);color:var(--muted)}
.ch .sp{flex:1}
.ttl{padding:8px 14px 0;font:600 18px/1.3 var(--sans);letter-spacing:-.01em}
.quote{padding:8px 14px 0;font:500 18px/1.35 var(--sans);letter-spacing:-.01em}
.who{display:flex;align-items:center;gap:8px;padding:6px 14px 0;font-size:13.5px;color:var(--ink-2)}
.who .ph{font-size:13.5px;color:var(--ink-2);white-space:nowrap}
.who .sp{flex:1}
.calc{display:grid;grid-template-columns:1.3fr .8fr 1fr 1.2fr;margin:14px 14px 0;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.calc>div{padding:9px 10px;border-left:1px solid var(--line);min-width:0}
.calc>div:first-child{border-left:0}
.calc .l{font-size:12px;color:var(--muted)}
.calc .v{font:500 14px/1.3 var(--fig);white-space:nowrap;margin-top:2px;letter-spacing:-.02em}
.calc .hi{background:var(--brand-soft)}
.calc .hi .v{color:var(--brand-ink);font-weight:600}
.calc .hi .l{color:var(--brand-ink)}
.formula{padding:8px 14px 0;font:400 12.5px/1.4 var(--fig);color:var(--muted)}
.acts{display:flex;gap:8px;padding:14px 14px 0}
.acts .btn.pri{flex:1}
.sub{display:flex;align-items:center;gap:4px;padding:8px 6px 8px 8px;margin-top:12px;border-top:1px solid var(--line)}
.sub .btn{height:36px;font-size:13.5px;padding:0 10px}
.sub .sp{flex:1}
.end{display:flex;align-items:center;gap:12px;margin:26px 16px 0;font-size:13px;color:var(--muted);white-space:nowrap}
.end::before,.end::after{content:"";flex:1;height:1px;background:var(--line)}
`, `
${path('<b>Электроника Назрань</b><span class="sep">/</span><span class="cur">Заявки</span>', '<span class="side">2 новые</span>')}
<div class="head"><h1>Заявки</h1></div>
<div class="views"><span class="view on">${ring('wait', 0, 14)}Новые <span class="c">2</span></span><span class="view">Все</span></div>
<div class="legend"><span><kbd>↵</kbd>одобрить</span><span><kbd>⌫</kbd>отказать</span><span><kbd>С</kbd>связались</span></div>

<article class="card">
  <div class="ch">${ring('wait', 0, 14)}<span>Новая · с витрины</span><span class="sp"></span><span>13 ноя, 09:33</span></div>
  <h2 class="ttl">Телевизор LG 55″ 4K Smart TV</h2>
  <div class="who">Покупатель с витрины<span class="sp"></span><span class="ph">+7 938 000-01-02</span></div>
  <div class="calc">
    <div><div class="l">Цена</div><div class="v">54 990 ₽</div></div>
    <div><div class="l">Взнос</div><div class="v">нет</div></div>
    <div><div class="l">Срок</div><div class="v">12 мес</div></div>
    <div class="hi"><div class="l">В месяц</div><div class="v">4 583 ₽</div></div>
  </div>
  <div class="formula">54 990 ₽ ÷ 12 = 4 583 ₽ · цена не растёт</div>
  <div class="acts"><button class="btn pri">${ic('check')}Одобрить<kbd class="inv">↵</kbd></button><button class="btn">Отказать<kbd>⌫</kbd></button></div>
  <div class="sub"><button class="btn ghost">${ic('phone')}Позвонить</button><button class="btn ghost">${ic('chat')}WhatsApp</button><span class="sp"></span><button class="btn ghost">Связались</button></div>
</article>

<article class="card">
  <div class="ch">${ring('wait', 0, 14)}<span>Новая · без товара</span><span class="sp"></span><span>12 ноя, 09:33</span></div>
  <p class="quote">«Ищу кондиционер до 40&nbsp;000&nbsp;₽»</p>
  <div class="who">Покупатель с витрины<span class="sp"></span><span class="ph">+7 938 000-01-04</span></div>
  <div class="calc">
    <div><div class="l">Бюджет</div><div class="v">≤ 40 000 ₽</div></div>
    <div><div class="l">Взнос</div><div class="v">нет</div></div>
    <div><div class="l">Срок</div><div class="v">обсудим</div></div>
    <div class="hi"><div class="l">В месяц</div><div class="v">≤ 3 334 ₽</div></div>
  </div>
  <div class="formula">40 000 ₽ ÷ 12 = 3 334 ₽ · сначала подберите товар</div>
  <div class="acts"><button class="btn pri">${ic('box')}Подобрать товар<kbd class="inv">↵</kbd></button><button class="btn">Отказать<kbd>⌫</kbd></button></div>
  <div class="sub"><button class="btn ghost">${ic('phone')}Позвонить</button><button class="btn ghost">${ic('chat')}WhatsApp</button><span class="sp"></span><button class="btn ghost">Связались</button></div>
</article>
<div class="end">новых больше нет</div>
${dock(1, '<span class="caret"></span><span class="ghost">одобрить Телевизор LG…</span>')}
`);

// ════════════ 3. Клиенты ════════════
const groups = [
  ['Просрочка', 'late', '47 300 ₽', [
    ['late', .35, 'Евлоева Зарема', 'Apple iPhone 13', '45 000', '−15 000 · 40 дн.', 1],
    ['late', .1, 'Белхароев Магомед', 'Холодильник Side-by-side', '120 950', '−20 200 · 20 дн.', 1],
    ['late', .15, 'Мутальева Хадижат', 'Наушники Apple AirPods', '23 174', '−3 900 · 15 дн.', 1],
    ['late', .45, 'Цечоев Беслан', 'Товары · из тетради', '12 000', '−6 000 · 10 дн.', 1],
    ['late', .2, 'Плиева Фатима', 'Пылесос Samsung', '13 094', '−2 200 · 10 дн.', 1],
  ]],
  ['Платят по графику', 'pay', '11', [
    ['pay', .1, 'Котиев Ислам', 'Холодильник Side-by-side', '120 950', 'сегодня 20 200'],
    ['pay', .1, 'Яндиев Хасан', 'Samsung Galaxy S24', '75 590', 'след. 15 дек'],
    ['pay', .1, 'Яндиев Хасан', 'Стиральная машина', '22 190', 'след. 15 дек'],
    ['pay', .25, 'Галаев Руслан', 'Микроволновая печь', '10 070', 'след. 15 дек'],
    ['pay', .1, 'Мальсагова Лейла', 'Пылесос Dyson V12', '55 430', 'след. 15 дек'],
    ['pay', .1, 'Дзейтов Ахмед', 'Xiaomi Redmi Note 13', '22 166', 'след. 15 дек'],
    ['pay', .1, 'Газиков Адам', 'Samsung Galaxy S24', '75 590', 'след. 15 дек'],
    ['pay', .2, 'Котиев Ислам', 'Пылесос Dyson V12', '44 130', 'след. 15 дек'],
    ['pay', .15, 'Точиева Лиза', 'Телевизор Samsung 43″', '31 990', 'след. 15 дек'],
    ['pay', .3, 'Хамхоева Залина', 'Наушники Apple AirPods', '19 274', 'след. 16 дек'],
    ['pay', .5, 'Галаев Руслан', 'Стиральная машина', '22 054', 'след. 15 фев'],
  ]],
  ['Ждут подтверждения', 'wait', '3', [
    ['wait', 0, 'Аушева Хава', 'Холодильник Side-by-side', '132 949', 'подпись клиента'],
    ['wait', 0, 'Ахильгова Мадина', 'Samsung Galaxy S24', '83 089', 'подпись клиента'],
    ['wait', 0, 'Евлоева Зарема', 'Xiaomi Redmi Note 13', '23 177', 'подпись клиента'],
  ]],
  ['Черновики и закрытые', 'gray', '3', [
    ['draft', 0, 'Котиев Ислам', 'Apple iPhone 13 128 ГБ', '63 959', 'черновик'],
    ['cancel', 0, 'Евлоева Зарема', 'Холодильник Side-by-side', '132 949', 'отменён'],
    ['return', 0, 'Оздоева Марьям', 'Samsung Galaxy S24', '83 089', 'товар возвращён'],
  ]],
];
page('3-clients', 'Клиенты', `
.head{padding:18px 16px 0;display:flex;align-items:center;gap:10px}
.head h1{font:600 24px/1.2 var(--sans);letter-spacing:-.02em}
.head .sp{flex:1}
.head .btn{height:34px;font-size:13.5px;padding:0 10px 0 9px}
.seg{display:flex;margin:14px 16px 0;padding:3px;border-radius:9px;background:var(--sunken);border:1px solid var(--line)}
.seg>span{flex:1;height:30px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--muted);border-radius:7px}
.seg>span.on{background:var(--surface);color:var(--ink);box-shadow:var(--sh-1)}
.seg .c{font:500 12px/1 var(--fig);color:var(--muted)}
.search{margin:10px 16px 0;height:44px;border-radius:10px;border:1px solid var(--line-2);background:var(--surface);display:flex;align-items:center;gap:8px;padding:0 6px 0 12px;color:var(--muted);box-shadow:var(--sh-1)}
.search .px{font:500 14px/1 var(--fig);color:var(--brand)}
.search .ph{flex:1;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chips{display:flex;gap:6px;padding:10px 16px 0;flex-wrap:wrap}
.chip{height:28px;display:inline-flex;align-items:center;gap:6px;padding:0 9px;border-radius:7px;border:1px solid var(--line);background:var(--surface);font-size:13px;font-weight:500;color:var(--ink-2);white-space:nowrap}
.chip .k{color:var(--muted);font-weight:400}
.chip.on{border-color:var(--brand-line);background:var(--brand-soft);color:var(--brand-ink)}
.chip .x{color:var(--brand)}
.sum{display:flex;justify-content:space-between;padding:14px 16px 8px;font:400 12.5px/1 var(--fig);color:var(--muted)}
.sum b{color:var(--ink);font-weight:500}
.list{border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--surface)}
.gh{display:flex;align-items:center;gap:8px;height:36px;padding:0 16px;background:var(--sunken);border-top:1px solid var(--line);font-size:13px;font-weight:500;color:var(--ink-2)}
.list>.gh:first-child{border-top:0}
.gh .c{font:500 12.5px/1 var(--fig);color:var(--muted)}
.gh .sp{flex:1}
.gh .r{font:500 12.5px/1 var(--fig);color:var(--neg-ink)}
.list .row{padding:8px 16px;min-height:54px}
.mini{font:500 12px/18px var(--sans);color:var(--neg-ink);margin-left:6px}
`, `
${path('<b>Электроника Назрань</b><span class="sep">/</span><span class="cur">Клиенты</span>', '<span class="side">22</span>')}
<div class="head"><h1>Клиенты</h1><span class="sp"></span><button class="btn">${ic('plus')}Новая<kbd>Р</kbd></button></div>
<div class="seg"><span class="on">Рассрочки <span class="c">22</span></span><span>Все клиенты</span></div>
<div class="search"><span class="px">@</span><span class="ph">имя, телефон, №, паспорт</span><button class="icobtn" aria-label="Фильтры">${ic('filter')}</button></div>
<div class="chips"><span class="chip on">Должники первыми<span class="x">${ic('x', 's14')}</span></span><span class="chip">Просрочка <span class="k">5</span></span><span class="chip">Ждут <span class="k">3</span></span></div>
<div class="sum"><span>22 рассрочки</span><span>остаток <b>1 284 600 ₽</b></span></div>
<div class="list">
${groups.map(([g, tone, right, rows]) => `<div class="gh">${ring(tone === 'gray' ? 'draft' : tone, tone === 'pay' ? .5 : tone === 'late' ? .5 : 0, 14)}${g}<span class="c">${rows.length}</span><span class="sp"></span>${tone === 'late' ? `<span class="r">${right}</span>` : ''}</div>
${rows.map(([k, p, n, prod, rest, meta, isLate]) => `<div class="row">${ring(k, p)}<div class="main"><div class="t">${n}${n === 'Цечоев Беслан' ? '<span class="mini">· платит тяжело</span>' : ''}</div><div class="s">${prod}</div></div><div class="amt"><div class="a">${rest} ₽</div><div class="m${isLate ? ' neg' : ''}">${meta}</div></div></div>`).join('')}`).join('')}
</div>
${dock(2, '<span class="tok">@</span><span class="ghost">найти клиента…</span>')}
`);

// ════════════ 4. Договор ════════════
page('4-contract', 'Т-000017', `
.idl{display:flex;align-items:center;gap:8px;padding:16px 16px 0;font:400 13px/1 var(--sans);color:var(--muted)}
.idl .sp{flex:1}
.titl{display:flex;align-items:center;gap:10px;padding:8px 16px 0}
.titl h1{font:600 24px/1.2 var(--sans);letter-spacing:-.02em;white-space:nowrap}
.titl .sp{flex:1}
.tags{display:flex;gap:6px;padding:10px 16px 0;flex-wrap:wrap}
.due{margin:16px 16px 0;border:1px solid var(--neg-line);background:var(--surface);border-radius:var(--r-l);overflow:hidden;box-shadow:var(--sh-2)}
.due .top{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--neg-soft);border-bottom:1px solid var(--neg-line)}
.due .top .t{font-size:14px;font-weight:500;color:var(--neg-ink)}
.due .top .s{font:400 12.5px/1.3 var(--fig);color:var(--neg-ink);opacity:.85}
.due .top .sp{flex:1}
.due .top .v{font:600 24px/1 var(--sans);letter-spacing:-.02em;color:var(--neg-ink);font-variant-numeric:tabular-nums;white-space:nowrap}
.due .acts{display:flex;gap:8px;padding:12px 14px 0}
.due .acts .btn.pri{flex:1;height:44px;font-size:15px}
.due .acts .btn{height:44px}
.wa{margin:12px 14px 14px;padding:10px 12px;border-radius:10px;background:var(--sunken);font-size:13.5px;color:var(--ink-2);line-height:1.45}
.wa .h{display:flex;align-items:center;gap:6px;font:500 12px/1 var(--fig);color:var(--muted);margin-bottom:6px}
.wa .h .sp{flex:1}
.prog{padding:20px 16px 0}
.prog .hd{display:flex;align-items:baseline;justify-content:space-between}
.prog .l{font-size:14px;color:var(--ink-2)}
.prog .v{font:600 28px/1 var(--sans);letter-spacing:-.025em;font-variant-numeric:tabular-nums;white-space:nowrap}
.prog .v .of{font:400 14px/1 var(--fig);color:var(--muted);letter-spacing:0;margin-left:6px}
.segs{display:flex;gap:3px;margin-top:12px}
.segs div{min-width:0}
.segs i{display:block;height:10px;border-radius:3px}
.segs .lb{display:flex;justify-content:space-between;gap:4px;margin-top:6px;font:400 12px/1.2 var(--fig);color:var(--muted);white-space:nowrap}
.segs .lb b{font-weight:500;color:var(--ink)}
.props{margin:18px 16px 0;border-top:1px solid var(--line)}
.prop{display:grid;grid-template-columns:96px 1fr;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px;align-items:start}
.prop .k{color:var(--muted);font-size:13.5px;padding-top:1px}
.prop .vv{min-width:0;color:var(--ink)}
.prop .vv .m{font-family:var(--fig);font-size:13.5px}
.prop .vv small{display:block;font-size:13px;color:var(--muted);margin-top:1px}
.sched .row{padding:9px 14px}
.sched .s.neg{color:var(--neg-ink)}
.sched .s.warn{color:var(--warn)}
.sched .row.cur{background:var(--brand-soft)}
.feed{position:relative;margin-top:4px}
.ev{display:grid;grid-template-columns:24px 1fr;gap:10px;padding:8px 0 10px;position:relative}
.ev::before{content:"";position:absolute;left:11.5px;top:30px;bottom:-6px;width:1px;background:var(--line)}
.ev:last-child::before{display:none}
.av{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font:600 12px/1 var(--sans);background:var(--surface);border:1px solid var(--line);color:var(--ink-2)}
.av.b{background:var(--brand-soft);border-color:var(--brand-line);color:var(--brand-ink)}
.av.n{background:var(--neg-soft);border-color:var(--neg-line);color:var(--neg-ink)}
.ev .tx{font-size:14px;color:var(--ink-2);line-height:1.45;min-width:0}
.ev .tx b{color:var(--ink);font-weight:500}
.ev .tx .when{font:400 12.5px/1 var(--fig);color:var(--muted);margin-left:4px;white-space:nowrap}
.ev .q{margin-top:6px;padding:8px 10px;border:1px solid var(--line);border-radius:9px;background:var(--surface);font-size:13.5px;color:var(--ink)}
.ev .q .tag{margin-right:6px}
.ev .ea{display:flex;gap:6px;margin-top:8px}
.ev .ea .btn{height:32px;font-size:13px;padding:0 10px}
`, `
${path('<b>Клиенты</b><span class="sep">/</span><b>Цечоев Б.</b><span class="sep">/</span><span class="cur mono" style="font-size:13px;font-weight:500">Т-000017</span>', `<button class="icobtn" aria-label="Ещё">${ic('more')}</button>`, `<button class="icobtn bd" aria-label="Назад">${ic('back')}</button>`)}
<div class="idl">${ring('late', 10 / 22, 14)}<span><span class="mono" style="font-weight:500;color:var(--ink-2)">Т-000017</span> · просрочка 10 дн.</span><span class="sp"></span><span>взят 6 сен</span></div>
<div class="titl"><h1>Цечоев Беслан</h1><span class="sp"></span><button class="icobtn bd" aria-label="Позвонить">${ic('phone')}</button><button class="icobtn bd" aria-label="WhatsApp">${ic('chat')}</button></div>
<div class="tags"><span class="tag neg"><span class="d"></span>Платит тяжело</span><span class="tag">${ic('note', 's14')}Из тетради</span><span class="tag brand">${ic('check', 's14')}Действует</span></div>

<section class="due">
  <div class="top"><div><div class="t">Ноябрь не оплачен</div><div class="s">10 дн. · с 5 ноября</div></div><span class="sp"></span><span class="v">6&#8239;000&nbsp;<span class="rub">₽</span></span></div>
  <div class="acts"><button class="btn pri"><span class="rub">₽</span>Принять 6 000 ₽<kbd class="inv">П</kbd></button><button class="btn">${ic('flag')}Отметить</button></div>
  <div class="wa"><div class="h">${ic('chat', 's14')}напоминание в WhatsApp<span class="sp"></span><kbd>W</kbd></div>Беслан, здравствуйте! Платёж 6 000 ₽ за ноябрь ждём с 5 ноября. Если неудобно — напишите, договоримся.</div>
</section>

<section class="prog">
  <div class="hd"><span class="l">Осталось</span><span class="v">12&#8239;000 <span class="rub" style="font-size:20px;color:var(--muted)">₽</span><span class="of">из 22 000</span></span></div>
  <div class="segs">
    <div style="flex:4"><i style="background:var(--brand)"></i><div class="lb"><span>взнос</span></div></div>
    <div style="flex:6"><i style="background:var(--brand)"></i><div class="lb"><span>окт</span></div></div>
    <div style="flex:6"><i style="background:var(--neg)"></i><div class="lb" style="color:var(--neg-ink)"><span>ноя · −10 дн.</span></div></div>
    <div style="flex:6"><i style="background:var(--surface);border:1px dashed var(--line-2)"></i><div class="lb"><span>дек</span></div></div>
  </div>
</section>

<div class="props">
  <div class="prop"><span class="k">Условия</span><span class="vv"><span class="m">4 000 ₽ + 3 × 6 000 ₽</span><small>взнос и три платежа, цена не растёт</small></span></div>
  <div class="prop"><span class="k">Следующий</span><span class="vv"><span class="m">5 декабря · 6 000 ₽</span><small>3-й из 3</small></span></div>
  <div class="prop"><span class="k">Товар</span><span class="vv">Товары<small>взял 6 сентября</small></span></div>
  <div class="prop"><span class="k">Источник</span><span class="vv">Перенесён из тетради<small>в историю и рейтинг не идёт</small></span></div>
</div>

<nav class="tabs" style="margin-top:18px"><a class="on">Платежи <span class="c">1</span></a><a>Товар и условия</a><a>Клиент</a></nav>

<div class="wrap">
  <section class="sec" style="margin-top:16px">
    <div class="sh"><h2>График</h2><span class="c">4</span><span class="sp"></span><span class="rt">22 000 ₽</span></div>
    <div class="panel sched">
      <div class="row">${ring('done')}<div class="main"><div class="t">Взнос</div><div class="s">6 сентября · наличные</div></div><div class="amt"><div class="a">4 000 ₽</div></div></div>
      <div class="row">${ring('done')}<div class="main"><div class="t">Октябрь</div><div class="s warn">6 октября · опоздание 40 дн.</div></div><div class="amt"><div class="a">6 000 ₽</div></div></div>
      <div class="row">${ring('late', 0)}<div class="main"><div class="t">Ноябрь</div><div class="s neg">5 ноября · просрочка 10 дн.</div></div><div class="amt"><div class="a">6 000 ₽</div></div></div>
      <div class="row">${ring('wait')}<div class="main"><div class="t">Декабрь</div><div class="s">5 декабря · 3-й из 3</div></div><div class="amt"><div class="a">6 000 ₽</div></div></div>
    </div>
  </section>

  <section class="sec">
    <div class="sh"><h2>История</h2><span class="sp"></span><span class="rt">принято 10 000 ₽</span></div>
    <div class="feed">
      <div class="ev"><span class="av n">${ic('flag', 's14')}</span><div class="tx"><b>Ибрагим Мальсагов</b> отметил просрочку<span class="when">15 ноя</span>
        <div class="q"><span class="tag warn">Трудности</span>«Задержали зарплату, обещал до 20-го»</div>
        <div class="ea"><button class="btn">Снять отметку</button></div></div></div>
      <div class="ev"><span class="av b">₽</span><div class="tx"><b>Ибрагим М.</b> принял <b class="nw">6 000 ₽</b> за октябрь — перевод по номеру или на карту<span class="when">15 ноя</span>
        <div class="ea"><button class="btn">${ic('undo', 's14')}Сторно</button></div></div></div>
      <div class="ev"><span class="av b">₽</span><div class="tx"><b>Ибрагим М.</b> принял первый взнос <b class="nw">4 000 ₽</b> — наличные<span class="when">6 сен</span></div></div>
      <div class="ev"><span class="av">${ic('note', 's14')}</span><div class="tx">Договор перенесён из тетради<span class="when">6 сен</span></div></div>
    </div>
  </section>
</div>
${dock(2, '<span class="tok">#17</span><span class="ghost">напомнить…</span>')}
`);

// ════════════ 5. Ещё = палитра команд ════════════
const pal = [
  ['Действия', [
    ['rub', 'Принять платёж', '<kbd>П</kbd>', 'pri'],
    ['doc', 'Новая рассрочка', '<kbd>Р</kbd>'],
    ['userplus', 'Новый клиент', '<kbd>К</kbd>'],
    ['send', 'Напомнить всем просрочкам', '<span class="meta">5</span><kbd>Н</kbd>'],
  ]],
  ['Разделы', [
    ['cal', 'Сегодня', '<kbd>⌘1</kbd>'],
    ['inbox', 'Заявки', '<span class="cnt">2</span><kbd>⌘2</kbd>'],
    ['users', 'Клиенты', '<kbd>⌘3</kbd>'],
    ['box', 'Товары', '<kbd>⌘4</kbd>'],
    ['wallet', 'Касса', '<kbd>⌘5</kbd>'],
    ['calc', 'Калькулятор', '<kbd>⌘6</kbd>'],
    ['chart', 'Отчёты', '<kbd>⌘7</kbd>'],
  ]],
  ['Настройки', [
    ['tag', 'Варианты рассрочки', '<kbd>⌘8</kbd>'],
    ['badge', 'Сотрудники', '<kbd>⌘9</kbd>'],
    ['store', 'WhatsApp и город', ''],
  ]],
];
page('5-more', 'Ещё', `
body{background:#EEF1F4}
.peek{padding:0 16px;opacity:.55;filter:saturate(.6)}
.peek .ttl{display:flex;justify-content:space-between;align-items:baseline;padding:16px 0 0;font-size:15px;color:var(--ink-2)}
.peek .ttl b{font:600 28px/1 var(--sans);letter-spacing:-.03em;color:var(--ink)}
.sheet{margin:16px 8px 0;background:var(--surface);border:1px solid var(--line);border-radius:18px;box-shadow:0 -2px 6px rgba(18,27,37,.04),0 18px 40px -12px rgba(18,27,37,.18);overflow:hidden}
.acct{display:flex;align-items:center;gap:12px;padding:14px 14px;border-bottom:1px solid var(--line)}
.acct .org{width:36px;height:36px;border-radius:9px;font-size:13px;line-height:36px}
.acct .n{font-weight:600;font-size:15px}
.acct .r{font-size:13px;color:var(--muted)}
.acct .sp{flex:1}
.pg{padding:6px 6px 4px}
.pg+.pg{border-top:1px solid var(--line)}
.pg h3{font-size:12.5px;font-weight:500;color:var(--muted);padding:8px 10px 4px}
.it{display:flex;align-items:center;gap:12px;height:44px;padding:0 10px;border-radius:9px;font-size:14.5px;color:var(--ink);font-weight:450}
.it .ico{width:28px;height:28px;border-radius:7px;display:grid;place-items:center;border:1px solid var(--line);color:var(--ink-2);background:var(--surface);flex:none}
.it .lab{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.it .meta{font:500 12.5px/1 var(--fig);color:var(--muted)}
.it.sel{background:var(--brand-soft);color:var(--brand-ink);font-weight:500}
.it.sel .ico{background:var(--brand);border-color:var(--brand);color:#fff}
.it.sel kbd{border-color:var(--brand-line);color:var(--brand-ink)}
.it.out{color:var(--neg-ink)}
.it.out .ico{color:var(--neg-ink);border-color:var(--neg-line);background:var(--neg-soft)}
.foot{display:flex;gap:14px;align-items:center;padding:10px 16px;border-top:1px solid var(--line);background:var(--bg);font-size:12.5px;color:var(--muted);white-space:nowrap}
.foot span{display:inline-flex;gap:5px;align-items:center}
.dock{background:rgba(238,241,244,.92)}
`, `
<div class="peek"><div class="ttl"><span>Пришло сегодня</span><b class="tnum">114 303 ₽</b></div></div>
<section class="sheet" aria-label="Все команды">
  <div class="acct"><span class="org">ЭН</span><div><div class="n">Электроника Назрань</div><div class="r">Владелец</div></div><span class="sp"></span><button class="icobtn bd" aria-label="Закрыть">${ic('x')}</button></div>
  ${pal.map(([h, items]) => `<div class="pg"><h3>${h}</h3>${items.map(([i, l, r, sel]) => `<div class="it${sel ? ' sel' : ''}"><span class="ico">${i === 'rub' ? '<span class="rub" style="font-size:15px;font-weight:600">₽</span>' : ic(i)}</span><span class="lab">${l}</span>${r}</div>`).join('')}</div>`).join('')}
  <div class="pg"><div class="it out"><span class="ico">${ic('out')}</span><span class="lab">Выйти</span></div></div>
  <div class="foot"><span><kbd>↑</kbd><kbd>↓</kbd>выбрать</span><span><kbd>↵</kbd>открыть</span><span><kbd>esc</kbd>закрыть</span></div>
</section>
${dock(3, '<span class="tok">⌘</span><span class="caret"></span><span class="ghost">что сделать?</span>', { focus: true })}
`);
console.log('built');
