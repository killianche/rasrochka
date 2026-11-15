// Builds 5 static screens of the "Табло" poster redesign into /tmp/redesign-out2/poster
const fs = require('fs');
const path = require('path');
const OUT = '/tmp/redesign-out2/poster';
fs.mkdirSync(OUT, { recursive: true });

const css = fs.readFileSync(path.join(__dirname, 'poster.css'), 'utf8');

const P = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" stroke-width="3"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.6-4.6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  right: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  left: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  rub: '<path d="M8 21V3h6a4.5 4.5 0 0 1 0 9H5.5M5.5 16.5H15"/>',
  cal: '<path d="M3 5h18v16H3zM3 10h18M8 2.5V6M16 2.5V6"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5 2 12v8h20v-8l-3.5-7z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  alert: '<path d="M12 3 2 21h20zM12 10v5M12 18h.01"/>',
};
const ic = (n, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${P[n]}</svg>`;

// money: "114 303" with non-breaking space + ruble
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const rub = (n) => `${fmt(n)} ₽`;

const tabbar = (active) => {
  const t = (key, icon, label, extra = '') =>
    `<a class="tab${active === key ? ' on' : ''}" href="#">${ic(icon)}<span>${label}</span>${extra}</a>`;
  return `<nav class="tabbar" aria-label="Разделы">
    ${t('today', 'cal', 'Сегодня')}
    ${t('apps', 'inbox', 'Заявки', '<i class="badge">3</i>')}
    <a class="tab pay" href="#">${ic('rub')}<span>Принять</span></a>
    ${t('clients', 'users', 'Клиенты')}
    ${t('more', 'menu', 'Ещё')}
  </nav>`;
};

const page = (file, title, cls, body) => {
  const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Табло</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fira+Sans+Extra+Condensed:wght@600;700;800&family=Onest:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body class="${cls}">${body}</body></html>`;
  fs.writeFileSync(path.join(OUT, file), html);
};

/* ---------------- 1. Сегодня ---------------- */
const due = [
  { n: 'Ислам Котиев', p: 'iPhone 15, 128 ГБ', k: '3-й платёж из 6', a: 12000 },
  { n: 'Марьям Оздоева', p: 'Диван «Бергамо»', k: '2-й платёж из 5', a: 8200 },
];
const late = [
  { n: 'Хадижат Мутальева', d: 45, p: 'AirPods Pro 2', a: 3900 },
  { n: 'Зарема Евлоева', d: 40, p: 'iPhone 15', a: 15000 },
  { n: 'Магомед Белхароев', d: 20, p: 'Холодильник LG', a: 20200 },
  { n: 'Беслан Цечоев', d: 10, p: 'Холодильник Samsung', a: 6000 },
];
const weeks = [
  { l: 'Эта неделя', a: 24800 },
  { l: '22–28 нояб.', a: 18400 },
  { l: '29.11–5.12', a: 9600 },
  { l: '6–12 дек.', a: 8700 },
];
const wmax = Math.max(...weeks.map((w) => w.a));

page('1-today.html', 'Сегодня', 'scr-today', `
<header class="top">
  <div class="top-date">Суббота, 15 ноября</div>
  <a class="avatar" href="#" aria-label="Электроника Назрань">ЭН</a>
</header>
<main>
  <section class="hero field-cobalt">
    <h1 class="hero-label">Пришло сегодня</h1>
    <div class="hero-num num">114&nbsp;303<span class="cur">₽</span></div>
    <div class="hero-sub">16 платежей · последний в 14:52</div>
    <div class="plan-cap"><span>Выполнено</span><b class="num">85%</b></div>
    <div class="plan" role="img" aria-label="85% плана">
      <div class="plan-fill" style="width:85%"></div>
    </div>
    <div class="hero-meta">
      <div><span>План дня</span><b class="num">${rub(134503)}</b></div>
      <div><span>Ждём ещё</span><b class="num">${rub(20200)}</b></div>
    </div>
  </section>

  <section class="block">
    <div class="block-head">
      <h2 class="disp h2">Ждём сегодня</h2>
      <span class="count">2 человека</span>
    </div>
    <div class="rows">
      ${due.map((r) => `
      <div class="due">
        <a class="due-who" href="#"><b>${r.n}</b><span>${r.p}</span><span>${r.k}</span></a>
        <div class="due-amt num">${rub(r.a)}</div>
        <button class="btn-sun">${ic('rub')}Принять</button>
      </div>`).join('')}
      <a class="paid-row" href="#">
        <span class="paid-ic">${ic('check')}</span>
        <span>Уже заплатили — 16 человек</span>
        ${ic('right', 'arr')}
      </a>
    </div>
  </section>

  <section class="block field-red">
    <div class="block-head">
      <h2 class="disp h2">Просрочено</h2>
      <span class="count">5 человек</span>
    </div>
    <div class="late-num num">${rub(47300)}</div>
    <div class="split">
      <div class="split-a" style="flex:28400"><i></i><span>8–30 дней</span><b class="num">${rub(28400)}</b></div>
      <div class="split-b" style="flex:18900"><i></i><span>31–90 дней</span><b class="num">${rub(18900)}</b></div>
    </div>
    <div class="rows rows-red">
      ${late.map((r) => `
      <div class="late">
        <a class="late-who" href="#">${r.n}</a>
        <span class="late-meta">просрочка <em>${r.d} дней</em></span>
        <div class="late-amt num">${rub(r.a)}</div>
        <button class="sq-ink" aria-label="Позвонить: ${r.n}">${ic('phone')}</button>
      </div>`).join('')}
    </div>
    <a class="btn-line" href="#">Все должники ${ic('right')}</a>
  </section>

  <section class="block">
    <div class="block-head">
      <h2 class="disp h2">Придёт за месяц</h2>
    </div>
    <div class="month-num num">${rub(61500)}</div>
    <div class="weeks">
      ${weeks.map((w, i) => `
      <div class="wk${i === 0 ? ' now' : ''}">
        <span class="wk-l">${w.l}</span>
        <div class="wk-bar"><i style="width:${Math.round((w.a / wmax) * 100)}%"></i></div>
        <b class="num">${rub(w.a)}</b>
      </div>`).join('')}
    </div>
  </section>
</main>
${tabbar('today')}`);

