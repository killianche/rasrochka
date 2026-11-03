// Макет раздела «Товары»: оболочка кабинета + экраны. ?theme=light|dark, ?state=…
import { ICONS } from "./icons.js";
import { MAIN, SHORT, q, fromMonthly, rub, num, months, plural } from "./calc.js";
const P = new URLSearchParams(location.search);
const STATE = P.get("state") || "";
const th = P.get("theme"); if (th) document.documentElement.dataset.theme = th;
const I = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const PRODUCTS = [
  ["Samsung Galaxy A55 128 ГБ", "A55-128", 45990, "phone.jpg", "in"],
  ["Холодильник Atlant ХМ-4624", "ATL-4624", 52990, "fridge-atlant.jpg", "in"],
  ["Диван угловой «Лидер»", "DV-LID-3", 89990, "sofa.jpg", "order"],
  ["Холодильник LG GA-B509", "LG-B509", 64990, "fridge-lg.jpg", "in"],
  ["Стиральная машина Haier HW70", "HW70-12", 38490, "", "in"],
  ["Ноутбук Lenovo IdeaPad Slim 3, 16 ГБ", "LEN-S3-16", 71990, "", "no"],
  ["Телевизор TCL 55\" 4K", "TCL-55P", 42990, "", "in"],
  ["Пылесос Dyson V12 Detect", "DY-V12", 59990, "", "order"],
  ["Samsung Galaxy A35 256 ГБ", "A35-256", 34990, "phone.jpg", "in"],
  ["Микроволновка LG MS-2042", "LG-2042", 9490, "", "in"],
];
const NAV = [["today","Сегодня","calendar-days"],["contracts","Договоры","file-text"],["clients","Клиенты","users"],["products","Товары","package","products.html"],["calc","Калькулятор","calculator","calculator.html"],["terms","Условия рассрочки","tags","terms.html"],["staff","Сотрудники","id-card"],["reports","Отчёты","chart-column"]];
function shell(active, body) {
  const nav = NAV.map(([id, t, ic, href]) => `<li><a href="${href || "#"}" ${id === active ? 'aria-current="page"' : ""}>${I(ic)}<span>${t}</span></a></li>`).join("");
  const dark = document.documentElement.dataset.theme === "dark";
  return `<div class="app"><aside class="side"><div class="wordmark">Рассрочка</div>
  <div class="org"><b>Электроника Назрань</b><span>Владелец</span></div>
  <nav aria-label="Разделы"><ul class="nav">${nav}</ul></nav>
  <div class="side-foot"><div class="themes" role="group" aria-label="Тема"><button aria-label="Как в системе" aria-pressed="${!th}">${I("monitor")}</button><button aria-label="Светлая" aria-pressed="${th === "light"}">${I("sun")}</button><button aria-label="Тёмная" aria-pressed="${dark}">${I("moon")}</button></div>
  <a href="#" class="signout">${I("log-out","md")} Выйти</a></div></aside>
  <main class="main">${body}</main></div>`;
}
const head = (title, sub, actions = "", crumb = "") => `<div>${crumb}<div class="page-head"><div><h1 class="title">${title}</h1>${sub ? `<p class="mute">${sub}</p>` : ""}</div><div class="row wrap">${actions}</div></div></div>`;
const photo = (f, c = "") => `<span class="ph ${c}">${f ? `<img src="img/${f}" alt="">` : I("package", "md")}</span>`;
const offline = `<div class="note warn" role="status">${I("wifi-off")}<div><b>Нет связи.</b> Показаны товары на 14:32. Менять цены и условия можно будет, когда связь вернётся — сами ничего не потеряете.</div></div>`;
const errorBox = (what) => `<div class="empty"><div class="ic">${I("circle-alert")}</div><h2 class="heading">Не удалось загрузить ${what}</h2><p>Проверьте интернет и нажмите «Повторить». Если не помогает — позвоните в поддержку: 8 800 000‑00‑00.</p><div class="acts"><button class="btn primary">${I("refresh-cw","md")} Повторить</button></div></div>`;
const skRows = (n) => Array.from({ length: n }, () => `<div class="trow"><span></span><div class="pname"><span class="sk" style="width:48px;height:48px;border-radius:12px"></span><div class="t" style="flex:1"><div class="sk" style="height:16px;width:60%"></div><div class="sk" style="height:12px;width:30%;margin-top:8px"></div></div></div><div class="sk hide-m" style="height:16px;width:80%"></div><div class="sk hide-m" style="height:16px;width:70%"></div><div class="sk hide-m" style="height:16px;width:60%"></div><span></span></div>`).join("");

