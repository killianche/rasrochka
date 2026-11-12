// Иллюстрации студии: минималистичные картинки для заголовков, пустых экранов и «готово».
// В разметке: <i data-ill="done" class="l"></i> (размеры xs, s, m, l, xl — в kit.css).
// Каждый рисунок собран из фигур с ролями, а вид (объём, стекло, рисунок…) задаёт kit.css
// по атрибуту data-ill на <html>. Поэтому один рисунок существует сразу во всех стилях.
//   k — круг-подложка      g — тень на земле     b — основное тело    s — вторая поверхность
//   a — акцент (бренд)     d — линии на теле     w — линии на акценте p — искры, росчерк
(() => {
  const BACK = '<circle class="k" cx="60" cy="60" r="48"/><ellipse class="g" cx="60" cy="103" rx="34" ry="4.5"/>';
  const cells = (xs, y, acc) =>
    xs.map((x, i) => `<rect class="${i < acc ? "a" : "s"}" x="${x}" y="${y}" width="11" height="9" rx="2"/>`).join("");
  const scallops = Array.from({ length: 6 }, () => "a6.333 6.333 0 0 0 12.667 0").join("");

  const ILL = {
    // График платежей: календарь, оплаченные месяцы закрашены.
    calendar: `${BACK}
      <rect class="b" x="22" y="28" width="76" height="66" rx="9"/>
      <path class="a" d="M22 46V37a9 9 0 0 1 9-9h58a9 9 0 0 1 9 9v9z"/>
      <path class="d" d="M42 20v14M78 20v14"/>
      ${cells([32, 48, 64, 80], 56, 3)}${cells([32, 48, 64], 71, 0)}
      <circle class="a" cx="90" cy="88" r="14"/><path class="w" d="M84 88l4 4 8-8"/>`,
    // Оплата с телефона: телефон и монета с рублём.
    pay: `${BACK}
      <rect class="b" x="34" y="14" width="46" height="86" rx="10"/>
      <rect class="s" x="40" y="24" width="34" height="62" rx="4"/>
      <path class="d" d="M47 38h20M47 46h12M53 93h8"/>
      <rect class="a" x="46" y="70" width="22" height="9" rx="4.5"/>
      <circle class="a" cx="84" cy="78" r="16"/>
      <path class="w" d="M80 86V70h7a4.5 4.5 0 0 1 0 9H77M77 82.5h9"/>
      <path class="p" d="M100 56l5-5M104 66h6"/>`,
    // Готово: галочка и лучи.
    done: `<circle class="k" cx="60" cy="58" r="48"/><ellipse class="g" cx="60" cy="100" rx="24" ry="4"/>
      <circle class="a" cx="60" cy="58" r="28"/>
      <path class="w x" d="M47 58l9 9 18-18"/>
      <path class="p" d="M60 14v8M60 94v8M16 58h8M96 58h8M29 27l5 5M91 27l-5 5M29 89l5-5M91 89l-5-5"/>
      <rect class="s" x="17" y="36" width="7" height="7" rx="1.5" transform="rotate(20 20.5 39.5)"/>
      <circle class="b" cx="100" cy="80" r="4"/><circle class="s" cx="102" cy="36" r="3"/>`,
    // Договор: листы, строки, подпись и печать.
    contract: `${BACK}
      <rect class="s" x="40" y="16" width="54" height="72" rx="6" transform="rotate(8 67 52)"/>
      <rect class="b" x="26" y="22" width="56" height="76" rx="6"/>
      <path class="d" d="M36 38h36M36 47h36M36 56h22"/>
      <path class="p" d="M36 80c4-7 8-9 10-4s2 7 6 2 6-5 8-1 3 4 6 1"/>
      <circle class="a" cx="84" cy="84" r="14"/><path class="w" d="M78 84l4 4 8-8"/>`,
    // Пока пусто: открытая коробка.
    empty: `${BACK}
      <path class="b" d="M30 52l30-12-10-14-32 12zM90 52L60 40l10-14 32 12z"/>
      <path class="s" d="M30 52l30-12 30 12-30 12z"/>
      <path class="b" d="M30 52l30 12v34L30 86z"/>
      <path class="s" d="M90 52L60 64v34l30-12z"/>
      <circle class="a" cx="60" cy="18" r="6"/>
      <path class="p" d="M46 14l-5-4M74 14l5-4"/>`,
    // Магазин с навесом.
    shop: `${BACK}
      <rect class="b" x="26" y="50" width="68" height="46" rx="3"/>
      <path class="a" d="M22 50${scallops}l-8-20H30z"/>
      <path class="w" d="M41 30l-3 20M60 30v20M79 30l3 20"/>
      <rect class="s" x="33" y="66" width="11" height="12" rx="2"/>
      <rect class="s" x="76" y="66" width="11" height="12" rx="2"/>
      <rect class="s" x="50" y="68" width="20" height="28" rx="2"/>`,
    // Покупка частями: телевизор, на экране — месяцы.
    tv: `${BACK}
      <path class="d" d="M50 94h20M60 82v12"/>
      <rect class="b" x="16" y="24" width="88" height="58" rx="7"/>
      <rect class="s" x="23" y="31" width="74" height="44" rx="3"/>
      <path class="d" d="M32 43h26"/>
      <rect class="a" x="32" y="56" width="13" height="8" rx="2"/><rect class="a" x="48" y="56" width="13" height="8" rx="2"/>
      <rect class="b" x="64" y="56" width="13" height="8" rx="2"/><rect class="b" x="80" y="56" width="13" height="8" rx="2"/>
      <path class="p" d="M104 16l4-4M110 26h6"/>`,
    // Спокойно, сумма не растёт: щит с галочкой.
    shield: `${BACK}
      <path class="b" d="M60 16l32 11v23c0 23-14 38-32 46-18-8-32-23-32-46V27z"/>
      <circle class="a" cx="60" cy="56" r="16"/><path class="w" d="M53 56l5 5 10-10"/>
      <path class="p" d="M100 24l4-4M104 34h6M20 26l-4-4"/>`,
    // Напомним: колокольчик.
    bell: `${BACK}
      <path class="a" d="M50 80a10 10 0 0 0 20 0z"/>
      <path class="b" d="M60 22c-16 0-26 12-26 28v18l-8 12h68l-8-12V50c0-16-10-28-26-28z"/>
      <path class="d" d="M60 14v8"/>
      <path class="p" d="M22 40c-4 6-4 14 0 20M98 40c4 6 4 14 0 20M13 34c-7 10-7 22 0 32M107 34c7 10 7 22 0 32"/>`,
    // Кошелёк: первый вход, «покупайте частями».
    wallet: `${BACK}
      <rect class="s" x="30" y="20" width="46" height="30" rx="4" transform="rotate(-10 53 35)"/>
      <path class="d" d="M42 30l20-4"/>
      <rect class="b" x="16" y="38" width="82" height="58" rx="10"/>
      <rect class="a" x="72" y="56" width="34" height="22" rx="7"/>
      <circle class="w" cx="83" cy="67" r="3"/>
      <path class="p" d="M100 22l5-5M106 34h6"/>`,
    // Подарок: рассрочка закрыта.
    gift: `${BACK}
      <rect class="b" x="26" y="52" width="68" height="44" rx="5"/>
      <rect class="s" x="20" y="38" width="80" height="16" rx="4"/>
      <rect class="a" x="54" y="38" width="12" height="58"/>
      <path class="d" d="M60 38c-6-12-22-14-22-4 0 6 12 4 22 4zM60 38c6-12 22-14 22-4 0 6-12 4-22 4z"/>
      <path class="p" d="M16 22l4 4M106 20l-4 4M108 46h7"/>`,
    // Нет связи: облако зачёркнуто.
    offline: `${BACK}
      <path class="b" d="M36 84h48a18 18 0 0 0 3-35.8A24 24 0 0 0 42 50a17 17 0 0 0-6 34z"/>
      <path class="d x" d="M32 34l56 56"/>
      <circle class="a" cx="90" cy="88" r="12"/><path class="w x" d="M90 82v6M90 94v.5"/>
      <path class="p" d="M20 40l-4-4M102 28l4-4"/>`,
    // Ничего не нашли: лупа.
    search: `${BACK}
      <path class="b" d="M70 72l8-8 22 22a5.66 5.66 0 0 1-8 8z"/>
      <circle class="s" cx="50" cy="50" r="27"/>
      <path class="d" d="M37 46a14 14 0 0 1 12-11"/>
      <circle class="a" cx="96" cy="30" r="7"/>
      <path class="p" d="M14 28l5 3M20 86l-5 3"/>`,
  };
  window.STUDIO_ILL = Object.keys(ILL);

  // Градиенты, блик и «дрожание руки» — один набор на страницу, цвета задаёт kit.css.
  const DEFS = `<svg id="ill-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="ill-gb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="b1"/><stop offset="1" class="b2"/></linearGradient>
    <linearGradient id="ill-gs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient>
    <linearGradient id="ill-ga" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="a1"/><stop offset="1" class="a2"/></linearGradient>
    <radialGradient id="ill-gk" cx=".5" cy=".45" r=".5"><stop offset="0" class="k1"/><stop offset="1" class="k2"/></radialGradient>
    <linearGradient id="ill-gq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="q1"/><stop offset="1" class="q2"/></linearGradient>
    <linearGradient id="ill-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="ill-rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>
  </defs></svg>`;

  // У каждой фигуры b, s, a — две копии: «толщина» (.zg > .z, под фигурой) и блик (.h, поверх).
  // Нужны только объёмным видам; в остальных kit.css их прячет.
  const NS = "http://www.w3.org/2000/svg";
  const build = (el) => {
    const t = document.createElement("template");
    t.innerHTML = `<svg class="ill ${el.className}" viewBox="0 0 120 120" aria-hidden="true">${ILL[el.dataset.ill] ?? ""}</svg>`;
    const svg = t.content.firstElementChild;
    if (el.getAttribute("style")) svg.setAttribute("style", el.getAttribute("style"));
    // Длина контура = 100: анимация «рисуем линию» (kit.css, data-motion) одинакова для всех фигур.
    for (const sh of svg.querySelectorAll(".b, .s, .a, .d, .w, .p")) sh.setAttribute("pathLength", "100");
    for (const sh of svg.querySelectorAll(".b, .s, .a")) {
      const zg = document.createElementNS(NS, "g");
      zg.setAttribute("class", "zg");
      const z = sh.cloneNode();
      z.classList.add("z");
      zg.append(z);
      sh.before(zg);
      const h = sh.cloneNode();
      h.setAttribute("class", "h");
      sh.after(h);
    }
    return svg;
  };

  document.addEventListener("DOMContentLoaded", () => {
    // Набор фильтров нужен и без рисунков: концепт может «нарисовать от руки» иконки (#ill-rough).
    document.body.insertAdjacentHTML("afterbegin", DEFS);
    const list = document.querySelectorAll("i[data-ill]");
    for (const el of list) el.replaceWith(build(el));
  });
})();
