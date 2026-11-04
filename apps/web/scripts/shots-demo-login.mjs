// Вход в демо по ссылке (D-077): главная демо и каждая ссылка «Войти как …»
// на 390 px — куда попали, чей номер в профиле, снимок. Только демо.
//   node apps/web/scripts/shots-demo-login.mjs [папка снимков]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const puppeteer = require(
  process.env.PUPPETEER_CORE ?? "/usr/local/lib/node_modules/puppeteer-core",
);
const CHROME =
  process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const LANDING = "https://rasrochka-demo.217-177-75-68.sslip.io/";
const OUT = resolve(process.argv[2] ?? "docs/shots/phase-1/demo-login");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--lang=ru-RU"],
});
let failed = 0;
try {
  const landing = await browser.newPage();
  await landing.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await landing.goto(LANDING, { waitUntil: "networkidle0" });
  await landing.screenshot({ path: `${OUT}/00-landing-390.png`, fullPage: true });
  const links = await landing.$$eval("a.button[href*='/demo/']", (as) =>
    as.map((a) => ({ href: a.href, label: a.textContent.trim() })),
  );
  const overflow = await landing.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(`главная: кнопок ${links.length}, прокрутка вбок ${overflow} px`);
  for (const { href, label } of links) {
    // Каждая ссылка — в чистом окне, как с телефона владельца.
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const who = href.split("/demo/")[1];
    const started = Date.now();
    await page.goto(href, { waitUntil: "networkidle0" });
    await page
      .waitForFunction(() => !location.pathname.startsWith("/demo/"), { timeout: 20_000 })
      .catch(() => {});
    await sleep(1200);
    const where = await page.evaluate(() => location.pathname);
    const h1 = await page.$eval("h1", (h) => h.textContent).catch(() => "—");
    const me = await page.evaluate(async () => {
      const refresh =
        sessionStorage.getItem("rasrochka.refresh") ?? localStorage.getItem("rasrochka.refresh");
      return refresh ? "вошли" : "нет сессии";
    });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const ok = me === "вошли" && !where.startsWith("/demo/") && !where.startsWith("/login");
    if (!ok) failed += 1;
    console.log(
      `${ok ? "✓" : "✗"} ${label} → ${where} · «${h1}» · ${me} · ${Date.now() - started} мс · вбок ${wide} px`,
    );
    await page.screenshot({ path: `${OUT}/${who}-390.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
}
process.exitCode = failed === 0 ? 0 : 1;
