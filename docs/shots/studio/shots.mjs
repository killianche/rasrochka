// Снимки дизайн-студии (docs/prototype/studio) для отправки владельцу.
//   node docs/shots/studio/shots.mjs                  — все концепты, светлая тема, лист «все экраны»
//   node docs/shots/studio/shots.mjs myagkiy dark     — один концепт, тёмная тема
//   node docs/shots/studio/shots.mjs compare today    — один экран во всех концептах
//   node docs/shots/studio/shots.mjs ill site dark    — один экран в трёх стилях иллюстраций (концепт «Строгий»)
//   node docs/shots/studio/shots.mjs strogiy light flat — лист «все экраны» с иллюстрациями «Плоские»
// Листы ложатся в docs/shots/studio/out/ (в git не попадают).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const puppeteer = require("/usr/local/lib/node_modules/puppeteer-core");

const here = new URL(".", import.meta.url).pathname;
const studio = new URL("../../prototype/studio/", import.meta.url).href;
const out = `${here}out/`;
mkdirSync(out, { recursive: true });

const [a = "all", b = "light", c = "line"] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  args: ["--no-sandbox", "--lang=ru-RU", "--allow-file-access-from-files"],
});

async function sheet(name, query, width) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, deviceScaleFactor: 1.5 });
  await page.goto(`${studio}index.html?shot=1&z=1&${query}`, { waitUntil: "networkidle0" });
  // Ждём шрифты и иконки внутри каждого экрана.
  for (const f of page.frames()) await f.evaluate(() => document.fonts.ready).catch(() => {});
  await new Promise((r) => setTimeout(r, 400));
  const file = `${out}${name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
  console.log(file);
}

// 4 экрана в ряд: 4 × 390 + 3 промежутка × 36 + поля 72.
const W4 = 4 * 390 + 3 * 36 + 72;
const W3 = 3 * 390 + 2 * 36 + 72;
const { concepts } = await (async () => {
  const p = await browser.newPage();
  await p.goto(`${studio}index.html`);
  const s = await p.evaluate(() => window.STUDIO);
  await p.close();
  return s;
})();

if (a === "ill") {
  const t = c === "dark" ? "dark" : "light";
  await sheet(`ill-${b}-${t}`, `view=ill&c=strogiy&s=${b}&t=${t}`, W3);
} else if (a === "compare") {
  for (const t of b === "both" ? ["light", "dark"] : ["light"]) {
    await sheet(`compare-${b === "both" ? "today" : b}-${t}`, `view=compare&s=${b === "both" ? "today" : b}&t=${t}`, W3);
  }
} else {
  const list = a === "all" ? concepts.map((c) => c.id) : [a];
  const themes = b === "both" ? ["light", "dark"] : [b];
  for (const k of list) for (const t of themes) await sheet(`${k}-${t}${c === "line" ? "" : `-${c}`}`, `view=all&c=${k}&t=${t}&ill=${c}`, W4);
}
await browser.close();
