import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tower, farRidge, hornRow, course, icon, tabbar, page, money, rub, rng } from './lib.mjs';

const OUT = '/tmp/redesign-out3/towers';
mkdirSync(OUT, { recursive: true });
const baseCss = readFileSync(new URL('./style.css', import.meta.url), 'utf8');

const shopTop = (right = `<a class="icobtn" href="#" aria-label="Поиск">${icon.search}</a>`) => `
<header class="top">
  <div class="shop"><span class="mark">${icon.tClients}</span><div><b>Электроника Назрань</b><small>воскресенье, 15 ноября</small></div></div>
  ${right}
</header>`;

/* ───────────────────────── 1. СЕГОДНЯ ───────────────────────── */
function dayRidge() {
  const W = 390, H = 186, base = 176;
  const peaks = [
    { a: 15000 }, { a: 22000 }, { a: 9500 }, { a: 18500 }, { a: 12803 },
    { a: 7500 }, { a: 14000 }, { a: 15000 },
    { a: 6000, wait: 'Мадина О.' }, { a: 14200, wait: 'Ислам К.' },
  ];
  const n = peaks.length, x0 = 22, x1 = 352, step = (x1 - x0) / (n - 1);
  const r = rng(11);
  peaks.forEach((p, i) => {
    p.x = x0 + i * step; p.h = 24 + (p.a / 22000) * 96; p.hw = 46 + r() * 14; p.sk = (r() - 0.5) * 14; p.sh = 0.38 + r() * 0.2;
  });
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Платежи за день: восемь пришли, два ждём">`;
  s += `<g transform="translate(0 ${base - 120})">${farRidge(W, 120, 5, '#DCD3C4')}</g>`;
  s += `<g transform="translate(0 ${base - 70})">${farRidge(W, 70, 23, '#D3C8B5')}</g>`;
  // sun = current time of day (15:40 between 9:00 and 20:00)
  const sx = 22 + ((15 + 40 / 60 - 9) / 11) * 346;
  s += `<circle cx="${sx}" cy="26" r="11" fill="#E3A24A"/><circle cx="${sx}" cy="26" r="17" fill="none" stroke="#E3A24A" stroke-width="1.2" stroke-dasharray="1.2 3.4"/>`;
  const order = [...peaks].sort((a, b) => b.h - a.h);
  for (const p of order) {
    const ax = p.x + p.sk, ay = base - p.h;
    const L = p.x - p.hw, R = p.x + p.hw;
    if (p.wait) {
      s += `<path d="M${L} ${base}L${ax} ${ay}L${R} ${base}Z" fill="#E1E6EA" stroke="#4F5E6E" stroke-width="1.4" stroke-dasharray="4 3" stroke-linejoin="round"/>`;
    } else {
      // shadow face (east) + sunlit face (west, the sun is in the afternoon)
      // shoulder on the shaded (east) slope makes it read as rock, not a cone
      const shx = L + (ax - L) * 0.5, shy = base - p.h * p.sh;
      const mid = ax + p.hw * 0.22;
      s += `<path d="M${L} ${base}L${shx} ${shy}L${shx + 6} ${shy - 2}L${ax} ${ay}L${mid} ${base}Z" fill="#B97A33"/>`;
      s += `<path d="M${mid} ${base}L${ax} ${ay}L${R} ${base}Z" fill="#E1A456"/>`;
      s += `<path d="M${ax} ${ay}L${ax + 3.5} ${ay + 7}L${ax - 3} ${ay + 9}Z" fill="#F6E7CF" opacity=".9"/>`;
    }
  }
  // labels above the waiting peaks
  for (const p of peaks.filter((q) => q.wait)) {
    const ax = p.x + p.sk, ay = base - p.h;
    const tw = 74, tx = p.wait.startsWith('Мадина') ? ax - tw + 12 : Math.min(ax - 14, 384 - tw), ty = ay - 46;
    s += `<rect x="${tx}" y="${ty}" width="${tw}" height="38" rx="6" fill="#F8F4EC"/><path d="M${ax - 5} ${ty + 37}L${ax} ${ty + 44}L${ax + 5} ${ty + 37}Z" fill="#F8F4EC"/>`;
    s += `<g font-family="Geologica" text-anchor="middle"><text x="${tx + tw / 2}" y="${ty + 15}" font-size="12" font-weight="500" fill="#4F5E6E">${p.wait}</text><text x="${tx + tw / 2}" y="${ty + 31}" font-size="12.5" font-weight="700" fill="#2A241F">${rub(p.a)} ₽</text></g>`;
  }
  s += `<rect x="0" y="${base}" width="${W}" height="${H - base}" fill="#E5DBCB"/>`;
  return s + '</svg>';
}