/* ---------- 1. Условия рассрочки ---------- */
function terms() {
  if (STATE === "loading") return shell("terms", `<div class="content narrow">${head("Условия рассрочки", "")}<div class="card"><div class="sk" style="height:24px;width:40%"></div><div class="sk" style="height:16px;width:70%;margin-top:12px"></div></div><div class="card"><div class="sk" style="height:24px;width:30%"></div><div class="sk" style="height:16px;width:60%;margin-top:12px"></div></div></div>`);
  if (STATE === "error") return shell("terms", `<div class="content narrow">${head("Условия рассрочки", "")}${errorBox("условия")}</div>`);
  const card = (t, main, used) => {
    const ex = q(t, 45990, t.terms.includes(6) ? 6 : t.terms[t.terms.length - 1], t.allowZeroDown ? 0 : 10000);
    return `<a href="terms-edit.html${th ? "?theme=" + th : ""}" class="card" style="display:flex;gap:16px;align-items:center;text-decoration:none;color:inherit">
    <div style="flex:1;min-width:0" class="stack"><div class="row wrap"><h2 class="heading">${t.name}</h2>${main ? '<span class="badge">Для всех товаров</span>' : ""}</div>
    <p class="mute" style="margin:0">Сроки ${t.terms.join(", ")} мес · первый взнос ${t.allowZeroDown ? "можно без взноса" : "от " + t.minDownBp / 100 + " ₽ с каждых 100 ₽ цены"} · ${used}</p>
    <p style="margin:0" class="tab">Пример: товар за 45&nbsp;990&nbsp;₽, взнос ${rub(ex.down)} → <b>по ${rub(ex.regular)} в месяц</b>, ${ex.termMonths} ${plural(ex.termMonths,"платёж","платежа","платежей")}. Наценка ${rub(ex.markup)}.</p></div>${I("chevron-right")}</a>`;
  };
  return shell("terms", `<div class="content narrow">${head("Условия рассрочки", "Наценка, сроки и первый взнос. Настраиваются один раз — дальше всё считается само.", `<a class="btn outline" href="terms-edit.html?new=1">${I("plus","md")} Добавить условия</a>`)}
  ${card(MAIN, true, "512 товаров")}${card(SHORT, false, "14 товаров")}
  <p class="hint">Условия меняют только новые рассрочки. Уже оформленные договоры остаются как подписаны.</p></div>`);
}
function termsEdit() {
  const t = MAIN; const price = 45990, down = 10000;
  const rows = t.terms.map((n) => { const x = q(t, price, n, down); return `<div class="termrow"><b class="nw">${months(n)}</b>
   <div class="input" style="max-width:300px"><span class="mute">+</span><input value="${t.table[n] / 100}" aria-label="Наценка за ${months(n)}, рублей с каждых 100" inputmode="numeric" style="width:48px;flex:none"><span class="suf">₽ с каждых 100&nbsp;₽</span></div>
   <span class="small mute tab nw">+${rub(x.markup)} к товару за 45&nbsp;990</span></div>`; }).join("");
  const prev = t.terms.map((n) => { const x = q(t, price, n, down); return `<tr class="${n === 6 ? "cur" : ""}"><td>${n} мес</td><td><b>${rub(x.regular)}</b></td><td>${rub(x.markup)}</td><td>${rub(x.total)}</td></tr>`; }).join("");
  const x6 = q(t, price, 6, down);
  return shell("terms", `<div class="content">${head("Основные условия", "", "", `<a class="crumb" href="terms.html">${I("chevron-left","sm")} Условия рассрочки</a>`)}
  <div class="grid2"><div class="stack">
   <section class="card stack"><h2 class="heading">Сроки и наценка</h2><p class="hint" style="margin-top:-8px">Сколько рублей вы добавляете к каждым 100&nbsp;₽, которые клиент выплачивает частями. Клиент увидит только сумму в рублях.</p>
    <div class="seg" role="group" aria-label="Сроки">${[3,4,6,9,10,12,18,24].map((n) => `<button class="chip" aria-pressed="${t.terms.includes(n)}">${n} мес</button>`).join("")}</div>
    <div>${rows}</div><p class="hint">Меньше 3 месяцев нельзя — так требуют правила площадки.</p></section>
   <section class="card stack"><h2 class="heading">Первый взнос</h2>
    <div class="row wrap"><div class="field" style="flex:1 1 160px"><label for="d1">Не меньше</label><div class="input"><input id="d1" value="20" inputmode="numeric"><span class="suf">₽ с каждых 100&nbsp;₽</span></div></div>
    <div class="field" style="flex:1 1 160px"><label for="d2">Не больше</label><div class="input"><input id="d2" value="80" inputmode="numeric"><span class="suf">₽ с каждых 100&nbsp;₽</span></div></div></div>
    <p class="hint tab">Для товара за 45&nbsp;990&nbsp;₽ — взнос от ${rub(x6.minDown)} до ${rub(x6.maxDown)}.</p></section>
   <section class="card stack"><h2 class="heading">Круглый платёж</h2><div class="seg">${["1","10","50","100"].map((v) => `<button class="chip" aria-pressed="${v === "50"}">до ${v}&nbsp;₽</button>`).join("")}</div>
    <p class="hint">Удобно для наличных: платёж ${rub(x6.regular)}, а последний — меньше, ${rub(x6.last)}. Клиент не платит лишнего.</p></section>
   <button class="link" style="align-self:flex-start">${I("chevron-down","md")} Другой способ расчёта: коэффициент, сумма по цене, поручители</button>
  </div>
  <aside class="stack sticky"><div class="card stack"><div class="row between"><h2 class="heading">Как увидит клиент</h2></div>
   <div class="row" style="gap:8px"><div class="field" style="flex:1"><label for="pp">Цена товара</label><div class="input"><input id="pp" value="45 990" class="tab"><span class="suf">₽</span></div></div><div class="field" style="flex:1"><label for="pd">Взнос</label><div class="input"><input id="pd" value="10 000" class="tab"><span class="suf">₽</span></div></div></div>
   <div class="mat"><p class="m2 small" style="margin:0">Товар за 45&nbsp;990&nbsp;₽ на 6 месяцев</p><p class="display tab" style="margin:8px 0 4px">${rub(x6.regular)}</p><p class="m2 small" style="margin:0">в месяц · ${x6.termMonths - 1} платежей по ${rub(x6.regular)}, последний ${rub(x6.last)}</p></div>
   <table class="qt"><thead><tr><th>Срок</th><th>В месяц</th><th>Наценка</th><th>Всего</th></tr></thead><tbody>${prev}</tbody></table></div></aside></div>
  <div class="bulkbar savebar" style="background:var(--canvas);color:var(--ink);box-shadow:0 0 0 1px var(--hairline),0 16px 40px -16px rgba(0,0,0,.25);justify-content:flex-end"><span class="small mute" style="margin-right:auto">Новые условия — только для новых рассрочек</span><a class="btn ghost" href="terms.html">Отмена</a><button class="btn primary">Сохранить</button></div></div>`);
}

