// Страница «Авторы и лицензии фото» для главной демо — из таблицы photos/SOURCES.md.
//   node deploy/demo/credits.mjs <SOURCES.md> <credits.html>
// Ссылки в ячейках — markdown «[текст](url)»; остальное выводится как текст.
import { readFileSync, writeFileSync } from "node:fs";

const [src, out] = process.argv.slice(2);
const md = readFileSync(src, "utf8");

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cell = (s) =>
  esc(s.trim())
    .replace(/`([^`]+)`/g, "$1")
    // В адресе бывают свои скобки: «…_(2).jpg» — допускаем одну вложенную пару.
    .replace(
      /\[([^\]]+)\]\((https?:(?:[^()\s]|\([^()\s]*\))+)\)/g,
      (_, text, url) => `<a href="${url}">${text}</a>`,
    )
    .replace(/(^|\s)(https?:\/\/\S+)/g, (_, pre, url) => `${pre}<a href="${url}">${url}</a>`);

const rows = md
  .split("\n")
  .filter((line) => line.trim().startsWith("|"))
  .map((line) =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|"),
  );
const [head, , ...body] = rows;
const intro = md
  .split("\n")
  .filter((l) => l.trim() !== "" && !l.trim().startsWith("|") && !l.startsWith("#"))
  .map((l) => `<p>${cell(l)}</p>`)
  .join("\n");

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<meta name="color-scheme" content="light dark" />
<title>Рассрочка — демо: авторы и лицензии фото</title>
<link rel="icon" href="data:," />
<style>
:root{--canvas:#fff;--surface:#f4f4f4;--ink:#191c1f;--mute:#505a63;--hairline:#e2e2e7;--brand:#007a5c}
@media (prefers-color-scheme:dark){:root{--canvas:#000;--surface:#16181a;--ink:#fff;--mute:#b8b8b8;--hairline:rgba(255,255,255,.12);--brand:#00a87e}}
body{margin:0;background:var(--canvas);color:var(--ink);font:400 15px/1.5 Inter,system-ui,-apple-system,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 48px;display:flex;flex-direction:column;gap:16px}
h1{margin:0;font-size:26px;line-height:32px}
p{margin:0;color:var(--mute)}
a{color:var(--brand);overflow-wrap:anywhere}
.wrap{overflow-x:auto;background:var(--surface);border-radius:16px}
table{border-collapse:collapse;width:100%;font-size:14px;line-height:20px}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--hairline)}
th{font-weight:600;white-space:nowrap}
tr:last-child td{border-bottom:0}
</style>
</head>
<body>
<main>
<p><a href="./">← Демо «Рассрочки»</a></p>
<h1>Авторы и лицензии фото</h1>
${intro}
<div class="wrap"><table>
<thead><tr>${head.map((h) => `<th>${cell(h)}</th>`).join("")}</tr></thead>
<tbody>
${body.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`).join("\n")}
</tbody>
</table></div>
</main>
</body>
</html>
`;
writeFileSync(out, html);
console.log(`авторы фото: ${body.length} строк → ${out}`);