function weekRidge() {
  const days = [['пн', 8400], ['вт', 12000], ['ср', 6000], ['чт', 15100], ['пт', 9000], ['сб', 4500], ['вс', 6500]];
  const W = 342, base = 78, col = W / 7;
  let s = `<svg viewBox="0 0 ${W} 122" width="${W}" height="122" aria-hidden="true">`;
  days.forEach(([d, a], i) => {
    const cx = col * i + col / 2, h = 16 + (a / 15100) * 58, hw = col * 0.46;
    s += `<path d="M${cx - hw} ${base}L${cx} ${base - h}L${cx + hw} ${base}Z" fill="#CBD3DB"/>`;
    s += `<path d="M${cx} ${base - h}L${cx + hw} ${base}H${cx + hw * 0.12}Z" fill="#B3BFCA"/>`;
    s += `<text x="${cx}" y="${base + 20}" text-anchor="middle" font-family="Geologica" font-size="12.5" font-weight="600" fill="#2A241F">${rub(a)}</text>`;
    s += `<text x="${cx}" y="${base + 37}" text-anchor="middle" font-family="Geologica" font-size="12" fill="#6B5F53">${d} ${16 + i}</text>`;
  });
  s += `<path d="M0 ${base}H${W}" stroke="#4F5E6E" stroke-width="1"/>`;
  return s + '</svg>';
}

const today = () => {
  const due = [
    { n: 'Ислам Котиев', p: 'Холодильник Bosch · 3-й из 6', a: 14200 },
    { n: 'Мадина Оздоева', p: 'iPhone 15, 128 ГБ · 8-й из 10', a: 6000 },
  ];
  const over = [
    { n: 'Зарема Евлоева', p: 'iPhone 15 Pro', d: 40, a: 15000 },
    { n: 'Магомед Белхароев', p: 'Холодильник Haier', d: 20, a: 18300 },
    { n: 'Хадижат Мамилова', p: 'Наушники AirPods Pro', d: 12, a: 5800 },
    { n: 'Беслан Цечоев', p: 'Диван «Лира»', d: 10, a: 6000 },
    { n: 'Фатима Плиева', p: 'Пылесос Samsung', d: 10, a: 2200 },
  ];
  const css = `
  .day{position:relative;padding:10px 0 0}
  .day .sum{padding:8px 20px 0}
  .day .big{font-size:76px;color:var(--fg)}
  .day .big .r{font-size:44px;opacity:.55;font-weight:700}
  .day .of{font-size:16px;color:var(--fg-2);margin-top:8px;line-height:1.35}
  .day .of .m{color:var(--fg)}
  .day .of .wait{color:var(--waiting);font-weight:600}
  .ridge{margin-top:-6px;display:block}
  .legend{display:flex;align-items:center;gap:16px;padding:10px 20px 0;font-size:13.5px;color:var(--fg-2);background:var(--sunken);padding-bottom:12px}
  .legend i{display:inline-block;width:14px;height:12px;margin-right:7px;vertical-align:-1px;clip-path:polygon(50% 0,100% 100%,0 100%)}
  .legend .lit i{background:var(--ochre-500)}
  .legend .wt i{background:var(--waiting)}
  .legend .now{margin-left:auto;color:var(--fg-3)}
  .day .horns{background:var(--sunken);padding-bottom:4px;color:#CDBEA5}
  .due{padding:16px}
  .due+.due{border-top:1px solid var(--line)}
  .due .l1{display:flex;align-items:flex-start;gap:12px}
  .due .who{flex:1;min-width:0}
  .due .who b{display:block;font-size:16.5px;font-weight:600}
  .due .who small{display:block;color:var(--fg-2);font-size:13.5px;margin-top:2px}
  .due .l1 .m{font-family:var(--display);font-weight:800;font-size:30px;line-height:1}
  .due .l1 .m .r{font-size:22px}
  .due .acts{display:flex;gap:8px;margin-top:14px}
  .due .acts .cta{flex:1}
  .ovr .amt{display:flex;flex-direction:column;align-items:flex-end}
  .ovr .badge{display:inline-grid;margin-top:5px;padding:0 9px;height:23px;place-items:center;font-weight:700;font-size:12.5px;color:#FFF6F1;background:var(--overdue);clip-path:polygon(5% 0,100% 7%,96% 100%,0 90%)}
  .ovr .badge.mid{background:#BC5B45}
  .ovr .badge.low{background:var(--overdue-soft);color:var(--overdue)}
  .week{margin:0 12px;background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);padding:16px 12px 6px}
  .week svg{display:block;margin:0 auto}
  .more-link{display:flex;align-items:center;justify-content:center;gap:4px;height:44px;margin:10px 12px 0;color:var(--fg-2);font-weight:600;font-size:14px}
  .more-link .i{width:18px;height:18px}
  `;
  const body = `
  ${shopTop()}
  <section class="day" aria-label="Деньги за сегодня">
    <div class="sum">
      <p class="disp big">${money(114303)}</p>
      <p class="of">пришло сегодня из ${money(134503)}<br><span class="wait">ждём ещё ${money(20200)}</span></p>
    </div>
    <div class="ridge">${dayRidge()}</div>
    <div class="legend"><span class="lit"><i></i>8 заплатили</span><span class="wt"><i></i>2 ждём</span><span class="now">сейчас 15:40</span></div>
    ${hornRow(13)}
  </section>

  <div class="sh"><h2>Ждём сегодня</h2><span class="aside">${money(20200)}</span></div>
  <div class="list">
    ${due.map((d) => `<article class="due">
      <div class="l1"><div class="who"><b>${d.n}</b><small>${d.p}</small></div>${money(d.a)}</div>
      <div class="acts"><a class="btn cta" href="#">${icon.wallet}Принять ${money(d.a)}</a><a class="btn soft sq" href="#" aria-label="Напомнить в WhatsApp">${icon.chat}</a><a class="btn soft sq" href="#" aria-label="Позвонить">${icon.phone}</a></div>
    </article>`).join('')}
  </div>

  <div class="sh"><h2>Просрочено</h2><span class="aside">${money(47300)} · 5 человек</span></div>
  <div class="list ovr">
    ${over.map((o) => `<div class="row">
      <div class="who"><b>${o.n}</b><small>${o.p}</small></div>
      <div class="amt">${money(o.a)}<span class="badge ${o.d >= 30 ? '' : o.d >= 20 ? 'mid' : 'low'}">${o.d} дн.</span></div>
      <a class="callbtn" href="#" aria-label="Позвонить">${icon.phone}</a>
    </div>`).join('')}
  </div>

  <div class="sh"><h2>Неделя вперёд</h2><span class="aside">придёт ${money(61500)}</span></div>
  <div class="week">${weekRidge()}</div>
  <a class="more-link" href="#">Касса и отчёты за день ${icon.chevron}</a>
  ${tabbar('today', 4)}`;
  return page('Сегодня — Кладка', body, baseCss + css);
};

