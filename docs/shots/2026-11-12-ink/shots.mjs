// Этап 4 «Витрина-X»: иллюстрации «Рисунок» вместо объёмных 3D — снимки «до» и «после»
// в обеих темах («Небо», «Тетрадь»), 390 px.
//   до    — демо на сервере (rasrochka-klient, -kabinet, -magazin), сборка с Fluent 3D;
//   после — веб-сборки этой ветки (expo export / vite build с демо-входом), API — демо.
// Экраны (только чтение — данные демо не меняем): вход покупателя (кошелёк) и его
// «Рассрочки»; кабинет — вход (магазин), договоры (виды товаров), нет доступа (замок),
// админка «Никого не нашли» (лупа), нет связи (облако); приложение магазина — вход
// (магазин) и «Ничего не нашли» (лупа).
//   до    — node docs/shots/2026-11-12-ink/shots.mjs before
//   после — node docs/shots/2026-11-12-ink/shots.mjs after <client dist> <web dist> <business dist>
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const MODE = process.argv[2] === "after" ? "after" : "before";
const OUT = resolve(import.meta.dirname, MODE);
mkdirSync(OUT, { recursive: true });
const API = "http://127.0.0.1:3210";
const DEMO_DIR = resolve(import.meta.dirname, "../../../deploy/demo");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("•", ...a);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

/** Раздача сборки как на демо: /v1 — на API, /demo/* приложения — страница демо-входа. */
function serve(dir, port, { demoPage }) {
  const send = (res, file) => {
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://stand");
    if (url.pathname.startsWith("/v1/")) {
      const target = new URL(url.pathname + url.search, API);
      const p = http.request(
        target,
        { method: req.method, headers: { ...req.headers, host: target.host } },
        (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        },
      );
      p.on("error", () => res.writeHead(502).end());
      req.pipe(p);
      return;
    }
    if (demoPage && url.pathname === "/demo/login.js")
      return send(res, join(DEMO_DIR, demoPage, "login.js"));
    if (demoPage && url.pathname.startsWith("/demo/"))
      return send(res, join(DEMO_DIR, demoPage, "index.html"));
    const file = join(dir, decodeURIComponent(url.pathname));
    if (existsSync(file) && statSync(file).isFile()) return send(res, file);
    send(res, join(dir, "index.html"));
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

const servers = [];
let APP = "https://rasrochka-klient.217-177-75-68.sslip.io";
let CABINET = "https://rasrochka-kabinet.217-177-75-68.sslip.io";
let SHOP = "https://rasrochka-magazin.217-177-75-68.sslip.io";
if (MODE === "after") {
  const client = resolve(process.argv[3] ?? "apps/client/dist/web");
  const web = resolve(process.argv[4] ?? "apps/web/dist");
  const business = resolve(process.argv[5] ?? "apps/business/dist/web");
  servers.push(await serve(client, 4311, { demoPage: "client-demo" }));
  servers.push(await serve(web, 4312, { demoPage: null }));
  servers.push(await serve(business, 4313, { demoPage: "business-demo" }));
  APP = "http://127.0.0.1:4311";
  CABINET = "http://127.0.0.1:4312";
  SHOP = "http://127.0.0.1:4313";
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** Новая вкладка с выбранной темой: ключи — как у приложения и кабинета. */
async function tab(theme) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => log("pageerror:", e.message));
  await page.setViewport(PHONE);
  await page.evaluateOnNewDocument((t) => {
    if (t === "tetrad") {
      localStorage.setItem("rasrochka.client.theme", "tetrad");
      localStorage.setItem("rasrochka.business.theme", "tetrad");
      localStorage.setItem("rasrochka.theme", "tetrad");
    }
  }, theme);
  return page;
}

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await sleep(2500); // рисунок парит и появляется — ждём, пока встанет
  await page.screenshot({ path: `${OUT}/${name}.png` });
  log(MODE, name);
}

/** Демо-вход по ссылке (как на доске демо). */
async function demo(page, base, who) {
  await go(page, `${base}/demo/${who}`);
  await sleep(2500);
}

const go = (page, url) => page.goto(url, { waitUntil: "networkidle2", timeout: 60_000 });

try {
  for (const theme of ["nebo", "tetrad"]) {
    let p = await tab(theme);
    await go(p, `${APP}/`);
    await shot(p, `${theme}-client-login`);

    p = await tab(theme);
    await demo(p, APP, "buyer");
    await go(p, `${APP}/`);
    await shot(p, `${theme}-client-home`);

    p = await tab(theme);
    await go(p, `${CABINET}/login`);
    await shot(p, `${theme}-cabinet-login`);

    p = await tab(theme);
    await demo(p, CABINET, "owner-electronics");
    await go(p, `${CABINET}/contracts`);
    await shot(p, `${theme}-cabinet-contracts`);
    // Нет связи: связь пропала, открываем раздел, которого нет в кэше.
    await p.setOfflineMode(true);
    await p.evaluate(() => {
      history.pushState({}, "", "/clients");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await shot(p, `${theme}-cabinet-offline`);

    p = await tab(theme);
    await demo(p, CABINET, "viewer");
    await go(p, `${CABINET}/clients/new`);
    await shot(p, `${theme}-cabinet-no-access`);

    p = await tab(theme);
    await demo(p, CABINET, "admin");
    await go(p, `${CABINET}/admin/people?q=${encodeURIComponent("Несуществующий Икс")}`);
    await shot(p, `${theme}-admin-people-none`);

    p = await tab(theme);
    await go(p, `${SHOP}/`);
    await shot(p, `${theme}-shop-login`);

    p = await tab(theme);
    await demo(p, SHOP, "owner-electronics");
    await go(p, `${SHOP}/find`);
    const field = await p.waitForSelector("input", { timeout: 20_000 });
    await field?.type("Несуществующий Икс");
    await shot(p, `${theme}-shop-find-none`);
  }
} finally {
  await browser.close();
  for (const s of servers) s.close();
}