/* ---------------- 2. Заявки ---------------- */
const apps = [
  {
    when: 'Сегодня, 09:33', src: 'С витрины', title: 'iPhone 16 Pro, 256 ГБ', price: 139990,
    terms: [['Срок', '12 мес.'], ['Взнос', rub(20000)], ['В месяц', rub(9999)]],
    buyer: 'Лейла Мальсагова', phone: '+7 928 091-44-17',
    trust: ['ok', 'Брала 2 рассрочки, платила вовремя'], primary: 'Одобрить',
  },
  {
    when: 'Вчера, 18:10', src: 'В магазине', title: 'Диван угловой «Милан»', price: 64500,
    terms: [['Срок', '6 мес.'], ['Взнос', 'нет'], ['В месяц', rub(10750)]],
    buyer: 'Андрей Сидоров', phone: '+7 938 112-07-55',
    trust: ['new', 'Новый покупатель'], primary: 'Одобрить',
  },
];
page('2-applications.html', 'Заявки', 'scr-apps', `
<header class="title-row">
  <h1 class="disp h1">Заявки</h1>
  <div class="title-count"><b class="num">3</b><span>ждут<br>ответа</span></div>
</header>
<div class="seg seg-3" role="tablist">
  <button class="on" role="tab">Новые 3</button>
  <button role="tab">Одобрены</button>
  <button role="tab">Отказ</button>
</div>
<main class="apps">
  ${apps.map((a) => `
  <article class="app">
    <div class="app-band"><span>${a.when}</span><span>${a.src}</span></div>
    <div class="app-body">
      <h2 class="disp app-title">${a.title}</h2>
      <div class="app-price num">${rub(a.price)}</div>
      <dl class="terms">
        ${a.terms.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('')}
      </dl>
      <div class="buyer">
        <b>${a.buyer}</b><span>${a.phone}</span>
        <div class="trust ${a.trust[0]}">${a.trust[0] === 'ok' ? ic('check') : ic('plus')}${a.trust[1]}</div>
      </div>
    </div>
    <div class="app-actions">
      <button class="sq" aria-label="Позвонить">${ic('phone')}</button>
      <button class="act-no">Отклонить</button>
      <button class="act-yes">${ic('check')}${a.primary}</button>
    </div>
  </article>`).join('')}
  <article class="app">
    <div class="app-band"><span>12 ноября, 09:33</span><span>С витрины</span></div>
    <div class="app-body">
      <p class="disp app-quote">«Ищу кондиционер до&nbsp;40&nbsp;000&nbsp;₽»</p>
      <dl class="terms terms-2">
        <div><dt>Срок</dt><dd>обсудим</dd></div>
        <div><dt>Взнос</dt><dd>нет</dd></div>
      </dl>
      <div class="buyer">
        <b>Покупатель без имени</b><span>+7 938 000-01-04</span>
        <div class="trust new">${ic('plus')}Товар не выбран — нужен звонок</div>
      </div>
    </div>
    <div class="app-actions">
      <button class="sq" aria-label="Написать в WhatsApp">${ic('chat')}</button>
      <button class="act-no">Отклонить</button>
      <button class="act-yes">${ic('phone')}Позвонить</button>
    </div>
  </article>
</main>
${tabbar('apps')}`);