/* ---------- 2–3. Товары ---------- */
function products() {
  const add = `<a class="btn primary" href="product.html">${I("plus","md")} Добавить товар</a>`;
  const xls = `<a class="btn outline" href="import.html">${I("file-spreadsheet","md")} Загрузить из Excel</a>`;
  if (STATE === "empty") return shell("products", `<div class="content">${head("Товары", "")}<div class="empty" style="padding:64px 32px"><div class="ic">${I("package")}</div><h2 class="heading">Добавьте свои товары</h2><p>Тогда при оформлении рассрочки не нужно будет вписывать цену руками, а калькулятор сразу покажет платёж в месяц.</p><div class="acts"><a class="btn primary big" href="product.html">${I("plus")} Добавить товар</a><a class="btn outline big" href="import.html">${I("file-spreadsheet")} Загрузить из Excel</a></div><p class="small" style="margin-top:16px">Много товаров? Скачайте <a class="link" style="min-height:0;display:inline" href="import.html">шаблон Excel</a>, заполните и загрузите — до 5&nbsp;000 за раз.</p></div></div>`);
  const tools = `<div class="toolbar"><div class="input search">${I("search","md")}<input placeholder="Название или артикул" value="${STATE === "nores" ? "айфон 15" : ""}" aria-label="Поиск товара"></div></div>
  <div class="seg on-canvas" role="group" aria-label="Показать">${[["Все","512",1],["В наличии","447"],["Нет в наличии","51"],["Без фото","38"],["Скрытые","14"]].map(([t,n,on]) => `<button class="chip" style="background:var(--surface)" aria-pressed="${!!on}">${t} <span class="n tab">${n}</span></button>`).join("")}</div>`;
  const H = head("Товары", "512 товаров", xls + add);
  if (STATE === "loading") return shell("products", `<div class="content">${H}${tools}<div>${skRows(7)}</div></div>`);
  if (STATE === "error") return shell("products", `<div class="content">${H}${errorBox("товары")}</div>`);
  if (STATE === "nores") return shell("products", `<div class="content">${H}${tools}<div class="empty"><div class="ic">${I("search")}</div><h2 class="heading">Ничего не нашли по «айфон 15»</h2><p>Проверьте написание или поищите по артикулу. Если такого товара ещё нет — добавьте его.</p><div class="acts"><button class="btn outline">Сбросить поиск</button><a class="btn primary" href="product.html">${I("plus","md")} Добавить товар</a></div></div></div>`);
  const sel = STATE === "select" ? [0, 1, 4] : [];
  const rows = PRODUCTS.map(([name, sku, price, img, st], i) => {
    const t = i === 9 ? SHORT : MAIN; const f = fromMonthly(t, price);
    const editing = STATE === "edit" && i === 0;
    const np = 43990; const nf = fromMonthly(MAIN, np);
    const on = sel.includes(i);
    const stock = st === "in" ? `<span class="dot"></span>В наличии` : st === "order" ? `<span class="dot order"></span>Под заказ` : `<span class="dot no"></span>Нет`;
    return `<div class="trow${on ? " sel" : ""}"><span class="c-check checkhit" role="checkbox" aria-checked="${on}" aria-label="Выбрать ${name}"><span class="check${on ? " on" : ""}">${on ? I("check") : ""}</span></span>
    <div class="c-name pname">${photo(img)}<div class="t"><b>${name}</b><span class="tab">${sku}${i === 9 ? " · условия «Без взноса»" : ""}</span></div></div>
    <div class="c-price">${editing ? `<div class="inline-edit"><div class="input focus"><input value="43 990" class="tab strong" aria-label="Новая цена"><span class="suf">₽</span></div><span class="caption mute">Enter — сохранить · Esc — отмена</span></div>` : `<span class="price-cell" title="Нажмите, чтобы изменить">${rub(price * 100)}${I("pencil","sm pen")}</span>`}</div>
    <div class="c-month monthly">${editing ? `<b>от ${rub(nf.regular)}/мес</b><span>было от ${rub(f.regular)}</span>` : `<b>от ${rub(f.regular)}/мес</b><span>на ${months(f.n)}</span>`}</div>
    <div class="c-stock stock">${stock}</div><button class="c-more btn ghost icon" aria-label="Ещё">${I("ellipsis","md")}</button></div>`;
  }).join("");
  const headRow = `<div class="trow head"><span class="checkhit"><span class="check"></span></span><span>Товар</span><span>Цена</span><span>В рассрочку</span><span>Наличие</span><span></span></div>`;
  const bulk = sel.length ? `<div class="bulkbar" role="toolbar" aria-label="Действия с выбранными"><span class="count">Выбрано ${sel.length}</span><button class="btn sm fill">${I("banknote","md")} Изменить цену</button><button class="btn sm">${I("tags","md")} Условия</button><button class="btn sm">${I("eye-off","md")} Скрыть</button><button class="btn sm">${I("trash-2","md")} Удалить</button><button class="btn icon" aria-label="Снять выбор">${I("x","md")}</button></div>` : "";
  const dlg = STATE === "bulkprice" ? `<div class="scrim"><div class="dialog" role="dialog" aria-label="Изменить цену"><h2 class="heading">Изменить цену у 3 товаров</h2><div class="seg"><button class="chip" aria-pressed="true">Поднять на</button><button class="chip">Снизить на</button><button class="chip">Одна цена всем</button></div><div class="input focus"><input value="2 000" class="tab"><span class="suf">₽</span></div><p class="hint tab">Samsung Galaxy A55: 45&nbsp;990 → 47&nbsp;990&nbsp;₽ · Atlant: 52&nbsp;990 → 54&nbsp;990&nbsp;₽ · Haier: 38&nbsp;490 → 40&nbsp;490&nbsp;₽</p><p class="hint">Платёж в месяц пересчитается сам. Уже оформленные рассрочки не изменятся.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost">Отмена</button><button class="btn primary">Изменить у 3 товаров</button></div></div></div>` : "";
  return shell("products", `<div class="content">${H}${STATE === "offline" ? offline : ""}${tools}<div>${headRow}${rows}</div><div class="row between small mute"><span>Показаны 1–10 из 512</span><button class="btn soft sm">Показать ещё 50</button></div>${bulk}</div>${dlg}`);
}

