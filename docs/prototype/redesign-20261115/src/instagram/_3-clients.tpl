<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Клиенты — Электроника Назрань</title>
<link rel="stylesheet" href="style.css">
<style>
  .search { margin: 2px 14px 10px; height: 40px; border-radius: 10px; background: var(--surface); display: flex; align-items: center; gap: 8px; padding: 0 12px; color: var(--fg-2); font-size: 15px; }
  .chips { display: flex; gap: 8px; padding: 0 14px 12px; overflow: hidden; }
  .chips a { flex: none; height: 34px; padding: 0 13px; border-radius: 9px; background: var(--surface); display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; white-space: nowrap; }
  .chips a em { font-style: normal; color: var(--fg-2); font-weight: 600; }
  .chips a.on { background: var(--fg); color: #fff; }
  .chips a.on em { color: #b5b9bf; }
  .chips a.red em { color: var(--negative); }
  .total { display: flex; justify-content: space-between; align-items: baseline; padding: 4px 14px 10px; font-size: 13.5px; color: var(--fg-2); }
  .total b { color: var(--fg); font-size: 15px; }

  .mosaic { display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: 129px; gap: 2px; grid-auto-flow: dense; }
  .tile { position: relative; overflow: hidden; padding: 10px 10px 12px; display: flex; flex-direction: column; color: var(--fg); }
  .tile.big { grid-column: span 2; grid-row: span 2; padding: 16px 16px 18px; }
  .tile.mint { background: #e6f5ef; } .tile.mint svg.p { color: #5fa58f; }
  .tile.lav { background: #eeedfb; } .tile.lav svg.p { color: #7f78c4; }
  .tile.sky { background: #e7f0f7; } .tile.sky svg.p { color: #6d93b3; }
  .tile.sand { background: #f8efe1; } .tile.sand svg.p { color: #b38c55; }
  .tile.late { background: #ffe9e6; } .tile.late svg.p { color: #e0877c; }
  .tile svg.p { width: 34px; height: 34px; stroke-width: 2; }
  .tile.big svg.p { width: 92px; height: 92px; stroke-width: 1.4; margin-top: 4px; }
  .tile .pill { position: absolute; top: 9px; right: 9px; padding: 2px 7px; border-radius: 6px; font-size: 11.5px; font-weight: 700; background: var(--negative); color: #fff; }
  .tile.big .pill { top: 16px; right: 16px; font-size: 13px; padding: 4px 10px; }
  .tile.wait .pill { background: #ffd68a; color: #5c3b00; }
  .tile.today .pill { background: var(--accent); }
  .tile.done .pill { background: #fff; color: var(--fg-2); }
  .tile .foot { margin-top: auto; display: flex; flex-direction: column; line-height: 1.2; }
  .tile .foot b { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tile .foot strong { font-size: 17px; font-weight: 800; letter-spacing: -0.02em; margin-top: 2px; }
  .tile.late .foot strong { color: var(--negative); }
  .tile .foot .nx { font-size: 12px; color: var(--fg-2); margin-top: 1px; }
  .tile.big .foot .prod { font-size: 14px; color: var(--fg-2); margin-bottom: 4px; }
  .tile.big .foot b { font-size: 17px; font-weight: 700; }
  .tile.big .foot strong { font-size: 30px; margin-top: 4px; }
  .tile .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(17,18,20,.08); }
  .tile .bar i { display: block; height: 100%; background: var(--accent); }
  .tile.late .bar i { background: var(--negative); }
</style>
</head>
<body>
<!--SPRITE-->
<!--STATUS-->
<header class="top">
  <h1>Клиенты</h1>
  <div class="acts">
    <a href="#" aria-label="Новый клиент"><svg class="i"><use href="#i-person-plus"/></svg></a>
  </div>
</header>
<div class="search"><svg class="i s"><use href="#i-search"/></svg>Имя, телефон, № договора</div>
<div class="chips">
  <a class="on" href="#">Все <em>22</em></a>
  <a class="red" href="#">Просрочка <em>5</em></a>
  <a href="#">Сегодня <em>3</em></a>
  <a href="#">Платят тяжело <em>2</em></a>
  <a href="#">Скоро закроют <em>4</em></a>
</div>
<div class="total"><span>Осталось получить со всех</span><b>1 284 600 ₽</b></div>
<main class="mosaic">
<!--TILES-->
</main>
<nav class="tabbar" aria-label="Разделы">
  <a href="1-today.html" aria-label="Сегодня"><svg class="i"><use href="#i-home"/></svg></a>
  <a class="reddot" href="2-applications.html" aria-label="Заявки"><svg class="i"><use href="#i-inbox"/></svg></a>
  <a href="#" aria-label="Новая рассрочка"><svg class="i"><use href="#i-plus-sq"/></svg></a>
  <a class="on" href="3-clients.html" aria-label="Клиенты"><svg class="i"><use href="#i-users"/></svg></a>
  <a href="5-more.html" aria-label="Магазин и все разделы"><span class="me-ava">ЭН</span></a>
</nav>
</body>
</html>
