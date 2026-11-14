// Перенос дизайна «Строгий» (14.11.2026): снимки главных окон покупателя и кабинета
// «до» (живое демо) и «после» (локальная сборка этой ветки поверх API демо).
//   node docs/shots/2026-11-14-design-strict/shots.mjs before   → /tmp/design-port/before
//   node docs/shots/2026-11-14-design-strict/shots.mjs after    → /tmp/design-port/after
//   node docs/shots/2026-11-14-design-strict/shots.mjs sheet    → /tmp/design-port/*.png (листы до/после)
// «После»: страница открывается на домене демо, но файлы приложения подменяются из
// apps/client/dist/web и apps/web/dist (перехват запросов), а /v1 и /demo идут на демо.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core");
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = process.env.OUT ?? "/tmp/design-port";
const MODE = process.argv[2] ?? "before";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CLIENT = {
  key: "client",
  origin: "https://rasrochka-klient.217-177-75-68.sslip.io",
  login: "/demo/buyer-two-stores",
  dist: join(ROOT, "apps/client/dist/web"),
  themeKey: "rasrochka.client.theme",
  // Мимо сборки — на демо: API и страница входа /demo/<кто> (её нет в сборке приложения).
  remote: ["/v1/", "/demo"],
  viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  screens: [
    ["glavnaya", "/"],
    ["rassrochki", "/installments"],
    ["zayavki", "/requests"],
    ["katalog", "/catalog"],
    ["tovar", { from: "/catalog", click: "::-p-text(Стиральная машина LG)" }],
    ["profil", "/profile"],
  ],
};
const WEB = {
  key: "web",
  origin: "https://rasrochka-kabinet.217-177-75-68.sslip.io",
  login: "/demo/owner-electronics",
  dist: join(ROOT, "apps/web/dist"),
  themeKey: "rasrochka.theme",
  // Вход /demo/<кто> — внутри сборки кабинета (VITE_DEMO_LOGIN=1), на демо — только API.
  remote: ["/v1/"],
  viewport: { width: 1280, height: 860, deviceScaleFactor: 1 },
  screens: [
    ["segodnya", "/today"],
    ["klienty", "/clients"],
    ["rassrochki", "/contracts"],
    ["zayavki", "/requests"],
    ["dogovor", { from: "/today", click: "::-p-text(Зарема Е.)" }],
  ],
};
// Темы: до — две светлые «Небо» и «Тетрадь», после — светлая и тёмная.
const THEMES = MODE === "before" ? ["nebo", "tetrad"] : ["light", "dark"];

const TYPES = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
};

async function intercept(page, app) {
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.origin !== app.origin || app.remote.some((p) => url.pathname.startsWith(p))) {
      req.continue();
      return;
    }
    let file = join(app.dist, decodeURIComponent(url.pathname));
    if (!file.startsWith(app.dist) || !existsSync(file) || !extname(file)) {
      const html = `${file.replace(/\/$/, "")}.html`;
      file = existsSync(html) && html.startsWith(app.dist) ? html : join(app.dist, "index.html");
    }
    req.respond({
      status: 200,
      contentType: TYPES[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    });
  });
}

async function run(browser, app, theme) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  pageerror ${app.key}:`, e.message.slice(0, 160)));
  await page.setViewport(app.viewport);
  if (MODE === "after") await intercept(page, app);
  await page.evaluateOnNewDocument(
    (key, t) => {
      if (t !== "nebo" && t !== "light") localStorage.setItem(key, t);
    },
    app.themeKey,
    theme,
  );
  await page.goto(`${app.origin}${app.login}`, { waitUntil: "networkidle2", timeout: 60_000 });
  await sleep(3000);
  const dir = join(OUT, MODE);
  mkdirSync(dir, { recursive: true });
  for (const [name, target] of app.screens) {
    // ONLY=tovar,dogovor — снять только эти окна.
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(name)) continue;
    try {
      if (typeof target === "string") {
        await page.goto(`${app.origin}${target}`, { waitUntil: "networkidle2", timeout: 60_000 });
      } else if (target.click) {
        await page.goto(`${app.origin}${target.from}`, { waitUntil: "networkidle2", timeout: 60_000 });
        await sleep(2000);
        await (await page.waitForSelector(target.click, { timeout: 15_000 })).click();
      } else {
        await page.goto(`${app.origin}${target.from}`, { waitUntil: "networkidle2", timeout: 60_000 });
        await sleep(2000);
        const href = await page.$eval(target.link, (a) => a.getAttribute("href"));
        await page.goto(`${app.origin}${href}`, { waitUntil: "networkidle2", timeout: 60_000 });
      }
      await sleep(3000);
      await page.screenshot({ path: join(dir, `${app.key}-${name}-${theme}.png`) });
      console.log("•", MODE, app.key, name, theme);
    } catch (e) {
      console.log("  ✗", app.key, name, theme, e.message.slice(0, 120));
    }
  }
  await ctx.close();
}

/** Лист: строки — окна, столбцы — до (2 темы) и после (2 темы). */
async function sheets(browser) {
  for (const app of [CLIENT, WEB]) {
    const cells = [];
    for (const [name] of app.screens) {
      const row = [];
      for (const [mode, theme] of [
        ["before", "nebo"],
        ["before", "tetrad"],
        ["after", "light"],
        ["after", "dark"],
      ]) {
        const file = join(OUT, mode, `${app.key}-${name}-${theme}.png`);
        row.push(
          existsSync(file)
            ? `<img src="data:image/png;base64,${readFileSync(file).toString("base64")}">`
            : "<div class=miss>нет снимка</div>",
        );
      }
      cells.push(`<h2>${name}</h2><div class=row>${row.join("")}</div>`);
    }
    const w = app.key === "client" ? 300 : 620;
    const html = `<!doctype html><meta charset=utf-8><style>
      body{margin:0;padding:24px;font:600 16px system-ui;background:#eef0f3;color:#1b2128}
      .head,.row{display:grid;grid-template-columns:repeat(4,${w}px);gap:16px}
      .head div{padding:4px 0}
      img{width:${w}px;border-radius:8px;box-shadow:0 0 0 1px #d0d4da}
      h2{margin:20px 0 8px;font-size:18px}.miss{height:200px;display:grid;place-items:center;background:#fff}
      </style><div class=head><div>До · Небо</div><div>До · Тетрадь</div><div>После · светлая</div><div>После · тёмная</div></div>${cells.join("")}`;
    const page = await browser.newPage();
    await page.setViewport({ width: w * 4 + 48 + 48, height: 800, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load" });
    for (let i = 0; i < app.screens.length; i += 3) {
      // Лист по 3 окна, чтобы картинка читалась в Telegram.
      const part = app.screens.slice(i, i + 3).map(([n]) => n);
      await page.evaluate((keep) => {
        for (const h of document.querySelectorAll("h2")) {
          const show = keep.includes(h.textContent);
          h.style.display = show ? "" : "none";
          h.nextElementSibling.style.display = show ? "" : "none";
        }
      }, part);
      const file = join(OUT, `sheet-${app.key}-${Math.floor(i / 3) + 1}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log("лист", file);
    }
    await page.close();
  }
}

const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--lang=ru-RU"] });
try {
  if (MODE === "sheet") await sheets(browser);
  else
    for (const app of [CLIENT, WEB]) {
      if (MODE === "after" && !existsSync(app.dist)) {
        console.log("нет сборки", app.dist);
        continue;
      }
      for (const theme of THEMES) await run(browser, app, theme);
    }
} finally {
  await browser.close();
}