/* ---------- 4. Товар ---------- */
function product() {
  const price = 45990, t = MAIN;
  const qs = t.terms.map((n) => q(t, price, n));
  const x6 = q(t, price, 6, 10000);
  const err = STATE === "error";
  const imgs = ["phone.jpg", "phone.jpg"];
  return shell("products", `<div class="content">${head(P.get("new") ? "Новый товар" : "Samsung Galaxy A55 128 ГБ", "", "", `<a class="crumb" href="products.html">${I("chevron-left","sm")} Товары</a>`)}
  ${err ? `<div class="note danger" role="alert">${I("triangle-alert")}<div><b>Не сохранилось — пропала связь.</b> Всё, что вы ввели, на месте. Нажмите «Сохранить» ещё раз, когда интернет вернётся.</div></div>` : ""}
  <div class="grid2"><div class="stack">
   <section class="card stack"><div class="row between"><h2 class="heading">Фото</h2><span class="small mute">2 из 10</span></div>
    <div class="photos">${imgs.map((f, i) => `<div class="pslot"><img src="img/${f}" alt="Фото ${i + 1}">${i === 0 ? '<span class="main-tag">Главное</span>' : ""}<button class="del" aria-label="Удалить фото ${i + 1}">${I("x","sm")}</button></div>`).join("")}<div class="drop pslot" style="aspect-ratio:auto;grid-column:span 3">${I("image-plus")}<span><b style="color:var(--ink)">Перетащите фото сюда</b><br>или <span class="link" style="min-height:0;display:inline">выберите на компьютере</span></span></div></div>
    <p class="hint">Первое фото — главное, его видят в списке. Порядок меняется перетаскиванием.</p></section>
   <section class="card stack">
    <div class="field"><label for="n">Название</label><div class="input${err ? "" : ""}"><input id="n" value="Samsung Galaxy A55 128 ГБ"></div></div>
    <div class="row wrap" style="align-items:flex-start"><div class="field" style="flex:1 1 200px"><label for="p">Цена</label><div class="input${err ? " err" : ""}"><input id="p" value="${err ? "45 990,5" : "45 990"}" class="tab"><span class="suf">₽</span></div>${err ? `<p class="errtext">${I("circle-alert","sm")}Цена — в целых рублях, без копеек: 45 990</p>` : `<p class="hint">Цена, если клиент платит сразу</p>`}</div>
    <div class="field" style="flex:1 1 200px"><label for="a">Артикул <span class="mute" style="font-weight:400">— если есть</span></label><div class="input"><input id="a" value="A55-128"></div><p class="hint">Пусто — присвоим сами, например Т-0513. По артикулу Excel обновит товар.</p></div></div>
    <div class="field"><label for="d">Описание <span class="mute" style="font-weight:400">— если нужно</span></label><div class="input area"><textarea id="d">Новый, гарантия 1 год. Цвет: тёмно-синий. Память 128 ГБ, экран 6,6".</textarea></div></div>
    <div class="field"><span class="label">Наличие</span><div class="seg"><button class="chip" aria-pressed="true">В наличии</button><button class="chip">Под заказ</button><button class="chip">Нет в наличии</button></div></div></section>
  </div>
  <aside class="stack sticky"><section class="card stack"><div class="row between"><h2 class="heading">Рассрочка</h2><span class="switch" role="switch" aria-checked="true" aria-label="Продавать в рассрочку"></span></div>
   <div class="field"><label for="tt">Условия</label><div class="input"><select id="tt" style="border:0;background:none;width:100%;height:100%;outline:0;appearance:none"><option>Основные — 3, 6, 10, 12 мес</option><option>Без взноса — 3, 4, 6 мес</option></select>${I("chevron-down","md")}</div><p class="hint">Изменить сами условия — в разделе «Условия рассрочки».</p></div>
   <div class="mat"><p class="m2 small" style="margin:0">Пример: взнос ${rub(x6.down)}, 6 месяцев</p>
    <div class="kv"><span class="m2">Цена товара</span><span class="v">${rub(x6.price)}</span></div>
    <div class="kv"><span class="m2">Наценка за 6 месяцев</span><span class="v">+${rub(x6.markup)}</span></div>
    <div class="kv"><span>Всего</span><span class="v">${rub(x6.total)}</span></div>
    <p class="heading tab" style="margin:8px 0 0">по ${rub(x6.regular)} в месяц</p><p class="m2 small" style="margin:0">последний платёж ${rub(x6.last)}</p></div>
   <table class="qt"><caption class="small mute" style="text-align:left;caption-side:top;padding-bottom:8px">При самом маленьком взносе — ${rub(qs[0].down)}</caption><thead><tr><th>Срок</th><th>В месяц</th><th>Наценка</th><th>Всего</th></tr></thead><tbody>${qs.map((x) => `<tr><td>${x.termMonths} мес</td><td><b>${rub(x.regular)}</b></td><td>+${rub(x.markup)}</td><td>${rub(x.total)}</td></tr>`).join("")}</tbody></table></section></aside></div>
  <div class="bulkbar savebar" style="background:var(--canvas);color:var(--ink);box-shadow:0 0 0 1px var(--hairline),0 16px 40px -16px rgba(0,0,0,.25);justify-content:flex-end"><span class="small mute hide-m" style="margin-right:auto">${err ? "Не сохранено — данные на месте" : "Черновик сохраняется сам"}</span><a class="btn ghost" href="products.html">Отмена</a><button class="btn primary">${err ? I("refresh-cw","md") + " Сохранить ещё раз" : "Сохранить"}</button></div></div>`);
}