/* ---------------- 3. Клиенты ---------------- */
// s: segments — p paid, l late, t today, f future
const clients = [
  { n: 'Магомед Белхароев', p: 'Холодильник LG Side-by-Side', a: 120950, s: 'pplffff', late: [20200, 20] },
  { n: 'Зарема Евлоева', p: 'iPhone 15, 128 ГБ', a: 45000, s: 'ppplff', late: [15000, 40], hard: true },
  { n: 'Беслан Цечоев', p: 'Холодильник Samsung RB37', a: 12000, s: 'pplf', late: [6000, 10], hard: true },
  { n: 'Хадижат Мутальева', p: 'AirPods Pro 2', a: 23174, s: 'plff', late: [3900, 45] },
  { n: 'Фатима Плиева', p: 'Пылесос Samsung Jet 70', a: 13094, s: 'pplfff', late: [2200, 10] },
  { n: 'Ислам Котиев', p: 'iPhone 15, 128 ГБ', a: 63959, s: 'ppptff', next: 'Сегодня · ' + rub(12000), today: true },
  { n: 'Марьям Оздоева', p: 'Диван «Бергамо»', a: 41000, s: 'pptff', next: 'Сегодня · ' + rub(8200), today: true },
  { n: 'Ирина Ковалёва', p: 'Телевизор LG 55″', a: 48300, s: 'pfffff', next: '20 нояб. · ' + rub(8050) },
  { n: 'Хасан Яндиев', p: 'Samsung Galaxy S24', a: 75590, s: 'pffffffff', next: '15 дек. · ' + rub(8400) },
  { n: 'Мадина Ахильгова', p: 'Стиральная машина LG', a: 22190, s: 'pppfff', next: '15 дек. · ' + rub(7400) },
];
page('3-clients.html', 'Клиенты', 'scr-clients', `
<header class="title-row">
  <h1 class="disp h1">Клиенты</h1>
  <a class="btn-cobalt-sq" href="#">${ic('plus')}<span>Новая</span></a>
</header>
<section class="owed field-ink">
  <span class="owed-l">Нам должны</span>
  <div class="owed-num num">${rub(1284600)}</div>
  <div class="owed-meta">
    <span><b class="num">22</b> договора</span>
    <span class="red-t"><b class="num">5</b> с просрочкой · <b class="num">${rub(47300)}</b></span>
  </div>
</section>
<div class="search">${ic('search')}<span>Имя, телефон или № договора</span></div>
<div class="seg seg-3" role="tablist">
  <button class="on" role="tab">Все 22</button>
  <button role="tab">Просрочка 5</button>
  <button role="tab">Тяжело 2</button>
</div>
<main class="cl-list">
  ${clients.map((c) => `
  <a class="cl" href="#">
    <div class="cl-top"><b>${c.n}</b><span class="num">${rub(c.a)}</span></div>
    <div class="cl-sub"><span>${c.p}</span><span>остаток</span></div>
    <div class="segs">${[...c.s].map((x) => `<i class="s-${x}"></i>`).join('')}</div>
    <div class="cl-foot">
      ${c.late
        ? `<span class="tag-red">Просрочка ${rub(c.late[0])} · ${c.late[1]} дн.</span>${c.hard ? '<span class="tag-hard">Платит тяжело</span>' : ''}`
        : `<span class="${c.today ? 'tag-sun' : 'next'}">${c.today ? '' : 'Следующий: '}${c.next}</span>`}
    </div>
  </a>`).join('')}
  <a class="btn-line wide" href="#">Показать все 22 ${ic('right')}</a>
</main>
${tabbar('clients')}`);

