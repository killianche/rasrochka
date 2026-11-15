// Сборка прототипа «Баланс» (отсылка — спокойный частный банкинг): 5 экранов 390 px, шрифт Inter вшит base64.
import fs from 'node:fs';
const T = '/tmp/redesign-tools5/balance';
const OUT = '/tmp/redesign-out5/balance';
fs.mkdirSync(OUT, { recursive: true });

const f64 = (f) => `url(data:font/woff2;base64,${fs.readFileSync(`${T}/fonts/${f}`).toString('base64')}) format('woff2')`;
const FONT = [
  ['inter-cyrillic-opsz-normal.woff2', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],
  ['inter-latin-ext-opsz-normal.woff2', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'],
  ['inter-latin-opsz-normal.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
].map(([f, r]) => `@font-face{font-family:'Inter';font-style:normal;font-display:block;font-weight:100 900;src:${f64(f)};unicode-range:${r}}`).join('\n');

const css = fs.readFileSync(`${T}/style.css`, 'utf8');

// ——— иконки: линейные, 24-сетка, штрих 1.6 ———
const P = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sliders: '<path d="M21 6h-7M10 6H3M21 12h-9M8 12H3M21 18h-5M12 18H3M14 4v4M8 10v4M16 16v4"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  userplus: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 12v6M9 15h6"/>',
  draft: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 14h6M9 18h3"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  users: '<circle cx="9" cy="7" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/><path d="M21 11h-4a2 2 0 0 0 0 4h4z"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M8 17v-4M13 17V8M18 17v-7"/>',
  tag: '<path d="M12 2H2v10l9.3 9.3a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7" cy="7" r="1.2"/>',
  badge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M15 10h3M15 14h3M6 17a3 3 0 0 1 6 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  xcircle: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  book: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 2v20M12 7h4M12 11h4"/>',
  inArrow: '<path d="M17 7 7 17M17 17H7V7"/>',
  outArrow: '<path d="M7 17 17 7M7 7h10v10"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  map: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// ——— деньги: целые рубли, неразрывные пробелы ———
const fmt = (n) => Math.abs(n).toLocaleString('ru-RU').replace(/\s/g, ' ');
const rub = (n, sign = '') => `<span class="num nw">${sign}${fmt(n)} ₽</span>`;
const big = (n, cls = '') => `<span class="big num nw ${cls}">${fmt(n)}<span class="cur">₽</span></span>`;

// ——— общие куски ———
const page = (title, body) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Баланс</title><style>${FONT}\n${css}</style></head><body><div class="demo"><b>Демо</b> · данные выдуманные</div>${body}</body></html>`;

const tabs = (active) => {
  const t = [['today', 'cal', 'Сегодня'], ['apps', 'inbox', 'Заявки', 2], ['clients', 'users', 'Клиенты'], ['more', 'menu', 'Ещё']];
  return `<nav class="tabbar">${t.map(([k, i, l, b]) => `<a class="tab ${k === active ? 'on' : ''}">${ic(i)}<span>${l}</span>${b ? `<em class="num">${b}</em>` : ''}</a>`).join('')}</nav>`;
};
const av = (txt, cls = '') => `<span class="av ${cls}">${txt}</span>`;
const dcell = (d, m, cls = '') => `<span class="dc ${cls}"><b class="num">${d}</b><i>${m}</i></span>`;

// ——— график поступлений: 14 дней, плавная линия, точка плана ———
function flowChart() {
  const days = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const vals = [38200, 52400, 41100, 96300, 61800, 44000, 22500, 35700, 58300, 47600, 39100, 71400, 66200, 114303];
  const W = 350, H = 168, top = 14, bot = 26, max = 150000;
  const x = (i) => 6 + i * ((W - 12) / (days.length - 1));
  const y = (v) => top + (1 - v / max) * (H - top - bot);
  const pts = vals.map((v, i) => [x(i), y(v)]);
  // Catmull-Rom → Безье, натяжение 0.5
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  const area = `${d} L${last[0].toFixed(1)} ${y(0).toFixed(1)} L${pts[0][0].toFixed(1)} ${y(0).toFixed(1)} Z`;
  const planY = y(134503);
  const grid = [50000, 100000].map((g) => `<line x1="0" x2="${W}" y1="${y(g).toFixed(1)}" y2="${y(g).toFixed(1)}" class="gl"/>`).join('');
  const base = `<line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="gb"/>`;
  return `<div class="chart">
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Поступления по дням за 14 дней">
      <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1570A8" stop-opacity=".10"/><stop offset="1" stop-color="#1570A8" stop-opacity="0"/></linearGradient></defs>
      ${grid}${base}
      <path d="${area}" fill="url(#ga)"/>
      <path d="${d}" fill="none" stroke="#1570A8" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
      <line x1="${last[0]}" x2="${last[0]}" y1="${planY.toFixed(1)}" y2="${(last[1] - 5).toFixed(1)}" stroke="#1570A8" stroke-width="1.2" stroke-dasharray="2 3"/>
      <circle cx="${last[0]}" cy="${planY.toFixed(1)}" r="4" fill="#fff" stroke="#1570A8" stroke-width="1.4"/>
      <circle cx="${last[0]}" cy="${last[1].toFixed(1)}" r="8" fill="#1570A8" opacity=".12"/>
      <circle cx="${last[0]}" cy="${last[1].toFixed(1)}" r="4" fill="#1570A8"/>
    </svg>
    <span class="yl num" style="top:${(y(100000) - 17).toFixed(0)}px">100 тыс</span>
    <span class="yl num" style="top:${(y(50000) - 17).toFixed(0)}px">50 тыс</span>
    <span class="plan num" style="top:${(planY - 9).toFixed(0)}px">план ${fmt(134503)}</span>
    <div class="xax num"><span>2 нояб.</span><span>8 нояб.</span><span>сегодня</span></div>
  </div>`;
}

// ═══════════ 1. Сегодня ═══════════
const overdue = [
  ['ЗЕ', 'Зарема Е.', 'Apple iPhone 13', 40, 15000],
  ['МБ', 'Магомед Б.', 'Холодильник', 20, 20200],
  ['ХМ', 'Хадижат М.', 'Наушники AirPods', 15, 3900],
  ['БЦ', 'Беслан Ц.', 'Из тетради', 10, 6000],
  ['ФП', 'Фатима П.', 'Пылесос Samsung', 10, 2200],
];
const weeks = [['15–21 нояб.', 20200, true], ['22–28 нояб.', 20200], ['29 нояб. – 5 дек.', 9800], ['6–12 дек.', 11300]];
const s1 = page('Сегодня', `
<header class="top">
  <div class="org">${av('ЭН', 'org-av')}<div><b>Электроника Назрань</b><span>Владелец</span></div></div>
  <div class="top-act"><button class="ib" aria-label="Поиск">${ic('search')}</button><button class="ib" aria-label="Отчёты">${ic('chart')}</button></div>
</header>
<main>
  <section class="hero">
    <p class="date">Воскресенье, 15 ноября</p>
    <p class="lbl">Пришло сегодня</p>
    ${big(114303, 'xl')}
    <p class="sub num">из ${rub(134503)} ожидаемых · ждём ${rub(20200)}</p>
  </section>
  <section class="flow">
    <div class="seg sm"><span class="on">14 дней</span><span>Месяц</span><span>Квартал</span></div>
    ${flowChart()}
  </section>
  <div class="actions">
    <button class="btn pri">${ic('wallet')}Принять платёж</button>
    <button class="btn sec">${ic('doc')}Новая рассрочка</button>
  </div>

  <section class="card">
    <div class="ch"><h2>Ждём сегодня</h2><span class="muted num">1 платёж</span></div>
    <div class="row r-wait">
      ${av('КИ')}
      <div class="rm"><b>Котиев Ислам</b><span>Холодильник Side-by-side</span></div>
      <div class="rr col">${rub(20200)}<button class="btn pri xs">Принять</button></div>
    </div>
  </section>

  <a class="card link-row">
    <span class="lr-ic">${ic('inbox')}</span>
    <div class="rm"><b>Новые заявки <em class="pill num">2</em></b><span>Телевизор LG и кондиционер до&nbsp;40&nbsp;000&nbsp;₽</span></div>
    ${ic('chev', 'chev')}
  </a>

  <section class="card">
    <div class="ch"><h2>Просрочка</h2><a class="lnk">Все 5</a></div>
    <div class="od-sum">${big(47300, 'md neg')}<span class="muted">5 клиентов</span></div>
    <div class="aging"><span style="flex:${32300}" class="a1"></span><span style="flex:${15000}" class="a2"></span></div>
    <div class="aging-l">
      <span><i class="dot a1"></i>8–30 дней <b class="num">${fmt(32300)}&nbsp;₽</b></span>
      <span><i class="dot a2"></i>31–90 дней <b class="num">${fmt(15000)}&nbsp;₽</b></span>
    </div>
    <div class="lh"><span>С кого начинать</span><span>по дням</span></div>
    ${overdue.map(([i, n, p, d, s]) => `<div class="row">
      <span class="days num">${d}<i>дн.</i></span>
      <div class="rm"><b>${n}</b><span>${p}</span></div>
      <div class="rr">${rub(s)}<button class="ib sm" aria-label="Позвонить">${ic('phone')}</button></div>
    </div>`).join('')}
  </section>

  <section class="card">
    <div class="ch"><h2>Придёт за 4 недели</h2></div>
    ${big(61500, 'md')}
    <div class="weeks">
      ${weeks.map(([w, s, cur]) => `<div class="wk ${cur ? 'cur' : ''}"><span class="wl">${w}</span><span class="wb"><i style="width:${(s / 20200 * 100).toFixed(1)}%"></i></span>${rub(s)}</div>`).join('')}
    </div>
  </section>

  <section class="card split">
    <div><p class="lbl">Остаток по рассрочкам</p>${big(1284600, 'sm')}<p class="muted num">22 рассрочки</p></div>
  </section>

  <section class="card">
    <div class="ch"><h2>Касса</h2><a class="lnk">Открыть</a></div>
    <div class="kpis"><div><b class="num">16</b><span>платежей</span></div><div><b class="num">1</b><span>сторно</span></div></div>
    <div class="staff">
      <div class="st">${av('ИМ', 'xs')}<span>Ибрагим</span><span class="sb"><i style="width:100%"></i></span><b class="num nw">130 тыс ₽</b></div>
      <div class="st">${av('ХА', 'xs')}<span>Хадижат</span><span class="sb"><i style="width:2.4%"></i></span><b class="num nw">${fmt(3000)}&nbsp;₽</b></div>
    </div>
    <div class="lh"><span>Последние операции</span></div>
    <div class="row">${dcell(15, 'нояб.')}<div class="rm"><b>Цечоев Беслан</b><span>Перевод · Ибрагим</span></div><div class="rr">${rub(6000, '+')}</div></div>
    <div class="row">${dcell(15, 'нояб.')}<div class="rm"><b>Хамхоева Залина</b><span>Наличные · Хадижат</span></div><div class="rr">${rub(3000, '+')}</div></div>
    <div class="row">${dcell(15, 'нояб.')}<div class="rm"><b>Сторно · Галаев Руслан</b><span>Неверная сумма · Ибрагим</span></div><div class="rr muted">${rub(2000, '−')}</div></div>
  </section>
</main>
${tabs('today')}`);

// ═══════════ 2. Заявки ═══════════
const contactRow = `<div class="contact"><button class="ib">${ic('phone')}</button><button class="ib">${ic('chat')}</button><button class="btn sec sm grow">${ic('check')}Связались</button></div>`;
const s2 = page('Заявки', `
<header class="ttl"><h1>Заявки</h1></header>
<main>
  <div class="seg"><span class="on">Новые <em class="num">2</em></span><span>Все</span></div>
  <p class="cap">Новые заявки с витрины — ответьте в течение дня</p>

  <article class="card app">
    <div class="ah"><span class="st-chip">${ic('clock')}Новая</span><span class="muted num">13 нояб., 09:33</span></div>
    <h3>Телевизор LG 55″ 4K Smart TV</h3>
    <div class="ap-price">${big(54990, 'md')}<span class="muted">стоимость в рассрочку</span></div>
    <dl class="terms">
      <div><dt>Платёж</dt><dd class="num nw">${fmt(4583)}&nbsp;₽/мес.</dd></div>
      <div><dt>Срок</dt><dd class="num">12 мес.</dd></div>
      <div><dt>Взнос</dt><dd>без взноса</dd></div>
    </dl>
    <div class="buyer">${av('ПВ')}<div class="rm"><b>Покупатель с витрины</b><span class="num">+7 (938) 000-01-02</span></div></div>
    ${contactRow}
    <div class="decide"><button class="btn sec">Отказать</button><button class="btn pri">${ic('check')}Одобрить</button></div>
  </article>

  <article class="card app">
    <div class="ah"><span class="st-chip">${ic('clock')}Новая</span><span class="muted num">12 нояб., 09:33</span></div>
    <h3>Заявка без товара</h3>
    <blockquote>«Ищу кондиционер до&nbsp;40&nbsp;000&nbsp;₽»</blockquote>
    <dl class="terms">
      <div><dt>Бюджет</dt><dd class="num nw">до ${fmt(40000)}&nbsp;₽</dd></div>
      <div><dt>Срок</dt><dd>обсудим</dd></div>
      <div><dt>Взнос</dt><dd>без взноса</dd></div>
    </dl>
    <div class="buyer">${av('ПВ')}<div class="rm"><b>Покупатель с витрины</b><span class="num">+7 (938) 000-01-04</span></div></div>
    ${contactRow}
    <div class="decide"><button class="btn sec">Отказать</button><button class="btn pri">${ic('box')}Подобрать товар</button></div>
  </article>
</main>
${tabs('apps')}`);

// ═══════════ 3. Клиенты ═══════════
// [инициалы, имя, товар, остаток, дата-день, дата-мес, статус-строка справа, тон]
const groups = [
  ['Просрочка', 'справа — сумма просрочки', [
    ['БМ', 'Белхароев Магомед', 'Холодильник Side-by-side', 120950, 26, 'окт.', '20 200 ₽', 'neg'],
    ['МХ', 'Мутальева Хадижат', 'Наушники Apple AirPods', 23174, 31, 'окт.', '3 900 ₽', 'neg'],
    ['ЦБ', 'Цечоев Беслан', 'Из тетради · был 15 нояб.', 12000, 5, 'нояб.', '6 000 ₽', 'neg'],
    ['ПФ', 'Плиева Фатима', 'Пылесос Samsung', 13094, 5, 'нояб.', '2 200 ₽', 'neg'],
  ]],
  ['Срок сегодня', '', [
    ['КИ', 'Котиев Ислам', 'Холодильник Side-by-side', 120950, 15, 'нояб.', '20 200 ₽', 'acc'],
  ]],
  ['По графику', 'дата — следующий платёж', [
    ['ГР', 'Галаев Руслан', 'Стиральная машина LG', 22054, 15, 'февр.', 'был 15 нояб.'],
    ['ХЗ', 'Хамхоева Залина', 'Наушники Apple AirPods', 19274, 16, 'дек.', 'был 15 нояб.'],
    ['КИ', 'Котиев Ислам', 'Пылесос Dyson V12', 44130, 15, 'дек.', 'был 15 нояб.'],
    ['ЯХ', 'Яндиев Хасан', 'Samsung Galaxy S24', 75590, 15, 'дек.', 'ещё не платил'],
    ['ЯХ', 'Яндиев Хасан', 'Стиральная машина LG', 22190, 15, 'дек.', 'ещё не платил'],
    ['ГР', 'Галаев Руслан', 'Микроволновая печь', 10070, 15, 'дек.', 'ещё не платил'],
    ['МЛ', 'Мальсагова Лейла', 'Пылесос Dyson V12', 55430, 15, 'дек.', 'ещё не платил'],
    ['ДА', 'Дзейтов Ахмед', 'Xiaomi Redmi Note 13', 22166, 15, 'дек.', 'ещё не платил'],
    ['ГА', 'Гlазиков Адам', 'Samsung Galaxy S24', 75590, 15, 'дек.', 'ещё не платил'],
  ]],
  ['Ждут подтверждения', '', [
    ['АХ', 'Аушева Хава', 'Холодильник Side-by-side', 132949, null, null, 'ждёт', 'wait'],
    ['АМ', 'Ахильгова Мадина', 'Samsung Galaxy S24', 83089, null, null, 'ждёт', 'wait'],
    ['ЕЗ', 'Евлоева Зарема', 'Xiaomi Redmi Note 13', 23177, null, null, 'ждёт', 'wait'],
  ]],
  ['Черновики и закрытые', '', [
    ['КИ', 'Котиев Ислам', 'Apple iPhone 13 128 ГБ', 63959, null, null, 'черновик', 'draft'],
    ['ЕЗ', 'Евлоева Зарема', 'Холодильник Side-by-side', 132949, null, null, 'отменён', 'cancel'],
    ['ОМ', 'Оздоева Марьям', 'Samsung Galaxy S24', 83089, null, null, 'товар возвращён', 'ret'],
  ]],
];
const stIcon = { wait: 'clock', draft: 'draft', cancel: 'xcircle', ret: 'undo' };
const clientRow = ([i, n, p, s, d, m, note, tone = '']) => `<div class="row cl ${tone}">
  ${d ? dcell(d, m, tone === 'neg' ? 'neg' : tone === 'acc' ? 'acc' : '') : `<span class="dc ic">${ic(stIcon[tone])}</span>`}
  <div class="rm"><b>${n}</b><span>${p}</span></div>
  <div class="rr col"><span class="num nw amt ${['wait', 'draft', 'cancel', 'ret'].includes(tone) ? 'dim' : ''}">${fmt(s)}&nbsp;₽</span><span class="note ${tone}">${tone === 'neg' ? ic('alert') : tone === 'acc' ? ic('clock') : ''}${note}</span></div>
</div>`;
const s3 = page('Клиенты', `
<header class="ttl tabs2"><h1 class="on">Рассрочки <span class="num">22</span></h1><h1>Все клиенты</h1></header>
<main>
  <section class="hero slim">
    <p class="lbl">Остаток по 22 рассрочкам</p>
    <div class="hero-row">${big(1284600, 'lg')}<button class="btn pri sq-new">${ic('plus')}Новая</button></div>
    <p class="sub">в просрочке <span class="neg-t num nw">${fmt(47300)}&nbsp;₽</span> · 5 клиентов</p>
  </section>
  <div class="searchbar">
    <label class="search">${ic('search')}<span>№, ФИО, телефон, паспорт</span></label>
    <button class="ib sq" aria-label="Фильтры">${ic('sliders')}</button>
  </div>
  <div class="chips">
    <span class="chip on">Все <em class="num">22</em></span>
    <span class="chip">Просрочка <em class="num neg-t">5</em></span>
    <span class="chip">По графику <em class="num">11</em></span>
    <span class="chip">Ждут <em class="num">3</em></span>
    <span class="chip">Закрытые <em class="num">3</em></span>
  </div>
  <div class="colhead"><span>Дата</span><span>Клиент</span><span>Остаток</span></div>
  ${groups.map(([g, hint, rows]) => `<section class="card list">
    <div class="gh"><h2>${g}</h2><span class="muted">${hint}</span></div>
    ${rows.map(clientRow).join('')}
  </section>`).join('')}
  <button class="more-btn">Показать все · <span class="num">22</span>${ic('chevd')}</button>
</main>
${tabs('clients')}`);

// ═══════════ 4. Договор ═══════════
const sched = [
  ['6', 'сент.', 'Взнос', 'при оформлении', 4000, 'paid'],
  ['6', 'окт.', 'Октябрь', 'оплачен 15 нояб.<br>опоздание 40 дн.', 6000, 'paid'],
  ['5', 'нояб.', 'Ноябрь', 'просрочка 10 дн.', 6000, 'late'],
  ['5', 'дек.', 'Декабрь', 'ждём оплату · 3-й из 3', 6000, 'next'],
];
const stMark = { paid: ic('check', 'ok'), late: ic('alert', 'bad'), next: '<span class="ring"></span>' };
const s4 = page('Договор Т-000017', `
<header class="navbar"><button class="ib">${ic('back')}</button><span class="num">Договор Т-000017</span><button class="ib">${ic('more')}</button></header>
<main>
  <section class="who">
    ${av('ЦБ', 'lg')}
    <div class="rm"><b>Цечоев Беслан</b><span class="num">Клиент с 6 сентября</span></div>
    <div class="who-act"><button class="ib">${ic('phone')}</button><button class="ib">${ic('chat')}</button></div>
  </section>
  <div class="tags"><span class="tag"><i class="dot neg"></i>платит тяжело</span><span class="tag">${ic('book')}из тетради</span></div>
  <p class="note-line">${ic('info')}Перенесена из тетради — в историю и рейтинг не идёт</p>

  <section class="hero slim">
    <p class="lbl">Осталось</p>
    ${big(12000, 'xl')}
    <p class="sub num">из ${rub(22000)} · оплачено ${rub(10000)}</p>
    <div class="plan-bar">
      <span class="pb paid" style="flex:4000"></span><span class="pb paid" style="flex:6000"></span><span class="pb late" style="flex:6000"></span><span class="pb fut" style="flex:6000"></span>
    </div>
    <div class="plan-l"><span style="flex:4000">взнос</span><span style="flex:6000">окт.</span><span style="flex:6000" class="neg-t">нояб.</span><span style="flex:6000">дек.</span></div>
  </section>

  <section class="alert">
    <div class="al-h"><div><b>Ноябрь не оплачен</b><span>10 дней, с 5 ноября</span></div>${big(6000, 'md neg')}</div>
    <div class="al-b"><button class="btn pri">${ic('wallet')}Принять платёж</button><button class="btn sec">${ic('chat')}Напомнить в WhatsApp</button></div>
  </section>

  <section class="card next">
    <div class="row">${dcell(5, 'дек.', 'acc')}<div class="rm"><b>Следующий платёж</b><span>3-й из 3</span></div><div class="rr">${rub(6000)}</div></div>
  </section>

  <a class="card link-row">
    <span class="lr-ic">${ic('box')}</span>
    <div class="rm"><b>Товары</b><span>Действует · взял 6 сентября</span></div>
    ${ic('chev', 'chev')}
  </a>

  <div class="utabs"><span class="on">Платежи <em class="num">1</em></span><span>Товар и условия</span><span>Клиент</span></div>

  <section class="card">
    <div class="ch"><h2>Отметка просрочки</h2><span class="tag">Трудности</span></div>
    <p class="quote">«Задержали зарплату, обещал до 20‑го»</p>
    <p class="muted sm">Ибрагим Мальсагов · 15 ноября 2026</p>
    <div class="two"><button class="btn sec">Изменить отметку</button><button class="btn ghost">Снять отметку</button></div>
  </section>

  <section class="card">
    <div class="ch"><h2>График</h2></div>
    <p class="muted sm num">Взнос ${fmt(4000)}&nbsp;₽ + 3 платежа по ${fmt(6000)}&nbsp;₽</p>
    ${sched.map(([d, m, t, s, a, k]) => `<div class="row sch ${k}">${dcell(d, m, k === 'late' ? 'neg' : k === 'next' ? 'acc' : '')}<div class="rm"><b>${t}</b><span>${s}</span></div><div class="rr">${rub(a)}${stMark[k]}</div></div>`).join('')}
  </section>

  <section class="card">
    <div class="ch"><h2>Принятые деньги</h2><span class="muted num">${rub(10000)}</span></div>
    <div class="row">${dcell(15, 'нояб.')}<div class="rm"><b>Перевод на карту</b><span>Ибрагим М. · за октябрь</span></div><div class="rr col">${rub(6000, '+')}<button class="lnk sm">${ic('undo')}Сторно</button></div></div>
    <div class="row">${dcell(6, 'сент.')}<div class="rm"><b>Первый взнос</b><span>Наличные · Ибрагим М.</span></div><div class="rr col">${rub(4000, '+')}<button class="lnk sm">${ic('undo')}Сторно</button></div></div>
    <p class="foot">Платёж не удаляется — только сторно с причиной</p>
  </section>
</main>
${tabs('clients')}`);

// ═══════════ 5. Ещё ═══════════
const grp = (t, items) => `<section class="card menu"><h2 class="mh">${t}</h2>${items.map(([i, l, r]) => `<a class="mi">${ic(i)}<span>${l}</span>${r ? `<span class="mr num">${r}</span>` : ''}${ic('chev', 'chev')}</a>`).join('')}</section>`;
const s5 = page('Ещё', `
<header class="ttl"><h1>Ещё</h1></header>
<main>
  <section class="card org-card">
    ${av('ЭН', 'lg org-av')}
    <div class="rm"><b>Электроника Назрань</b><span>Владелец · Назрань</span></div>
    ${ic('chev', 'chev')}
  </section>
  <div class="quick">
    <button class="q pri">${ic('doc')}<span>Новая рассрочка</span></button>
    <button class="q">${ic('wallet')}<span>Принять платёж</span></button>
    <button class="q">${ic('userplus')}<span>Новый клиент</span></button>
  </div>
  ${grp('Главное', [['cal', 'Сегодня'], ['inbox', 'Заявки', '2 новые'], ['users', 'Клиенты', '22 рассрочки'], ['box', 'Товары']])}
  ${grp('Деньги', [['wallet', 'Касса', '16 платежей'], ['calc', 'Калькулятор'], ['chart', 'Отчёты']])}
  ${grp('Настройки', [['tag', 'Варианты рассрочки'], ['badge', 'Сотрудники', '2']])}
  ${grp('Магазин', [['chat', 'WhatsApp и город', 'Назрань']])}
  <button class="btn ghost out">${ic('out')}Выйти</button>
</main>
${tabs('more')}`);

const files = { '1-today': s1, '2-applications': s2, '3-clients': s3, '4-contract': s4, '5-more': s5 };
for (const [n, h] of Object.entries(files)) fs.writeFileSync(`${OUT}/${n}.html`, h);
console.log('built', Object.keys(files).length);
