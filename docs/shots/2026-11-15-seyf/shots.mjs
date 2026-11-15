// Перенос «Ночного сейфа» (D-144): телефонные снимки веб-кабинета 390×844 @2x в теме
// «Сейф» — локальная сборка этой рабочей копии поверх API демо (синтетические данные).
//   (cd apps/web && VITE_DEMO_LOGIN=1 npx vite build --configLoader runner --outDir /tmp/seyf/dist)
//   DIST=/tmp/seyf/dist node docs/shots/2026-11-15-seyf/shots.mjs stage1
// Страница открывается на домене демо-кабинета, файлы приложения подменяются из DIST
// (перехват запросов), /v1 идёт на демо. Темы в хранилище нет — кабинет сам берёт «Сейф».
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core");
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const STAGE = process.argv[2] ?? "stage1";
const OUT = join(resolve(import.meta.dirname), STAGE);
const DIST = resolve(process.env.DIST ?? join(import.meta.dirname, "../../../apps/web/dist"));
const ORIGIN = "https://rasrochka-kabinet.217-177-75-68.sslip.io";
const LOGIN = "/demo/owner-electronics";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
};

async function intercept(page) {
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.origin !== ORIGIN || url.pathname.startsWith("/v1/")) {
      req.continue();
      return;
    }
    let file = join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, "index.html");
    req.respond({
      status: 200,
      contentType: TYPES[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
}

const open = async (page, path) => {
  await page.goto(`${ORIGIN}${path}`, { waitUntil: "networkidle2", timeout: 60_000 });
  await sleep(2500);
};

/** Окна: имя файла → как до него дойти. */
const SCREENS = [
  ["1-segodnya", (page) => open(page, "/today")],
  ["2-pokupateli", (page) => open(page, "/contracts")],
  [
    "3-eshche",
    async (page) => {
      await open(page, "/today");
      await (await page.waitForSelector("nav button[aria-haspopup=dialog]")).click();
      await sleep(1500);
    },
  ],
  [
    "4-dogovor",
    async (page) => {
      await open(page, "/contracts");
      // Первая рассрочка списка (не мастер «/contracts/new»).
      const href = await page.$$eval('main a[href^="/contracts/"]', (links) =>
        links.map((a) => a.getAttribute("href")).find((h) => /^\/contracts\/[0-9a-f-]{36}$/.test(h)),
      );
      await open(page, href);
    },
  ],
];

if (!existsSync(DIST)) throw new Error(`нет сборки ${DIST}`);
mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] });
try {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => console.log("  pageerror:", e.message.slice(0, 160)));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await intercept(page);
  await open(page, LOGIN);
  for (const [name, go] of SCREENS) {
    try {
      await go(page);
      const theme = await page.evaluate(() => document.documentElement.dataset.theme ?? "nebo");
      await page.screenshot({ path: join(OUT, `${name}.png`) });
      console.log("•", name, theme);
    } catch (e) {
      console.log("  ✗", name, e.message.slice(0, 160));
    }
  }
} finally {
  await browser.close();
}