/* ───────────────────────── 2. ЗАЯВКИ ───────────────────────── */
function blueprint(months, down, seed) {
  const rowH = Math.min(10, 92 / (months + (down ? 2 : 0)));
  const segs = [];
  if (down) segs.push({ rows: 2, state: 'plan' });
  for (let i = 0; i < months; i++) segs.push({ rows: 1, state: 'plan' });
  return tower({ w: 50, segs, roof: 'ghost', rowH, seed, ghostColor: '#6B5F53', roofScale: 0.7 }).svg;
}
const miniDone = (seed) => tower({ w: 14, segs: [{ rows: 5, state: 'paid' }], roof: 'done', rowH: 4, seed, gap: 0.8, roofScale: 0.7 }).svg;
const miniHalf = (seed) => tower({ w: 14, segs: [{ rows: 4, state: 'paid' }, { rows: 2, state: 'plan' }], roof: 'ghost', rowH: 4, seed, gap: 0.8, roofScale: 0.7 }).svg;

const apps = () => {
  const list = [
    { prod: 'iPhone 16 Pro, 256 ГБ', price: 129990, terms: `взнос ${money(30000)} · 10 мес. по ${money(9999)}`, m: 10, down: true,
      name: 'Ахмед Мальсагов', tel: '+7 928 712-44-09', when: 'сегодня в 13:05',
      hist: `${miniDone(3)}${miniDone(4)}`, histText: 'Закрыл 2 рассрочки, без просрочек', tone: 'done' },
    { prod: 'Холодильник Samsung RB38', price: 64900, terms: `без взноса · 6 мес. по ${money(10817)}`, m: 6, down: false,
      name: 'Марина Соколова', tel: '+7 938 004-71-25', when: 'сегодня в 11:40',
      hist: '<span class="plate"></span>', histText: 'Первая рассрочка в магазине', tone: 'new' },
    { prod: 'Диван угловой «Бостон»', price: 48000, terms: `взнос ${money(8000)} · 8 мес. по ${money(5000)}`, m: 8, down: true,
      name: 'Илез Костоев', tel: '+7 928 915-30-62', when: 'вчера в 18:22',
      hist: miniHalf(9), histText: 'Платит за телевизор: 4 из 6, вовремя', tone: 'wait' },
  ];
  const css = `
  .apps{display:flex;flex-direction:column;gap:14px;padding:18px 12px 0}
  .app{background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);overflow:hidden}
  .app .head{display:flex;gap:16px;padding:18px 16px 14px}
  .app .bp{width:62px;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;padding:6px 0 0;
    background:var(--bg);border-radius:10px;padding:10px 0 8px}
  .app .bp small{font-size:12px;color:var(--fg-2);font-weight:600}
  .app h3{font-size:17px;font-weight:600;line-height:1.25}
  .app .price{font-size:40px;margin-top:6px}
  .app .price .r{font-size:28px}
  .app .terms{font-size:14px;color:var(--fg-2);margin-top:6px;line-height:1.45}
  .app .terms .m{color:var(--fg);font-weight:600}
  .app .who{display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:1px solid var(--line)}
  .app .who div{flex:1;min-width:0}
  .app .who b{display:block;font-size:16px;font-weight:600}
  .app .who small{display:block;font-size:13.5px;color:var(--fg-2);margin-top:1px}
  .app .hist{display:flex;align-items:flex-end;gap:10px;margin:0 16px;padding:10px 12px;border-radius:10px;font-size:14px;font-weight:500}
  .app .hist .tw{display:flex;align-items:flex-end;gap:3px;height:34px}
  .app .hist.done{background:var(--done-soft);color:var(--done)}
  .app .hist.new{background:var(--sunken);color:var(--fg-2)}
  .app .hist.wait{background:var(--waiting-soft);color:var(--waiting)}
  .app .hist span:last-child{padding-bottom:2px}
  .plate{display:block;width:30px;height:8px;margin-bottom:3px;border:1.4px dashed var(--fg-3);border-radius:2px}
  .app .acts{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;padding:14px 16px 16px}
  .ask{background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);padding:16px}
  .ask q{display:block;font-size:17px;font-weight:600;line-height:1.35;quotes:"«" "»"}
  .ask p{font-size:13.5px;color:var(--fg-2);margin-top:6px}
  .ask .acts{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-top:14px}
  .decided{display:flex;align-items:center;gap:10px;margin:16px 12px 0;padding:14px 16px;border-radius:var(--r-card);box-shadow:inset 0 0 0 1px var(--line);color:var(--fg-2);font-size:14.5px}
  .decided b{color:var(--fg);font-weight:600}
  .decided .i{margin-left:auto;width:18px;height:18px}
  `;
  const body = `
  ${shopTop(`<a class="icobtn" href="#" aria-label="Новая заявка">${icon.plus}</a>`)}
  <h1 class="title">Заявки</h1>
  <p class="lede">Покупатель ждёт ответа. Одобрите — и заложим первый камень.</p>
  <nav class="seg" aria-label="Фильтр"><a class="on" href="#">Новые <b>4</b></a><a href="#">Одобрены <b>12</b></a><a href="#">Отказы <b>3</b></a></nav>
  <div class="apps">
    ${list.map((a, i) => `<article class="app">
      <div class="head">
        <div class="bp">${blueprint(a.m, a.down, 30 + i)}<small>${a.m} мес.</small></div>
        <div><h3>${a.prod}</h3><p class="disp price">${money(a.price)}</p><p class="terms">${a.terms}</p></div>
      </div>
      <div class="who"><div><b>${a.name}</b><small>${a.tel} · ${a.when}</small></div><a class="callbtn" href="#" aria-label="Позвонить">${icon.phone}</a></div>
      <div class="hist ${a.tone}"><span class="tw">${a.hist}</span><span>${a.histText}</span></div>
      <div class="acts"><a class="btn ghost" href="#">Отказать</a><a class="btn dark" href="#">${icon.check}Одобрить</a></div>
    </article>`).join('')}
    <article class="ask">
      <q>Ищу кондиционер до 40 000 ₽</q>
      <p>Хава Аушева · +7 938 220-18-04 · вчера в 09:33<br>Товар не выбран, срок обсудим</p>
      <div class="acts"><a class="btn ghost" href="#">Отказать</a><a class="btn soft" href="#">${icon.box}Подобрать товар</a></div>
    </article>
  </div>
  <a class="decided" href="#">${icon.check}<span>Вчера решено <b>5 заявок</b></span>${icon.chevron}</a>
  ${tabbar('apps', 4)}`;
  return page('Заявки — Кладка', body, baseCss + css);
};