/* ---------------- 4. Карточка договора ---------------- */
page('4-contract.html', 'Договор Т-000017', 'scr-contract', `
<header class="bar">
  <a class="sq-line" href="#" aria-label="Назад">${ic('left')}</a>
  <span class="bar-t">Договор Т-000017</span>
  <button class="sq-line" aria-label="Ещё действия">${ic('more')}</button>
</header>
<main>
  <section class="hero-red field-red">
    <div class="hr-label">${ic('alert')}Просрочка 10 дней</div>
    <div class="hr-num num">6&nbsp;000<span class="cur">₽</span></div>
    <div class="hr-sub">Платёж за 5 ноября · 2-й из 3</div>
  </section>

  <section class="person">
    <h1 class="disp person-name">Беслан Цечоев</h1>
    <div class="person-meta"><span>+7 928 744-12-09</span><span class="tag-hard">Платит тяжело</span></div>
    <blockquote class="note">
      <p>«Задержали зарплату, обещал до 20-го»</p>
      <cite>Ибрагим М., 15 ноября</cite>
    </blockquote>
    <div class="duo">
      <button class="btn-big sq-call" aria-label="Позвонить">${ic('phone')}</button>
      <button class="btn-big">${ic('chat')}Напомнить в WhatsApp</button>
    </div>
  </section>

  <section class="debt field-ink">
    <div class="debt-row">
      <div><span class="debt-l">Осталось</span><div class="debt-num num">${rub(12000)}</div></div>
      <div class="debt-of">из <b class="num">${rub(22000)}</b></div>
    </div>
    <div class="dsegs">
      <div class="d-p" style="flex:4"><i></i><span>Взнос</span></div>
      <div class="d-p" style="flex:6"><i></i><span>Окт.</span></div>
      <div class="d-l" style="flex:6"><i></i><span>Нояб.</span></div>
      <div class="d-f" style="flex:6"><i></i><span>Дек.</span></div>
    </div>
  </section>

  <section class="block">
    <h2 class="disp h3">Товар</h2>
    <p class="prod">Холодильник Samsung RB37A5000SA</p>
    <dl class="facts">
      <div><dt>Цена</dt><dd class="num">${rub(22000)}</dd></div>
      <div><dt>Взят</dt><dd>6 сентября</dd></div>
      <div><dt>Условия</dt><dd>взнос ${rub(4000)} + 3 × ${rub(6000)}</dd></div>
    </dl>
  </section>

  <section class="block pt0">
    <h2 class="disp h3">График</h2>
    <div class="sched">
      <div class="sr"><span class="sr-d">6 сент.<small>взнос</small></span><b class="num">${rub(4000)}</b><span class="st st-ok">${ic('check')}Оплачен</span></div>
      <div class="sr"><span class="sr-d">5 окт.<small>1-й, оплачен 9 окт.</small></span><b class="num">${rub(6000)}</b><span class="st st-ok">${ic('check')}+4 дн.</span></div>
      <div class="sr sr-late"><span class="sr-d">5 нояб.<small>2-й платёж</small></span><b class="num">${rub(6000)}</b><span class="st st-late">10 дн.</span></div>
      <div class="sr"><span class="sr-d">5 дек.<small>3-й платёж</small></span><b class="num">${rub(6000)}</b><span class="st st-wait">Ждём</span></div>
    </div>
  </section>

  <section class="block pt0">
    <h2 class="disp h3">Принятые деньги</h2>
    <div class="hist">
      <div class="hr"><div><b>9 октября</b><span>Перевод на карту · Ибрагим М.</span></div><b class="num">${rub(6000)}</b></div>
      <div class="hr"><div><b>6 сентября</b><span>Наличные · Ибрагим М.</span></div><b class="num">${rub(4000)}</b></div>
    </div>
  </section>
</main>
<div class="actionbar">
  <button class="btn-pay">${ic('rub')}Принять <span class="num">${rub(6000)}</span></button>
</div>`);

/* ---------------- 5. Ещё ---------------- */
const groups = [
  ['Деньги', [['Касса', '16 платежей сегодня'], ['Калькулятор', 'посчитать платёж'], ['Отчёты', 'ноябрь · 1,24 млн ₽']]],
  ['Магазин', [['Товары', '128 позиций'], ['Варианты рассрочки', '4 тарифа'], ['WhatsApp и город', 'подключён']]],
  ['Команда', [['Сотрудники', '3 человека'], ['Настройки', '']]],
];
page('5-more.html', 'Ещё', 'scr-more', `
<header class="title-row">
  <h1 class="disp h1">Ещё</h1>
</header>
<section class="store field-ink">
  <div class="store-mark">ЭН</div>
  <div class="store-t"><b class="disp">Электроника Назрань</b><span>Ибрагим Мальсагов · владелец</span></div>
</section>
<section class="quick">
  <a class="q q-cobalt" href="#"><span class="disp">Новая рассрочка</span><i>${ic('plus')}</i></a>
  <a class="q q-sun" href="#"><span class="disp">Принять платёж</span><i>${ic('rub')}</i></a>
  <a class="q q-line" href="#"><span class="disp">Новый клиент</span><i>${ic('userplus')}</i></a>
</section>
<main class="index">
  ${groups.map(([g, items]) => `
  <section class="ix">
    <h2 class="disp h3">${g}</h2>
    ${items.map(([t, v]) => `<a class="ix-row" href="#"><b>${t}</b><span>${v}</span>${ic('right', 'arr')}</a>`).join('')}
  </section>`).join('')}
</main>
${tabbar('more')}`);

console.log('built');
