<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Книга рассрочек — Электроника Назрань</title>
<link rel="stylesheet" href="style.css">
<style>
  .find { display: flex; align-items: center; gap: 8px; margin: 0 18px 0 calc(var(--margin-x) + 12px); padding: 8px 0; border-bottom: 1.5px solid var(--ink-900); font: 400 16px var(--sans); color: var(--fg-2); }
  .find svg { color: var(--fg); }
  .filt { display: flex; gap: 15px; overflow: hidden; padding: 16px 18px 0 calc(var(--margin-x) + 12px); font: 500 15px var(--sans); color: var(--fg-2); white-space: nowrap; }
  .filt a { padding-bottom: 6px; }
  .filt a.on { color: var(--fg); font-weight: 600; box-shadow: inset 0 -2px 0 var(--ink-900); }
  .filt a.d sup, .filt sup { font-size: 11px; margin-left: 2px; }
  .filt a.d sup { color: var(--debt); font-weight: 600; }
  .cols { display: flex; justify-content: space-between; padding: 22px 46px 6px calc(var(--margin-x) + 12px); font: 500 12.5px var(--sans); letter-spacing: .06em; text-transform: uppercase; color: var(--fg-2); border-bottom: 1.5px solid var(--rule-strong); }
  .book { position: relative; }
  .book .row { padding-right: 46px; }
  .letter-old { padding: 18px 46px 2px calc(var(--margin-x) + 12px); font-size: 26px; font-weight: 600; color: var(--fg); line-height: 1; border-bottom: 1px solid var(--rule); padding-bottom: 6px; font-variation-settings: 'opsz' 48; }
  .row .amt small.today { color: var(--fg); font-weight: 600; }
  .row .amt small.wait { font-style: normal; }
  .hard { font: 600 11.5px var(--sans); letter-spacing: .06em; text-transform: uppercase; color: var(--debt); border: 1.2px solid var(--debt); border-radius: 3px; padding: 1px 4px 0; vertical-align: 3px; margin-left: 4px; }
  /* thumb index of an account book */
  .thumb { position: absolute; top: 0; right: 0; width: 34px; height: 640px; display: flex; flex-direction: column; justify-content: space-between; padding: 14px 0; background: var(--bg-mark); border-left: 1px solid var(--rule); }
  .thumb a { text-align: center; font: 600 13.5px var(--sans); color: var(--fg-2); }
  .thumb a.on { color: var(--paper-50); background: var(--ink-900); margin: 0 4px; border-radius: 2px; }
.row .no.L { font: 600 22px var(--serif); color: var(--fg); bottom: auto; top: 9px; }
</style>
</head>
<body>
<!--SPRITE-->
<!--STATUS-->
<header class="head">
  <h1>Книга рассрочек</h1>
  <p class="meta"><b>22 договора</b> · ждём 1 284 600 ₽ · <span class="debt">долг 47 300 ₽</span></p>
</header>
<div class="find"><svg class="i"><use href="#i-search"/></svg>Имя, телефон, № договора</div>
<nav class="filt" aria-label="Отбор"><a class="on" href="#">Все<sup>22</sup></a><a class="d" href="#">Долг<sup>5</sup></a><a href="#">Сегодня<sup>3</sup></a><a href="#">Тяжело<sup>2</sup></a><a href="#">Закроют<sup>4</sup></a></nav>
<div class="cols"><span>Покупатель, товар</span><span>Осталось</span></div>
<main class="book">
<nav class="thumb" aria-label="Алфавит"><!--INDEX--></nav>
<!--ROWS-->
</main>
<!--TABS:3-->
</body>
</html>
