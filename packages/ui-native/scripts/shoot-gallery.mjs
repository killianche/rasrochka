// Снимок галереи /dev/ui из веб-экспорта Expo — только на этом сервере
// (D-003: Expo web не продукт, он нужен для снимков). Раздаёт папку экспорта,
// открывает её в headless Chromium (puppeteer-core установлен глобально) и
// снимает всю галерею: высота окна = высота прокрутки, ширина 390, DPR 2.
//
//   node packages/ui-native/scripts/shoot-gallery.mjs <папка экспорта> <снимок.png> \
//     [--dark] [--large] [--reduce-motion]
//
// --dark — системная тёмная тема (режим «Как в системе»), --large — переключатель
// «Крупный шрифт» галереи, --reduce-motion — системное уменьшение движения.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";

const require = createRequire("/usr/local/lib/node_modules/");
const puppeteer = require("puppeteer-core");
const CHROME = "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";

const [root, out, ...flags] = process.argv.slice(2);
if (!root || !out) {
  console.error(
    "usage: shoot-gallery.mjs <export-dir> <out.png> [--dark] [--large] [--reduce-motion]",
  );
  process.exit(2);
}
const dark = flags.includes("--dark");
const large = flags.includes("--large");
const reduceMotion = flags.includes("--reduce-motion");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".css": "text/css",
};

// Статика с запасным index.html: маршруты Expo Router — одностраничное приложение.
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"));
  let file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    file = join(root, "index.html");
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--font-render-hinting=none"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: dark ? "dark" : "light" },
    { name: "prefers-reduced-motion", value: reduceMotion ? "reduce" : "no-preference" },
  ]);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(`http://127.0.0.1:${port}/dev/ui`, { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-testid="ui-gallery"]', { timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);

  if (large) {
    await page.click('[role="switch"][aria-label="Крупный шрифт"]');
  }
  // Появление 420 мс со ступенькой и счёт 800 мс: экран спокоен не позже 1,2 с.
  await new Promise((r) => setTimeout(r, 2000));

  // Прокручивается не документ, а ScrollView галереи: окно растягиваем на всю её высоту.
  const height = await page.evaluate(() => {
    const scroller = document.querySelector('[data-testid="ui-gallery"]');
    return Math.ceil(scroller?.scrollHeight ?? document.body.scrollHeight);
  });
  await page.setViewport({ width: 390, height, deviceScaleFactor: 2 });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: out });

  const counters = await page.evaluate(() =>
    [...document.querySelectorAll('[aria-label$="рублей"]')]
      .slice(0, 3)
      .map((el) => `${el.getAttribute("aria-label")} → ${el.textContent}`),
  );
  console.log(
    JSON.stringify({ out, height, dark, large, reduceMotion, counters, errors }, null, 2),
  );
} finally {
  await browser.close();
  server.close();
}