/* ───────────────────────── 3. КЛИЕНТЫ ───────────────────────── */
function skyline() {
  const W = 390, H = 128, ground = 114;
  const r = rng(77);
  // [payments, paid, overdue]
  const data = [[6, 2, 0], [10, 7, 0], [3, 1, 1], [12, 3, 0], [6, 6, 0], [8, 5, 0], [10, 4, 2], [4, 3, 0], [12, 9, 0], [6, 3, 0],
    [10, 10, 0], [3, 2, 0], [8, 2, 1], [12, 6, 0], [6, 5, 0], [10, 2, 0], [4, 1, 0], [8, 8, 0], [6, 1, 1]];
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Договоры магазина в виде башен">`;
  s += `<g transform="translate(0 ${ground - 96})">${farRidge(W, 96, 41, '#DCD3C4')}</g>`;
  const gap = 4.2, w = 16;
  let x = 10;
  data.forEach(([n, paid, over], i) => {
    const segs = [];
    if (paid) segs.push({ rows: paid, state: 'paid' });
    if (over) segs.push({ rows: over, state: 'over' });
    if (n - paid - over > 0) segs.push({ rows: n - paid - over, state: 'plan' });
    const t = tower({ w, segs, roof: paid === n ? 'done' : 'none', rowH: 7.2, seed: 100 + i, gap: 1, pad: 0, taper: 0.14, roofScale: 0.75, ghostColor: '#A39684' });
    s += `<g transform="translate(${x.toFixed(1)} ${ground - t.height})">${t.svg.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
    x += w + gap;
  });
  s += `<rect x="0" y="${ground}" width="${W}" height="${H - ground}" fill="#E5DBCB"/>`;
  return s + '</svg>';
}
const miniTower = (n, paid, over, seed) => {
  const segs = [];
  if (paid) segs.push({ rows: paid, state: 'paid' });
  if (over) segs.push({ rows: over, state: 'over' });
  if (n - paid - over > 0) segs.push({ rows: n - paid - over, state: 'plan' });
  return tower({ w: 28, segs, roof: paid === n ? 'done' : 'ghost', rowH: Math.min(7, 50 / n), seed, gap: 1, taper: 0.16, roofScale: 0.7 }).svg;
};
const clients = () => {
  const rows = [
    { n: 'Беслан Цечоев', p: 'Диван «Лира»', left: 12000, of: 22000, t: [4, 2, 1], meta: '<span class="stone over">просрочка 10 дн.</span>' },
    { n: 'Зарема Евлоева', p: 'iPhone 15 Pro, 256 ГБ', left: 45000, of: 89000, t: [10, 4, 1], meta: '<span class="stone over">просрочка 40 дн.</span>' },
    { n: 'Ислам Котиев', p: 'Холодильник Bosch', left: 42600, of: 85200, t: [6, 2, 0], meta: '<span class="stone lit">сегодня · 14 200 ₽</span>' },
    { n: 'Анна Кузнецова', p: 'Стиральная машина LG', left: 18000, of: 54000, t: [6, 4, 0], meta: '<span class="next">20 ноября · 9 000 ₽</span>' },
    { n: 'Руслан Оздоев', p: 'MacBook Air 13″', left: 96000, of: 144000, t: [9, 3, 0], meta: '<span class="next">28 ноября · 16 000 ₽</span>' },
    { n: 'Лейла Албакова', p: 'Диван-кровать «Марсель»', left: 4500, of: 36000, t: [8, 7, 0], meta: '<span class="stone wait">остался 1 платёж</span>' },
    { n: 'Тамара Белова', p: 'Телевизор Samsung 55″', left: 0, of: 62000, t: [6, 6, 0], meta: '<span class="stone done">выплачено 2 ноября</span>' },
  ];
  const css = `
  .search{display:flex;align-items:center;gap:10px;height:48px;margin:16px 12px 0;padding:0 14px;border-radius:12px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);color:var(--fg-3);font-size:15px}
  .sky{margin-top:14px}
  .sky svg{display:block}
  .skycap{background:var(--sunken);padding:0 20px 12px;font-size:13.5px;color:var(--fg-2);line-height:1.4}
  .skycap b{color:var(--fg);font-weight:600}
  .seg{padding-top:16px}
  .seg{gap:6px}
  .seg a{padding:0 9px;font-size:13.5px}
  .cl .row{align-items:flex-start;padding-top:14px;padding-bottom:14px}
  .cl .tw{width:34px;height:70px;display:flex;align-items:flex-end;justify-content:center;flex:none}
  .cl .who b{font-size:16px}
  .cl .meta{margin-top:7px;display:flex}
  .cl .next{font-size:13.5px;color:var(--fg-2);font-weight:500;display:inline-flex;align-items:center;gap:5px}
  .cl .next .i{width:16px;height:16px}
  .cl .amt>.m{font-size:17px}
  .cl .amt small .m{font-weight:500;font-size:inherit}
  .cl .amt small{font-size:12.5px}
  .cl .zero .m{color:var(--done)}
  `;
  const body = `
  ${shopTop(`<a class="icobtn" href="#" aria-label="Новый клиент">${icon.userPlus}</a>`)}
  <h1 class="title">Клиенты</h1>
  <p class="lede">38 договоров · должны магазину <b>${money(1284600)}</b></p>
  <label class="search">${icon.search}<span>Имя, телефон или товар</span></label>
  <div class="sky">${skyline()}</div>
  <p class="skycap">Башня — договор. Камень — оплачено, <b style="color:var(--overdue)">красный</b> — просрочка, пунктир — впереди, крыша — выплачен.</p>
  <nav class="seg" aria-label="Фильтр"><a class="on" href="#">Все <b>38</b></a><a href="#">Тяжело <b>5</b></a><a href="#">Скоро <b>9</b></a><a href="#">Закрыты <b>61</b></a></nav>
  <div class="sh" style="padding-top:22px"><h2>Сначала — кто отстаёт</h2></div>
  <div class="list cl">
    ${rows.map((c, i) => `<a class="row" href="#">
      <span class="tw">${miniTower(c.t[0], c.t[1], c.t[2], 200 + i)}</span>
      <div class="who"><b>${c.n}</b><small>${c.p}</small><div class="meta">${c.meta}</div></div>
      <div class="amt ${c.left ? '' : 'zero'}">${money(c.left)}<small>из ${money(c.of)}</small></div>
    </a>`).join('')}
  </div>
  ${tabbar('clients', 4)}`;
  return page('Клиенты — Кладка', body, baseCss + css);
};

/* ───────────────────────── 4. КАРТОЧКА ДОГОВОРА ───────────────────────── */
const contract = () => {
  const rowH = 11;
  const t = tower({ w: 112, rowH, seed: 17, windows: true, roof: 'ghost', roofScale: 0.6,
    segs: [{ rows: 4, state: 'paid' }, { rows: 6, state: 'late' }, { rows: 6, state: 'over', crack: true }, { rows: 6, state: 'plan' }] });
  const labels = [
    { d: 'Взнос', a: 4000, s: '<span class="st ok">6 сентября, наличными</span>' },
    { d: '5 октября', a: 6000, s: '<span class="st ok">пришло 14 окт., на 9 дн. позже</span>' },
    { d: '5 ноября', a: 6000, s: '<span class="stone over">не пришло · 10 дн.</span>' },
    { d: '5 декабря', a: 6000, s: '<span class="st wt">ждём · последний</span>' },
  ];
  const roofY = 30;
  const css = `
  .nav{display:flex;align-items:center;gap:10px;padding:16px 16px 0}
  .nav .t{flex:1;text-align:center;font-weight:600;font-size:15px;color:var(--fg-2)}
  .client{padding:18px 20px 0;display:flex;align-items:flex-end;gap:12px}
  .client div{flex:1;min-width:0}
  .client h1{font-family:var(--display);font-weight:800;font-size:44px;line-height:.95}
  .client p{margin-top:8px;display:flex;align-items:center;gap:8px;color:var(--fg-2);font-size:14px}
  .client .btns{display:flex;gap:8px;flex:none}
  .alert{margin:18px 12px 0;padding:16px;border-radius:var(--r-card);background:var(--overdue-soft)}
  .alert .l1{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
  .alert b{font-weight:600;font-size:16px;color:#7E2A1E}
  .alert .disp{font-size:38px;color:var(--overdue)}
  .alert .disp .r{font-size:26px}
  .alert p{font-size:14px;color:#7E2A1E;margin-top:4px}
  .alert .btn{margin-top:14px;width:100%;background:#FFF8F4;color:#7E2A1E;box-shadow:inset 0 0 0 1.5px #E4BBAF}
  .build{margin:12px 12px 0;background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);padding:18px 16px 0;overflow:hidden}
  .build .l1{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}
  .build .left{font-size:15px;color:var(--fg-2)}
  .build .left .disp{display:block;font-size:52px;color:var(--fg);margin-top:4px}
  .build .left .disp .r{font-size:34px}
  .build .of{font-size:14px;color:var(--fg-2);text-align:right}
  .build .of .m{color:var(--fg)}
  .build .of .paid{display:block;margin-top:4px}
  .build .of .paid .m{color:var(--done)}
  .stage{position:relative;height:${t.height}px;margin-top:14px}
  .stage svg{position:absolute;left:0;bottom:0}
  .lab{position:absolute;left:${t.width + 8}px;right:0;transform:translateY(-50%);padding-left:16px}
  .lab::before{content:"";position:absolute;left:-6px;top:50%;width:18px;border-top:1.5px dotted var(--fg-3)}
  .lab .r1{display:flex;justify-content:space-between;gap:8px;font-size:14.5px;font-weight:600}
  .lab .r1 .m{font-size:15px}
  .lab .st{font-size:12.5px;color:var(--fg-2);display:block;margin-top:2px;line-height:1.3}
  .lab .st.wt{color:var(--waiting);font-weight:600}
  .lab .stone{margin-top:4px;font-size:12.5px;height:22px}
  .lab.roof{font-size:12.5px;color:var(--fg-3);line-height:1.3}
  .lab.roof::before{display:none}
  .ground{height:10px;background:var(--sunken);margin:0 -16px}
  .facts{margin:0 12px}
  .facts dl{background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);padding:4px 16px}
  .facts dl div{display:flex;justify-content:space-between;gap:12px;padding:12px 0;font-size:15px}
  .facts dl div+div{border-top:1px solid var(--line)}
  .facts dt{color:var(--fg-2)} .facts dd{font-weight:600;text-align:right}
  .note{margin:0 12px;background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow);padding:16px}
  .note q{display:block;font-size:16px;line-height:1.4;quotes:"«" "»"}
  .note p{font-size:13.5px;color:var(--fg-2);margin-top:6px}
  .pays .row .ic{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:var(--sunken);flex:none}
  .pays .row .ic .i{width:20px;height:20px}
  .bar{position:sticky;bottom:0;display:flex;gap:8px;padding:12px 12px 26px;background:var(--surface);margin-top:28px;box-shadow:0 -1px 0 var(--line),0 -10px 24px -16px rgba(60,44,28,.35)}
  .bar .cta{flex:1;height:54px;font-size:16px}
  .bar .sq{width:54px;height:54px}
  `;
  const stageLabels = labels.map((l, i) => `<div class="lab" style="top:${t.centers[i]}px"><div class="r1"><span>${l.d}</span>${money(l.a)}</div>${l.s}</div>`).join('')
    + `<div class="lab roof" style="top:${roofY}px">Крыша встанет, когда<br>выплатит всё</div>`;
  const body = `
  <div class="nav"><a class="icobtn" href="#" aria-label="Назад">${icon.back}</a><span class="t">Договор Т-000017</span><a class="icobtn" href="#" aria-label="Ещё">${icon.dots}</a></div>
  <section class="client">
    <div><h1>Беслан Цечоев</h1><p><span class="stone over">платит тяжело</span>+7 928 090-15-33</p></div>
  </section>
  <section class="alert" aria-label="Просрочка">
    <div class="l1"><b>5 ноября не пришло</b><span class="disp">${money(6000)}</span></div>
    <p>Просрочка 10 дней. Обещал до 20 ноября.</p>
    <a class="btn" href="#">${icon.chat}Напомнить в WhatsApp</a>
  </section>
  <section class="build" aria-label="График платежей">
    <div class="l1"><p class="left">Осталось<span class="disp">${money(12000)}</span></p><p class="of">из ${money(22000)}<span class="paid">внесено ${money(10000)}</span></p></div>
    <div class="stage">${t.svg}${stageLabels}</div>
    <div class="ground"></div>
  </section>

  <div class="sh"><h2>Товар</h2></div>
  <div class="facts"><dl>
    <div><dt>Диван угловой «Лира»</dt><dd>${money(22000)}</dd></div>
    <div><dt>Взял</dt><dd>6 сентября 2026</dd></div>
    <div><dt>Условия</dt><dd>взнос + 3 мес. по 6 000 ₽</dd></div>
    <div><dt>Оформил</dt><dd>Ибрагим Мальсагов</dd></div>
  </dl></div>

  <div class="sh"><h2>Заметка</h2><a class="aside" href="#">Изменить</a></div>
  <div class="note"><q>Задержали зарплату, обещал до 20-го</q><p>Ибрагим Мальсагов · 15 ноября</p></div>

  <div class="sh"><h2>Оплаты</h2><span class="aside">${money(10000)}</span></div>
  <div class="list pays">
    <div class="row"><span class="ic">${icon.cash}</span><div class="who"><b>14 октября</b><small>Перевод на карту · Ибрагим М.</small></div><div class="amt">${money(6000)}</div></div>
    <div class="row"><span class="ic">${icon.cash}</span><div class="who"><b>6 сентября</b><small>Взнос наличными · Ибрагим М.</small></div><div class="amt">${money(4000)}</div></div>
  </div>
  <div class="bar"><a class="btn cta" href="#">${icon.wallet}Принять платёж</a><a class="btn soft sq" href="#" aria-label="Позвонить">${icon.phone}</a></div>`;
  return page('Договор — Кладка', body, baseCss + css);
};

/* ───────────────────────── 5. ЕЩЁ ───────────────────────── */
const more = () => {
  const cell = (ic, label, meta = '', badge = '') => `<a class="cell" href="#"><span class="ic">${ic}${badge ? `<b class="bd">${badge}</b>` : ''}</span><span><b>${label}</b>${meta ? `<small>${meta}</small>` : ''}</span></a>`;
  const roof = (() => {
    const W = 390, H = 92, cx = W / 2, base = 92, topW = 344;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">`;
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps, apexY = 14;
      const yA = base - (base - apexY) * t0, yB = base - (base - apexY) * t1;
      const wA = (topW / 2) * (1 - t0), wB = (topW / 2) * (1 - t1);
      s += `<path d="M${cx - wA} ${yA}L${cx - wB} ${yB + 0.8}H${cx + wB}L${cx + wA} ${yA}Z" fill="${i % 2 ? '#5E4E3D' : '#4A3D30'}"/>`;
    }
    s += `<path d="M${cx - 5} 18L${cx} 2L${cx + 5} 18Z" fill="#2A241F"/>`;
    return s + '</svg>';
  })();
  const css = `
  .who-top{display:flex;align-items:center;gap:12px;padding:18px 20px 0}
  .who-top div{flex:1;min-width:0}
  .who-top .mk{width:44px;height:44px;border-radius:12px;background:var(--basalt-900);display:grid;place-items:center;color:var(--ochre-400);flex:none}
  .who-top b{display:block;font-size:17px;font-weight:600}
  .who-top small{color:var(--fg-2);font-size:13.5px}
  .roof{display:block;margin-top:14px}
  .roof svg{display:block}
  .tower{margin:0 0;padding:0 12px;}
  .wall{background:var(--limestone-300);clip-path:polygon(23px 0,calc(100% - 23px) 0,100% 100%,0 100%);padding:0 6px}
  .wall-in{background:var(--surface);clip-path:polygon(20px 0,calc(100% - 20px) 0,100% 100%,0 100%)}
  .cornice{height:12px;background:#7C6A55;margin:0 14px}
  .floor{padding:18px 32px 20px}
  .floor h2{font-family:var(--display);font-weight:800;font-size:24px;line-height:1;margin-bottom:12px;display:flex;align-items:center;gap:10px}
  .floor h2 .slit{width:5px;height:16px;border-radius:1px;background:var(--basalt-900);opacity:.85}
  .floor.lit{background:linear-gradient(180deg,#F6E2C0,#F8F4EC 85%)}
  .quick{display:grid;gap:8px}
  .quick .big{height:56px;font-size:16.5px}
  .quick .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .quick .two .btn{padding:0 10px;font-size:14.5px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px}
  .cell{display:flex;align-items:center;gap:10px;min-height:56px;padding:6px 0}
  .cell .ic{position:relative;width:42px;height:42px;flex:none;display:grid;place-items:center;background:var(--bg);color:var(--fg);clip-path:polygon(4% 2%,100% 0,96% 100%,0 96%)}
  .cell .bd{position:absolute;top:2px;right:2px;min-width:17px;height:17px;padding:0 4px;border-radius:5px;background:var(--overdue);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center}
  .cell b{display:block;font-size:15px;font-weight:600;line-height:1.2}
  .cell small{display:block;font-size:12.5px;color:var(--fg-2);margin-top:2px;line-height:1.25}
  .course{width:100%;height:9px}
  .door{display:flex;align-items:flex-end;justify-content:center;padding:6px 0 0}
  .door a{width:150px;height:74px;background:var(--basalt-900);color:var(--limestone-50);border-radius:75px 75px 0 0/40px 40px 0 0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-weight:600;font-size:14px;padding-top:8px}
  .door .i{width:20px;height:20px;color:var(--ochre-400)}
  .base{height:12px;background:var(--limestone-300)}
  .ver{text-align:center;font-size:12.5px;color:var(--fg-3);padding:12px 0 0}
  `;
  const body = `
  <div class="who-top"><span class="mk">${icon.tClients}</span><div><b>Электроника Назрань</b><small>Магомед Мальсагов · владелец</small></div><a class="icobtn" href="#" aria-label="Сменить магазин">${icon.chevron}</a></div>
  <div class="roof">${roof}</div>
  <div class="wall"><div class="wall-in">
    <div class="cornice"></div>
    <section class="floor lit"><h2><span class="slit"></span>Сделать сейчас</h2>
      <div class="quick">
        <a class="btn cta big" href="#">${icon.filePlus}Новая рассрочка</a>
        <div class="two"><a class="btn dark" href="#">${icon.ruble}Принять платёж</a><a class="btn ghost" href="#">${icon.userPlus}Новый клиент</a></div>
      </div>
    </section>
    ${course(390, 9, 12)}
    <section class="floor"><h2><span class="slit"></span>Деньги</h2>
      <div class="grid">
        ${cell(icon.cash, 'Касса', '16 платежей')}
        ${cell(icon.calc, 'Калькулятор', 'посчитать')}
        ${cell(icon.chart, 'Отчёты', 'за день и месяц')}
        ${cell(icon.tag, 'Варианты', 'сроки, цены')}
      </div>
    </section>
    ${course(390, 9, 33)}
    <section class="floor"><h2><span class="slit"></span>Работа</h2>
      <div class="grid">
        ${cell(icon.tToday, 'Сегодня', 'ждём 20 200 ₽')}
        ${cell(icon.tApps, 'Заявки', '4 новые', '4')}
        ${cell(icon.tClients, 'Клиенты', '38 договоров')}
        ${cell(icon.box, 'Товары', '214 позиций')}
      </div>
    </section>
    ${course(390, 9, 54)}
    <section class="floor"><h2><span class="slit"></span>Магазин</h2>
      <div class="grid">
        ${cell(icon.users, 'Сотрудники', '3 человека')}
        ${cell(icon.chat, 'WhatsApp', 'адрес, связь')}
        ${cell(icon.bell, 'Напоминания', 'за 2 дня')}
        ${cell(icon.sliders, 'Настройки', 'вход, магазин')}
      </div>
    </section>
    <div class="door"><a href="#">${icon.door}Выйти</a></div>
  </div></div>
  <div class="base"></div>
  <p class="ver">Кабинет магазина · версия 4.2</p>
  ${tabbar('more', 4)}`;
  return page('Ещё — Кладка', body, baseCss + css);
};

const screens = { '1-today': today, '2-applications': apps, '3-clients': clients, '4-contract': contract, '5-more': more };
for (const [f, fn] of Object.entries(screens)) writeFileSync(`${OUT}/${f}.html`, fn());
console.log('built', Object.keys(screens).join(', '));