/* ---------- 5. Импорт ---------- */
function importer() {
  const step = Number(P.get("step") || 1);
  const steps = [["1","Файл"],["2","Проверка"],["3","Загрузка"]].map(([n, t], i) => { const s = step === 1 || step === 6 ? 1 : step === 2 || step === 3 ? 2 : 3; const cls = i + 1 < s ? "done" : i + 1 === s ? "on" : ""; return `<span class="step ${cls}"><i>${i + 1 < s ? "✓" : n}</i>${t}</span>`; }).join("");
  const H = head("Загрузить товары из Excel", "", "", `<a class="crumb" href="products.html">${I("chevron-left","sm")} Товары</a>`) + `<div class="steps" aria-label="Шаги">${steps}</div>`;
  let b = "";
  if (step === 1 || step === 6) b = `${step === 6 ? `<div class="note danger" role="alert">${I("triangle-alert")}<div><b>Файл «прайс.pdf» не открылся — это не Excel.</b> Откройте прайс в Excel, сохраните как «.xlsx» и перетащите сюда снова.</div></div>` : ""}
   <section class="card stack"><div class="row" style="align-items:flex-start"><span class="step on"><i>1</i></span><div class="stack" style="gap:6px;flex:1"><h2 class="heading">Скачайте шаблон</h2><p class="mute" style="margin:0">Колонки: Название, Цена, Артикул, Описание, Наличие, Фото. Можно взять и свой прайс — колонки узнаем сами.</p></div><a class="btn soft hide-m">${I("download","md")} Скачать шаблон</a></div><a class="btn soft only-m">${I("download","md")} Скачать шаблон</a></section>
   <section class="card stack"><div class="row" style="align-items:flex-start"><span class="step on"><i>2</i></span><div class="stack" style="gap:6px;flex:1"><h2 class="heading">Загрузите файл</h2><p class="mute" style="margin:0">Товары с тем же артикулом обновятся, новые — добавятся. Ничего не удаляем.</p></div></div>
    <div class="drop big"><div class="ic">${I("upload")}</div><b style="color:var(--ink)">Перетащите файл сюда</b><span>Excel (.xlsx, .xls) или .csv, до 5&nbsp;000 товаров</span><button class="btn primary" style="margin-top:8px">Выбрать файл</button></div></section>
   <section class="card stack"><h2 class="heading">Фото</h2><p class="mute" style="margin:0">Два способа — какой удобнее: ссылка на фото в колонке «Фото» или архив .zip с фото, где имя файла — артикул: <span class="tab nw">A55-128.jpg</span>, <span class="tab nw">A55-128-2.jpg</span>.</p></section>`;
  if (step === 2) b = `<div class="note info">${I("info")}<div><b>Узнали 4 колонки из 6.</b> Подскажите, что в двух остальных — и продолжим. Остальное мы запомним для следующих загрузок.</div></div>
   <section class="card stack">${[["Наименование","Samsung Galaxy A55 128 ГБ","Название",1],["Цена, руб","45990","Цена",1],["Код","A55-128","Артикул",1],["Остаток","3","Наличие",1],["Розница","47990","— выберите —",0],["Картинка","https://…/a55.jpg","— выберите —",0]].map(([c, ex, w, ok]) => `<div class="termrow" style="grid-template-columns:minmax(0,1fr) 24px minmax(0,1fr)"><div><b>${c}</b><div class="small mute">например: ${ex}</div></div>${I("arrow-right","md")}<div class="input${ok ? "" : " focus"}" style="height:48px">${ok ? I("circle-check","md") : ""}<span style="flex:1;${ok ? "" : "color:var(--mute)"}">${w}</span>${I("chevron-down","md")}</div></div>`).join("")}<p class="hint">«Не загружать» — тоже вариант: колонку пропустим.</p></section>
   <div class="row" style="justify-content:flex-end"><a class="btn ghost" href="import.html">Другой файл</a><a class="btn primary" href="import.html?step=3">Проверить файл</a></div>`;
  if (step === 3) b = `<section class="card stack"><div class="row wrap" style="gap:24px"><div><p class="display tab" style="margin:0">482</p><p class="mute" style="margin:4px 0 0">товара готовы к загрузке</p></div><div class="stack small" style="gap:4px"><span>${I("circle-check","sm")} 450 новых</span><span>${I("refresh-cw","sm")} 32 обновятся по артикулу</span></div></div></section>
   <section class="card stack errlist"><div class="row between wrap"><h2 class="heading">18 строк с ошибками</h2><a class="btn soft sm">${I("download","md")} Скачать их в Excel</a></div><p class="hint" style="margin-top:-8px">Их можно исправить потом: скачайте, поправьте и загрузите снова. Остальные загрузим уже сейчас.</p>
    ${[["Строка 14","Нет цены","Впишите цену цифрами в колонку «Цена», например 45990"],["Строка 37","Цена «45 990 руб.»","Оставьте только цифры: 45990"],["Строка 52","Артикул A55-128 уже есть в файле, строка 9","Оставьте одну строку или дайте второму товару другой артикул"],["Строка 118","Нет названия","Впишите название в колонку «Наименование»"]].map(([r, e, h]) => `<div class="er"><span class="small mute tab">${r}</span><div><b>${e}</b><p class="hint">${h}</p></div><span class="badge danger hide-m">${I("circle-alert","sm")} Ошибка</span></div>`).join("")}
    <button class="link">Показать ещё 14</button></section>
   <div class="row wrap" style="justify-content:flex-end"><a class="btn ghost" href="import.html">Загрузить другой файл</a><a class="btn primary big" href="import.html?step=4">Загрузить 482 товара</a></div>`;
  if (step === 4) b = `<section class="card stack" role="status"><h2 class="heading">Загружаем товары…</h2><div class="progress" aria-label="312 из 482"><span style="width:65%"></span></div><div class="row between small"><span class="tab">312 из 482</span><span class="mute">осталось меньше минуты</span></div><p class="hint">Можно закрыть страницу — загрузка закончится сама, а итог будет в разделе «Товары». Если пропадёт связь, продолжим с того же места.</p></section>`;
  if (step === 5) b = `<section class="empty" style="background:var(--surface)"><div class="ic" style="color:var(--brand)">${I("circle-check")}</div><h2 class="heading">Загрузили 482 товара</h2><p>450 новых и 32 обновлённых. У всех — основные условия рассрочки, платёж в месяц уже посчитан.</p><div class="acts"><a class="btn primary big" href="products.html">Перейти к товарам</a></div></section>
   <div class="note warn">${I("triangle-alert")}<div><b>18 строк не загрузили.</b> Скачайте их в Excel, исправьте по подсказкам и загрузите снова — остальное трогать не нужно.</div><a class="btn soft sm">Скачать 18 строк</a></div>
   <div class="note info">${I("image-plus")}<div><b>Фото нашли у 470 товаров.</b> У 12 ссылки не открылись — эти товары пока без фото, их легко найти фильтром «Без фото».</div></div>`;
  return shell("products", `<div class="content narrow">${H}${b}</div>`);
}

