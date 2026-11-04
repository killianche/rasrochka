// Плашка «ДЕМО» и запрет индексации (meta и robots.txt рядом) в собранных index.html демо.
//   node deploy/demo/inject-banner.mjs <index.html>…
// Плашка — полосой над страницей, а не поверх: ничего в кабинете не закрывает.
// В Expo web страница не прокручивается сама (body overflow: hidden, #root на
// всю высоту) — там #root становится остатком высоты под плашкой.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const HOME = "https://rasrochka-demo.217-177-75-68.sslip.io/";
const MARK = 'id="demo-banner"';

const style = `<style id="demo-banner-style">
#demo-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;
padding:6px 12px;background:#ffd84d;color:#1a1a1a;font:500 13px/18px Inter,system-ui,-apple-system,sans-serif}
#demo-banner b{font-weight:700;letter-spacing:.04em}
#demo-banner a{color:#1a1a1a;font-weight:600;text-decoration:underline;text-underline-offset:2px;
white-space:nowrap;padding:4px 0}
#demo-banner .demo-short{display:none}
@media (max-width:640px){#demo-banner .demo-long{display:none}#demo-banner .demo-short{display:inline}}
body.demo-expo{display:flex;flex-direction:column}
body.demo-expo #root{height:auto;flex:1;min-height:0}
</style>`;

const banner = `<div ${MARK} role="note"><span><b>ДЕМО</b><span class="demo-long"> · данные выдуманные, каждую ночь всё возвращается как было</span><span class="demo-short"> · данные выдуманные</span></span><a href="${HOME}">Все части демо</a></div>`;

for (const file of process.argv.slice(2)) {
  let html = readFileSync(file, "utf8");
  if (html.includes(MARK)) continue;
  const expo = html.includes('id="expo-reset"');
  html = html.replace(/<html lang="[^"]*">/, '<html lang="ru">');
  html = html.replace(/\s*<meta name="robots"[^>]*>/, "");
  html = html.replace(
    "</head>",
    `<meta name="robots" content="noindex, nofollow" />\n${style}\n</head>`,
  );
  html = html.replace(/<body([^>]*)>/, (_, attrs) =>
    expo ? `<body${attrs} class="demo-expo">\n${banner}` : `<body${attrs}>\n${banner}`,
  );
  writeFileSync(file, html);
  writeFileSync(join(dirname(file), "robots.txt"), "User-agent: *\nDisallow: /\n");
  console.log(`плашка: ${file}`);
}
