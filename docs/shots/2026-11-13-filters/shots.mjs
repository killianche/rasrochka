// Этап 5 «Витрина-X»: экран «Фильтры» (D-114) на демо — 390 px, темы «Небо» и «Тетрадь».
// Все товары и раздел «Холодильники» (бренд + характеристики раздела).
//   node docs/shots/2026-11-13-filters/shots.mjs
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core");
const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const OUT = import.meta.dirname;
mkdirSync(OUT, { recursive: true });
const APP = "https://rasrochka-klient.217-177-75-68.sslip.io";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] });

async function tab(theme) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  await page.setViewport(PHONE);
  await page.evaluateOnNewDocument((t) => {
    if (t === "tetrad") localStorage.setItem("rasrochka.client.theme", "tetrad");
  }, theme);
  await page.goto(`${APP}/demo/buyer`, { waitUntil: "networkidle2", timeout: 60_000 });
  await sleep(2500);
  await page.goto(`${APP}/catalog`, { waitUntil: "networkidle2", timeout: 60_000 });
  await sleep(2000);
  return page;
}
/** Нажать элемент по началу подписи для диктора. */
async function press(page, label) {
  const el = await page.waitForSelector(`[aria-label^="${label}"]`, { timeout: 15_000 });
  await el.click();
  await sleep(1500);
}
async function shot(page, name) {
  await sleep(1500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("•", name);
}

try {
  for (const theme of ["nebo", "tetrad"]) {
    let p = await tab(theme);
    await press(p, "Фильтры");
    await shot(p, `${theme}-filters-all`);

    p = await tab(theme);
    await press(p, "Каталог");
    await press(p, "Бытовая техника");
    await press(p, "Холодильники");
    await shot(p, `${theme}-fridges-list`);
    await press(p, "Фильтры");
    await shot(p, `${theme}-filters-fridges`);
  }
} finally {
  await browser.close();
}