/* ---------- 6. Калькулятор ---------- */
function calculator() {
  const t = MAIN, price = 45990, down = 10000, n = 6;
  const x = q(t, price, n, down);
  const sched = Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2026, 11 + i, 5)); return [d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(" г.", ""), i === n - 1 ? x.last : x.regular]; });
  if (STATE === "client") return `<div style="min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:32px 16px;text-align:center"><p class="heading mute" style="margin:0">Samsung Galaxy A55 128 ГБ</p><p class="tab" style="margin:0;font-size:clamp(48px,9vw,96px);line-height:1;font-weight:500;letter-spacing:-1px">${rub(x.regular)}</p><p class="heading" style="margin:0">в месяц, ${n} месяцев</p>
   <div class="card" style="width:min(560px,100%);text-align:left">${[["Цена товара", rub(x.price)],["Наценка за 6 месяцев","+" + rub(x.markup)],["Всего", rub(x.total)],["Первый взнос сегодня", rub(x.down)],["Дальше 5 платежей по", rub(x.regular)],["Последний платёж", rub(x.last)]].map(([k, v]) => `<div class="kv"><span class="mute">${k}</span><span class="v">${v}</span></div>`).join("")}</div><button class="btn outline">${I("x","md")} Закрыть</button></div>`;
  return shell("calc", `<div class="content">${head("Калькулятор", "Посчитать рассрочку для покупателя")}
  <div class="grid2" style="grid-template-columns:minmax(0,1fr) 440px"><div class="stack">
   <section class="card stack"><div class="field"><label for="s">Товар или цена</label><div class="input">${I("search","md")}<input id="s" value="Samsung Galaxy A55 128 ГБ"></div><p class="hint">Начните вводить название, артикул — или просто цену.</p></div>
    <div class="row">${photo("phone.jpg")}<div><b>Samsung Galaxy A55 128 ГБ</b><div class="small mute tab">A55-128 · ${rub(x.price)} · условия «Основные»</div></div></div></section>
   <section class="card stack"><span class="label">Срок</span><div class="seg">${t.terms.map((m) => `<button class="chip" style="min-width:96px;justify-content:center" aria-pressed="${m === n}">${m} мес</button>`).join("")}</div></section>
   <section class="card stack"><div class="field"><label for="dw">Первый взнос</label><div class="input focus"><input id="dw" value="10 000" class="tab"><span class="suf">₽</span></div><p class="hint tab">От ${rub(x.minDown)} до ${rub(x.maxDown)}. Чем больше взнос — тем меньше платёж и наценка.</p></div>
    <div class="seg"><button class="chip">Минимум ${rub(x.minDown)}</button><button class="chip" aria-pressed="true">10&nbsp;000&nbsp;₽</button><button class="chip">15&nbsp;000&nbsp;₽</button><button class="chip">20&nbsp;000&nbsp;₽</button></div></section>
  </div>
  <aside class="stack sticky"><div class="mat"><p class="m2" style="margin:0">Платёж в месяц</p><p class="display tab" style="margin:8px 0">${rub(x.regular)}</p><p class="m2 small" style="margin:0 0 12px">${n - 1} платежей по ${rub(x.regular)}, последний ${rub(x.last)}</p>
    <div class="kv"><span class="m2">Цена товара</span><span class="v">${rub(x.price)}</span></div><div class="kv"><span class="m2">Наценка за ${months(n)}</span><span class="v">+${rub(x.markup)}</span></div><div class="kv"><span>Всего</span><span class="v">${rub(x.total)}</span></div><div class="kv"><span class="m2">Первый взнос сегодня</span><span class="v">${rub(x.down)}</span></div></div>
   <div class="row"><a class="btn primary big" style="flex:1">Оформить рассрочку</a></div><a class="btn outline" href="calculator.html?state=client">${I("monitor","md")} Показать покупателю</a>
   <section class="card tight"><h2 class="heading" style="margin-bottom:8px">График</h2>${sched.map(([d, a], i) => `<div class="kv"><span>${i + 1}. ${d}</span><span class="v">${rub(a)}</span></div>`).join("")}</section></aside></div></div>`);
}

/* ---------- 7. Витрина (позже) ---------- */
function storefront() {
  const t = MAIN, price = 45990, n = Number(P.get("n") || 6);
  const x = q(t, price, n, 10000); const f = fromMonthly(t, price);
  return `<div style="max-width:430px;margin:0 auto;padding:0 0 120px"><div class="row between" style="padding:12px 16px"><button class="btn soft icon" aria-label="Назад">${I("chevron-left")}</button><span class="later">${I("clock","sm")} Позже · витрина</span><button class="btn soft icon" aria-label="В избранное">${I("heart","md")}</button></div>
  <div style="aspect-ratio:1;background:var(--thumb);margin:0 16px;border-radius:20px;overflow:hidden;position:relative"><img src="img/phone.jpg" alt="Samsung Galaxy A55" style="width:100%;height:100%;object-fit:cover"><span class="badge neutral" style="position:absolute;right:12px;bottom:12px;background:var(--canvas)">1 / 4</span></div>
  <div class="stack" style="padding:16px">
   <div><h1 class="heading" style="font-size:24px;line-height:30px">Samsung Galaxy A55 128 ГБ</h1><p class="small mute" style="margin:4px 0 0">${I("store","sm")} Электроника Назрань · В наличии</p></div>
   <div><p class="title tab" style="margin:0">${rub(price * 100)}</p><p class="mute small" style="margin:2px 0 0">цена, если платить сразу</p></div>
   <div class="badge" style="height:auto;padding:6px 12px;font-size:14px;line-height:20px;align-self:flex-start">или от ${rub(f.regular)}/мес на ${months(f.n)}</div>
   <section class="card stack"><h2 class="heading">В рассрочку</h2><div class="seg">${t.terms.map((m) => `<button class="chip" style="flex:1;justify-content:center" aria-pressed="${m === n}">${m} мес</button>`).join("")}</div>
    <p class="small mute" style="margin:0">Первый взнос ${rub(x.down)} (можно от ${rub(x.minDown)})</p>
    <p class="display tab" style="margin:0;font-size:40px;line-height:44px">${rub(x.regular)}<span class="heading mute"> в месяц</span></p><p class="small mute" style="margin:-8px 0 0">${n - 1} платежей по ${rub(x.regular)}, последний ${rub(x.last)}</p>
    <div><div class="kv"><span class="mute">Цена товара</span><span class="v">${rub(x.price)}</span></div><div class="kv"><span class="mute">Наценка магазина за ${months(n)}</span><span class="v">+${rub(x.markup)}</span></div><div class="kv"><span><b>Всего</b></span><span class="v">${rub(x.total)}</span></div></div>
    <p class="hint">Сумма не вырастет, даже если задержите платёж.</p></section>
   <section class="stack"><h2 class="heading">О товаре</h2><p style="margin:0" class="mute">Новый, гарантия 1 год. Цвет: тёмно-синий. Память 128 ГБ, экран 6,6".</p></section></div>
  <div style="position:fixed;left:0;right:0;bottom:0;padding:12px 16px 24px;background:var(--canvas);box-shadow:0 -1px 0 var(--hairline)"><div style="max-width:398px;margin:0 auto"><button class="btn primary big" style="width:100%">Оформить за ${rub(x.regular)}/мес</button></div></div></div>`;
}

const SCREENS = { terms, "terms-edit": termsEdit, products, product, import: importer, calculator, storefront };
document.body.innerHTML = SCREENS[document.body.dataset.screen]() + `<span class="proto" aria-hidden="true">Макет · данные вымышлены</span>`;
